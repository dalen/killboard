const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.join(__dirname, '..');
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
const heldBoneName = (index, slot, stowed) => {
  const mapped = {
    2: 'Attach_Offhand',
    3: 'Attach_Shield',
    4: 'Stow_Mainhand',
    5: 'Stow_Offhand',
    6: 'Stow_Shield',
    7: 'Stow_BackL',
    8: 'Stow_BackR',
  };
  if (mapped[index]) return mapped[index];
  return stowed
    ? {
        MAIN_HAND: 'Stow_Mainhand',
        OFF_HAND: 'Stow_Offhand',
        RANGED_WEAPON: 'Stow_BackL',
      }[slot]
    : {
        MAIN_HAND: 'Attach_Mainhand',
        OFF_HAND: 'Attach_Offhand',
        RANGED_WEAPON: 'Attach_Mainhand',
      }[slot];
};

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const glbResponses = [];
  const apiItems = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('response', async (response) => {
    if (
      response.url().includes('/art/equipment/') &&
      response.url().endsWith('.glb')
    )
      glbResponses.push({ url: response.url(), status: response.status() });
    if (!response.url().includes('/graphql')) return;
    try {
      const payload = await response.json();
      const payloads = Array.isArray(payload) ? payload : [payload];
      for (const operationResult of payloads)
        apiItems.push(...(operationResult.data?.items?.nodes ?? []));
    } catch {
      /* Ignore unrelated or non-JSON requests. */
    }
  });
  await page.goto(
    'http://127.0.0.1:4176/character/645193/gear-preview#gearpreview=animate=0',
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 60_000 });
  await page.locator('#gear-career').selectOption('ENGINEER');
  const weaponSelect = page.locator('#gear-weapon-set-choice');
  await page.waitForFunction(
    () => {
      const select = document.querySelector('#gear-weapon-set-choice');
      return (
        document.querySelector('#gear-career')?.value === 'ENGINEER' &&
        select instanceof HTMLSelectElement &&
        !select.disabled &&
        [...select.options].some((option) =>
          option.textContent?.startsWith('Ranged · '),
        )
      );
    },
    undefined,
    { timeout: 90_000 },
  );
  const rangedValue = await weaponSelect
    .locator('option')
    .evaluateAll(
      (options) =>
        options.find((option) => option.textContent?.startsWith('Ranged · '))
          ?.value,
    );
  await weaponSelect.selectOption(rangedValue);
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
  await page.waitForTimeout(800);
  const rangedLabel = await page
    .getByRole('button', { name: /^Ranged:/ })
    .getAttribute('aria-label');
  const rangedName = rangedLabel.match(/^Ranged: (.*?)\. /)?.[1];
  const item = apiItems.find((entry) => entry.name === rangedName);
  const model = item?.modelId == null ? undefined : heldModels[item.modelId];
  if (!item || !model)
    throw new Error(
      'Engineer ranged item did not resolve through the authorized item and ObjectCsv/ItemNif maps',
    );

  const stanceSection = page
    .locator('details.gear-preview__dresser-section')
    .filter({ hasText: 'Backdrop and view' });
  if (!(await page.locator('#gear-stance').isVisible()))
    await stanceSection.locator('summary').click();
  const stanceSelect = page.locator('#gear-stance');
  await page.waitForFunction(
    () =>
      document.querySelector('#gear-stance') instanceof HTMLSelectElement &&
      !document.querySelector('#gear-stance').disabled,
    undefined,
    { timeout: 30_000 },
  );
  const stances = await stanceSelect
    .locator('option')
    .evaluateAll((options) => options.map((option) => option.value));
  if (!stances.includes('ar'))
    throw new Error(
      `Engineer ranged item has no archery stance: ${stances.join(',')}`,
    );
  const meleeStance = stances.find((stance) =>
    ['hw', 'hws', 'prop'].includes(stance),
  );
  if (!meleeStance)
    throw new Error(
      `Engineer has no non-ranged stance for stow test: ${stances.join(',')}`,
    );
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  await stanceSelect.selectOption('ar');
  const archeryStance = await stanceSelect.inputValue();
  await page.waitForTimeout(800);
  const drawn = await canvas.screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-engineer-ranged-drawn.png'),
  });
  await page.screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-engineer-ranged-drawn-full.png'),
  });
  await stanceSelect.selectOption(meleeStance);
  const nonRangedStance = await stanceSelect.inputValue();
  await page.waitForTimeout(800);
  const stowed = await canvas.screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-engineer-ranged-stowed.png'),
  });
  const mainHandLabel = await page
    .getByRole('button', { name: /^Main Hand:/ })
    .getAttribute('aria-label');
  const mainHandName = mainHandLabel.match(/^Main Hand: (.*?)\. /)?.[1];
  const mainHandItem = apiItems.find((entry) => entry.name === mainHandName);
  const mainHandModel =
    mainHandItem?.modelId == null
      ? undefined
      : heldModels[mainHandItem.modelId];
  const stowedRearScreenshot = path.join(
    os.tmpdir(),
    'gear-preview-engineer-ranged-stowed-rear.png',
  );
  const bounds = await canvas.boundingBox();
  if (bounds) {
    await page.mouse.move(
      bounds.x + bounds.width / 2,
      bounds.y + bounds.height / 2,
    );
    await page.mouse.down();
    await page.mouse.move(
      bounds.x + bounds.width * 0.78,
      bounds.y + bounds.height / 2,
      { steps: 12 },
    );
    await page.mouse.up();
    await page.waitForTimeout(500);
    await canvas.screenshot({ path: stowedRearScreenshot });
  }
  const result = {
    career: await page.locator('#gear-career').inputValue(),
    bodyRaceSkeleton: {
      careerRace: 'Dwarf (1)',
      body: 'dwm',
      skeleton: 'dwm_skeleton',
      basePlayerModelId: '1001',
    },
    playerWeaponScale:
      weaponScales.weaponScaleByCreatureModel['1001'] ?? weaponScales.default,
    rangedLabel,
    item: { id: item.id, name: item.name, modelId: item.modelId },
    model: {
      nifName: model.nifName,
      skeletonHeld: model.skeletonHeld,
      skeletonStowed: model.skeletonStowed,
      heldNode: heldBoneName(model.skeletonHeld, 'RANGED_WEAPON', false),
      stowedNode: heldBoneName(model.skeletonStowed, 'RANGED_WEAPON', true),
    },
    preservedMainHand: {
      label: mainHandLabel,
      item: mainHandItem && {
        id: mainHandItem.id,
        name: mainHandItem.name,
        modelId: mainHandItem.modelId,
      },
      stowedNode:
        mainHandModel &&
        heldBoneName(mainHandModel.skeletonStowed, 'MAIN_HAND', true),
    },
    assetResponses: glbResponses,
    archeryStance,
    nonRangedStance,
    canvasChangedBetweenDrawnAndStowed: !drawn.equals(stowed),
    stowedRearScreenshot,
    pageErrors,
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    result.playerWeaponScale !== 1.1 ||
    archeryStance !== 'ar' ||
    nonRangedStance !== meleeStance ||
    !result.model.stowedNode?.startsWith('Stow_') ||
    !mainHandModel ||
    !result.preservedMainHand.stowedNode?.startsWith('Stow_') ||
    !glbResponses.some(
      (response) =>
        response.status === 200 &&
        response.url
          .toLowerCase()
          .endsWith('/' + model.nifName.toLowerCase() + '.glb'),
    ) ||
    !result.canvasChangedBetweenDrawnAndStowed ||
    pageErrors.length
  ) {
    throw new Error(
      'Dwarf ranged held/stowed render did not match source model, scale or pose expectations',
    );
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
