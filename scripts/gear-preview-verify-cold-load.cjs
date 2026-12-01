const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const route = `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`;
const maxRunMs = 100_000;

withGearPreviewBrowser(async (browser) => {
  const deadline = Date.now() + maxRunMs;
  const remaining = () => Math.max(1_000, deadline - Date.now());
  const start = performance.now();
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.clearBrowserCache');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  const requests = new Map();
  const sizeReads = [];
  const pageErrors = [];
  const failedRequests = [];
  const paginatedOperations = [];
  const snapshotResponses = [];
  let lastNetworkActivityAt = Date.now();

  await page.addInitScript(() => {
    const state = {
      startedAt: performance.now(),
      firstVisibleModelPixels: null,
      catalogueReady: null,
    };
    Object.defineProperty(window, '__gearPreviewColdLoad', {
      value: state,
      configurable: false,
    });
    const sample = () => {
      const canvas = document.querySelector(
        '.gear-preview__scene-viewport canvas',
      );
      // Wait until React Three Fiber has resized its drawing buffer. Calling
      // getContext on the browser's default 300x150 canvas would create the
      // context before the renderer and can change its context attributes.
      if (
        !state.firstVisibleModelPixels &&
        canvas instanceof HTMLCanvasElement &&
        canvas.width > 300 &&
        canvas.height > 150
      ) {
        const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
        if (gl) {
          const width = Math.max(1, Math.floor(canvas.width * 0.42));
          const height = Math.max(1, Math.floor(canvas.height * 0.62));
          const left = Math.floor(canvas.width * 0.29);
          const top = Math.floor(canvas.height * 0.14);
          const pixels = new Uint8Array(width * height * 4);
          gl.readPixels(
            left,
            canvas.height - top - height,
            width,
            height,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            pixels,
          );
          let visiblePixels = 0;
          for (let i = 3; i < pixels.length; i += 4)
            if (pixels[i] > 32) visiblePixels += 1;
          if (visiblePixels > 400) {
            state.firstVisibleModelPixels = {
              elapsedMs: performance.now() - state.startedAt,
              visiblePixelCount: visiblePixels,
              sample: `${width}x${height}`,
              method:
                'first non-transparent pixel sample in the central WebGL drawing-buffer region; may precede complete appearance composition',
            };
          }
        }
      }
      if (!state.catalogueReady) {
        const armour = document.querySelector('#gear-armor-set-choice');
        const weapons = document.querySelector('#gear-weapon-set-choice');
        if (
          armour instanceof HTMLSelectElement &&
          weapons instanceof HTMLSelectElement &&
          !armour.disabled &&
          !weapons.disabled &&
          armour.options.length > 1 &&
          weapons.options.length > 1
        ) {
          state.catalogueReady = {
            elapsedMs: performance.now() - state.startedAt,
            career: document.querySelector('#gear-career')?.value ?? '',
            armourOptions: armour.options.length,
            weaponOptions: weapons.options.length,
          };
        }
      }
      if (!state.firstVisibleModelPixels || !state.catalogueReady)
        window.setTimeout(sample, 100);
    };
    window.setTimeout(sample, 100);
  });

  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('request', (request) => {
    const url = request.url();
    if (!/^https?:/i.test(url)) return;
    lastNetworkActivityAt = Date.now();
    const entry = {
      url,
      method: request.method(),
      resourceType: request.resourceType(),
      status: null,
      sizes: null,
      failed: false,
    };
    requests.set(request, entry);
    if (url.includes('/graphql')) {
      try {
        const body = request.postDataJSON();
        for (const operation of Array.isArray(body) ? body : [body]) {
          if (
            operation?.operationName === 'GearPreviewCareerWeaponCatalog' ||
            (typeof operation?.query === 'string' &&
              /pageInfo\s*\{\s*hasNextPage/i.test(operation.query))
          ) {
            paginatedOperations.push({
              operationName: operation.operationName ?? 'unknown',
              afterCursorPresent: Boolean(operation.variables?.after),
            });
          }
        }
      } catch {
        /* Non-JSON GraphQL request. */
      }
    }
  });
  page.on('response', (response) => {
    lastNetworkActivityAt = Date.now();
    const entry = requests.get(response.request());
    if (entry) entry.status = response.status();
    const match = response
      .url()
      .match(/\/gear-preview\/catalogues\/v1\/([A-Z_]+)\.json(?:\?|$)/i);
    if (match)
      snapshotResponses.push({
        career: match[1].toUpperCase(),
        status: response.status(),
        contentType: response.headers()['content-type'] ?? '',
      });
  });
  page.on('requestfinished', (request) => {
    lastNetworkActivityAt = Date.now();
    const entry = requests.get(request);
    if (!entry) return;
    sizeReads.push(
      request
        .sizes()
        .then((sizes) => {
          entry.sizes = sizes;
        })
        .catch(() => {}),
    );
  });
  page.on('requestfailed', (request) => {
    lastNetworkActivityAt = Date.now();
    const entry = requests.get(request);
    if (entry) entry.failed = true;
    failedRequests.push({
      url: request.url(),
      failure: request.failure()?.errorText ?? 'unknown',
    });
  });

  await page.goto(route, {
    waitUntil: 'domcontentloaded',
    timeout: Math.min(45_000, remaining()),
  });
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  await canvas.waitFor({
    state: 'visible',
    timeout: Math.min(45_000, remaining()),
  });

  await page.waitForFunction(
    () => {
      const state = window.__gearPreviewColdLoad;
      return state?.firstVisibleModelPixels && state?.catalogueReady;
    },
    undefined,
    { timeout: Math.min(75_000, remaining()), polling: 100 },
  );
  const readiness = await page.evaluate(() => window.__gearPreviewColdLoad);
  const firstVisibleModelPixels = readiness.firstVisibleModelPixels;
  const catalogueReadyAtMs = Number(
    readiness.catalogueReady.elapsedMs.toFixed(1),
  );
  const catalogueState = {
    career: readiness.catalogueReady.career,
    armourOptions: readiness.catalogueReady.armourOptions,
    weaponOptions: readiness.catalogueReady.weaponOptions,
  };
  // Wait for the rendered scene's immediate assets and requests to settle, without
  // treating analytics or unrelated long-lived traffic as a global network-idle gate.
  const quietDeadline = Math.min(deadline, Date.now() + 8_000);
  while (
    Date.now() < quietDeadline &&
    Date.now() - lastNetworkActivityAt < 1_000
  )
    await page.waitForTimeout(100);
  await page.waitForTimeout(600);
  const settledCanvas = page.locator('.gear-preview__scene-viewport canvas');
  const settledHashes = [];
  for (let sample = 0; sample < 3; sample += 1) {
    settledHashes.push(
      await settledCanvas.evaluate((element) => {
        const gl = element.getContext('webgl2') || element.getContext('webgl');
        if (!gl) return 'no-webgl';
        gl.finish();
        const pixels = new Uint8Array(element.width * element.height * 4);
        gl.readPixels(
          0,
          0,
          element.width,
          element.height,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          pixels,
        );
        let hash = 2166136261;
        for (const pixel of pixels) hash = Math.imul(hash ^ pixel, 16777619);
        return `${element.width}x${element.height}:${hash >>> 0}`;
      }),
    );
    if (sample < 2) await page.waitForTimeout(250);
  }
  const sceneStableAfterNetworkQuiet =
    settledHashes[0] === settledHashes[1] &&
    settledHashes[1] === settledHashes[2];
  const screenshot = path.join(os.tmpdir(), 'gear-preview-cold-load.png');
  await settledCanvas.screenshot({ path: screenshot });
  await Promise.all(sizeReads);
  const entries = [...requests.values()];
  const sizes = entries.reduce(
    (total, entry) => {
      if (!entry.sizes) return total;
      total.requestBytes +=
        entry.sizes.requestHeadersSize + entry.sizes.requestBodySize;
      total.responseBytes +=
        entry.sizes.responseHeadersSize + entry.sizes.responseBodySize;
      total.sizedRequests += 1;
      return total;
    },
    { requestBytes: 0, responseBytes: 0, sizedRequests: 0 },
  );
  const byResourceType = Object.fromEntries(
    [...new Set(entries.map((entry) => entry.resourceType))].map((type) => [
      type,
      entries.filter((entry) => entry.resourceType === type).length,
    ]),
  );
  const largestResponses = entries
    .filter((entry) => entry.sizes)
    .map((entry) => ({
      url: entry.url,
      resourceType: entry.resourceType,
      responseBytes: entry.sizes.responseBodySize,
    }))
    .sort((left, right) => right.responseBytes - left.responseBytes)
    .slice(0, 10);
  const result = {
    route,
    cacheDisabled: true,
    cacheCleared: true,
    navigationDomContentLoadedMs: Number(
      (
        await page.evaluate(() => {
          const navigation = performance.getEntriesByType('navigation')[0];
          return navigation
            ? navigation.domContentLoadedEventEnd - navigation.startTime
            : NaN;
        })
      ).toFixed(1),
    ),
    firstVisibleModelPixels,
    sceneStableAfterNetworkQuiet,
    settledCanvasHashes: settledHashes,
    catalogueReadyAtMs,
    catalogueState,
    requestCount: entries.length,
    uniqueResourceCount: new Set(entries.map((entry) => entry.url)).size,
    resourceCountsByType: byResourceType,
    largestResponses,
    bytes: {
      measuredRequests: sizes.sizedRequests,
      requestHeadersAndBodies: sizes.requestBytes,
      responseHeadersAndBodies: sizes.responseBytes,
      totalHttpMessageBytes: sizes.requestBytes + sizes.responseBytes,
      limitation:
        'HTTP request/response headers and encoded bodies only; excludes TLS, TCP, QUIC and browser transport framing.',
    },
    previewResourceCount: entries.filter((entry) =>
      /\/gear-preview\//i.test(entry.url),
    ).length,
    modelOrFigureAssetCount: entries.filter((entry) =>
      /\/(?:npcs|art\/figures|art\/equipment)\//i.test(entry.url),
    ).length,
    snapshotResponses,
    paginatedCatalogueGraphQLOperations: paginatedOperations,
    failedRequests,
    pageErrors,
    screenshot,
    elapsedMs: Number((performance.now() - start).toFixed(1)),
  };
  console.log(JSON.stringify(result, null, 2));

  if (
    !firstVisibleModelPixels ||
    !Number.isFinite(firstVisibleModelPixels.elapsedMs) ||
    !sceneStableAfterNetworkQuiet ||
    !catalogueState.career ||
    catalogueState.armourOptions <= 1 ||
    catalogueState.weaponOptions <= 1 ||
    snapshotResponses.length === 0 ||
    snapshotResponses.some(
      (response) =>
        response.status !== 200 ||
        !response.contentType.includes('application/json'),
    ) ||
    paginatedOperations.length !== 0 ||
    pageErrors.length > 0 ||
    Date.now() > deadline
  ) {
    throw new Error(
      'Cold-load measurement failed: character frame, source-backed selectors, snapshot responses, or zero-pagination acceptance was not met',
    );
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
