const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  const consoleErrors = [];
  const graphqlFailures = [];
  const armourIndexResponses = [];
  let omitNextDetails = false;
  let clientArmourIndexLoaded = false;
  let weaponScaleIndexLoaded = false;
  let clientArmourIndexBatches = 0;
  let legacyArmourPages = 0;
  const renderedNpcModels = new Set();
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('response', (response) => {
    if (
      response.url().endsWith('/gear-preview/old-world-armour-index.v1.json') &&
      response.ok()
    )
      clientArmourIndexLoaded = true;
    if (
      response.url().endsWith('/gear-preview/weapon-scales.v1.json') &&
      response.ok()
    )
      weaponScaleIndexLoaded = true;
  });
  page.on('request', (request) => {
    const npcModel = /\/npcs\/(\d+)\.glb(?:\?|$)/.exec(request.url());
    if (npcModel) renderedNpcModels.add(npcModel[1]);
    const body = request.postData() ?? '';
    if (body.includes('GearPreviewClientArmourItems'))
      clientArmourIndexBatches++;
    if (body.includes('GearPreviewCareerArmorSets')) legacyArmourPages++;
  });
  page.on('response', async (response) => {
    if (!response.url().includes('/graphql') || !response.ok()) return;
    try {
      const body = await response.json();
      if (body.errors?.length)
        graphqlFailures.push(
          body.errors.map((entry) => entry.message).join('; '),
        );
      const request = response.request().postData() ?? '';
      if (request.includes('GearPreviewClientArmourItems')) {
        const payload = JSON.parse(request);
        const ids = payload.variables?.ids ?? [];
        const nodes = body.data?.items?.nodes ?? [];
        const returned = new Set(nodes.map((item) => item.id));
        armourIndexResponses.push({
          requested: ids.length,
          returned: nodes.length,
          missing: ids.filter((id) => !returned.has(id)),
        });
      }
    } catch {
      /* Ignore non-JSON responses. */
    }
  });
  await page.route('**/graphql', async (route) => {
    const body = route.request().postData() ?? '';
    if (omitNextDetails && body.includes('GetGearPreviewItems')) {
      omitNextDetails = false;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: { items: { nodes: [] } } }),
      });
      return;
    }
    await route.continue();
  });
  await page.goto(
    'http://127.0.0.1:4176/character/645193/gear-preview#gearpreview=animate=0',
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  await page.locator('#gear-career').selectOption('SHADOW_WARRIOR');
  const weaponSelect = page.locator('#gear-weapon-set-choice');
  await page.waitForFunction(
    () => {
      const select = document.querySelector('#gear-weapon-set-choice');
      return (
        select instanceof HTMLSelectElement &&
        !select.disabled &&
        [...select.options].some((option) =>
          option.textContent?.startsWith('Ranged · '),
        )
      );
    },
    { timeout: 90_000 },
  );
  const weaponOptionLabels = await weaponSelect
    .locator('option')
    .allTextContents();
  const meleeOption = await weaponSelect
    .locator('option')
    .evaluateAll(
      (options) =>
        options.find((option) =>
          /^(?:Melee|1h|2h) · /.test(option.textContent ?? ''),
        )?.value,
    );
  if (!meleeOption)
    throw new Error(
      'No mapped melee configuration was available for Shadow Warrior',
    );
  await weaponSelect.selectOption(meleeOption);
  await page
    .getByText(/Loaded .*compatible pieces; ranged weapon preserved/i)
    .waitFor({ timeout: 30_000 });
  await page.waitForFunction(
    () =>
      document.querySelector('[aria-label="Main hand:"]') ||
      [...document.querySelectorAll('.gear-preview__slot-select')].some(
        (slot) => slot.getAttribute('aria-label')?.startsWith('Main Hand:'),
      ),
  );
  const mainBefore = await page
    .getByRole('button', { name: /^Main Hand:/ })
    .getAttribute('aria-label');
  const offBefore = await page
    .getByRole('button', { name: /^Off Hand:/ })
    .getAttribute('aria-label');
  const rangedOption = await weaponSelect
    .locator('option')
    .evaluateAll(
      (options) =>
        options.find((option) => option.textContent?.startsWith('Ranged · '))
          ?.value,
    );
  if (!rangedOption)
    throw new Error('No ranged-only option was available for Shadow Warrior');
  await weaponSelect.selectOption(rangedOption);
  await page
    .getByText(/Loaded .*compatible pieces; melee weapons preserved/i)
    .waitFor({ timeout: 30_000 });
  const mainAfter = await page
    .getByRole('button', { name: /^Main Hand:/ })
    .getAttribute('aria-label');
  const offAfter = await page
    .getByRole('button', { name: /^Off Hand:/ })
    .getAttribute('aria-label');
  const rangedAfter = await page
    .getByRole('button', { name: /^Ranged:/ })
    .getAttribute('aria-label');
  await page
    .locator('details.gear-preview__dresser-section')
    .filter({ hasText: 'Backdrop and view' })
    .locator('summary')
    .click();
  const stanceSelect = page.locator('#gear-stance');
  await page.waitForFunction(
    () => {
      const select = document.querySelector('#gear-stance');
      return (
        select instanceof HTMLSelectElement &&
        !select.disabled &&
        [...select.options].some((option) => option.value === 'ar')
      );
    },
    undefined,
    { timeout: 30_000 },
  );
  const meleeStance = await stanceSelect.inputValue();
  if (!meleeStance || meleeStance === 'ar' || meleeStance === 'un')
    throw new Error(`No mapped melee pose was resolved (${meleeStance})`);
  await stanceSelect.selectOption('ar');
  await page.waitForTimeout(900);
  const archeryStance = await stanceSelect.inputValue();
  const archeryCanvas = await page
    .locator('canvas')
    .screenshot({ animations: 'disabled' });
  await page.screenshot({
    path: 'C:/Users/Trevor/AppData/Local/Temp/gear-preview-shadow-archery.png',
  });
  const slotsInArchery = await Promise.all(
    ['Main Hand', 'Off Hand', 'Ranged'].map(async (slot) => [
      slot,
      await page
        .getByRole('button', { name: new RegExp(`^${slot}:`) })
        .getAttribute('aria-label'),
    ]),
  );
  await stanceSelect.selectOption(meleeStance);
  await page.waitForTimeout(900);
  const meleeCanvas = await page
    .locator('canvas')
    .screenshot({ animations: 'disabled' });
  await page.screenshot({
    path: 'C:/Users/Trevor/AppData/Local/Temp/gear-preview-shadow-melee.png',
  });
  const slotsInMelee = await Promise.all(
    ['Main Hand', 'Off Hand', 'Ranged'].map(async (slot) => [
      slot,
      await page
        .getByRole('button', { name: new RegExp(`^${slot}:`) })
        .getAttribute('aria-label'),
    ]),
  );

  const armourSelect = page.locator('#gear-armor-set-choice');
  await page.waitForFunction(
    () => {
      const select = document.querySelector('#gear-armor-set-choice');
      return (
        select instanceof HTMLSelectElement &&
        (!select.disabled ||
          [...select.options].some((option) =>
            option.textContent?.includes('failed to load'),
          ))
      );
    },
    undefined,
    { timeout: 90_000 },
  );
  if (await armourSelect.isDisabled()) {
    console.log(
      JSON.stringify(
        {
          debug: 'armour selector failed',
          message: await page.locator('[role="status"]').allTextContents(),
          options: await armourSelect.locator('option').allTextContents(),
          clientArmourIndexLoaded,
          clientArmourIndexBatches,
          legacyArmourPages,
          armourIndexResponses,
          errors,
          consoleErrors,
          graphqlFailures,
        },
        null,
        2,
      ),
    );
    throw new Error('Indexed armour catalogue failed to load');
  }
  const catalogueNoticeBefore = await page
    .locator('.gear-preview__catalogue-note small')
    .textContent()
    .catch(() => '');
  const armourOptionLabels = await armourSelect
    .locator('option')
    .allTextContents();
  const modernSetCoverage = Object.fromEntries(
    ['Sovereign', 'Warlord', 'Invader', 'Victorious', 'Triumphant'].map(
      (name) => [
        name,
        armourOptionLabels.some((label) =>
          label.toLowerCase().includes(name.toLowerCase()),
        ),
      ],
    ),
  );
  const armorBefore = await Promise.all(
    ['Helm', 'Shoulder', 'Back', 'Body', 'Gloves', 'Belt', 'Boots'].map(
      async (slot) => [
        slot,
        await page
          .getByRole('button', { name: new RegExp(`^${slot}:`) })
          .getAttribute('aria-label'),
      ],
    ),
  );
  const armorOption = await armourSelect
    .locator('option')
    .evaluateAll((options) => options.find((option) => option.value)?.value);
  if (!armorOption)
    throw new Error('No armour set was available for hydration failure check');
  omitNextDetails = true;
  await armourSelect.selectOption(armorOption);
  await page
    .getByText(/Could not load .*current equipment was kept/i)
    .waitFor({ timeout: 30_000 });
  const armorAfter = await Promise.all(
    ['Helm', 'Shoulder', 'Back', 'Body', 'Gloves', 'Belt', 'Boots'].map(
      async (slot) => [
        slot,
        await page
          .getByRole('button', { name: new RegExp(`^${slot}:`) })
          .getAttribute('aria-label'),
      ],
    ),
  );
  await page.screenshot({
    path: 'C:/Users/Trevor/AppData/Local/Temp/gear-preview-set-integrity.png',
  });
  const result = {
    career: 'SHADOW_WARRIOR',
    clientArmourIndexLoaded,
    weaponScaleIndexLoaded,
    renderedNpcModels: [...renderedNpcModels],
    clientArmourIndexBatches,
    legacyArmourPages,
    armourOptions: await armourSelect.locator('option').count(),
    modernSetCoverage,
    careerWeaponTypes: {
      hasMeleeChoice: weaponOptionLabels.some((label) =>
        /^(?:Melee|1h|2h) · /.test(label),
      ),
      hasRangedChoice: weaponOptionLabels.some((label) =>
        label.startsWith('Ranged · '),
      ),
    },
    unresolvedAndExcludedCandidates: catalogueNoticeBefore,
    catalogueNotice: await page.locator('[role="status"]').allTextContents(),
    rangedSelectionPreservedMelee:
      mainBefore === mainAfter && offBefore === offAfter,
    rangedSelectionUpdatedRangedSlot: rangedAfter?.includes(
      'Click for equipment options.',
    ),
    rangedSlot: rangedAfter,
    meleeStance,
    archeryStance,
    weaponPoseChangedCanvas: !archeryCanvas.equals(meleeCanvas),
    equipmentUnchangedAcrossPoses:
      JSON.stringify(slotsInArchery) === JSON.stringify(slotsInMelee),
    incompleteHydrationPreservedEquipment:
      JSON.stringify(armorBefore) === JSON.stringify(armorAfter),
    pageErrors: errors,
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    !clientArmourIndexLoaded ||
    !weaponScaleIndexLoaded ||
    !renderedNpcModels.has('1010') ||
    clientArmourIndexBatches < 1 ||
    legacyArmourPages !== 0 ||
    result.armourOptions < 2 ||
    Object.values(modernSetCoverage).some((covered) => !covered) ||
    result.unresolvedAndExcludedCandidates !==
      (await page
        .locator('.gear-preview__catalogue-note small')
        .textContent()
        .catch(() => '')) ||
    !result.rangedSelectionPreservedMelee ||
    !result.rangedSelectionUpdatedRangedSlot ||
    result.archeryStance !== 'ar' ||
    !result.weaponPoseChangedCanvas ||
    !result.equipmentUnchangedAcrossPoses ||
    !result.incompleteHydrationPreservedEquipment ||
    errors.length
  )
    process.exitCode = 2;
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
