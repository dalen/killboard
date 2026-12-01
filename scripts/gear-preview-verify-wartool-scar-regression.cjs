const assert = require('node:assert/strict');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const origin = process.env.GEAR_PREVIEW_ORIGIN ?? 'http://127.0.0.1:4192';
const output =
  process.env.GEAR_PREVIEW_CAPTURE_DIR ?? 'C:/Users/Trevor/AppData/Local/Temp';

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const failedRelevantRequests = [];
  const assetResponses = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('requestfailed', (request) => {
    if (
      /assets\.warol\.net\/live\/(?:art\/figures|npcs)\//i.test(request.url())
    )
      failedRelevantRequests.push({
        url: request.url(),
        reason: request.failure()?.errorText,
      });
  });
  page.on('response', (response) => {
    if (
      /assets\.warol\.net\/live\/(?:art\/figures|npcs)\//i.test(response.url())
    )
      assetResponses.push({ status: response.status(), url: response.url() });
  });

  await page.goto(
    `${origin}/character/645193/gear-preview#gearpreview=animate=0`,
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 60_000 });
  const career = page.locator('#gear-career');
  if ((await career.inputValue()) !== 'KNIGHT_OF_THE_BLAZING_SUN')
    await career.selectOption('KNIGHT_OF_THE_BLAZING_SUN');
  const clearEquipment = page.getByRole('button', {
    name: 'Clear equipment',
    exact: true,
  });
  await clearEquipment.click();
  const scar = page
    .locator('.gear-preview__look-group')
    .filter({ has: page.locator('strong', { hasText: /^Scar$/ }) });
  const none = scar.getByRole('button', { name: 'None', exact: true });
  const patch = scar.getByRole('button', { name: 'Eye Patch 3', exact: true });
  await patch.waitFor({ state: 'visible', timeout: 30_000 });
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  const canvasHash = async () => {
    const png = await canvas.screenshot();
    return page.evaluate(
      async (dataUrl) => {
        const image = new Image();
        image.src = dataUrl;
        await image.decode();
        const scratch = document.createElement('canvas');
        scratch.width = image.width;
        scratch.height = image.height;
        const context = scratch.getContext('2d');
        context.drawImage(image, 0, 0);
        const pixels = context.getImageData(
          0,
          0,
          scratch.width,
          scratch.height,
        ).data;
        let hash = 2166136261;
        for (const pixel of pixels) hash = Math.imul(hash ^ pixel, 16777619);
        return { width: image.width, height: image.height, hash: hash >>> 0 };
      },
      `data:image/png;base64,${png.toString('base64')}`,
    );
  };

  await none.click();
  await page.waitForTimeout(1400);
  const noneHash = await canvasHash();
  const noneFront = `${output}/gear-preview-wartool-kotbs-scar-none-front.png`;
  await page.screenshot({ path: noneFront, fullPage: true });

  await patch.click();
  await page.waitForTimeout(2200);
  const patchHash = await canvasHash();
  const patchFront = `${output}/gear-preview-wartool-kotbs-eye-patch-3-front.png`;
  await page.screenshot({ path: patchFront, fullPage: true });
  const bounds = await canvas.boundingBox();
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + bounds.height / 4, y, { steps: 16 });
  await page.mouse.up();
  await page.waitForTimeout(1200);
  const patchSide = `${output}/gear-preview-wartool-kotbs-eye-patch-3-side.png`;
  await page.screenshot({ path: patchSide, fullPage: true });

  const state = await page.evaluate(() => ({
    career: document.querySelector('#gear-career')?.value,
    equipmentEmpty: [
      ...document.querySelectorAll('.gear-preview__slot-select'),
    ].every((button) => button.getAttribute('aria-label')?.includes('Empty')),
    noneSelected: [
      ...document.querySelectorAll('.gear-preview__look-group button'),
    ].some(
      (button) =>
        button.textContent.trim() === 'None' &&
        button.getAttribute('aria-pressed') === 'true' &&
        button
          .closest('.gear-preview__look-group')
          ?.querySelector('strong')
          ?.textContent.trim() === 'Scar',
    ),
    eyePatch3Selected: [
      ...document.querySelectorAll('.gear-preview__look-group button'),
    ].some(
      (button) =>
        button.textContent.trim() === 'Eye Patch 3' &&
        button.getAttribute('aria-pressed') === 'true',
    ),
    shareHash: location.hash,
  }));
  const result = {
    renderer: 'extracted Wartool',
    state,
    noneHash,
    patchHash,
    renderedPixelsChanged: noneHash.hash !== patchHash.hash,
    captures: { noneFront, patchFront, patchSide },
    assetResponses,
    pageErrors,
    failedRelevantRequests,
  };
  console.log(JSON.stringify(result, null, 2));
  assert.equal(state.career, 'KNIGHT_OF_THE_BLAZING_SUN');
  assert.equal(state.equipmentEmpty, true);
  assert.equal(state.eyePatch3Selected, true);
  assert.equal(
    result.renderedPixelsChanged,
    true,
    'Eye Patch 3 must alter the rendered extracted-Wartool canvas',
  );
  assert.deepEqual(pageErrors, []);
  assert.deepEqual(failedRelevantRequests, []);
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
