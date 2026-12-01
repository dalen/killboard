const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  const failed = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('requestfailed', (request) => {
    if (/figleaf|decal|gear-preview|assets\.warol/i.test(request.url())) {
      failed.push({
        url: request.url(),
        failure: request.failure()?.errorText,
      });
    }
  });

  await page.goto(
    'http://127.0.0.1:4176/character/645193/gear-preview#gearpreview=gender=1&animate=0',
    {
      waitUntil: 'domcontentloaded',
      timeout: 45000,
    },
  );
  await page
    .getByRole('button', { name: 'Hair colour 2' })
    .waitFor({ state: 'attached', timeout: 60000 });
  await page.locator('#gear-dresser-section').selectOption('view');
  await page.getByLabel('Animate').uncheck();
  const rotate = page.getByLabel('Rotate');
  if (await rotate.count()) await rotate.uncheck();
  await page.locator('#gear-dresser-section').selectOption('equipment');
  await page.getByRole('button', { name: 'Clear equipment' }).click();
  await page.waitForTimeout(1200);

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

  const hairBaseline = page.getByRole('button', { name: 'Hair colour 2' });
  await hairBaseline.click();
  await page.waitForTimeout(1800);
  const hairBefore = await pixelHash();
  const hair = page.getByRole('button', { name: 'Hair colour 10' });
  await hair.click();
  const hairSelected = await hair.getAttribute('aria-pressed');
  await page.waitForTimeout(1800);
  const hairAfter = await pixelHash();

  const skinBaseline = page.getByRole('button', { name: 'Skin colour 1' });
  await skinBaseline.click();
  await page.waitForTimeout(500);
  const skinBefore = await pixelHash();
  const skin = page.getByRole('button', { name: 'Skin colour 8' });
  await skin.click();
  const skinSelected = await skin.getAttribute('aria-pressed');
  await page.waitForTimeout(1800);
  const skinAfter = await pixelHash();
  await page.screenshot({
    path: 'C:/Users/Trevor/AppData/Local/Temp/gear-preview-dyes-after.png',
  });

  const result = {
    route: page.url(),
    hairPaletteButtons: await page
      .locator('.gear-preview__look-colors button[aria-label^="Hair colour"]')
      .count(),
    skinPaletteButtons: await page
      .locator('.gear-preview__look-colors button[aria-label^="Skin colour"]')
      .count(),
    canvas: await page.locator('.gear-preview__scene-viewport canvas').count(),
    hairSelected,
    skinSelected,
    hairBefore,
    hairAfter,
    skinBefore,
    skinAfter,
    hairChangedPixels: hairBefore !== hairAfter,
    skinChangedPixels: skinBefore !== skinAfter,
    errors,
    failed,
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    !result.hairChangedPixels ||
    !result.skinChangedPixels ||
    hairSelected !== 'true' ||
    skinSelected !== 'true' ||
    errors.length ||
    failed.length
  ) {
    process.exitCode = 2;
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
