const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage();
  const origin = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4227';
  await page.goto(
    origin + '/character/645193/gear-preview#gearpreview=animate=0',
  );
  await page.locator('#gear-dresser-weapons-tab').click();
  const preset = page.locator('#gear-weapon-set-choice');
  await preset.locator('option').nth(1).waitFor({ state: 'attached' });
  const armor = page.locator(
    '.gear-preview__slots--left .gear-preview__slot-select',
  );
  const readArmor = () =>
    armor.evaluateAll((slots) =>
      slots.map((slot) => slot.getAttribute('aria-label')),
    );
  const before = await readArmor();
  assert(before.some((label) => label.includes('Visual appearance:')));
  const canvas = page.locator('canvas').first();
  await canvas.waitFor({ state: 'visible' });
  await page.waitForTimeout(2500);
  const beforePixels = await canvas.evaluate((element) => {
    const context = element.getContext('webgl2');
    if (!context) return 0;
    const pixels = new Uint8Array(4);
    context.readPixels(
      Math.floor(element.width / 2),
      Math.floor(element.height / 2),
      1,
      1,
      context.RGBA,
      context.UNSIGNED_BYTE,
      pixels,
    );
    return pixels.reduce((total, value) => total + value, 0);
  });
  assert(
    beforePixels > 0,
    'The character canvas must be rendering before selection.',
  );
  const beforeCapture = path.join(
    os.tmpdir(),
    'weapon-preset-armor-before.png',
  );
  await page.screenshot({ path: beforeCapture, fullPage: true });
  await preset.selectOption({ index: 1 });
  await page.waitForFunction(() =>
    new URLSearchParams(location.hash.slice(13)).has('item_MAIN_HAND'),
  );
  assert.deepEqual(await readArmor(), before);
  const afterPixels = await canvas.evaluate((element) => {
    const context = element.getContext('webgl2');
    if (!context) return 0;
    const pixels = new Uint8Array(4);
    context.readPixels(
      Math.floor(element.width / 2),
      Math.floor(element.height / 2),
      1,
      1,
      context.RGBA,
      context.UNSIGNED_BYTE,
      pixels,
    );
    return pixels.reduce((total, value) => total + value, 0);
  });
  assert(afterPixels > 0, 'The character canvas must render after selection.');
  const afterCapture = path.join(os.tmpdir(), 'weapon-preset-armor-after.png');
  await page.screenshot({ path: afterCapture, fullPage: true });
  console.log(
    `Weapon preset preserved armor. Canvas pixels ${beforePixels} -> ${afterPixels}. Captures ${beforeCapture}, ${afterCapture}.`,
  );
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
