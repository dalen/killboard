const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.join(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const catalogue = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/catalogues/v1/CHOSEN.json'),
    'utf8',
  ),
);
const heldMetadata = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/held-item-metadata.v1.json'),
    'utf8',
  ),
).items;
const heldModels = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/held-models.json'),
    'utf8',
  ),
).models;
const weaponScales = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/weapon-scales.v1.json'),
    'utf8',
  ),
);

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const graphQLErrors = [];
  const apiItems = [];
  const assets = [];
  const npcModels = [];
  const heldEventCatalogResponses = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('response', async (response) => {
    const url = response.url();
    if (url.endsWith('/gear-preview/held-motion-events.v1.json'))
      heldEventCatalogResponses.push(response.status());
    if (url.includes('/art/equipment/') && url.toLowerCase().endsWith('.glb'))
      assets.push({ url, status: response.status() });
    const npcMatch = url.match(/\/npcs\/(\d+)\.glb(?:\?|$)/i);
    if (npcMatch)
      npcModels.push({ id: npcMatch[1], status: response.status() });
    if (!url.includes('/graphql')) return;
    try {
      const payload = await response.json();
      for (const result of Array.isArray(payload) ? payload : [payload]) {
        graphQLErrors.push(
          ...(result.errors ?? []).map((error) => error.message),
        );
        apiItems.push(...(result.data?.items?.nodes ?? []));
      }
    } catch {
      /* Ignore non-JSON GraphQL traffic. */
    }
  });

  await page.goto(
    `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`,
    { waitUntil: 'domcontentloaded', timeout: 45000 },
  );
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  await canvas.waitFor({ state: 'visible', timeout: 60000 });
  await page.locator('#gear-career').selectOption('CHOSEN');
  const select = page.locator('#gear-weapon-set-choice');
  await page.waitForFunction(
    () => {
      const control = document.querySelector('#gear-weapon-set-choice');
      return (
        document.querySelector('#gear-career')?.value === 'CHOSEN' &&
        control instanceof HTMLSelectElement &&
        !control.disabled &&
        control.options.length > 2
      );
    },
    undefined,
    { timeout: 90000 },
  );
  await page.waitForTimeout(1200);
  const options = await select.locator('option').evaluateAll((entries) =>
    entries
      .map((option) => ({
        value: option.value,
        label: option.textContent?.trim() ?? '',
      }))
      .filter((option) => option.value),
  );
  const byId = new Map(catalogue.weapons.map((item) => [item.id, item]));
  const mainId = (option) => option.value.split(':')[2];
  const offId = (option) => option.value.split(':')[3];
  const forCareer = (id) =>
    byId.get(id)?.careerRestriction?.includes('CHOSEN') === true;
  const oneHand = options.find(
    (option) =>
      option.value.startsWith('weapon-config:') &&
      mainId(option) &&
      offId(option) &&
      offId(option) !== 'none' &&
      forCareer(mainId(option)) &&
      forCareer(offId(option)) &&
      heldMetadata[mainId(option)]?.[4] === false &&
      heldMetadata[offId(option)]?.[4] === false,
  );
  const twoHand = options.find(
    (option) =>
      option.value.startsWith('weapon-config:') &&
      mainId(option) &&
      forCareer(mainId(option)) &&
      heldMetadata[mainId(option)]?.[4] === true &&
      option.value.endsWith(':none'),
  );
  const invalidTwoHandPairs = options.filter(
    (option) =>
      heldMetadata[mainId(option)]?.[4] === true &&
      !option.value.endsWith(':none'),
  );
  if (!oneHand || !twoHand || invalidTwoHandPairs.length)
    throw new Error(
      `Chosen source-backed 1H/2H choices missing or invalid: ${JSON.stringify({ optionCount: options.length, oneHand, twoHand, invalidTwoHandPairs })}`,
    );

  const inspectHands = async () => {
    const labels = await page
      .locator('.gear-preview__slot-select')
      .evaluateAll((buttons) =>
        buttons.map((button) => button.getAttribute('aria-label') ?? ''),
      );
    return Object.fromEntries(
      ['Main Hand', 'Off Hand'].map((slot) => {
        const label =
          labels.find((value) => value.startsWith(`${slot}:`)) ?? '';
        const name = label.match(new RegExp(`^${slot}: (.*?)\\.`))?.[1];
        const item = apiItems.find((entry) => entry.name === name);
        return [
          slot,
          {
            label,
            id: item?.id,
            modelId: item?.modelId,
            metadata: item ? heldMetadata[item.id] : undefined,
            model: item?.modelId ? heldModels[item.modelId] : undefined,
          },
        ];
      }),
    );
  };
  const apply = async (option, offEmpty, capture) => {
    await select.selectOption(option.value);
    await page.waitForFunction(
      (expectedEmpty) => {
        const labels = [
          ...document.querySelectorAll('.gear-preview__slot-select'),
        ].map((button) => button.getAttribute('aria-label') ?? '');
        const main =
          labels.find((label) => label.startsWith('Main Hand:')) ?? '';
        const off = labels.find((label) => label.startsWith('Off Hand:')) ?? '';
        return (
          main &&
          !main.includes('Empty') &&
          (expectedEmpty
            ? off.includes('Empty')
            : off && !off.includes('Empty'))
        );
      },
      offEmpty,
      { timeout: 30000 },
    );
    await page.waitForTimeout(1400);
    const hands = await inspectHands();
    const screenshot = path.join(
      os.tmpdir(),
      `gear-preview-chosen-${capture}.png`,
    );
    await canvas.screenshot({ path: screenshot });
    return { hands, screenshot };
  };
  const pairResult = await apply(oneHand, false, 'held-node-onehand');
  const twoHandResult = await apply(twoHand, true, 'held-node-twohand');
  const expectedIds = [
    ...new Set(
      [
        pairResult.hands['Main Hand'].modelId,
        pairResult.hands['Off Hand'].modelId,
        twoHandResult.hands['Main Hand'].modelId,
      ]
        .filter(Boolean)
        .map(String),
    ),
  ];
  const weaponAssetResults = assets.filter((asset) =>
    expectedIds.some((id) =>
      asset.url
        .toLowerCase()
        .includes(`/${heldModels[id]?.nifName?.toLowerCase()}.glb`),
    ),
  );
  const baseModelIds = [
    ...new Set(
      npcModels
        .filter((model) => model.status === 200)
        .map((model) => model.id),
    ),
  ];
  const baseScale = baseModelIds.length
    ? Object.fromEntries(
        baseModelIds.map((id) => [
          id,
          weaponScales.weaponScaleByCreatureModel[id] ?? weaponScales.default,
        ]),
      )
    : {};
  const result = {
    career: await page.locator('#gear-career').inputValue(),
    optionCount: options.length,
    oneHand: {
      label: oneHand.label,
      value: oneHand.value,
      rendered: pairResult,
    },
    twoHand: {
      label: twoHand.label,
      value: twoHand.value,
      rendered: twoHandResult,
    },
    invalidTwoHandPairs: invalidTwoHandPairs.length,
    baseModelIds,
    baseWeaponScale: baseScale,
    weaponAssetResults,
    pageErrors,
    graphQLErrors,
  };
  result.heldEventCatalogResponses = heldEventCatalogResponses;
  console.log(JSON.stringify(result, null, 2));
  const oneHandValid =
    pairResult.hands['Main Hand'].metadata?.[4] === false &&
    pairResult.hands['Off Hand'].metadata?.[4] === false &&
    pairResult.hands['Main Hand'].model?.skeletonHeld != null &&
    pairResult.hands['Off Hand'].model?.skeletonHeld != null;
  const twoHandValid =
    twoHandResult.hands['Main Hand'].metadata?.[4] === true &&
    twoHandResult.hands['Main Hand'].model?.skeletonHeld != null &&
    twoHandResult.hands['Off Hand'].label.includes('Empty');
  if (
    result.career !== 'CHOSEN' ||
    !oneHandValid ||
    !twoHandValid ||
    invalidTwoHandPairs.length ||
    baseModelIds.length === 0 ||
    Object.values(baseScale).some(
      (scale) => !Number.isFinite(scale) || scale <= 0,
    ) ||
    weaponAssetResults.length < 3 ||
    weaponAssetResults.some((asset) => asset.status !== 200) ||
    !heldEventCatalogResponses.includes(200) ||
    pageErrors.length ||
    graphQLErrors.length
  ) {
    throw new Error(
      'Chosen Chaos skeleton/held-model configuration, source scale, asset loading, or browser/API verification failed',
    );
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
