const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.join(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const palettes = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/appearance-palettes.json'),
    'utf8',
  ),
).arts['174'];
const appearanceColors = palettes.palettes.find(
  (palette) => palette.index === palettes.hairPaletteIndex,
).options;
const skinColors = palettes.palettes.find(
  (palette) => palette.index === palettes.skinPaletteIndex,
).options;
const highContrastColor = appearanceColors.reduce((selected, option) => {
  const luminance =
    option.diffuse[0] * 0.2126 +
    option.diffuse[1] * 0.7152 +
    option.diffuse[2] * 0.0722;
  return !selected || luminance > selected.luminance
    ? { value: option.value, color: option.color, luminance }
    : selected;
}, undefined);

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
  await page
    .getByRole('button', { name: 'Clear equipment', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Hair 3', exact: true })
    .waitFor({ state: 'visible', timeout: 30_000 });
  await page.getByRole('button', { name: 'Hair 3', exact: true }).click();
  await page.getByRole('button', { name: 'Beard 1', exact: true }).click();
  await page.waitForTimeout(1_500);

  const group = (name) =>
    page.locator('.gear-preview__look-group').filter({
      has: page.locator('strong', { hasText: new RegExp(`^${name}$`) }),
    });
  const hairSwatches = group('Hair colour').locator('button');
  const beardSwatches = group('Beard colour').locator('button');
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
        const bottom = node.height - top - height;
        const pixels = new Uint8Array(width * height * 4);
        context.readPixels(
          left,
          bottom,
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

  await hairSwatches.nth(0).click();
  await page.waitForTimeout(1_500);
  const hairBefore = await readRegionHash(0.1, 0.23);
  await canvas.screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-appearance-hair-before.png'),
  });
  await hairSwatches.nth(highContrastColor.value).click();
  await page.waitForTimeout(2_000);
  const hairAfter = await readRegionHash(0.1, 0.23);
  await canvas.screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-appearance-hair-after.png'),
  });

  await hairSwatches.nth(0).click();
  await beardSwatches.nth(0).click();
  await page.waitForTimeout(1_500);
  const beardBefore = await readRegionHash(0.17, 0.17);
  await canvas.screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-appearance-beard-before.png'),
  });
  await beardSwatches.nth(highContrastColor.value).click();
  await page.waitForTimeout(2_000);
  const beardAfter = await readRegionHash(0.17, 0.17);
  await canvas.screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-appearance-beard-after.png'),
  });

  const skinSwatches = group('Skin colour').locator('button');
  await skinSwatches.nth(0).click();
  await page.waitForTimeout(1_500);
  const skinBefore = await readRegionHash(0.31, 0.22, 0.28, 0.44);
  await canvas.screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-appearance-skin-before.png'),
  });
  await skinSwatches.nth(2).click();
  await page.waitForTimeout(1_500);
  const skinAfter = await readRegionHash(0.31, 0.22, 0.28, 0.44);
  await canvas.screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-appearance-skin-after.png'),
  });

  const result = {
    career: await page.locator('#gear-career').inputValue(),
    hairStyleSelected: await page
      .getByRole('button', { name: 'Hair 3', exact: true })
      .getAttribute('aria-pressed'),
    beardStyleSelected: await page
      .getByRole('button', { name: 'Beard 1', exact: true })
      .getAttribute('aria-pressed'),
    paletteIndex: palettes.hairPaletteIndex,
    highContrastColor,
    hairHeadPixelsChanged: hairBefore !== hairAfter,
    hairBefore,
    hairAfter,
    beardHeadPixelsChanged: beardBefore !== beardAfter,
    beardBefore,
    beardAfter,
    skinPaletteIndex: palettes.skinPaletteIndex,
    skinColor: skinColors[2]?.color,
    skinBodyPixelsChanged: skinBefore !== skinAfter,
    skinBefore,
    skinAfter,
    pageErrors,
    failedRelevantRequests: failedRequests,
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    result.career !== 'KNIGHT_OF_THE_BLAZING_SUN' ||
    result.hairStyleSelected !== 'true' ||
    result.beardStyleSelected !== 'true' ||
    !result.hairHeadPixelsChanged ||
    !result.beardHeadPixelsChanged ||
    !result.skinBodyPixelsChanged ||
    pageErrors.length ||
    failedRequests.length
  ) {
    throw new Error(
      'Manual hair/beard creator colours did not change the frozen head render',
    );
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
