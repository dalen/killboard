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
  const careerSelect = page.locator('#gear-career');
  const weaponSelect = page.locator('#gear-weapon-set-choice');
  const switchCareer = async (career) => {
    await careerSelect.selectOption(career);
    await page.waitForFunction(
      (expected) => {
        const weapons = document.querySelector('#gear-weapon-set-choice');
        return (
          document.querySelector('#gear-career')?.value === expected &&
          weapons instanceof HTMLSelectElement &&
          !weapons.disabled &&
          weapons.options.length > 2
        );
      },
      career,
      { timeout: 90_000 },
    );
    await page.waitForTimeout(1_000);
  };
  const slotLabels = async () =>
    Object.fromEntries(
      await Promise.all(
        ['Main Hand', 'Off Hand'].map(async (slot) => [
          slot,
          await page
            .getByRole('button', { name: new RegExp(`^${slot}:`) })
            .getAttribute('aria-label'),
        ]),
      ),
    );
  const inspectItems = async () => {
    const labels = await slotLabels();
    return Object.fromEntries(
      Object.entries(labels).map(([slot, label]) => {
        const name = label?.match(new RegExp(`^${slot}: (.*?)\\.`))?.[1];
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
  const waitForTwoHand = () =>
    page.waitForFunction(
      () => {
        const labels = [
          ...document.querySelectorAll('.gear-preview__slot-select'),
        ].map((button) => button.getAttribute('aria-label') ?? '');
        return (
          labels.some(
            (label) =>
              label.startsWith('Main Hand:') && !label.includes('Empty'),
          ) &&
          labels.some(
            (label) => label.startsWith('Off Hand:') && label.includes('Empty'),
          )
        );
      },
      undefined,
      { timeout: 30_000 },
    );

  await switchCareer('BLACK_GUARD');
  const blackGuardOptions = await weaponSelect
    .locator('option')
    .evaluateAll((options) =>
      options
        .map((option) => ({
          value: option.value,
          label: option.textContent?.trim() ?? '',
        }))
        .filter((option) => option.value),
    );
  const shieldPair = blackGuardOptions.find(
    (option) =>
      /^One-handed ·/i.test(option.label) &&
      /shield/i.test(option.label) &&
      !option.value.endsWith(':none'),
  );
  const greatWeapon = blackGuardOptions.find(
    (option) =>
      /^Two-handed ·/i.test(option.label) && option.value.endsWith(':none'),
  );
  const invalidTwoHandPairs = blackGuardOptions.filter(
    (option) =>
      /^Two-handed ·/i.test(option.label) && !option.value.endsWith(':none'),
  );
  if (!shieldPair || !greatWeapon || invalidTwoHandPairs.length)
    throw new Error(
      'Black Guard lacks a valid 1H/shield and standalone 2H choice, or exposes an invalid 2H/off-hand pair',
    );

  await weaponSelect.selectOption(shieldPair.value);
  await waitForPair();
  await page.waitForTimeout(1_200);
  const blackGuardShield = await inspectItems();
  await page.locator('.gear-preview__scene-viewport canvas').screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-black-guard-onehand-shield.png'),
  });
  await weaponSelect.selectOption(greatWeapon.value);
  await waitForTwoHand();
  await page.waitForTimeout(1_200);
  const blackGuardTwoHand = await inspectItems();
  await page.locator('.gear-preview__scene-viewport canvas').screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-black-guard-twohand.png'),
  });

  await switchCareer('RUNE_PRIEST');
  const runePriestOptions = await weaponSelect
    .locator('option')
    .evaluateAll((options) =>
      options
        .map((option) => ({
          value: option.value,
          label: option.textContent?.trim() ?? '',
        }))
        .filter((option) => option.value),
    );
  const staffChoice = runePriestOptions.find((option) =>
    option.value.startsWith('weapon-config:staff+'),
  );
  const invalidRunePriestTwoHandPairs = runePriestOptions.filter(
    (option) =>
      /^Two-handed ·/i.test(option.label) && !option.value.endsWith(':none'),
  );
  if (!staffChoice || invalidRunePriestTwoHandPairs.length)
    throw new Error(
      'Rune Priest lacks its source-defined staff choice or exposes an invalid 2H/off-hand pair',
    );
  await weaponSelect.selectOption(staffChoice.value);
  await waitForTwoHand();
  await page.waitForTimeout(1_200);
  const runePriestStaff = await inspectItems();
  await page.locator('.gear-preview__scene-viewport canvas').screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-rune-priest-staff.png'),
  });

  const result = {
    blackGuard: {
      optionCount: blackGuardOptions.length,
      shieldPair,
      greatWeapon,
      invalidTwoHandPairs,
      shield: blackGuardShield,
      twoHand: blackGuardTwoHand,
    },
    runePriest: {
      optionCount: runePriestOptions.length,
      staffChoice,
      invalidTwoHandPairs: invalidRunePriestTwoHandPairs,
      staff: runePriestStaff,
    },
    pageErrors,
    graphQLErrors,
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    Object.values(blackGuardShield).some(
      (item) => item.twoHanded !== false || !item.itemId,
    ) ||
    blackGuardTwoHand['Main Hand'].twoHanded !== true ||
    !blackGuardTwoHand['Main Hand'].itemId ||
    !blackGuardTwoHand['Off Hand'].label.includes('Empty') ||
    runePriestStaff['Main Hand'].twoHanded !== true ||
    !runePriestStaff['Main Hand'].itemId ||
    !runePriestStaff['Off Hand'].label.includes('Empty') ||
    pageErrors.length ||
    graphQLErrors.length
  ) {
    throw new Error(
      'Black Guard/Rune Priest loadouts do not match authoritative held metadata and slot rules',
    );
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
