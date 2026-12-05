const assert = require('node:assert/strict');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const origin = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4256';

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto(
    `${origin}/character/645193/gear-preview#gearpreview=animate=0`,
  );
  const colorGroup = page
    .locator('.gear-preview__look-group')
    .filter({ has: page.locator('.gear-preview__selected-color-name') })
    .first();
  await colorGroup.waitFor({ state: 'visible', timeout: 60_000 });
  const selectedName = colorGroup.locator('.gear-preview__selected-color-name');
  await selectedName.waitFor({ state: 'visible', timeout: 30_000 });
  const before = (await selectedName.innerText()).trim();
  const swatches = await colorGroup
    .locator('.gear-preview__look-colors button:not([disabled])')
    .all();
  const candidate = [];
  for (const swatch of swatches) {
    if ((await swatch.getAttribute('aria-pressed')) !== 'true')
      candidate.push(swatch);
  }
  assert(
    candidate.length > 0,
    'Hair palette should expose another selectable named swatch.',
  );
  const targetName = await candidate[0].getAttribute('title');
  assert(
    targetName,
    'The source-backed swatch should expose its original color name.',
  );
  await candidate[0].click();
  await page.waitForFunction(
    (name) => {
      return Array.from(
        document.querySelectorAll('.gear-preview__selected-color-name'),
      ).some((node) => node.textContent?.includes(name));
    },
    targetName,
    { timeout: 10_000 },
  );
  const after = (await selectedName.innerText()).trim();
  assert.notEqual(
    after,
    before,
    'The displayed selected color name should update with its swatch.',
  );
  assert(
    after.includes(targetName),
    'The displayed name should match the selected source swatch.',
  );
  assert.deepEqual(pageErrors, []);
  await page.screenshot({
    path: 'C:/Users/Trevor/AppData/Local/Temp/gear-preview-selected-color-name.png',
  });
  console.log(
    `Selected color label changed from "${before}" to "${after}" with no page errors.`,
  );
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
