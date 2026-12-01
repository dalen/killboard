const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.join(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4183';
const career = 'WITCH_HUNTER';
const careerAssetId = '9';
const bodyKey = 'emm';
const armorSetId = '4175';
const expectedItemModels = [
  { id: '434844', name: 'Longcoat of Ruin', slot: 'BODY', modelId: 8182 },
  { id: '434832', name: 'Bandolier of Ruin', slot: 'SHOULDER', modelId: 8202 },
  { id: '434820', name: 'Hat of Ruin', slot: 'HELM', modelId: 8211 },
  { id: '434808', name: 'Coursegloves of Ruin', slot: 'GLOVES', modelId: 8184 },
  { id: '434796', name: 'Shankboots of Ruin', slot: 'BOOTS', modelId: 8183 },
  { id: '437917', name: 'Lash of Ruin', slot: 'BELT', modelId: 2692 },
];

const catalogue = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/catalogues/v1/WITCH_HUNTER.json'),
    'utf8',
  ),
);
const setItems = catalogue.armor.filter(
  (item) => item.itemSet?.id === armorSetId,
);
for (const expected of expectedItemModels) {
  const actual = setItems.find((item) => item.id === expected.id);
  if (
    !actual ||
    actual.name !== expected.name ||
    actual.slot !== expected.slot ||
    actual.modelId !== expected.modelId
  ) {
    throw new Error(
      `Local Witch Hunter catalogue no longer matches source-set item ${expected.name}: ${JSON.stringify(actual)}`,
    );
  }
}

