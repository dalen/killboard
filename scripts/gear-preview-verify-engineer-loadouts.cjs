const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.join(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const catalogue = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/catalogues/v1/ENGINEER.json'),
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

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const graphQLErrors = [];
  const apiItems = [];
  const glbResponses = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('response', async (response) => {
    if (
      response.url().includes('/art/equipment/') &&
      response.url().toLowerCase().endsWith('.glb')
    )
      glbResponses.push({ url: response.url(), status: response.status() });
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
  await page.locator('#gear-career').selectOption('ENGINEER');
  const weaponSelect = page.locator('#gear-weapon-set-choice');
  await page.waitForFunction(
    () => {
      const select = document.querySelector('#gear-weapon-set-choice');
      return (
        document.querySelector('#gear-career')?.value === 'ENGINEER' &&
        select instanceof HTMLSelectElement &&
        !select.disabled &&
        select.options.length > 2
      );
    },
    undefined,
    { timeout: 90000 },
  );
  await page.waitForTimeout(1600);

  const options = await weaponSelect.locator('option').evaluateAll((entries) =>
    entries
      .map((option) => ({
        value: option.value,
        label: option.textContent?.trim() ?? '',
      }))
      .filter((option) => option.value),
  );
  const itemFor = (id) =>
    catalogue.weapons.find((item) => item.id === String(id));
  const hammer = itemFor(322);
  const gun = itemFor(321);
  if (
    !hammer ||
    hammer.type !== 'HAMMER' ||
    !hammer.careerRestriction?.includes('ENGINEER')
  )
    throw new Error(
      `Expected source-backed Engineer hammer missing: ${JSON.stringify(hammer)}`,
    );
  if (
    !gun ||
    gun.type !== 'GUN' ||
    !gun.careerRestriction?.includes('ENGINEER')
  )
    throw new Error(
      `Expected source-backed Engineer gun missing: ${JSON.stringify(gun)}`,
    );
  const hammerMeta = heldMetadata[hammer.id];
  const gunMeta = heldMetadata[gun.id];
  const hammerModel = heldModels[hammer.modelId];
  const gunModel = heldModels[gun.modelId];
  if (
    !hammerMeta ||
    hammerMeta[2] !== 3 ||
    hammerMeta[3] !== 10 ||
    hammerMeta[4] !== false
  )
    throw new Error(
      `Hammer item does not match authoritative Engineer Main Hand metadata: ${JSON.stringify({ hammer, hammerMeta })}`,
    );
  if (!gunMeta || gunMeta[2] !== 9 || gunMeta[3] !== 12 || gunMeta[4] !== false)
    throw new Error(
      `Gun item does not match authoritative Engineer ranged metadata: ${JSON.stringify({ gun, gunMeta })}`,
    );
  if (
    hammerModel?.skeletonHeld == null ||
    hammerModel?.skeletonStowed == null ||
    gunModel?.skeletonHeld == null ||
    gunModel?.skeletonStowed == null
  )
    throw new Error(
      'Expected Engineer weapon held/stowed model mappings are incomplete',
    );

  const optionFor = (item) =>
    options.find((option) => option.value.split(':')[2] === item.id);
  const hammerOption = optionFor(hammer);
  const gunOption = optionFor(gun);
  if (!hammerOption || !gunOption)
    throw new Error(
      `Expected Engineer hammer/gun configurations missing: ${JSON.stringify({ optionCount: options.length, hammerOption, gunOption })}`,
    );
  const unsupportedConfigs = options.filter((option) => {
    const configKey = option.value.split(':')[1] ?? '';
    return configKey.startsWith('great-') || Boolean(configKey.split('+')[1]);
  });
  if (unsupportedConfigs.length)
    throw new Error(
      `Engineer exposes an unsupported offhand/great-weapon pairing: ${JSON.stringify(unsupportedConfigs.slice(0, 20))}`,
    );

  const equipAndInspect = async (item, option, expectedSlot) => {
    await weaponSelect.selectOption(option.value);
    await page.waitForFunction(
      ({ slot, name }) =>
        [...document.querySelectorAll('.gear-preview__slot-select')].some(
          (button) =>
            (button.getAttribute('aria-label') ?? '').startsWith(
              `${slot}: ${name}.`,
            ),
        ),
      { slot: expectedSlot, name: item.name },
      { timeout: 45000 },
    );
    // Give async model, armour and character-part updates time to settle before capture.
    await page.waitForTimeout(1800);
    const labels = await page
      .locator('.gear-preview__slot-select')
      .evaluateAll((buttons) =>
        buttons.map((button) => button.getAttribute('aria-label') ?? ''),
      );
    const slotLabel = labels.find((label) =>
      label.startsWith(`${expectedSlot}:`),
    );
    if (!slotLabel?.startsWith(`${expectedSlot}: ${item.name}.`))
      throw new Error(
        `${item.name} did not populate ${expectedSlot}: ${JSON.stringify(labels)}`,
      );
    if (
      expectedSlot === 'Main Hand' &&
      !labels.some(
        (label) => label.startsWith('Off Hand:') && label.includes('Empty'),
      )
    )
      throw new Error('Engineer hammer loadout did not leave Off Hand empty');
    const apiItem = apiItems.find((row) => String(row.id) === item.id);
    if (apiItem?.name !== item.name)
      throw new Error(
        `Selected rendered slot item did not resolve to its API identity: ${JSON.stringify({ item, apiItem })}`,
      );
    const screenshot = path.join(
      os.tmpdir(),
      `gear-preview-engineer-${expectedSlot.toLowerCase().replaceAll(' ', '-')}.png`,
    );
    await canvas.screenshot({ path: screenshot });
    return {
      option: option.label,
      id: item.id,
      name: item.name,
      modelId: item.modelId,
      heldMetadata: expectedSlot === 'Main Hand' ? hammerMeta : gunMeta,
      heldModel: {
        nifName:
          expectedSlot === 'Main Hand' ? hammerModel.nifName : gunModel.nifName,
        skeletonHeld:
          expectedSlot === 'Main Hand'
            ? hammerModel.skeletonHeld
            : gunModel.skeletonHeld,
        skeletonStowed:
          expectedSlot === 'Main Hand'
            ? hammerModel.skeletonStowed
            : gunModel.skeletonStowed,
      },
      equippedSlot: expectedSlot,
      screenshot,
    };
  };

  const hammerResult = await equipAndInspect(hammer, hammerOption, 'Main Hand');
  const gunResult = await equipAndInspect(gun, gunOption, 'Ranged');
  const loadedAssets = [
    ...new Set(
      glbResponses
        .filter((response) => response.status === 200)
        .map((response) => response.url),
    ),
  ];
  const result = {
    career: await page.locator('#gear-career').inputValue(),
    optionCount: options.length,
    unsupportedPairOptions: unsupportedConfigs,
    hammer: hammerResult,
    gun: gunResult,
    successfulGearAssets: loadedAssets,
    pageErrors,
    graphQLErrors,
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    result.career !== 'ENGINEER' ||
    pageErrors.length ||
    graphQLErrors.length ||
    loadedAssets.length < 2
  )
    throw new Error(
      'Engineer configuration, render, asset loading, or browser/API validation failed',
    );
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
