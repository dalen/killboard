const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const failedRequests = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('requestfailed', (request) => {
    if (/figleaf|decal|gear-preview|assets\.warol/i.test(request.url()))
      failedRequests.push(request.url());
  });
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
    await page.waitForTimeout(1_500);
  };

  await switchCareer('WITCH_ELF');
  await page
    .getByRole('button', { name: 'Hair 1', exact: true })
    .waitFor({ state: 'visible', timeout: 30_000 });
  await page.getByRole('button', { name: 'Hair 1', exact: true }).click();
  const witchHairSwatches = group('Hair colour').locator('button');
  const witchHairEnabled = await enabledIndexes(witchHairSwatches);
  const tintSetResponse = page.waitForResponse(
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
  await page.waitForTimeout(2_000);
  const witchHairBefore = await readRegionHash(0.08, 0.26);
  const witchHairStateBefore = await page.evaluate(() => location.hash);
  await canvas.screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-witch-elf-hair-before.png'),
  });
  await witchHairSwatches.nth(witchHairEnabled.at(-1)).click();
  let witchHairAfter = witchHairBefore;
  for (
    let attempt = 0;
    attempt < 20 && witchHairAfter === witchHairBefore;
    attempt++
  ) {
    await page.waitForTimeout(500);
    witchHairAfter = await readRegionHash(0.08, 0.26);
  }
  const witchHairStateAfter = await page.evaluate(() => location.hash);
  await canvas.screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-witch-elf-hair-after.png'),
  });

  const witchEyeSwatches = group('Eye colour').locator('button');
  const witchEyeEnabled = await enabledIndexes(witchEyeSwatches);
  await witchEyeSwatches.nth(witchEyeEnabled[0]).click();
  await page.waitForTimeout(1_000);
  const witchEyeBefore = await readRegionHash(0.105, 0.07, 0.44, 0.12);
  await canvas.screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-witch-elf-eye-before.png'),
  });
  await witchEyeSwatches.nth(witchEyeEnabled.at(-1)).click();
  let witchEyeAfter = witchEyeBefore;
  for (
    let attempt = 0;
    attempt < 20 && witchEyeAfter === witchEyeBefore;
    attempt++
  ) {
    await page.waitForTimeout(500);
    witchEyeAfter = await readRegionHash(0.105, 0.07, 0.44, 0.12);
  }
  await canvas.screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-witch-elf-eye-after.png'),
  });

  await switchCareer('IRON_BREAKER');
  await page
    .getByRole('button', { name: 'Beard 1', exact: true })
    .waitFor({ state: 'visible', timeout: 30_000 });
  await page.getByRole('button', { name: 'Beard 1', exact: true }).click();
  const dwarfBeardSwatches = group('Beard colour').locator('button');
  const dwarfBeardEnabled = await enabledIndexes(dwarfBeardSwatches);
  await dwarfBeardSwatches.nth(dwarfBeardEnabled[0]).click();
  await page.waitForTimeout(1_200);
  const dwarfBeardBefore = await readRegionHash(0.16, 0.18);
  await canvas.screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-dwarf-beard-before.png'),
  });
  await dwarfBeardSwatches.nth(dwarfBeardEnabled.at(-1)).click();
  await page.waitForTimeout(1_500);
  const dwarfBeardAfter = await readRegionHash(0.16, 0.18);
  await canvas.screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-dwarf-beard-after.png'),
  });

  const dwarfSkinSwatches = group('Skin colour').locator('button');
  const dwarfSkinEnabled = await enabledIndexes(dwarfSkinSwatches);
  await dwarfSkinSwatches.nth(dwarfSkinEnabled[0]).click();
  await page.waitForTimeout(1_200);
  const dwarfSkinBefore = await readRegionHash(0.31, 0.22, 0.28, 0.44);
  await canvas.screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-dwarf-skin-before.png'),
  });
  await dwarfSkinSwatches.nth(dwarfSkinEnabled.at(-1)).click();
  await page.waitForTimeout(1_500);
  const dwarfSkinAfter = await readRegionHash(0.31, 0.22, 0.28, 0.44);
  await canvas.screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-dwarf-skin-after.png'),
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
  };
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
