const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  const origin = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4227';
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(
    origin + '/character/645193/gear-preview#gearpreview=animate=0',
  );
  const galleryToggle = page.getByRole('button', { name: 'Cloak gallery' });
  await galleryToggle.waitFor({ state: 'visible' });
  await galleryToggle.click();
  const gallery = page.getByRole('region', { name: 'Cloak gallery' });
  await gallery.waitFor({ state: 'visible' });
  const search = gallery.getByLabel('Search cloaks');
  await search.fill('cloak');
  const cards = gallery.locator('article');
  await cards.first().waitFor({ state: 'visible' });
  const before = await cards.count();
  assert(before > 0, 'Search should return compatible cloak cards.');
  await gallery.screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-cloak-gallery.png'),
  });
  await gallery.getByRole('button', { name: 'Try on' }).first().click();
  await page.waitForFunction(() =>
    new URLSearchParams(location.hash.slice(13)).has('item_BACK'),
  );
  assert.deepEqual(errors, []);
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = await gallery.evaluate(
    (element) => element.scrollWidth > element.clientWidth,
  );
  assert.equal(overflow, false, 'Cloak gallery must fit a phone-width panel.');
  console.log(
    `Cloak gallery returned ${before} compatible items, applied a cloak, and fit 390px without page errors.`,
  );
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
