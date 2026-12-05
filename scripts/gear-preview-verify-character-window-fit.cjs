const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4256';
const characterId = process.env.GEAR_PREVIEW_CHARACTER_ID ?? '645193';
const viewports = [
  { width: 1600, height: 1000 },
  { width: 1600, height: 900 },
  { width: 1600, height: 768 },
];

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: viewports[0],
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto(
    `${baseUrl}/character/${characterId}/gear-preview#gearpreview=animate=0&rotate=0`,
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 60_000 });
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('.gear-preview__slot-select')].some(
        (button) =>
          (button.getAttribute('aria-label') ?? '').startsWith('Body:') &&
          !(button.getAttribute('aria-label') ?? '').includes('Empty'),
      ),
    undefined,
    { timeout: 60_000 },
  );
  await page.waitForTimeout(2500);

  const results = [];
  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    await page.waitForTimeout(600);
    const layout = await page.evaluate(() => {
      const rect = (selector) => {
        const element = document.querySelector(selector);
        if (!element) return null;
        const box = element.getBoundingClientRect();
        return {
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
          right: box.right,
          bottom: box.bottom,
        };
      };
      const canvas = document.querySelector(
        '.gear-preview__scene-viewport canvas',
      );
      const data = canvas?.toDataURL() ?? '';
      let hash = 2166136261;
      for (let index = 0; index < data.length; index += 137)
        hash = Math.imul(hash ^ data.charCodeAt(index), 16777619);
      return {
        viewport: { width: innerWidth, height: innerHeight },
        document: {
          width: document.documentElement.scrollWidth,
          height: document.documentElement.scrollHeight,
        },
        window: rect('.gear-preview__window'),
        stage: rect('.gear-preview__stage'),
        paperdollTabs: rect('.gear-preview__paperdoll-tabs'),
        equipmentSlots: rect('.gear-preview__slots--left'),
        canvasFingerprint: `${data.length}:${hash >>> 0}`,
      };
    });
    const screenshot = path.join(
      os.tmpdir(),
      `gear-preview-character-window-fit-${viewport.height}.png`,
    );
    await page.screenshot({ path: screenshot, fullPage: true });
    assert(layout.window, 'Character Window should be present.');
    assert(layout.stage, 'Character stage should be present.');
    assert(
      layout.paperdollTabs,
      'Equipment/Appearance tabs should be present.',
    );
    assert(
      layout.window.bottom <= viewport.height + 1,
      `Character Window is clipped below the ${viewport.height}px viewport: ${JSON.stringify(layout)}`,
    );
    assert(
      layout.paperdollTabs.bottom <= viewport.height + 1,
      `Equipment/Appearance controls are clipped at ${viewport.height}px: ${JSON.stringify(layout)}`,
    );
    assert.match(layout.canvasFingerprint, /^\d+:/);
    results.push({ ...layout, screenshot });
  }

  assert.deepEqual(pageErrors, []);
  console.log(JSON.stringify({ results, pageErrors }));
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
