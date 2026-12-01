const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4183';
const item = {
  id: '437918',
  name: 'Faulds of Ruin',
  modelId: 6011,
  slot: 'BELT',
};

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const failedResponses = [];
  const modelResponses = [];
  let figureIndex;
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('response', async (response) => {
    const url = response.url();
    if (response.status() >= 400)
      failedResponses.push({ url, status: response.status() });
    if (
      /assets\.warol\.net\/live\/art\/figures\/.*\.glb(?:[?#].*)?$/i.test(url)
    ) {
      modelResponses.push({ url, status: response.status() });
    }
    if (
      /assets\.warol\.net\/live\/art\/figures\/index\.json(?:[?#].*)?$/i.test(
        url,
      )
    ) {
      try {
        figureIndex = await response.json();
      } catch {
        /* Keep the status/network evidence below. */
      }
    }
  });

  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  await page.goto(
    `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`,
    {
      waitUntil: 'domcontentloaded',
      timeout: 45_000,
    },
  );
  await canvas.waitFor({ state: 'visible', timeout: 60_000 });
  await page.locator('#gear-career').selectOption('KNIGHT_OF_THE_BLAZING_SUN');
  await page.waitForFunction(
    () => {
      const panel = document.querySelector('.gear-preview__looks-panel');
      return (
        panel?.dataset.career === 'KNIGHT_OF_THE_BLAZING_SUN' &&
        Number(panel.dataset.gender) === 1
      );
    },
    undefined,
    { timeout: 45_000 },
  );
  await page
    .getByLabel('Animate')
    .uncheck()
    .catch(() => {});

  await page.locator('.gear-preview__slot-select[aria-label^="Belt:"]').click();
  await page.waitForTimeout(300);
  if ((await page.locator('#gear-item-search').count()) === 0) {
    await page.getByRole('button', { name: 'Change equipped item' }).click();
  }
  await page.locator('#gear-item-search').fill(item.name);
  const itemResult = page
    .locator('.gear-preview__result')
    .filter({ hasText: item.name });
  await itemResult.waitFor({ state: 'visible', timeout: 45_000 });
  await itemResult.click();
  await page.waitForFunction(
    (expected) => {
      const belt = [
        ...document.querySelectorAll('.gear-preview__slot-select'),
      ].find((button) =>
        (button.getAttribute('aria-label') ?? '').startsWith('Belt:'),
      );
      return (belt?.getAttribute('aria-label') ?? '').includes(expected);
    },
    item.name,
    { timeout: 20_000 },
  );
  await page.locator('#gear-cloak-choice').selectOption('0');
  await page.locator('.gear-preview__slot-select[aria-label^="Body:"]').click();
  await page
    .locator('.gear-preview__slot-actions')
    .getByRole('button', { name: 'Remove' })
    .click();
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('.gear-preview__slot-select')].some(
        (button) =>
          (button.getAttribute('aria-label') ?? '').startsWith('Body: Empty'),
      ),
    undefined,
    { timeout: 20_000 },
  );
  await page.waitForTimeout(5_000);

  const fingerprint = async () =>
    canvas.evaluate((element) => {
      const gl = element.getContext('webgl2') || element.getContext('webgl');
      if (!gl) return { available: false, hash: 'no-webgl' };
      gl.finish();
      const width = Math.max(1, Math.floor(element.width * 0.65));
      const height = Math.max(1, Math.floor(element.height * 0.75));
      const x = Math.floor(element.width * 0.175);
      const y = Math.floor(element.height * 0.12);
      const pixels = new Uint8Array(width * height * 4);
      gl.readPixels(x, y, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let hash = 2166136261;
      let nonTransparent = 0;
      for (let index = 0; index < pixels.length; index += 4) {
        if (pixels[index + 3]) nonTransparent += 1;
        for (let channel = 0; channel < 4; channel += 1)
          hash = Math.imul(hash ^ pixels[index + channel], 16777619);
      }
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        available: true,
        renderer: debug
          ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)
          : gl.getParameter(gl.RENDERER),
        roi: `${width}x${height}`,
        hash: `${hash >>> 0}`,
        nonTransparent,
      };
    });

  const front1 = await fingerprint();
  await page.waitForTimeout(700);
  const front2 = await fingerprint();
  const frontScreenshot = path.join(
    os.tmpdir(),
    'gear-preview-ruin-faulds-front.png',
  );
  await canvas.screenshot({ path: frontScreenshot });
  const bounds = await canvas.boundingBox();
  await page.mouse.move(
    bounds.x + bounds.width / 2,
    bounds.y + bounds.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    bounds.x + bounds.width / 2 + bounds.height / 2,
    bounds.y + bounds.height / 2,
    { steps: 24 },
  );
  await page.mouse.up();
  await page.waitForTimeout(1_500);
  const rear = await fingerprint();
  const rearScreenshot = path.join(
    os.tmpdir(),
    'gear-preview-ruin-faulds-rear.png',
  );
  await canvas.screenshot({ path: rearScreenshot });

  const result = {
    career: 'KNIGHT_OF_THE_BLAZING_SUN',
    body: figureIndex?.bodies?.emm
      ? { key: 'emm', ...figureIndex.bodies.emm }
      : null,
    item,
    slots: await page
      .locator('.gear-preview__slot-select')
      .evaluateAll((buttons) =>
        buttons.map((button) => button.getAttribute('aria-label')),
      ),
    selectedBelt: await page
      .locator('.gear-preview__slot-select[aria-label^="Belt:"]')
      .getAttribute('aria-label'),
    mappedPart: figureIndex
      ? {
          part: figureIndex.items[String(item.modelId)]?.part,
          bodies:
            figureIndex.parts[figureIndex.items[String(item.modelId)]?.part] ??
            [],
        }
      : null,
    front1,
    front2,
    rear,
    modelResponses,
    failedModels: modelResponses.filter((entry) => entry.status >= 400),
    failedResponses,
    pageErrors,
    screenshots: { front: frontScreenshot, rear: rearScreenshot },
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    !result.body ||
    !result.mappedPart?.bodies.includes('emm') ||
    !result.selectedBelt?.includes(item.name) ||
    !front1.available ||
    !front2.available ||
    front1.hash !== front2.hash ||
    front1.nonTransparent === 0 ||
    !rear.available ||
    rear.hash === front1.hash ||
    !modelResponses.some(
      (entry) =>
        entry.url.includes('/armor_hvy_04_a_belt/emm.glb') &&
        entry.status === 200,
    ) ||
    result.failedModels.length ||
    pageErrors.length
  ) {
    throw new Error(
      'The exact Ruin faulds KOTBS render failed its source mapping, render or front/rear checks.',
    );
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
