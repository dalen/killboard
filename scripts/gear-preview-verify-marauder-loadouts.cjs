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
const weaponCatalogue = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/catalogues/v1/MARAUDER.json'),
    'utf8',
  ),
);
const catalogueTwoHandedCount = weaponCatalogue.weapons.filter(
  (item) => heldMetadata[item.id]?.[4] === true,
).length;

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
  await page.locator('#gear-career').selectOption('MARAUDER');
  const weaponSelect = page.locator('#gear-weapon-set-choice');
  await page.waitForFunction(
    () => {
      const weapons = document.querySelector('#gear-weapon-set-choice');
      return (
        document.querySelector('#gear-career')?.value === 'MARAUDER' &&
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
  const dualWield = options.find(
    (option) =>
      /^One-handed ·/i.test(option.label) &&
      option.value.includes('+off-') &&
      !option.value.endsWith(':none'),
  );
  const oneHandSolo = options.find(
    (option) =>
      heldMetadata[mainItemId(option)]?.[4] === false &&
      option.value.endsWith(':none'),
  );
  const invalidTwoHandPairs = options.filter(
    (option) =>
      heldMetadata[mainItemId(option)]?.[4] === true &&
      !option.value.endsWith(':none'),
  );
  const twoHandOptions = options.filter(
    (option) => heldMetadata[mainItemId(option)]?.[4] === true,
  );
  if (
    !dualWield ||
    !oneHandSolo ||
    twoHandOptions.length ||
    invalidTwoHandPairs.length ||
    catalogueTwoHandedCount === 0
  ) {
    throw new Error(
      'Marauder lacks its source-defined dual-wield/one-hand choices, exposes unsupported great weapons, or the complete career snapshot has no two-handed records to distinguish filtering from absence',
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
        const metadata = item ? heldMetadata[item.id] : undefined;
        return [
          slot,
          {
            label,
            itemId: item?.id,
            modelId: item?.modelId,
            twoHanded: metadata?.[4],
            slotId: metadata?.[3],
          },
        ];
      }),
    );
  };
  const waitForPair = () =>
    page.waitForFunction(
      () =>
        ['Main Hand', 'Off Hand'].every((slot) => {
          const label =
            [...document.querySelectorAll('.gear-preview__slot-select')]
              .find((button) =>
                button.getAttribute('aria-label')?.startsWith(`${slot}:`),
              )
              ?.getAttribute('aria-label') ?? '';
          return label && !label.includes('Empty');
        }),
      undefined,
      { timeout: 30_000 },
    );
  await weaponSelect.selectOption(dualWield.value);
  await waitForPair();
  await page.waitForTimeout(1_200);
  const dualWieldItems = await inspectEquipped();
  await page.locator('.gear-preview__scene-viewport canvas').screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-marauder-dual-wield.png'),
  });

  await weaponSelect.selectOption(oneHandSolo.value);
  await page.waitForFunction(
    () => {
      const labels = [
        ...document.querySelectorAll('.gear-preview__slot-select'),
      ].map((button) => button.getAttribute('aria-label') ?? '');
      return (
        labels.some(
          (label) => label.startsWith('Main Hand:') && !label.includes('Empty'),
        ) &&
        labels.some(
          (label) => label.startsWith('Off Hand:') && label.includes('Empty'),
        )
      );
    },
    undefined,
    { timeout: 30_000 },
  );
  await page.waitForTimeout(1_200);
  const oneHandSoloItems = await inspectEquipped();
  await page.locator('.gear-preview__scene-viewport canvas').screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-marauder-onehand-solo.png'),
  });

  const result = {
    optionCount: options.length,
    catalogueTwoHandedCount,
    dualWield,
    oneHandSolo,
    filteredTwoHandOptions: twoHandOptions.length,
    invalidTwoHandPairs,
    dualWieldItems,
    oneHandSoloItems,
    pageErrors,
    graphQLErrors,
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    Object.values(dualWieldItems).some(
      (item) => item.twoHanded !== false || !item.itemId,
    ) ||
    oneHandSoloItems['Main Hand'].twoHanded !== false ||
    !oneHandSoloItems['Main Hand'].itemId ||
    !oneHandSoloItems['Off Hand'].label.includes('Empty') ||
    pageErrors.length ||
    graphQLErrors.length
  ) {
    throw new Error(
      'Marauder loadouts do not match authoritative held-item metadata and slot rules',
    );
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
