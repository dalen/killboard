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
const heldModels = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/held-models.json'),
    'utf8',
  ),
).models;
const catalogue = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/catalogues/v1/SQUIG_HERDER.json'),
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
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  await canvas.waitFor({ state: 'visible', timeout: 60_000 });
  await page.locator('#gear-career').selectOption('SQUIG_HERDER');
  const weaponSelect = page.locator('#gear-weapon-set-choice');
  await page.waitForFunction(
    () => {
      const select = document.querySelector('#gear-weapon-set-choice');
      return (
        document.querySelector('#gear-career')?.value === 'SQUIG_HERDER' &&
        select instanceof HTMLSelectElement &&
        !select.disabled &&
        select.options.length > 2
      );
    },
    undefined,
    { timeout: 90_000 },
  );
  await page.waitForFunction(
    () => {
      const armor = document.querySelector('#gear-armor-set-choice');
      const body =
        [...document.querySelectorAll('.gear-preview__slot-select')]
          .find((button) =>
            button.getAttribute('aria-label')?.startsWith('Body:'),
          )
          ?.getAttribute('aria-label') ?? '';
      return (
        armor instanceof HTMLSelectElement &&
        !!armor.value &&
        body.startsWith('Body:') &&
        !body.includes('Empty')
      );
    },
    undefined,
    { timeout: 45_000 },
  );
  await page.waitForTimeout(1_200);
  const options = await weaponSelect.locator('option').evaluateAll((entries) =>
    entries
      .map((option) => ({
        value: option.value,
        label: option.textContent?.trim() ?? '',
      }))
      .filter((option) => option.value),
  );
  const mainId = (option) => option.value.split(':')[2];
  const bowOption = options.find(
    (option) =>
      option.label.startsWith('Ranged · ') &&
      catalogue.weapons.find((item) => item.id === mainId(option))?.type ===
        'BOW',
  );
  const spearOption = options.find(
    (option) =>
      option.value.startsWith('weapon-config:main-SPEAR+') &&
      option.value.endsWith(':none'),
  );
  const twoHandOptions = options.filter((option) =>
    /^Two-handed ·/.test(option.label),
  );
  if (!bowOption || !spearOption || twoHandOptions.length)
    throw new Error(
      `Squig Herder bow/spear source config is missing or unsupported 2H weapons are exposed (${options.length} options, bow=${Boolean(bowOption)}, spear=${Boolean(spearOption)}, 2H=${twoHandOptions.length})`,
    );

  const bowItem = catalogue.weapons.find(
    (item) => item.id === mainId(bowOption),
  );
  const spearItem = catalogue.weapons.find(
    (item) => item.id === mainId(spearOption),
  );
  const bowMeta = heldMetadata[bowItem.id];
  const spearMeta = heldMetadata[spearItem.id];
  if (
    bowMeta?.[3] !== 12 ||
    bowMeta?.[2] !== 7 ||
    bowMeta?.[4] !== false ||
    bowMeta?.[0] !== 128 ||
    spearMeta?.[3] !== 10 ||
    spearMeta?.[4] !== false ||
    spearItem.type !== 'SPEAR'
  ) {
    throw new Error(
      'Squig Herder bow/spear catalog rows differ from the expected source-backed held metadata',
    );
  }

  await weaponSelect.selectOption(bowOption.value);
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('.gear-preview__slot-select')].some(
        (button) =>
          button.getAttribute('aria-label')?.startsWith('Ranged:') &&
          !button.getAttribute('aria-label')?.includes('Empty'),
      ),
    undefined,
    { timeout: 30_000 },
  );
  await page.waitForFunction(
    () =>
      document.querySelector('#gear-stance') instanceof HTMLSelectElement &&
      !document.querySelector('#gear-stance').disabled,
    undefined,
    { timeout: 30_000 },
  );
  const stance = page.locator('#gear-stance');
  const stanceSection = page
    .locator('details.gear-preview__dresser-section')
    .filter({ hasText: 'Backdrop and view' });
  if (!(await stance.isVisible()))
    await stanceSection.locator('summary').click();
  const stances = await stance
    .locator('option')
    .evaluateAll((entries) => entries.map((option) => option.value));
  if (!stances.includes('ar'))
    throw new Error(
      `Squig Herder has no archery stance in the current preview (${stances.join(',')})`,
    );
  await stance.selectOption('ar');
  await page.waitForTimeout(1_000);
  const rangedLabel = await page
    .getByRole('button', { name: /^Ranged:/ })
    .getAttribute('aria-label');
  const rangedName = rangedLabel.match(/^Ranged: (.*?)\. /)?.[1];
  const equippedBow = apiItems.find((item) => item.name === rangedName);
  const equippedBowMeta = equippedBow && heldMetadata[equippedBow.id];
  const bowModel =
    equippedBow?.modelId == null ? undefined : heldModels[equippedBow.modelId];
  await canvas.screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-squig-herder-bow-drawn.png'),
  });
  const drawn = await canvas.screenshot();
  const canvasBox = await canvas.boundingBox();
  await page.mouse.move(
    canvasBox.x + canvasBox.width * 0.48,
    canvasBox.y + canvasBox.height * 0.5,
  );
  await page.mouse.down();
  await page.mouse.move(
    canvasBox.x + canvasBox.width * 0.9,
    canvasBox.y + canvasBox.height * 0.5,
    { steps: 12 },
  );
  await page.mouse.up();
  await page.waitForTimeout(500);
  await canvas.screenshot({
    path: path.join(
      os.tmpdir(),
      'gear-preview-squig-herder-bow-drawn-rear.png',
    ),
  });
  const glbCountAfterBow = glbResponses.length;
  await stance.selectOption(
    stances.find((value) => ['hw', 'hws', 'prop'].includes(value)),
  );
  await page.waitForTimeout(1_000);
  const stowed = await canvas.screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-squig-herder-bow-stowed.png'),
  });
  await canvas.screenshot({
    path: path.join(
      os.tmpdir(),
      'gear-preview-squig-herder-bow-stowed-rear.png',
    ),
  });
  const rangedLabelAfterStow = await page
    .getByRole('button', { name: /^Ranged:/ })
    .getAttribute('aria-label');

  await weaponSelect.selectOption(spearOption.value);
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
  await page.waitForTimeout(1_000);
  const labels = await page
    .locator('.gear-preview__slot-select')
    .evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute('aria-label') ?? ''),
    );
  const mainLabel = labels.find((label) => label.startsWith('Main Hand:'));
  const mainName = mainLabel.match(/^Main Hand: (.*?)\. /)?.[1];
  const equippedSpear = apiItems.find((item) => item.name === mainName);
  const spearRendered = await canvas.screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-squig-herder-spear.png'),
  });
  await canvas.screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-squig-herder-spear-rear.png'),
  });
  const result = {
    options: options.length,
    snapshotWeapons: catalogue.weapons.length,
    snapshotTwoHandOptions: twoHandOptions.length,
    bow: {
      option: bowOption.label,
      itemId: bowItem.id,
      modelId: bowItem.modelId,
      heldMetadata: bowMeta,
      equippedLabel: rangedLabel,
      equippedId: equippedBow?.id,
      equippedMetadata: equippedBowMeta,
      heldModel: bowModel && {
        nifName: bowModel.nifName,
        skeletonHeld: bowModel.skeletonHeld,
        skeletonStowed: bowModel.skeletonStowed,
      },
      stanceAfterStow: await stance.inputValue(),
      rangedLabelAfterStow,
      canvasChanged: !drawn.equals(stowed),
      glbResponses: glbResponses.slice(0, glbCountAfterBow),
    },
    spear: {
      option: spearOption.label,
      itemId: spearItem.id,
      modelId: spearItem.modelId,
      heldMetadata: spearMeta,
      equippedLabel: mainLabel,
      equippedId: equippedSpear?.id,
    },
    pageErrors,
    graphQLErrors,
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    equippedBow?.id !== bowItem.id ||
    equippedBowMeta?.[3] !== 12 ||
    !bowModel ||
    !result.bow.canvasChanged ||
    !rangedLabelAfterStow.includes(bowItem.name) ||
    equippedSpear?.id !== spearItem.id ||
    spearMeta?.[3] !== 10 ||
    !labels.some(
      (label) => label.startsWith('Off Hand:') && label.includes('Empty'),
    ) ||
    pageErrors.length ||
    graphQLErrors.length
  )
    throw new Error(
      'Squig Herder bow/spear slot, stow, identity, or rendered state verification failed',
    );
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
