const path = require('node:path');
const os = require('node:os');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const ornamentUrl = '/gear-preview/ui/warhammer-character-window-ornament.png';

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  const ornamentResponses = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    if (new URL(response.url()).pathname === ornamentUrl)
      ornamentResponses.push(response.status());
  });
  await page.goto(
    `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`,
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 45_000 });
  await page
    .locator('.gear-preview__crest')
    .waitFor({ state: 'attached', timeout: 45_000 });
  await page.waitForFunction(
    () => {
      const body =
        [...document.querySelectorAll('.gear-preview__slot-select')]
          .find((button) =>
            button.getAttribute('aria-label')?.startsWith('Body:'),
          )
          ?.getAttribute('aria-label') ?? '';
      return body.startsWith('Body:') && !body.includes('Empty');
    },
    undefined,
    { timeout: 45_000 },
  );
  await page.waitForTimeout(3500);
  await page.waitForFunction(
    (url) => {
      const crest = document.querySelector('.gear-preview__crest');
      return crest && getComputedStyle(crest).backgroundImage.includes(url);
    },
    ornamentUrl,
    { timeout: 15_000 },
  );

  const viewports = [
    { label: 'desktop', width: 1600, height: 1000 },
    { label: 'tablet', width: 900, height: 900 },
    { label: 'phone', width: 390, height: 844 },
  ];
  const results = [];
  for (const viewport of viewports) {
    await page.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    await page.waitForTimeout(250);
    const layout = await page.evaluate(() => {
      const crest = document.querySelector('.gear-preview__crest');
      const identity = document.querySelector('.gear-preview__identity');
      const header = document.querySelector('.gear-preview__window-header');
      const stage = document.querySelector('.gear-preview__stage');
      const rect = (element) => {
        const value = element.getBoundingClientRect();
        return {
          x: value.x,
          y: value.y,
          width: value.width,
          height: value.height,
          right: value.right,
          bottom: value.bottom,
        };
      };
      return {
        viewportWidth: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        crestDisplay: crest ? getComputedStyle(crest).display : 'missing',
        crestBackground: crest ? getComputedStyle(crest).backgroundImage : '',
        crest: crest ? rect(crest) : null,
        identity: identity ? rect(identity) : null,
        header: header ? rect(header) : null,
        stage: stage ? rect(stage) : null,
      };
    });
    const screenshot = path.join(
      os.tmpdir(),
      `gear-preview-character-ornament-${viewport.label}.png`,
    );
    await page.screenshot({ path: screenshot, fullPage: true });
    const hiddenOnPhone = viewport.width <= 640;
    const visibleAndAligned =
      layout.crestDisplay !== 'none' &&
      layout.crest?.width === 58 &&
      layout.crest?.height === 58 &&
      layout.crestBackground.includes(ornamentUrl) &&
      layout.crest.right <= layout.identity.x + 1;
    results.push({
      ...viewport,
      ...layout,
      screenshot,
      hiddenOnPhone,
      visibleAndAligned,
    });
    if (
      layout.documentWidth > viewport.width ||
      (hiddenOnPhone ? layout.crestDisplay !== 'none' : !visibleAndAligned)
    ) {
      throw new Error(
        `${viewport.label} Character Window ornament layout failed: ${JSON.stringify(results.at(-1))}`,
      );
    }
  }

  const result = {
    route: page.url(),
    ornamentUrl,
    ornamentResponses,
    viewports: results,
    pageErrors: errors,
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    !ornamentResponses.includes(200) ||
    errors.length ||
    results.some((entry) => entry.documentWidth > entry.width)
  ) {
    throw new Error(
      'Original Character Window ornament failed to load or caused a responsive layout regression.',
    );
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
