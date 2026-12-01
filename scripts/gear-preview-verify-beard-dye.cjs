const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  const failed = [];
  const beardRequests = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('requestfailed', (request) => {
    if (/figleaf|decal|gear-preview|assets\.warol/i.test(request.url()))
      failed.push({
        url: request.url(),
        failure: request.failure()?.errorText,
      });
  });
  page.on('request', (request) => {
    if (/beard/i.test(request.url())) beardRequests.push(request.url());
  });
  await page.goto(
    'http://127.0.0.1:4176/character/645193/gear-preview#gearpreview=career=IRON_BREAKER&gender=1&animate=0',
    { waitUntil: 'domcontentloaded', timeout: 45000 },
  );
  const careerSelect = page.locator('#gear-career');
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 60000 });
  await page
    .getByRole('button', { name: 'Clear equipment', exact: true })
    .waitFor({ state: 'visible', timeout: 30000 });
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('.gear-preview__look-group strong')].some(
        (heading) => heading.textContent?.trim() === 'Beard colour',
      ),
    null,
    { timeout: 30_000 },
  );
  const testedCareer = await careerSelect.inputValue();
  const beardStyle = page.getByRole('button', { name: 'Beard 1', exact: true });
  await beardStyle.waitFor({ state: 'visible', timeout: 30000 });
  await beardStyle.click();
  await page.waitForTimeout(1800);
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
  const hairColorGroup = page
    .locator('.gear-preview__look-group')
    .filter({ has: page.locator('strong', { hasText: /^Hair colour$/ }) });
  const hairColorSwatches = hairColorGroup.locator('button');
  await hairColorSwatches
    .nth(Math.min(1, (await hairColorSwatches.count()) - 1))
    .click();
  await page.waitForTimeout(1500);
  const before = await pixelHash();
  const beardColorGroup = page
    .locator('.gear-preview__look-group')
    .filter({ has: page.locator('strong', { hasText: /^Beard colour$/ }) });
  const beardSwatches = beardColorGroup.locator('button');
  const beardSwatch = beardSwatches.nth(
    Math.min(12, (await beardSwatches.count()) - 1),
  );
  await beardSwatch.click();
  await page.waitForTimeout(2500);
  const after = await pixelHash();
  await page.screenshot({
    path: 'C:/Users/Trevor/AppData/Local/Temp/gear-preview-beard-dye.png',
  });
  const result = {
    career: await page.locator('#gear-career').inputValue(),
    bodyModel: await page
      .locator('.gear-preview__scene-viewport canvas')
      .count(),
    selectedBeard: await beardStyle.getAttribute('aria-pressed'),
    beardPartRequested: beardRequests.length > 0,
    beardColorSelected: await beardSwatch.getAttribute('aria-pressed'),
    beardColorShared: new URLSearchParams(
      page.url().split('#gearpreview=')[1] ?? '',
    ).get('beardColor'),
    beardAssets: beardRequests,
    before,
    after,
    beardTintChanged: before !== after,
    errors,
    failed,
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    result.career !== 'IRON_BREAKER' ||
    result.bodyModel !== 1 ||
    result.selectedBeard !== 'true' ||
    result.beardColorSelected !== 'true' ||
    result.beardColorShared !== '12' ||
    !result.beardTintChanged ||
    errors.length ||
    failed.length
  )
    process.exitCode = 2;
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
