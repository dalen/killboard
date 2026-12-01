const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.join(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const art = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/appearance-palettes.json'),
    'utf8',
  ),
).arts['15'];
const bodyBinding = art.partPalettes.base_body_01;
if (
  art.hairPaletteIndex !== 3 ||
  art.skinPaletteIndex !== bodyBinding.primary ||
  bodyBinding.primary !== bodyBinding.secondary
) {
  throw new Error(
    `Magus female source art 15 no longer provides the expected shared body palette: ${JSON.stringify({ hair: art.hairPaletteIndex, skin: art.skinPaletteIndex, bodyBinding })}`,
  );
}

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const failedRelevantRequests = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('requestfailed', (request) => {
    if (/figleaf|decal|gear-preview|assets\.warol/i.test(request.url()))
      failedRelevantRequests.push(request.url());
  });
  await page.goto(
    `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`,
    { waitUntil: 'domcontentloaded', timeout: 45000 },
  );
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  await canvas.waitFor({ state: 'visible', timeout: 60000 });
  await page.locator('#gear-career').selectOption('MAGUS');
  await page.getByLabel('Female', { exact: true }).check();
  await page.waitForFunction(
    () => {
      const looks = document.querySelector('.gear-preview__looks-panel');
      return (
        document.querySelector('#gear-career')?.value === 'MAGUS' &&
        looks?.getAttribute('data-gender') === '2' &&
        looks.getAttribute('data-art-id') === '15'
      );
    },
    undefined,
    { timeout: 60000 },
  );
  await page.waitForFunction(
    () => {
      const sets = document.querySelector('#gear-armor-set-choice');
      const body =
        [...document.querySelectorAll('.gear-preview__slot-select')]
          .find((button) =>
            button.getAttribute('aria-label')?.startsWith('Body:'),
          )
          ?.getAttribute('aria-label') ?? '';
      return (
        sets instanceof HTMLSelectElement &&
        !sets.disabled &&
        !!sets.value &&
        body.startsWith('Body:') &&
        !body.includes('Empty')
      );
    },
    undefined,
    { timeout: 60000 },
  );
  await page
    .getByRole('button', { name: 'Clear equipment', exact: true })
    .click();
  await page.waitForFunction(
    () => {
      const labels = [
        ...document.querySelectorAll('.gear-preview__slot-select'),
      ].map((button) => button.getAttribute('aria-label') ?? '');
      return labels.some(
        (label) => label.startsWith('Body:') && label.includes('Empty'),
      );
    },
    undefined,
    { timeout: 45000 },
  );
  await page.waitForTimeout(1200);
  const skinGroup = page
    .locator('.gear-preview__look-group')
    .filter({ has: page.locator('strong', { hasText: /^Skin colour$/ }) });
  const swatches = skinGroup.locator('button');
  await swatches.nth(0).waitFor({ state: 'visible', timeout: 30000 });
  await swatches.nth(0).click();
  await page.waitForTimeout(1700);
  const readBodyHash = () =>
    canvas.evaluate((node) => {
      const gl = node.getContext('webgl2') || node.getContext('webgl');
      if (!gl) return 'no-webgl';
      gl.finish();
      const left = Math.floor(node.width * 0.28),
        width = Math.floor(node.width * 0.44);
      const top = Math.floor(node.height * 0.31),
        height = Math.floor(node.height * 0.22);
      const pixels = new Uint8Array(width * height * 4);
      gl.readPixels(
        left,
        node.height - top - height,
        width,
        height,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        pixels,
      );
      let hash = 2166136261;
      for (const pixel of pixels) hash = Math.imul(hash ^ pixel, 16777619);
      return `${width}x${height}:${hash >>> 0}`;
    });
  const before = await readBodyHash();
  const beforePath = path.join(
    os.tmpdir(),
    'gear-preview-shared-ab-skin-before.png',
  );
  await canvas.screenshot({ path: beforePath });
  await swatches.nth(2).click();
  await page.waitForTimeout(1700);
  const after = await readBodyHash();
  const afterPath = path.join(
    os.tmpdir(),
    'gear-preview-shared-ab-skin-after.png',
  );
  await canvas.screenshot({ path: afterPath });
  const selectedAfter = await swatches.nth(2).getAttribute('aria-pressed');
  const result = {
    career: await page.locator('#gear-career').inputValue(),
    gender: await page
      .locator('.gear-preview__looks-panel')
      .getAttribute('data-gender'),
    artId: await page
      .locator('.gear-preview__looks-panel')
      .getAttribute('data-art-id'),
    figurePart: 'base_body_01',
    sharedPaletteIndex: bodyBinding.primary,
    primaryIndex: bodyBinding.primary,
    secondaryIndex: bodyBinding.secondary,
    swatch: art.palettes.find(
      (palette) => palette.index === bodyBinding.primary,
    )?.options[2]?.color,
    before,
    after,
    renderedBodyChanged: before !== after,
    selectedSwatch: selectedAfter,
    screenshots: [beforePath, afterPath],
    pageErrors,
    failedRelevantRequests,
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    result.career !== 'MAGUS' ||
    result.gender !== '2' ||
    result.artId !== '15' ||
    !result.renderedBodyChanged ||
    result.selectedSwatch !== 'true' ||
    pageErrors.length ||
    failedRelevantRequests.length
  ) {
    throw new Error(
      'Shared A/B FigurePart palette did not update the rendered model or the browser reported an error',
    );
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
