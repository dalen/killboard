const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  const failed = [];
  const figureRequests = [];
  const decalRequests = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('requestfailed', (request) => {
    if (/figleaf|decal|gear-preview|assets\.warol/i.test(request.url()))
      failed.push({
        url: request.url(),
        failure: request.failure()?.errorText,
      });
  });
  page.on('request', (request) => {
    if (/assets\.warol\.net\/live\/art\/figures\//i.test(request.url()))
      figureRequests.push(request.url());
    if (
      /assets\.warol\.net\/live\/art\/figures\/decals\/orm_base_head_ce_01_metal\//i.test(
        request.url(),
      )
    )
      decalRequests.push(request.url());
  });

  await page.goto(
    'http://127.0.0.1:4176/character/645193/gear-preview#gearpreview=career=BLACK_ORC&gender=1&animate=0',
    {
      waitUntil: 'domcontentloaded',
      timeout: 45_000,
    },
  );
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  await canvas.waitFor({ state: 'visible', timeout: 60_000 });
  await page.locator('#gear-dresser-section').selectOption('view');
  const animate = page.getByLabel('Animate');
  if ((await animate.count()) && (await animate.isChecked()))
    await animate.uncheck();
  await page.locator('#gear-dresser-section').selectOption('appearance');
  const face = page.getByRole('button', { name: 'Face 13', exact: true });
  const faceBase = page.getByRole('button', { name: 'Face 1', exact: true });
  const skinBase = page.getByRole('button', {
    name: 'Skin colour 1',
    exact: true,
  });
  const skinChanged = page.getByRole('button', {
    name: 'Skin colour 11',
    exact: true,
  });
  await face.waitFor({ state: 'visible', timeout: 30_000 });
  await skinChanged.waitFor({ state: 'visible', timeout: 30_000 });

  const pixelHash = () =>
    canvas.evaluate((element) => {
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
    });

  await faceBase.click();
  await skinBase.click();
  await page.waitForTimeout(1_800);
  const faceBaseHash = await pixelHash();
  await face.click();
  await page.waitForTimeout(1_800);
  const faceDecalHash = await pixelHash();
  await skinChanged.click();
  await page.waitForTimeout(1_800);
  const after = await pixelHash();
  await page.screenshot({
    path: 'C:/Users/Trevor/AppData/Local/Temp/gear-preview-black-orc-face-palette.png',
  });

  const faceParts = figureRequests.filter((url) =>
    /or_base_head_ce_01(?:_metal)?\/orm\.glb/i.test(url),
  );
  const result = {
    career: await page.locator('#gear-career').inputValue(),
    faceSelected: await face.getAttribute('aria-pressed'),
    skinSelected: await skinChanged.getAttribute('aria-pressed'),
    faceParts,
    faceBaseHash,
    faceDecalHash,
    after,
    faceDecalChanged: faceBaseHash !== faceDecalHash,
    skinTintChanged: faceDecalHash !== after,
    decalRequests,
    figureRequests: figureRequests.filter((url) =>
      /or_base_head_ce_01(?:_metal)?\/orm\.glb/i.test(url),
    ),
    errors,
    failed,
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    result.career !== 'BLACK_ORC' ||
    result.faceSelected !== 'true' ||
    result.skinSelected !== 'true' ||
    !result.faceDecalChanged ||
    !result.skinTintChanged ||
    !decalRequests.some((url) => /orm_base_head_ce_01_metal\.png/i.test(url)) ||
    result.figureRequests.some((url) =>
      /or_base_head_ce_01_metal/i.test(url),
    ) ||
    errors.length ||
    failed.length
  ) {
    process.exitCode = 2;
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
