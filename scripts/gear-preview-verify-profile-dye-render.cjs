const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4256';
const characterId = process.env.GEAR_PREVIEW_CHARACTER_ID ?? '645193';
const baseRoute = `${baseUrl}/character/${characterId}/gear-preview`;
const screenshot = (name) =>
  path.join(os.tmpdir(), `gear-preview-profile-dyes-${name}.png`);

const waitForReadyPreview = async (page) => {
  await page
    .locator(
      '.gear-preview__scene-viewport [data-renderer="wartool"][data-renderer-model]',
    )
    .waitFor({ state: 'visible', timeout: 60_000 });
  await page.locator('.gear-preview__stage canvas').waitFor({
    state: 'visible',
    timeout: 60_000,
  });
  await page.getByRole('tab', { name: 'Dyes', exact: true }).click();
  await page
    .getByText('Loading game dye masks and material data…', { exact: true })
    .waitFor({ state: 'hidden', timeout: 45_000 });
  await page.waitForTimeout(800);
};

const canvasFingerprint = (page) =>
  page.locator('.gear-preview__stage canvas').evaluate((canvas) => {
    const data = canvas.toDataURL();
    let hash = 2166136261;
    for (let index = 0; index < data.length; index += 137)
      hash = Math.imul(hash ^ data.charCodeAt(index), 16777619);
    return `${data.length}:${hash >>> 0}`;
  });

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto(`${baseRoute}#gearpreview=animate=0&rotate=0`, {
    waitUntil: 'domcontentloaded',
    timeout: 45_000,
  });
  await waitForReadyPreview(page);
  await page.getByLabel('Armor slot to dye').selectOption('BODY');
  const equippedLabels = await page
    .locator('.gear-preview__dye-channel span')
    .allInnerTexts();
  assert.match(equippedLabels[0], /^Equipped · /);
  assert.match(equippedLabels[1], /^Equipped · /);
  const equippedCanvas = await canvasFingerprint(page);
  assert.match(equippedCanvas, /^\d+:/);
  await page.locator('.gear-preview__stage canvas').screenshot({
    path: screenshot('equipped'),
  });

  const armory = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  armory.on('pageerror', (error) => pageErrors.push(error.message));
  await armory.goto(`${baseUrl}/character/${characterId}/armory`, {
    waitUntil: 'domcontentloaded',
    timeout: 45_000,
  });
  const armoryRenderer = armory.locator(
    '.character-armory-viewer-model [data-renderer="wartool"]',
  );
  await armoryRenderer.waitFor({ state: 'visible', timeout: 60_000 });
  const armoryCanvas = armoryRenderer.locator('canvas');
  await armoryCanvas.waitFor({ state: 'visible', timeout: 60_000 });
  await armory.waitForTimeout(1200);
  const armoryFingerprint = await armoryCanvas.evaluate((canvas) => {
    const data = canvas.toDataURL();
    let hash = 2166136261;
    for (let index = 0; index < data.length; index += 137)
      hash = Math.imul(hash ^ data.charCodeAt(index), 16777619);
    return `${data.length}:${hash >>> 0}`;
  });
  assert.match(armoryFingerprint, /^\d+:/);
  await armoryCanvas.screenshot({ path: screenshot('armory') });
  assert.deepEqual(pageErrors, []);

  console.log(
    JSON.stringify({
      characterId,
      slot: 'BODY',
      equippedLabels,
      canvasFingerprint: equippedCanvas,
      armoryCanvasFingerprint: armoryFingerprint,
      screenshots: [screenshot('equipped'), screenshot('armory')],
    }),
  );
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
