const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl =
  process.env.GEAR_PREVIEW_BASE_URL ??
  'https://killboard.returnofreckoning.com';
const characterId = process.env.GEAR_PREVIEW_CHARACTER_ID ?? '645193';
const mode = process.env.GEAR_PREVIEW_MEASURE_MODE ?? 'baseline';
const route =
  process.env.GEAR_PREVIEW_URL ??
  `${baseUrl}/character/${characterId}/gear-preview#gearpreview=animate=0`;
const captures =
  process.env.GEAR_PREVIEW_CAPTURE_DIR ??
  path.join(os.tmpdir(), 'gear-preview-appearance-transition-baseline');
fs.mkdirSync(captures, { recursive: true });

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const requests = [];
  const responses = [];
  const pendingRequestStarts = new Map();
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('request', (request) => {
    if (!request.isNavigationRequest()) {
      const entry = {
        url: request.url(),
        startedAt: Date.now(),
        resourceType: request.resourceType(),
      };
      requests.push(entry);
      const pending = pendingRequestStarts.get(entry.url) ?? [];
      pending.push(entry);
      pendingRequestStarts.set(entry.url, pending);
    }
  });
  page.on('response', (response) => {
    const request = response.request();
    const startedAt = pendingRequestStarts.get(response.url())?.shift();
    if (pendingRequestStarts.get(response.url())?.length === 0)
      pendingRequestStarts.delete(response.url());
    let bytes = Number(response.headers()['content-length']) || null;
    responses.push({
      url: response.url(),
      status: response.status(),
      bytes,
      elapsedMs: startedAt == null ? null : Date.now() - startedAt.startedAt,
      startedAfterNavigationMs:
        startedAt == null ? null : startedAt.startedAt - navigationStarted,
      method: request.method(),
      resourceType: request.resourceType(),
    });
  });

  const navigationStarted = Date.now();
  await page.goto(route, {
    waitUntil: 'domcontentloaded',
    timeout: 60000,
  });
  const domReadyMs = Date.now() - navigationStarted;
  const renderer = page.locator(
    '.gear-preview__scene-viewport [data-renderer="wartool"][data-renderer-model]',
  );
  const loadingTimeline = [];
  let rendererReady = await renderer.count();
  while (!rendererReady && Date.now() - navigationStarted < 90000) {
    await page.waitForTimeout(500);
    loadingTimeline.push(
      await page.evaluate(() => ({
        elapsedMs: Math.round(performance.now()),
        sceneText:
          document
            .querySelector('.gear-preview__scene-viewport')
            ?.innerText?.trim() ?? '',
        canvasCount: document.querySelectorAll('.gear-preview__stage canvas')
          .length,
        networkResources: performance.getEntriesByType('resource').length,
        sourceJsonResources: performance
          .getEntriesByType('resource')
          .filter(({ name }) => /gear-preview\/.*\.json/.test(name)).length,
      })),
    );
    rendererReady = await renderer.count();
  }
  if (!rendererReady)
    throw new Error('Wartool renderer did not appear within 90 seconds');
  const rendererReadyMs = Date.now() - navigationStarted;
  await page
    .locator('.gear-preview__stage canvas')
    .waitFor({ state: 'visible', timeout: 30000 });
  await page.waitForTimeout(900);
  const beard = page.locator(
    '.gear-preview__looks-panel select[aria-label="Beard"]',
  );
  await beard.waitFor({ state: 'visible', timeout: 30000 });
  const options = await beard.locator('option').evaluateAll((nodes) =>
    nodes.map((node) => ({
      value: node.value,
      label: node.textContent?.trim(),
      title: node.title,
    })),
  );
  const selectedBefore = await beard.inputValue();
  const candidate = options.find((option) => option.value !== selectedBefore);
  if (!candidate)
    throw new Error(
      `No alternate beard option is available: ${JSON.stringify(options)}`,
    );
  const start = Date.now();
  const faceRegionContrast = async () =>
    page.locator('.gear-preview__stage canvas').evaluate((canvas) => {
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (!gl) return null;
      const width = gl.drawingBufferWidth;
      const height = gl.drawingBufferHeight;
      const pixels = new Uint8Array(width * height * 4);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      const left = Math.round(width * 0.44);
      const right = Math.round(width * 0.61);
      const bottom = Math.round(height * 0.74);
      const top = Math.round(height * 0.9);
      let dark = 0;
      let total = 0;
      for (let y = bottom; y < top; y++)
        for (let x = left; x < right; x++) {
          const offset = (y * width + x) * 4;
          if (pixels[offset + 3] < 16) continue;
          total++;
          if (
            Math.max(pixels[offset], pixels[offset + 1], pixels[offset + 2]) <
            95
          )
            dark++;
        }
      return {
        width,
        height,
        dark,
        total,
        ratio: total ? Number((dark / total).toFixed(3)) : null,
      };
    });
  await page
    .locator('.gear-preview__stage')
    .screenshot({ path: path.join(captures, 'beard-before.png') });
  const faceBefore = await faceRegionContrast();
  await page.evaluate(() => {
    const canvas = document.querySelector('.gear-preview__stage canvas');
    const gl = canvas?.getContext('webgl2') || canvas?.getContext('webgl');
    if (!canvas || !gl) return;
    const samples = [];
    const startedAt = performance.now();
    const sample = () => {
      const width = gl.drawingBufferWidth;
      const height = gl.drawingBufferHeight;
      const left = Math.round(width * 0.44);
      const right = Math.round(width * 0.61);
      const bottom = Math.round(height * 0.74);
      const top = Math.round(height * 0.9);
      const pixels = new Uint8Array((right - left) * (top - bottom) * 4);
      gl.finish();
      gl.readPixels(
        left,
        bottom,
        right - left,
        top - bottom,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        pixels,
      );
      let dark = 0;
      let total = 0;
      for (let index = 0; index < pixels.length; index += 4) {
        if (pixels[index + 3] < 16) continue;
        total++;
        if (Math.max(pixels[index], pixels[index + 1], pixels[index + 2]) < 95)
          dark++;
      }
      samples.push({
        elapsedMs: Math.round(performance.now() - startedAt),
        ratio: total ? Number((dark / total).toFixed(3)) : null,
      });
      if (performance.now() - startedAt < 1800) requestAnimationFrame(sample);
    };
    window.__gearPreviewAppearanceTransitionSamples = samples;
    requestAnimationFrame(sample);
  });
  await beard.selectOption(candidate.value);
  await page.waitForTimeout(1850);
  const liveFaceFrames = await page.evaluate(
    () => window.__gearPreviewAppearanceTransitionSamples ?? [],
  );
  const minimumFaceRatio =
    liveFaceFrames
      .map(({ ratio }) => ratio)
      .filter((ratio) => ratio != null)
      .sort((a, b) => a - b)[0] ?? null;
  if (
    !mode.startsWith('before-') &&
    faceBefore?.ratio != null &&
    minimumFaceRatio != null &&
    minimumFaceRatio < faceBefore.ratio * 0.65
  ) {
    throw new Error(
      `The face region lost visible detail in live-frame sampling: before=${faceBefore.ratio}, min=${minimumFaceRatio}, samples=${JSON.stringify(liveFaceFrames)}`,
    );
  }
  const frameTimes = [0, 50, 125, 250, 500, 1000, 1800];
  const transitionFrames = [];
  let previous = 0;
  for (let index = 0; index < frameTimes.length; index++) {
    const wait = frameTimes[index] - previous;
    if (wait > 0) await page.waitForTimeout(wait);
    const file = `beard-transition-${String(index).padStart(2, '0')}-${frameTimes[index]}ms.png`;
    await page
      .locator('.gear-preview__stage')
      .screenshot({ path: path.join(captures, file) });
    transitionFrames.push({
      elapsedMs: Date.now() - start,
      file,
      faceRegionContrast: await faceRegionContrast(),
    });
    previous = frameTimes[index];
  }
  const faceContrastDrops = transitionFrames.filter(
    ({ faceRegionContrast }) =>
      faceBefore?.ratio != null &&
      faceRegionContrast?.ratio != null &&
      faceRegionContrast.ratio < faceBefore.ratio * 0.65,
  );
  if (!mode.startsWith('before-') && faceContrastDrops.length) {
    throw new Error(
      `The face region lost visible detail during beard switching: before=${faceBefore.ratio}, frames=${JSON.stringify(faceContrastDrops)}`,
    );
  }
  const after = await beard.inputValue();
  const featureTransitions = [];
  for (const label of ['Face', 'Hair', 'Scar']) {
    const selector = page.locator(
      `.gear-preview__looks-panel select[aria-label="${label}"]`,
    );
    if (!(await selector.count())) continue;
    const beforeValue = await selector.inputValue();
    const options = await selector.locator('option').evaluateAll((nodes) =>
      nodes.map((node) => ({
        value: node.value,
        label: node.textContent?.trim(),
      })),
    );
    const next = options.find((option) => option.value !== beforeValue);
    if (!next) continue;
    const startedAt = Date.now();
    await selector.selectOption(next.value);
    await page.waitForFunction(
      ([ariaLabel, value]) => {
        const control = document.querySelector(
          `.gear-preview__looks-panel select[aria-label="${ariaLabel}"]`,
        );
        return control instanceof HTMLSelectElement && control.value === value;
      },
      [label, next.value],
      { timeout: 15000 },
    );
    featureTransitions.push({
      label,
      from: options.find((option) => option.value === beforeValue)?.label,
      to: next.label,
      selectionReadyMs: Date.now() - startedAt,
      faceRegionContrast: await faceRegionContrast(),
    });
    await page.locator('.gear-preview__stage').screenshot({
      path: path.join(captures, `after-${label.toLowerCase()}-transition.png`),
    });
  }
  const snapshot = await page.evaluate(() => ({
    viewport: { width: innerWidth, height: innerHeight },
    stage: (() => {
      const r = document
        .querySelector('.gear-preview__stage')
        .getBoundingClientRect();
      return { width: Math.round(r.width), height: Math.round(r.height) };
    })(),
    modelRequests: performance
      .getEntriesByType('resource')
      .filter(({ name }) => /\.glb(?:\?|$)/i.test(name))
      .map(({ name, startTime, duration, transferSize }) => ({
        name: name.split('/').slice(-3).join('/'),
        startMs: Math.round(startTime),
        durationMs: Math.round(duration),
        transferSize,
      })),
  }));
  const duplicateRequests = Object.entries(
    requests.reduce(
      (counts, request) => ({
        ...counts,
        [request.url]: (counts[request.url] ?? 0) + 1,
      }),
      {},
    ),
  )
    .filter(([, count]) => count > 1)
    .map(([url, count]) => ({ url, count }));
  const resourceTypeCounts = requests.reduce(
    (counts, request) => ({
      ...counts,
      [request.resourceType]: (counts[request.resourceType] ?? 0) + 1,
    }),
    {},
  );
  const slowData = responses
    .filter(({ url }) =>
      /production-api|\.json(?:\?|$)|\.csv(?:\?|$)/i.test(url),
    )
    .map(({ url, status, elapsedMs, startedAfterNavigationMs, bytes }) => ({
      url: url.replace(/https?:\/\/[^/]+\//, ''),
      status,
      startedAfterNavigationMs,
      elapsedMs,
      bytes,
    }))
    .sort(
      (a, b) =>
        (a.startedAfterNavigationMs ?? 0) - (b.startedAfterNavigationMs ?? 0),
    );
  const gearResourceSummary = responses
    .filter(({ url }) =>
      /production-api|assets\.warol\.net|figleaf|gear-preview/i.test(url),
    )
    .map(
      ({
        url,
        status,
        elapsedMs,
        startedAfterNavigationMs,
        bytes,
        resourceType,
      }) => ({
        resource: url.replace(/https?:\/\/[^/]+\//, ''),
        status,
        startedAfterNavigationMs,
        elapsedMs,
        bytes,
        resourceType,
      }),
    )
    .sort((a, b) => (b.elapsedMs ?? 0) - (a.elapsedMs ?? 0))
    .slice(0, 35);
  const result = {
    mode,
    baseUrl,
    route,
    characterId,
    domReadyMs,
    rendererReadyMs,
    selectedBeardBefore: options.find(
      (option) => option.value === selectedBefore,
    ),
    selectedBeardAfter: options.find((option) => option.value === after),
    transitionFrames,
    faceRegionContrastBefore: faceBefore,
    liveFaceFrames,
    minimumLiveFaceRatio: minimumFaceRatio,
    featureTransitions,
    loadingTimeline,
    requestCount: requests.length,
    responseCount: responses.length,
    resourceTypeCounts,
    http404Count: responses.filter(({ status }) => status === 404).length,
    failedResponses: responses
      .filter(({ status }) => status >= 400)
      .map(({ url, status, elapsedMs }) => ({ url, status, elapsedMs })),
    duplicateRequests,
    slowGearResources: gearResourceSummary,
    slowData,
    scriptResponses: responses
      .filter(({ resourceType }) => resourceType === 'script')
      .map(({ url, status, elapsedMs, startedAfterNavigationMs, bytes }) => ({
        url: url.replace(/https?:\/\/[^/]+\//, ''),
        status,
        startedAfterNavigationMs,
        elapsedMs,
        bytes,
      })),
    snapshot,
    pageErrors,
    captures,
  };
  const reportFile = path.join(captures, `${result.mode}.json`);
  fs.writeFileSync(reportFile, JSON.stringify(result, null, 2));
  console.log(
    JSON.stringify(
      {
        mode: result.mode,
        domReadyMs,
        rendererReadyMs,
        requestCount: requests.length,
        responseCount: responses.length,
        requestsByType: resourceTypeCounts,
        http404Count: result.http404Count,
        duplicateRequestUrls: duplicateRequests.length,
        duplicateRequests: duplicateRequests
          .filter(({ count }) => count >= 2)
          .sort((a, b) => b.count - a.count)
          .slice(0, 6)
          .map(({ url, count }) => ({
            url: url.replace(/https?:\/\/[^/]+\//, ''),
            count,
          })),
        slowData: slowData.slice(0, 20),
        scriptResponses: result.scriptResponses,
        transitionFrames,
        featureTransitions,
        liveFaceFrames: liveFaceFrames
          .filter((_, index) => index % 10 === 0)
          .slice(0, 18),
        loadingTimeline: loadingTimeline
          .filter((_, index) => index % 4 === 0)
          .slice(0, 10),
        modelRequests: snapshot.modelRequests,
        pageErrors,
        reportFile,
      },
      null,
      2,
    ),
  );
  await page.close();
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
