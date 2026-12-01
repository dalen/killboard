const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  const failures = [];
  const partRequests = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('requestfailed', (request) => {
    if (/figleaf|decal|gear-preview|assets\.warol/i.test(request.url()))
      failures.push(request.url());
  });
  page.on('request', (request) => {
    if (/he_base_(?:hacc|jewelry|earring)/i.test(request.url()))
      partRequests.push(request.url());
  });
  const pixelHash = async () =>
    page.locator('.gear-preview__scene-viewport canvas').evaluate((canvas) => {
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (!gl) return 'no-webgl';
      gl.finish();
      const pixels = new Uint8Array(canvas.width * canvas.height * 4);
      gl.readPixels(
        0,
        0,
        canvas.width,
        canvas.height,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        pixels,
      );
      let hash = 2166136261;
      for (const pixel of pixels) hash = Math.imul(hash ^ pixel, 16777619);
      return `${canvas.width}x${canvas.height}:${hash >>> 0}`;
    });

  await page.goto(
    'http://127.0.0.1:4176/character/645193/gear-preview#gearpreview=animate=0',
    { waitUntil: 'domcontentloaded', timeout: 45000 },
  );
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 60000 });
  const testedCareer = await page.locator('#gear-career').inputValue();
  await page
    .getByRole('button', { name: 'Clear equipment', exact: true })
    .waitFor({ state: 'visible', timeout: 30_000 });
  await page
    .getByRole('button', { name: 'Clear equipment', exact: true })
    .click();
  await page.waitForTimeout(2200);
  await page
    .getByRole('button', { name: 'Hair 3', exact: true })
    .waitFor({ state: 'visible', timeout: 30000 });
  const hairGroup = page
    .locator('.gear-preview__look-group')
    .filter({ has: page.locator('strong', { hasText: /^Hair$/ }) });
  const hairNoneButton = hairGroup.getByRole('button', {
    name: 'None',
    exact: true,
  });
  const hairThreeButton = page.getByRole('button', {
    name: 'Hair 3',
    exact: true,
  });
  await hairNoneButton.click();
  await page.waitForTimeout(1600);
  const hairNoneHash = await pixelHash();
  const hairNoneSelected = await hairNoneButton.getAttribute('aria-pressed');
  await page.screenshot({
    path: 'C:/Users/Trevor/AppData/Local/Temp/gear-preview-kotbs-hair-none.png',
  });
  await hairThreeButton.click();
  await page.waitForTimeout(1600);
  const hairThreeHash = await pixelHash();
  const hairThreeSelected = await hairThreeButton.getAttribute('aria-pressed');
  await page.screenshot({
    path: 'C:/Users/Trevor/AppData/Local/Temp/gear-preview-kotbs-hair-three.png',
  });

  const scarGroup = page
    .locator('.gear-preview__look-group')
    .filter({ has: page.locator('strong', { hasText: /^Scar$/ }) });
  const scarButton = scarGroup.getByRole('button', {
    name: 'Eye Patch 3',
    exact: true,
  });
  const scarNoneButton = scarGroup.getByRole('button', {
    name: 'None',
    exact: true,
  });
  await scarButton.waitFor({ state: 'visible' });
  await scarNoneButton.click();
  await page.waitForTimeout(900);
  const scarNoneHash = await pixelHash();
  await page.screenshot({
    path: 'C:/Users/Trevor/AppData/Local/Temp/gear-preview-kotbs-scar-none.png',
  });
  await scarButton.click();
  await page.waitForTimeout(1800);
  const afterScar = await pixelHash();
  const scarSelected = await scarButton.getAttribute('aria-pressed');
  const scarOptionState = await page.evaluate(() => {
    const hash = new URLSearchParams(
      location.hash.slice(location.hash.indexOf('=') + 1),
    );
    const button = [
      ...document.querySelectorAll('.gear-preview__look-group button'),
    ].find((candidate) => candidate.textContent.trim() === 'Eye Patch 3');
    return {
      traitHash: hash.get('trait_1'),
      label: button?.textContent.trim(),
    };
  });
  await page.screenshot({
    path: 'C:/Users/Trevor/AppData/Local/Temp/gear-preview-kotbs-eye-patch-3.png',
  });

  const hairColorGroup = page
    .locator('.gear-preview__look-group')
    .filter({ has: page.locator('strong', { hasText: /^Hair colour$/ }) });
  const hairSwatches = hairColorGroup.locator('button');
  await hairSwatches.nth(0).click();
  await page.waitForTimeout(300);
  const beforeHairColor = await pixelHash();
  const hairColorIndex = Math.min(9, (await hairSwatches.count()) - 1);
  await hairSwatches.nth(hairColorIndex).click();
  await page.waitForTimeout(2000);
  const afterHairColor = await pixelHash();
  const hairColorSelected = await hairSwatches
    .nth(hairColorIndex)
    .getAttribute('aria-pressed');
  const hairColorHash = await page.evaluate(() => location.hash);
  await page.screenshot({
    path: 'C:/Users/Trevor/AppData/Local/Temp/gear-preview-kotbs-hair-color.png',
  });

  const beardColorGroup = page
    .locator('.gear-preview__look-group')
    .filter({ has: page.locator('strong', { hasText: /^Beard colour$/ }) });
  let beardColorChanged = false;
  let beardColorSelected = null;
  if (await beardColorGroup.count()) {
    const beardSwatches = beardColorGroup.locator('button');
    await beardSwatches.nth(0).click();
    await page.waitForTimeout(300);
    const before = await pixelHash();
    const beardColorIndex = Math.min(7, (await beardSwatches.count()) - 1);
    await beardSwatches.nth(beardColorIndex).click();
    await page.waitForTimeout(1800);
    beardColorChanged = before !== (await pixelHash());
    beardColorSelected = await beardSwatches
      .nth(beardColorIndex)
      .getAttribute('aria-pressed');
  }

  await page.locator('#gear-career').selectOption({ label: 'Archmage' });
  const circletGroup = page
    .locator('.gear-preview__look-group')
    .filter({ has: page.locator('strong', { hasText: /^Circlet$/ }) });
  await circletGroup.waitFor({ state: 'visible', timeout: 60000 });
  const circletChoices = circletGroup.getByRole('button');
  const beforeCirclet = await pixelHash();
  const circletIndex = await circletChoices.evaluateAll((buttons) => {
    const candidate = buttons.findIndex(
      (button) => button.getAttribute('aria-pressed') !== 'true',
    );
    return candidate < 0 ? Math.min(1, buttons.length - 1) : candidate;
  });
  await circletChoices.nth(circletIndex).click();
  await page.waitForTimeout(1800);
  const afterCirclet = await pixelHash();
  const jewelleryGroup = page
    .locator('.gear-preview__look-group')
    .filter({ has: page.locator('strong', { hasText: /^Jewellery$/ }) });
  await jewelleryGroup.waitFor({ state: 'visible', timeout: 30000 });
  const beforeJewellery = await pixelHash();
  const jewelleryChoices = jewelleryGroup.getByRole('button');
  const jewelleryIndex = await jewelleryChoices.evaluateAll((buttons) => {
    const candidate = buttons.findIndex(
      (button) => button.getAttribute('aria-pressed') !== 'true',
    );
    return candidate < 0 ? Math.min(1, buttons.length - 1) : candidate;
  });
  await jewelleryChoices.nth(jewelleryIndex).click();
  await page.waitForTimeout(1800);
  const afterJewellery = await pixelHash();
  await page.screenshot({
    path: 'C:/Users/Trevor/AppData/Local/Temp/gear-preview-trait-compositor.png',
  });

  const result = {
    testedCareer,
    hairNoneChangesRender: hairNoneHash !== hairThreeHash,
    hairNoneSelected,
    hairThreeSelected,
    hairNoneHash,
    hairThreeHash,
    scarChangesRender: scarNoneHash !== afterScar,
    scarNoneHash,
    scarSelected,
    scarOptionState,
    hairColorChangesRender: beforeHairColor !== afterHairColor,
    hairColorSelected,
    hairColorHash,
    beardColorChangesRender: beardColorChanged,
    beardColorSelected,
    circletChangesRender: beforeCirclet !== afterCirclet,
    jewelleryChangesRender: beforeJewellery !== afterJewellery,
    highElfTraitAssetsRequested: partRequests.length > 0,
    requestedTraitAssets: [...new Set(partRequests)],
    pageErrors: errors,
    failedRelevantRequests: failures,
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    Object.entries(result).some(
      ([key, value]) => key.endsWith('Render') && value !== true,
    ) ||
    !result.highElfTraitAssetsRequested ||
    errors.length ||
    failures.length
  )
    process.exitCode = 2;
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
