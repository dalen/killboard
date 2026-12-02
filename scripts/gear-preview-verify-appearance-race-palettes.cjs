const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const captureRoot =
  process.env.GEAR_PREVIEW_CAPTURE_DIR ??
  path.join(
    os.tmpdir(),
    `gear-preview-appearance-race-palettes-${new Date().toISOString().replace(/[^\dTZ]/g, '-')}`,
  );
fs.mkdirSync(captureRoot, { recursive: true });

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const cacheControl = await page.context().newCDPSession(page);
  await cacheControl.send('Network.setCacheDisabled', { cacheDisabled: true });
  const pageErrors = [];
  const failedRequests = [];
  const figureResponses = [];
  const tintSetResponses = [];
  const pendingFigureRequests = new Set();
  const isFigureAsset = (url) =>
    /assets\.warol\.net\/live\/art\/figures\//i.test(url);
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('request', (request) => {
    if (isFigureAsset(request.url())) pendingFigureRequests.add(request);
  });
  page.on('requestfinished', (request) =>
    pendingFigureRequests.delete(request),
  );
  page.on('requestfailed', (request) => {
    pendingFigureRequests.delete(request);
    if (/figleaf|decal|gear-preview|assets\.warol/i.test(request.url()))
      failedRequests.push(request.url());
  });
  page.on('response', (response) => {
    if (isFigureAsset(response.url()))
      figureResponses.push({ status: response.status(), url: response.url() });
    if (response.url().endsWith('/gear-preview/figleaf-item-tint-sets.json'))
      tintSetResponses.push(response);
  });
  const waitForFrame = () =>
    page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => resolve())),
    );
  const waitForFigureAssetsToSettle = async () => {
    let quietFrames = 0;
    for (let frame = 0; frame < 600; frame += 1) {
      await waitForFrame();
      quietFrames = pendingFigureRequests.size === 0 ? quietFrames + 1 : 0;
      if (quietFrames >= 3) return;
    }
    throw new Error(
      'Figure model/texture requests did not settle within 10 seconds',
    );
  };
  await page.goto(
    `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`,
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  await canvas.waitFor({ state: 'visible', timeout: 60_000 });
  const careerSelect = page.locator('#gear-career');
  const group = (name) =>
    page.locator('.gear-preview__look-group').filter({
      has: page.locator('strong', { hasText: new RegExp(`^${name}$`) }),
    });
  const enabledIndexes = (swatches) =>
    swatches.evaluateAll((buttons) =>
      buttons
        .map((button, index) =>
          button instanceof HTMLButtonElement && !button.disabled ? index : -1,
        )
        .filter((index) => index >= 0),
    );
  const readRegionHash = (
    topFraction,
    heightFraction,
    leftFraction = 0.36,
    widthFraction = 0.28,
  ) =>
    canvas.evaluate(
      (node, region) => {
        const context = node.getContext('webgl2') || node.getContext('webgl');
        if (!context) return 'no-webgl';
        context.finish();
        const left = Math.floor(node.width * region.left);
        const width = Math.floor(node.width * region.width);
        const top = Math.floor(node.height * region.top);
        const height = Math.floor(node.height * region.height);
        const pixels = new Uint8Array(width * height * 4);
        context.readPixels(
          left,
          node.height - top - height,
          width,
          height,
          context.RGBA,
          context.UNSIGNED_BYTE,
          pixels,
        );
        let hash = 2166136261;
        for (const pixel of pixels) hash = Math.imul(hash ^ pixel, 16777619);
        return `${width}x${height}:${hash >>> 0}`;
      },
      {
        top: topFraction,
        height: heightFraction,
        left: leftFraction,
        width: widthFraction,
      },
    );
  const waitForModelAndTextures = async (body) => {
    const modelPath = `/art/figures/base_body_01/${body}.glb`;
    if (
      !figureResponses.some(
        ({ status, url }) => status === 200 && url.endsWith(modelPath),
      )
    )
      await page.waitForResponse(
        (response) =>
          response.url().endsWith(modelPath) && response.status() === 200,
        { timeout: 60_000 },
      );
    await page.waitForFunction(
      (path) =>
        document
          .querySelector('[data-renderer-model]')
          ?.getAttribute('data-renderer-model')
          ?.endsWith(path),
      modelPath,
      { timeout: 60_000 },
    );
    await waitForFigureAssetsToSettle();
  };
  const waitForSettledRegion = async (
    top,
    height,
    left = 0.36,
    width = 0.28,
    previousHash,
  ) => {
    let lastHash = '';
    let stableFrames = 0;
    for (let frame = 0; frame < 240; frame += 1) {
      await waitForFrame();
      if (pendingFigureRequests.size > 0) {
        stableFrames = 0;
        continue;
      }
      const currentHash = await readRegionHash(top, height, left, width);
      stableFrames = currentHash === lastHash ? stableFrames + 1 : 0;
      if (
        stableFrames >= 3 &&
        (previousHash == null || currentHash !== previousHash)
      )
        return currentHash;
      lastHash = currentHash;
    }
    throw new Error(
      `Rendered appearance did not settle${previousHash == null ? '' : ' after the selected change'}`,
    );
  };
  const switchCareer = async (career) => {
    const bodySlot = page
      .locator('.gear-preview__slot-select')
      .filter({ hasText: 'Body' })
      .first();
    const previousBodyLabel = await bodySlot.getAttribute('aria-label');
    await careerSelect.selectOption(career);
    await page.waitForFunction(
      (expected) =>
        document.querySelector('#gear-career')?.value === expected &&
        document.querySelector(
          '.gear-preview__scene-viewport canvas',
        ) instanceof HTMLCanvasElement,
      career,
      { timeout: 60_000 },
    );
    await page
      .getByRole('button', { name: 'Clear equipment', exact: true })
      .waitFor({ state: 'visible', timeout: 30_000 });
    await page.waitForFunction(
      (previous) => {
        const body = [
          ...document.querySelectorAll('.gear-preview__slot-select'),
        ].find((button) =>
          button.getAttribute('aria-label')?.startsWith('Body:'),
        );
        const label = body?.getAttribute('aria-label') ?? '';
        return label !== previous && /Sovereign/.test(label);
      },
      previousBodyLabel,
      { timeout: 60_000 },
    );
    await page
      .getByRole('button', { name: 'Clear equipment', exact: true })
      .click();
    await page
      .getByRole('status')
      .filter({ hasText: 'Cleared all equipment slots.' })
      .waitFor({ state: 'visible', timeout: 10_000 });
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll('.gear-preview__slot-select')].every(
          (button) => button.getAttribute('aria-label')?.includes(': Empty.'),
        ),
      { timeout: 15_000 },
    );
    const bodyByCareer = {
      WITCH_ELF: 'def',
      IRON_BREAKER: 'dwm',
    };
    await waitForModelAndTextures(bodyByCareer[career]);
    await waitForSettledRegion(0.2, 0.55, 0.3, 0.4);
  };

  await waitForModelAndTextures('emm');
  await waitForSettledRegion(0.2, 0.55, 0.3, 0.4);
  await switchCareer('WITCH_ELF');
  const witchHairChoice = group('Hair').locator('select[aria-label="Hair"]');
  await witchHairChoice.waitFor({ state: 'visible', timeout: 30_000 });
  await witchHairChoice.selectOption('0');
  await waitForFigureAssetsToSettle();
  await waitForSettledRegion(0.08, 0.26);
  const witchHairSwatches = group('Hair colour').locator('button');
  const witchHairEnabled = await enabledIndexes(witchHairSwatches);
  const tintSetResponse = tintSetResponses.find((response) => response.ok())
    ? Promise.resolve(tintSetResponses.find((response) => response.ok()))
    : page.waitForResponse(
        (response) =>
          response.url().endsWith('/gear-preview/figleaf-item-tint-sets.json'),
        { timeout: 60_000 },
      );
  await witchHairSwatches.nth(witchHairEnabled[0]).click();
  const tintSetResult = await tintSetResponse;
  if (!tintSetResult.ok())
    throw new Error(
      `Appearance tint-set snapshot returned HTTP ${tintSetResult.status()}`,
    );
  const witchHairBefore = await waitForSettledRegion(0.08, 0.26);
  const witchHairStateBefore = await page.evaluate(() => location.hash);
  await canvas.screenshot({
    path: path.join(captureRoot, 'gear-preview-witch-elf-hair-before.png'),
  });
  await witchHairSwatches.nth(witchHairEnabled.at(-1)).click();
  await waitForFigureAssetsToSettle();
  const witchHairAfter = await waitForSettledRegion(
    0.08,
    0.26,
    0.36,
    0.28,
    witchHairBefore,
  );
  const witchHairStateAfter = await page.evaluate(() => location.hash);
  await canvas.screenshot({
    path: path.join(captureRoot, 'gear-preview-witch-elf-hair-after.png'),
  });

  const witchEyeSwatches = group('Eye colour').locator('button');
  const witchEyeEnabled = await enabledIndexes(witchEyeSwatches);
  await witchEyeSwatches.nth(witchEyeEnabled[0]).click();
  const witchEyeBefore = await waitForSettledRegion(0.105, 0.07, 0.44, 0.12);
  await canvas.screenshot({
    path: path.join(captureRoot, 'gear-preview-witch-elf-eye-before.png'),
  });
  await witchEyeSwatches.nth(witchEyeEnabled.at(-1)).click();
  await waitForFigureAssetsToSettle();
  const witchEyeAfter = await waitForSettledRegion(
    0.105,
    0.07,
    0.44,
    0.12,
    witchEyeBefore,
  );
  await canvas.screenshot({
    path: path.join(captureRoot, 'gear-preview-witch-elf-eye-after.png'),
  });

  await switchCareer('IRON_BREAKER');
  const dwarfBeardChoice = group('Beard').locator('select[aria-label="Beard"]');
  await dwarfBeardChoice.waitFor({ state: 'visible', timeout: 30_000 });
  await dwarfBeardChoice.selectOption('0');
  await waitForFigureAssetsToSettle();
  await waitForSettledRegion(0.16, 0.18);
  const beardColourGroup =
    (await group('Beard colour').count()) > 0
      ? group('Beard colour')
      : group('Hair colour');
  const dwarfBeardSwatches = beardColourGroup.locator('button');
  const dwarfBeardEnabled = await enabledIndexes(dwarfBeardSwatches);
  await dwarfBeardSwatches.nth(dwarfBeardEnabled[0]).click();
  const dwarfBeardBefore = await waitForSettledRegion(0.16, 0.18);
  await canvas.screenshot({
    path: path.join(captureRoot, 'gear-preview-dwarf-beard-before.png'),
  });
  await dwarfBeardSwatches.nth(dwarfBeardEnabled.at(-1)).click();
  await waitForFigureAssetsToSettle();
  const dwarfBeardAfter = await waitForSettledRegion(
    0.16,
    0.18,
    0.36,
    0.28,
    dwarfBeardBefore,
  );
  await canvas.screenshot({
    path: path.join(captureRoot, 'gear-preview-dwarf-beard-after.png'),
  });

  const dwarfSkinSwatches = group('Skin colour').locator('button');
  const dwarfSkinEnabled = await enabledIndexes(dwarfSkinSwatches);
  await dwarfSkinSwatches.nth(dwarfSkinEnabled[0]).click();
  const dwarfSkinBefore = await waitForSettledRegion(0.31, 0.22, 0.28, 0.44);
  await canvas.screenshot({
    path: path.join(captureRoot, 'gear-preview-dwarf-skin-before.png'),
  });
  await dwarfSkinSwatches.nth(dwarfSkinEnabled.at(-1)).click();
  await waitForFigureAssetsToSettle();
  const dwarfSkinAfter = await waitForSettledRegion(
    0.31,
    0.22,
    0.28,
    0.44,
    dwarfSkinBefore,
  );
  await canvas.screenshot({
    path: path.join(captureRoot, 'gear-preview-dwarf-skin-after.png'),
  });

  const result = {
    witchElf: {
      hairSwatches: witchHairEnabled.length,
      selectedEndpoints: [witchHairEnabled[0], witchHairEnabled.at(-1)],
      headRegionChanged: witchHairBefore !== witchHairAfter,
      before: witchHairBefore,
      after: witchHairAfter,
      stateBefore: witchHairStateBefore,
      stateAfter: witchHairStateAfter,
      eyeSwatches: witchEyeEnabled.length,
      eyeSelectedEndpoints: [witchEyeEnabled[0], witchEyeEnabled.at(-1)],
      eyeRegionChanged: witchEyeBefore !== witchEyeAfter,
      eyeBefore: witchEyeBefore,
      eyeAfter: witchEyeAfter,
    },
    ironbreaker: {
      beardSwatches: dwarfBeardEnabled.length,
      beardColourGroup: await beardColourGroup.locator('strong').textContent(),
      beardSelectedEndpoints: [dwarfBeardEnabled[0], dwarfBeardEnabled.at(-1)],
      beardRegionChanged: dwarfBeardBefore !== dwarfBeardAfter,
      beardBefore: dwarfBeardBefore,
      beardAfter: dwarfBeardAfter,
      skinSwatches: dwarfSkinEnabled.length,
      skinSelectedEndpoints: [dwarfSkinEnabled[0], dwarfSkinEnabled.at(-1)],
      skinRegionChanged: dwarfSkinBefore !== dwarfSkinAfter,
      skinBefore: dwarfSkinBefore,
      skinAfter: dwarfSkinAfter,
    },
    pageErrors,
    failedRelevantRequests: failedRequests,
    settledFigureResponses: figureResponses,
    captureRoot,
  };
  fs.writeFileSync(
    path.join(captureRoot, 'manifest.json'),
    `${JSON.stringify(result, null, 2)}\n`,
  );
  console.log(JSON.stringify(result, null, 2));
  if (
    witchHairEnabled.length < 2 ||
    !result.witchElf.headRegionChanged ||
    witchEyeEnabled.length < 2 ||
    !result.witchElf.eyeRegionChanged ||
    dwarfBeardEnabled.length < 2 ||
    !result.ironbreaker.beardRegionChanged ||
    dwarfSkinEnabled.length < 2 ||
    !result.ironbreaker.skinRegionChanged ||
    pageErrors.length ||
    failedRequests.length
  ) {
    throw new Error(
      'A source-defined race-specific hair/beard/skin palette failed to change the frozen character region',
    );
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
