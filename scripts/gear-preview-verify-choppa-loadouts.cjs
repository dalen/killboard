const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.join(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const catalogue = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/catalogues/v1/CHOPPA.json'),
    'utf8',
  ),
);
const heldMetadata = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/held-item-metadata.v1.json'),
    'utf8',
  ),
).items;
const careerBit = 1 << (6 - 1); // Original client CareerLine id for Choppa.

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const graphQLErrors = [];
  const apiItems = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('response', async (response) => {
    if (!response.url().includes('/graphql')) return;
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
  await page.locator('#gear-career').selectOption('CHOPPA');
  const weaponSelect = page.locator('#gear-weapon-set-choice');
  await page.waitForFunction(
    () => {
      const weapons = document.querySelector('#gear-weapon-set-choice');
      return (
        document.querySelector('#gear-career')?.value === 'CHOPPA' &&
        weapons instanceof HTMLSelectElement &&
        !weapons.disabled &&
        weapons.options.length > 2
      );
    },
    undefined,
    { timeout: 90000 },
  );
  await page.waitForFunction(
    () => {
      const armour = document.querySelector('#gear-armor-set-choice');
      const body =
        [...document.querySelectorAll('.gear-preview__slot-select')]
          .find((button) =>
            button.getAttribute('aria-label')?.startsWith('Body:'),
          )
          ?.getAttribute('aria-label') ?? '';
      return (
        armour instanceof HTMLSelectElement &&
        !!armour.value &&
        body.startsWith('Body:') &&
        !body.includes('Empty')
      );
    },
    undefined,
    { timeout: 45000 },
  );
  await page.waitForTimeout(900);

  const options = await weaponSelect.locator('option').evaluateAll((entries) =>
    entries
      .map((option) => ({
        value: option.value,
        label: option.textContent?.trim() ?? '',
      }))
      .filter((option) => option.value),
  );
  const itemById = new Map(catalogue.weapons.map((item) => [item.id, item]));
  const mainId = (option) => option.value.split(':')[2];
  const offId = (option) => option.value.split(':')[3];
  const dualWield = options.find(
    (option) =>
      /^One-handed ·/i.test(option.label) &&
      option.value.includes('+off-') &&
      !option.value.endsWith(':none') &&
      itemById.get(mainId(option))?.type === 'AXE' &&
      itemById.get(offId(option))?.type === 'AXE',
  );
  const twoHand = options.find(
    (option) =>
      heldMetadata[mainId(option)]?.[4] === true &&
      option.value.endsWith(':none') &&
      itemById.get(mainId(option))?.type === 'AXE',
  );
  const twoHandOptions = options.filter(
    (option) => heldMetadata[mainId(option)]?.[4] === true,
  );
  const invalidTwoHandPairs = twoHandOptions.filter(
    (option) => !option.value.endsWith(':none'),
  );
  const invalidTypes = options.filter(
    (option) =>
      option.value.startsWith('weapon-config:') &&
      !['AXE', 'HAMMER', 'SWORD'].includes(
        itemById.get(mainId(option))?.type ?? '',
      ),
  );
  if (
    !dualWield ||
    !twoHand ||
    invalidTwoHandPairs.length ||
    invalidTypes.length
  ) {
    throw new Error(
      `Choppa career choices mismatch Wartool Axe/Hammer/DualWield/GreatWeapons rules (choices=${options.length}, dual=${Boolean(dualWield)}, twoHand=${Boolean(twoHand)}, invalid2HPairs=${invalidTwoHandPairs.length}, invalidTypes=${invalidTypes.length}, samples=${JSON.stringify(invalidTypes.slice(0, 8))})`,
    );
  }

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
          },
        ];
      }),
    );
  };
  const waitForHands = (offEmpty) =>
    page.waitForFunction(
      (shouldBeEmpty) => {
        const labels = [
          ...document.querySelectorAll('.gear-preview__slot-select'),
        ].map((button) => button.getAttribute('aria-label') ?? '');
        const main =
          labels.find((label) => label.startsWith('Main Hand:')) ?? '';
        const off = labels.find((label) => label.startsWith('Off Hand:')) ?? '';
        return (
          main &&
          !main.includes('Empty') &&
          (shouldBeEmpty
            ? off.includes('Empty')
            : off && !off.includes('Empty'))
        );
      },
      offEmpty,
      { timeout: 30000 },
    );

  await weaponSelect.selectOption(dualWield.value);
  await waitForHands(false);
  await page.waitForTimeout(1400);
  const pairHands = await inspectHands();
  const dualCapture = path.join(
    os.tmpdir(),
    'gear-preview-choppa-dual-wield.png',
  );
  await canvas.screenshot({ path: dualCapture });

  await weaponSelect.selectOption(twoHand.value);
  await waitForHands(true);
  await page.waitForTimeout(1400);
  const twoHandHands = await inspectHands();
  const twoHandCapture = path.join(
    os.tmpdir(),
    'gear-preview-choppa-twohand.png',
  );
  await canvas.screenshot({ path: twoHandCapture });
  const result = {
    optionCount: options.length,
    dualWield: {
      value: dualWield.value,
      label: dualWield.label,
      mainId: mainId(dualWield),
      offId: offId(dualWield),
    },
    pairHands,
    twoHand: {
      value: twoHand.value,
      label: twoHand.label,
      id: mainId(twoHand),
    },
    twoHandHands,
    twoHandOptions: twoHandOptions.length,
    invalidTwoHandPairs: invalidTwoHandPairs.length,
    invalidTypes: invalidTypes.length,
    captures: [dualCapture, twoHandCapture],
    pageErrors,
    graphQLErrors,
  };
  console.log(JSON.stringify(result, null, 2));
  const careerValid = (metadata) =>
    metadata && (metadata[0] === 0 || (metadata[0] & careerBit) !== 0);
  if (
    [pairHands['Main Hand'], pairHands['Off Hand']].some(
      (item) => item.metadata?.[4] !== false || !careerValid(item.metadata),
    ) ||
    pairHands['Main Hand'].metadata?.[2] !== 2 ||
    pairHands['Off Hand'].metadata?.[2] !== 2 ||
    twoHandHands['Main Hand'].metadata?.[4] !== true ||
    !careerValid(twoHandHands['Main Hand'].metadata) ||
    !twoHandHands['Off Hand'].label.includes('Empty') ||
    invalidTwoHandPairs.length ||
    invalidTypes.length ||
    pageErrors.length ||
    graphQLErrors.length
  ) {
    throw new Error(
      'Choppa configurations failed authoritative career, type, handedness, slot, or browser/API validation',
    );
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
