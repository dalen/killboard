const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.join(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const heldMetadata = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/held-item-metadata.v1.json'),
    'utf8',
  ),
).items;
const catalogue = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/catalogues/v1/WHITE_LION.json'),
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
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 60_000 });
  await page.locator('#gear-career').selectOption('WHITE_LION');
  const weaponSelect = page.locator('#gear-weapon-set-choice');
  await page.waitForFunction(
    () => {
      const weapons = document.querySelector('#gear-weapon-set-choice');
      return (
        document.querySelector('#gear-career')?.value === 'WHITE_LION' &&
        weapons instanceof HTMLSelectElement &&
        !weapons.disabled &&
        weapons.options.length > 2
      );
    },
    undefined,
    { timeout: 90_000 },
  );
  await page.waitForTimeout(1_000);

  const options = await weaponSelect.locator('option').evaluateAll((entries) =>
    entries
      .map((option) => ({
        value: option.value,
        label: option.textContent?.trim() ?? '',
      }))
      .filter((option) => option.value),
  );
  const mainItemId = (option) => option.value.split(':')[2];
  const twoHanded = options.filter(
    (option) =>
      heldMetadata[mainItemId(option)]?.[4] === true &&
      option.value.endsWith(':none'),
  );
  const oneHandSolo = options.find(
    (option) =>
      heldMetadata[mainItemId(option)]?.[4] === false &&
      option.value.endsWith(':none'),
  );
  const pairedOptions = options.filter((option) =>
    option.value.includes('+off-'),
  );
  const invalidPairs = pairedOptions.filter(
    (option) => heldMetadata[mainItemId(option)]?.[4] === true,
  );
  const catalogueTwoHandedCount = catalogue.weapons.filter(
    (item) => heldMetadata[item.id]?.[4] === true,
  ).length;
  if (
    !twoHanded.length ||
    !oneHandSolo ||
    invalidPairs.length ||
    catalogueTwoHandedCount === 0
  ) {
    throw new Error(
      `White Lion source-compatible loadout choices missing/invalid (choices=${options.length}, 2H=${twoHanded.length}, 1Hsolo=${Boolean(oneHandSolo)}, invalid2H/offhand=${invalidPairs.length}, catalogue2H=${catalogueTwoHandedCount})`,
    );
  }

  const inspectEquipped = async () => {
    const labels = await page
      .locator('.gear-preview__slot-select')
      .evaluateAll((buttons) =>
        buttons.map((button) => button.getAttribute('aria-label')),
      );
    return Object.fromEntries(
      ['Main Hand', 'Off Hand'].map((slot) => {
        const label =
          labels.find((value) => value?.startsWith(`${slot}:`)) ?? '';
        const name = label.match(new RegExp(`^${slot}: (.*?)\\.`))?.[1];
        const item = apiItems.find((entry) => entry.name === name);
        return [
          slot,
          {
            label,
            itemId: item?.id,
            modelId: item?.modelId,
            twoHanded: item ? heldMetadata[item.id]?.[4] : undefined,
          },
        ];
      }),
    );
  };
  const waitMainHand = () =>
    page.waitForFunction(
      () => {
        const label =
          [...document.querySelectorAll('.gear-preview__slot-select')]
            .find((button) =>
              button.getAttribute('aria-label')?.startsWith('Main Hand:'),
            )
            ?.getAttribute('aria-label') ?? '';
        return label && !label.includes('Empty');
      },
      undefined,
      { timeout: 30_000 },
    );

  const selectedGreat = twoHanded[0];
  await weaponSelect.selectOption(selectedGreat.value);
  await waitMainHand();
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('.gear-preview__slot-select')].some(
        (button) =>
          button.getAttribute('aria-label')?.startsWith('Off Hand:') &&
          button.getAttribute('aria-label')?.includes('Empty'),
      ),
    undefined,
    { timeout: 30_000 },
  );
  await page.waitForTimeout(1_200);
  const twoHandResult = await inspectEquipped();
  await page.locator('.gear-preview__scene-viewport canvas').screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-white-lion-twohand-axe.png'),
  });

  await weaponSelect.selectOption(oneHandSolo.value);
  await waitMainHand();
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('.gear-preview__slot-select')].some(
        (button) =>
          button.getAttribute('aria-label')?.startsWith('Off Hand:') &&
          button.getAttribute('aria-label')?.includes('Empty'),
      ),
    undefined,
    { timeout: 30_000 },
  );
  await page.waitForTimeout(1_200);
  const oneHandResult = await inspectEquipped();
  await page.locator('.gear-preview__scene-viewport canvas').screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-white-lion-onehand-solo.png'),
  });
  const canvasBounds = await page
    .locator('.gear-preview__scene-viewport canvas')
    .boundingBox();
  await page.mouse.move(
    canvasBounds.x + canvasBounds.width * 0.55,
    canvasBounds.y + canvasBounds.height * 0.5,
  );
  await page.mouse.down();
  await page.mouse.move(
    canvasBounds.x + canvasBounds.width * 0.85,
    canvasBounds.y + canvasBounds.height * 0.5,
    { steps: 12 },
  );
  await page.mouse.up();
  await page.waitForTimeout(900);
  await page.locator('.gear-preview__scene-viewport canvas').screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-white-lion-onehand-rotated.png'),
  });

  const result = {
    options: options.length,
    catalogueTwoHandedCount,
    twoHandOptions: twoHanded.length,
    pairedWeaponConfigurations: pairedOptions.length,
    invalidTwoHandOffhandPairs: invalidPairs.length,
    twoHandResult,
    oneHandResult,
    pageErrors,
    graphQLErrors,
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    twoHandResult['Main Hand'].twoHanded !== true ||
    !twoHandResult['Main Hand'].itemId ||
    !twoHandResult['Off Hand'].label.includes('Empty') ||
    oneHandResult['Main Hand'].twoHanded !== false ||
    !oneHandResult['Main Hand'].itemId ||
    !oneHandResult['Off Hand'].label.includes('Empty') ||
    pairedOptions.length ||
    pageErrors.length ||
    graphQLErrors.length
  ) {
    throw new Error(
      'White Lion loadouts failed authoritative two-handed/one-handed, career pairing, page or GraphQL checks',
    );
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