const parseGlb = (buffer) => {
  if (buffer.length < 20 || buffer.toString('ascii', 0, 4) !== 'glTF')
    return null;
  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const chunkLength = buffer.readUInt32LE(offset);
    const chunkType = buffer.readUInt32LE(offset + 4);
    offset += 8;
    if (chunkType === 0x4e4f534a)
      return JSON.parse(
        buffer
          .toString('utf8', offset, offset + chunkLength)
          .replace(/\0+$/g, '')
          .trim(),
      );
    offset += chunkLength;
  }
  return null;
};
const locationIds = (gltf) => {
  const names = [...(gltf?.nodes ?? []), ...(gltf?.meshes ?? [])]
    .map((entry) => entry.name)
    .filter(Boolean);
  return [
    ...new Set(
      names.flatMap((name) => {
        const match = /_(\d+)$/.exec(name);
        return match ? [Number(match[1])] : [];
      }),
    ),
  ].sort((a, b) => a - b);
};

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
  });
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  const pageErrors = [];
  const consoleErrors = [];
  const failedResponses = [];
  const requestFailures = [];
  const responseTasks = [];
  let figuresIndex;
  const glbRecords = new Map();
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('requestfailed', (request) => {
    if (/assets\.warol\.net\/live\/art\/figures\//i.test(request.url())) {
      requestFailures.push({
        url: request.url(),
        error: request.failure()?.errorText ?? 'request failed',
      });
    }
  });
  page.on('response', (response) => {
    const url = response.url();
    if (
      response.status() >= 400 &&
      /assets\.warol\.net\/live\/art\/figures\//i.test(url)
    ) {
      failedResponses.push({ url, status: response.status() });
      return;
    }
    if (
      /assets\.warol\.net\/live\/art\/figures\/index\.json(?:[?#].*)?$/i.test(
        url,
      ) &&
      response.status() === 200
    ) {
      responseTasks.push(
        response
          .json()
          .then((data) => {
            figuresIndex = data;
          })
          .catch(() => {}),
      );
    }
    if (
      /assets\.warol\.net\/live\/art\/figures\/.*\.glb(?:[?#].*)?$/i.test(
        url,
      ) &&
      response.status() === 200
    ) {
      responseTasks.push(
        response
          .body()
          .then((buffer) => {
            const parsed = parseGlb(buffer);
            glbRecords.set(url, {
              url,
              bytes: buffer.length,
              gltf: parsed,
              locations: locationIds(parsed),
            });
          })
          .catch(() => {}),
      );
    }
  });

  try {
    await page.goto(
      `${baseUrl}/character/645193/gear-preview#gearpreview=career=${career}&gender=1&animate=0`,
      {
        waitUntil: 'domcontentloaded',
        timeout: 45_000,
      },
    );
    await canvas.waitFor({ state: 'visible', timeout: 60_000 });
    await page.waitForFunction(
      (expectedCareer) => {
        const panel = document.querySelector('.gear-preview__looks-panel');
        return (
          panel?.dataset.career === expectedCareer &&
          Number(panel.dataset.gender) === 1
        );
      },
      career,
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

    const availableSets = await page
      .locator('#gear-armor-set-choice option')
      .evaluateAll((options) =>
        options
          .map((option) => ({
            value: option.value,
            label: option.textContent?.trim() ?? '',
          }))
          .filter((option) => /Ruin/i.test(option.label)),
      );
    const targetSet = availableSets.find(
      (option) => option.value === armorSetId,
    );
    if (!targetSet)
      throw new Error(
        `Exact source-backed Witch Hunter Ruin set ${armorSetId} is not selectable: ${JSON.stringify(availableSets)}`,
      );

    await page
      .getByLabel('Animate')
      .uncheck()
      .catch(() => {});
    await page.locator('#gear-armor-set-choice').selectOption(armorSetId);
    await page.locator('#gear-cloak-choice').selectOption('0');
    await page.waitForFunction(
      (expected) =>
        expected.every(({ name, slot }) => {
          const button = [
            ...document.querySelectorAll('.gear-preview__slot-select'),
          ].find((candidate) =>
            (candidate.getAttribute('aria-label') ?? '').startsWith(
              `${slot[0]}${slot.slice(1).toLowerCase()}:`,
            ),
          );
          return (button?.getAttribute('aria-label') ?? '').includes(name);
        }),
      expectedItemModels,
      { timeout: 60_000 },
    );
    await page.waitForTimeout(5_000);
    await Promise.all(responseTasks);

    const resolvePart = (modelId) => {
      const mapping = figuresIndex?.items?.[String(modelId)];
      const part = mapping?.careers?.[careerAssetId] ?? mapping?.part;
      return {
        part,
        availableBodies: part ? (figuresIndex?.parts?.[part] ?? []) : [],
      };
    };
    const mappedParts = expectedItemModels.map((item) => {
      const mapping = resolvePart(item.modelId);
      const glb = [...glbRecords.values()].find((entry) =>
        entry.url.includes(`/art/figures/${mapping.part}/${bodyKey}.glb`),
      );
      return {
        ...item,
        part: mapping.part,
        availableBodies: mapping.availableBodies,
        modelLocations: glb?.locations ?? [],
        glbStatus: glb ? 200 : null,
      };
    });
    const baseBody = [...glbRecords.values()].find((entry) =>
      entry.url.includes(`/art/figures/base_body_01/${bodyKey}.glb`),
    );
    const coverage = mappedParts.map((part) => ({
      modelId: part.modelId,
      part: part.part,
      armourLocations: part.modelLocations,
      sharedBodyLocations: part.modelLocations.filter((location) =>
        baseBody?.locations.includes(location),
      ),
    }));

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
      'gear-preview-witchhunter-ruin-front.png',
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
      'gear-preview-witchhunter-ruin-rear.png',
    );
    await canvas.screenshot({ path: rearScreenshot });

    const result = {
      career,
      careerAssetId,
      bodyKey,
      body: figuresIndex?.bodies?.[bodyKey] ?? null,
      selectedArmorSet: await page
        .locator('#gear-armor-set-choice')
        .inputValue(),
      selectedSlots: await page
        .locator('.gear-preview__slot-select')
        .evaluateAll((buttons) =>
          buttons.map((button) => button.getAttribute('aria-label')),
        ),
      mappedParts,
      baseBodyLocations: baseBody?.locations ?? [],
      coverage,
      glbRequests: [...glbRecords.values()].map(
        ({ url, bytes, locations }) => ({ url, bytes, locations }),
      ),
      front1,
      front2,
      rear,
      failedResponses,
      requestFailures,
      pageErrors,
      consoleErrors,
      screenshots: { front: frontScreenshot, rear: rearScreenshot },
    };
    console.log(JSON.stringify(result, null, 2));
    if (
      !result.body ||
      result.body.race !== 2 ||
      result.body.gender !== 1 ||
      result.selectedArmorSet !== armorSetId ||
      mappedParts.some(
        (part) =>
          !part.part ||
          !part.availableBodies.includes(bodyKey) ||
          part.glbStatus !== 200 ||
          part.modelLocations.length === 0,
      ) ||
      !baseBody ||
      baseBody.locations.length === 0 ||
      !front1.renderer?.includes('NVIDIA GeForce RTX 3080 Ti') ||
      !front1.nonTransparent ||
      front1.hash !== front2.hash ||
      !rear.nonTransparent ||
      rear.hash === front1.hash ||
      pageErrors.length ||
      requestFailures.length ||
      failedResponses.some((entry) => entry.url.endsWith('.glb'))
    ) {
      throw new Error(
        'The Witch Hunter Ruin front/rear coverage run failed a source mapping or rendered-scene check.',
      );
    }
  } finally {
    await page.close().catch(() => {});
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
