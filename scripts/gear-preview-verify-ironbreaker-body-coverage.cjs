const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4183';
const career = 'IRON_BREAKER';
const armorSetId = '7124'; // Oppressor War Kit; its models alias Vanquisher in the visual catalogue.
const expectedNames = [
  'Oppressor Klad',
  'Oppressor Greathelm',
  'Oppressor Ironmantle',
];

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const consoleErrors = [];
  const modelResponses = [];
  const failedResponses = [];
  const requestFailures = [];
  let figureIndex;
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error')
      consoleErrors.push({
        text: message.text(),
        location: message.location(),
      });
  });
  page.on('requestfailed', (request) =>
    requestFailures.push({
      url: request.url(),
      error: request.failure()?.errorText,
    }),
  );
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
  await page.locator('#gear-career').selectOption(career);
  await page.waitForFunction(
    () => {
      const panel = document.querySelector('.gear-preview__looks-panel');
      return (
        panel?.dataset.career === 'IRON_BREAKER' &&
        Number(panel.dataset.gender) === 1
      );
    },
    undefined,
    { timeout: 45_000 },
  );
  await page.waitForFunction(
    () => {
      const select = document.querySelector('#gear-armor-set-choice');
      return (
        select instanceof HTMLSelectElement &&
        !select.disabled &&
        select.options.length > 1
      );
    },
    undefined,
    { timeout: 60_000 },
  );
  const availableSetOptions = await page
    .locator('#gear-armor-set-choice option')
    .evaluateAll((options) =>
      options
        .map((option) => ({
          value: option.value,
          label: option.textContent?.trim() ?? '',
        }))
        .filter((option) => /oppressor|vanquisher/i.test(option.label)),
    );
  console.log(JSON.stringify({ career, availableSetOptions }));
  const canonicalSet = availableSetOptions.find(
    (option) =>
      option.value === armorSetId && /oppressor|vanquisher/i.test(option.label),
  );
  if (!canonicalSet)
    throw new Error(
      `Source-mapped Oppressor/Vanquisher set is absent from the live Ironbreaker selector: ${JSON.stringify(availableSetOptions)}`,
    );
  await page
    .getByLabel('Animate')
    .uncheck()
    .catch(() => {});
  await page.locator('#gear-armor-set-choice').selectOption(canonicalSet.value);
  await page.waitForFunction(
    (names) => {
      const labels = [
        ...document.querySelectorAll('.gear-preview__slot-select'),
      ].map((button) => button.getAttribute('aria-label') ?? '');
      return names.every((name) =>
        labels.some((label) => label.includes(name)),
      );
    },
    expectedNames,
    { timeout: 60_000 },
  );
  await page.locator('#gear-cloak-choice').selectOption('0');
  await page.waitForTimeout(5_000);

  const renderFingerprint = async () =>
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

  const frontHash1 = await renderFingerprint();
  await page.waitForTimeout(700);
  const frontHash2 = await renderFingerprint();
  const frontScreenshot = path.join(
    os.tmpdir(),
    'gear-preview-ironbreaker-oppressor-front.png',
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
  const rearHash = await renderFingerprint();
  const rearScreenshot = path.join(
    os.tmpdir(),
    'gear-preview-ironbreaker-oppressor-rear.png',
  );
  await canvas.screenshot({ path: rearScreenshot });

  const result = {
    career,
    gender: Number(
      await page
        .locator('.gear-preview__looks-panel')
        .getAttribute('data-gender'),
    ),
    body: figureIndex?.bodies?.dwm
      ? { key: 'dwm', ...figureIndex.bodies.dwm }
      : null,
    selectedSet: await page.locator('#gear-armor-set-choice').inputValue(),
    slots: await page
      .locator('.gear-preview__slot-select')
      .evaluateAll((buttons) =>
        buttons.map((button) => button.getAttribute('aria-label')),
      ),
    mappedParts: figureIndex
      ? [8188, 8214, 8207].map((id) => {
          const entry = figureIndex.items[String(id)];
          const part = entry?.careers?.['1'] ?? entry?.part;
          return {
            modelId: id,
            part,
            bodies: part ? (figureIndex.parts[part] ?? []) : [],
          };
        })
      : [],
    frontHash1,
    frontHash2,
    rearHash,
    modelResponses,
    failedModels: modelResponses.filter((entry) => entry.status >= 400),
    failedResponses,
    requestFailures,
    pageErrors,
    consoleErrors,
    screenshots: { front: frontScreenshot, rear: rearScreenshot },
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    result.gender !== 1 ||
    !availableSetOptions.some(
      (option) => option.value === result.selectedSet,
    ) ||
    !expectedNames.every((name) =>
      result.slots.some((label) => label?.includes(name)),
    ) ||
    !frontHash1.available ||
    frontHash1.nonTransparent === 0 ||
    !frontHash2.available ||
    frontHash1.hash !== frontHash2.hash ||
    !rearHash.available ||
    !modelResponses.some((entry) => entry.status === 200) ||
    result.failedModels.length ||
    pageErrors.length
  ) {
    throw new Error(
      'The Ironbreaker body/Oppressor front/rear coverage check failed or its final render was not stable.',
    );
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
