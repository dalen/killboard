const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');
const fs = require('node:fs');
const crypto = require('node:crypto');

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  const metadataResponses = [];
  const besiegerResults = {};
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    if (response.url().includes('/gear-preview/held-item-metadata.v1.json'))
      metadataResponses.push(response.status());
  });
  page.on('response', async (response) => {
    const request = response.request();
    let operations = [];
    try {
      const body = request.postDataJSON();
      operations = Array.isArray(body) ? body : [body];
    } catch {
      return;
    }
    const operation = operations.find(
      (entry) => entry?.operationName === 'SearchGearPreviewBesiegerWeapons',
    );
    if (!operation) return;
    try {
      const responsePayload = await response.json();
      const payloads = Array.isArray(responsePayload)
        ? responsePayload
        : [responsePayload];
      const payload = payloads.find(
        (entry) => entry?.data?.items || entry?.errors?.length,
      );
      besiegerResults[operation.variables?.career] = {
        rows: (payload?.data?.items?.nodes ?? []).map((item) => ({
          id: item.id,
          name: item.name,
          slot: item.slot,
        })),
        errors: payload?.errors?.map((error) => error.message) ?? [],
      };
    } catch {
      besiegerResults[operation.variables?.career] = {
        rows: [],
        errors: ['Unable to parse GraphQL response'],
      };
    }
  });
  await page.goto(
    'http://127.0.0.1:4176/character/645193/gear-preview#gearpreview=animate=0',
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 60_000 });
  const weaponSelect = page.locator('#gear-weapon-set-choice');
  const careerSelect = page.locator('#gear-career');
  const authoritativeMetadata = await page.evaluate(
    async () =>
      (await (await fetch('/gear-preview/held-item-metadata.v1.json')).json())
        .items,
  );
  await page.waitForFunction(
    () => document.querySelectorAll('.gear-preview__slot-select').length > 0,
  );
  const originalCareer = await careerSelect.inputValue();
  const originalSlotLabels = await page
    .locator('.gear-preview__slot-select')
    .evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute('aria-label')),
    );
  const careerResults = [];
  let oneHandPairApplied = false;
  let ironbreakerPairApplied = false;
  let witchHunterDualWieldApplied = false;
  let twoHanderClearedOffHand = false;
  let appliedOneHandPairLabel = '';
  let rangedSetApplied = false;
  let rangedPoseHashes = {};
  let meleeScreenshots = {};
  for (const [career, expected] of [
    ['KNIGHT_OF_THE_BLAZING_SUN', { pair: true, twoHanded: true }],
    ['IRON_BREAKER', { pair: true, twoHanded: true, besiegerPreset: true }],
    ['WITCH_HUNTER', { pair: true, dualWield: true, besiegerPreset: true }],
    ['SHADOW_WARRIOR', { ranged: true, besiegerPreset: true }],
  ]) {
    if ((await careerSelect.inputValue()) !== career)
      await careerSelect.selectOption(career);
    await page.waitForFunction(
      () => {
        const select = document.querySelector('#gear-weapon-set-choice');
        return select && !select.disabled && select.options.length > 1;
      },
      null,
      { timeout: 60_000 },
    );
    await page.waitForFunction(
      () => {
        const status =
          document.querySelector('.gear-preview__dresser [role="status"]')
            ?.textContent ?? '';
        return status !== '' && !status.startsWith('Loading this career');
      },
      null,
      { timeout: 45_000 },
    );
    const options = await weaponSelect.locator('option').evaluateAll((nodes) =>
      nodes.map((option) => ({
        label: option.textContent.trim(),
        value: option.value,
      })),
    );
    const optionLabels = options.map(({ label }) => label);
    const selectedDefaultValue = await weaponSelect.inputValue();
    const selectedDefaultLabel = (
      (await weaponSelect.locator('option:checked').textContent()) ?? ''
    ).trim();
    if (
      expected.besiegerPreset &&
      !selectedDefaultLabel.startsWith('Besieger ·')
    ) {
      throw new Error(
        `${career}: career switch did not select the metadata-validated Besieger preset (selected: ${selectedDefaultLabel})`,
      );
    }
    const defaultIds =
      /^besieger-[A-Z_]+-(\d+)(?:-(\d+))?$/
        .exec(selectedDefaultValue)
        ?.slice(1)
        .filter(Boolean) ?? [];
    const slotLabels = await page
      .locator('.gear-preview__slot-select')
      .evaluateAll((buttons) =>
        buttons.map((button) => button.getAttribute('aria-label')),
      );
    const initialHeldSlotLabels = slotLabels.filter(
      (label) =>
        label?.startsWith('Main Hand:') ||
        label?.startsWith('Off Hand:') ||
        label?.startsWith('Ranged:'),
    );
    let appliedPairSlots = [];
    const offHandLabel =
      slotLabels.find((label) => label?.startsWith('Off Hand:')) ?? '';
    const mainHandMetadata = defaultIds[0]
      ? authoritativeMetadata[defaultIds[0]]
      : undefined;
    const offHandMetadata = defaultIds[1]
      ? authoritativeMetadata[defaultIds[1]]
      : undefined;
    const defaultHandednessValid =
      defaultIds.length === 0 ||
      (Boolean(mainHandMetadata) &&
        (offHandMetadata
          ? !mainHandMetadata[4] &&
            !offHandMetadata[4] &&
            !offHandLabel.includes('Empty')
          : !mainHandMetadata[4] || offHandLabel.includes('Empty')));
    if (!defaultHandednessValid)
      throw new Error(
        `${career}: automatic Besieger configuration conflicts with authoritative handedness data`,
      );
    if (
      expected.besiegerPreset &&
      initialHeldSlotLabels.every((label) => label.includes('Empty'))
    ) {
      throw new Error(
        `${career}: automatic Besieger selection left all held slots empty`,
      );
    }
    const validOneHandPair = options.some(
      ({ label, value }) =>
        /^One-handed ·/.test(label) && !value.endsWith(':none'),
    );
    const invalidTwoHandPair = options.some(
      ({ label, value }) =>
        /^Two-handed ·/.test(label) && !value.endsWith(':none'),
    );
    const twoHandedSolo = options.some(
      ({ label, value }) =>
        /^Two-handed ·/.test(label) && value.endsWith(':none'),
    );
    const dualWieldPair = options.some(
      ({ value }) =>
        /off-(?:sword|dagger|axe|hammer)/i.test(value) &&
        !value.endsWith(':none'),
    );
    const rangedOption = options.some(({ label }) => /^Ranged ·/.test(label));
    if (expected.pair && !validOneHandPair)
      throw new Error(
        `${career}: no valid one-hand/off-hand configuration was exposed`,
      );
    if (expected.twoHanded && !twoHandedSolo)
      throw new Error(
        `${career}: no standalone two-handed configuration was exposed`,
      );
    if (expected.dualWield && !dualWieldPair)
      throw new Error(
        `${career}: no valid dual-wield configuration was exposed`,
      );
    if (expected.ranged && !rangedOption)
      throw new Error(`${career}: no ranged configuration was exposed`);
    if (invalidTwoHandPair)
      throw new Error(
        `${career}: a two-handed weapon was paired with an off-hand item`,
      );
    if (career === 'KNIGHT_OF_THE_BLAZING_SUN') {
      const oneHandPair =
        options.find(
          ({ label, value }) =>
            /^One-handed · .*Longsword.*Shield/i.test(label) &&
            !value.endsWith(':none'),
        ) ??
        options.find(
          ({ label, value }) =>
            /^One-handed ·/.test(label) && !value.endsWith(':none'),
        );
      const twoHandSoloOption = options.find(
        ({ label, value }) =>
          /^Two-handed ·/.test(label) && value.endsWith(':none'),
      );
      appliedOneHandPairLabel = oneHandPair.label;
      const canvas = page.locator('.gear-preview__scene-viewport canvas');
      const waitForHandSlots = (offHandEmpty) =>
        page.waitForFunction(
          (expectEmpty) => {
            const buttons = [
              ...document.querySelectorAll('.gear-preview__slot-select'),
            ];
            const main =
              buttons
                .find((button) =>
                  button.getAttribute('aria-label')?.startsWith('Main Hand:'),
                )
                ?.getAttribute('aria-label') ?? '';
            const off =
              buttons
                .find((button) =>
                  button.getAttribute('aria-label')?.startsWith('Off Hand:'),
                )
                ?.getAttribute('aria-label') ?? '';
            return Boolean(
              main &&
              off &&
              !main.includes('Empty') &&
              (expectEmpty ? off.includes('Empty') : !off.includes('Empty')),
            );
          },
          offHandEmpty,
          { timeout: 30_000 },
        );
      await weaponSelect.selectOption(oneHandPair.value);
      await waitForHandSlots(false);
      oneHandPairApplied = true;
      await page.waitForTimeout(900);
      await canvas.screenshot({
        path: 'C:/Users/Trevor/AppData/Local/Temp/gear-weapon-knight-onehand-offhand.png',
      });
      await weaponSelect.selectOption(twoHandSoloOption.value);
      await waitForHandSlots(true);
      twoHanderClearedOffHand = true;
      await page.waitForTimeout(900);
      await canvas.screenshot({
        path: 'C:/Users/Trevor/AppData/Local/Temp/gear-weapon-knight-twohand.png',
      });
    }
    if (career === 'IRON_BREAKER' || career === 'WITCH_HUNTER') {
      const pair =
        career === 'WITCH_HUNTER'
          ? options.find(
              ({ value }) =>
                /off-(?:sword|dagger|axe|hammer)/i.test(value) &&
                !value.endsWith(':none'),
            )
          : options.find(
              ({ label, value }) =>
                /^One-handed ·/.test(label) && !value.endsWith(':none'),
            );
      await weaponSelect.selectOption(pair.value);
      await page.waitForFunction(
        () => {
          const buttons = [
            ...document.querySelectorAll('.gear-preview__slot-select'),
          ];
          const main =
            buttons
              .find((button) =>
                button.getAttribute('aria-label')?.startsWith('Main Hand:'),
              )
              ?.getAttribute('aria-label') ?? '';
          const off =
            buttons
              .find((button) =>
                button.getAttribute('aria-label')?.startsWith('Off Hand:'),
              )
              ?.getAttribute('aria-label') ?? '';
          return Boolean(
            main && off && !main.includes('Empty') && !off.includes('Empty'),
          );
        },
        null,
        { timeout: 30_000 },
      );
      appliedPairSlots = await page
        .locator('.gear-preview__slot-select')
        .evaluateAll((buttons) =>
          buttons
            .map((button) => button.getAttribute('aria-label') ?? '')
            .filter(
              (label) =>
                label.startsWith('Main Hand:') || label.startsWith('Off Hand:'),
            ),
        );
      if (
        appliedPairSlots.length !== 2 ||
        appliedPairSlots.some((label) => label.includes('Empty'))
      )
        throw new Error(
          `${career}: pair selection did not populate both held slots`,
        );
      if (career === 'IRON_BREAKER') ironbreakerPairApplied = true;
      else witchHunterDualWieldApplied = true;
      await page.waitForTimeout(900);
      await page.locator('.gear-preview__scene-viewport canvas').screenshot({
        path: `C:/Users/Trevor/AppData/Local/Temp/gear-weapon-${career.toLowerCase()}-pair.png`,
      });
    }
    if (career === 'SHADOW_WARRIOR') {
      const ranged = options.find(({ label }) => /^Ranged ·/.test(label));
      await page
        .getByRole('button', { name: 'Clear equipment', exact: true })
        .click();
      await page.waitForFunction(
        () =>
          [...document.querySelectorAll('.gear-preview__slot-select')]
            .filter((button) =>
              /^(Main Hand|Off Hand|Ranged):/.test(
                button.getAttribute('aria-label') ?? '',
              ),
            )
            .every((button) =>
              button.getAttribute('aria-label')?.includes('Empty'),
            ),
        null,
        { timeout: 30_000 },
      );
      await weaponSelect.selectOption(ranged.value);
      await page.waitForFunction(
        () =>
          [...document.querySelectorAll('.gear-preview__slot-select')].some(
            (button) =>
              button.getAttribute('aria-label')?.startsWith('Ranged:') &&
              !button.getAttribute('aria-label')?.includes('Empty'),
          ),
        null,
        { timeout: 30_000 },
      );
      rangedSetApplied = true;
      const stanceSelect = page.locator('#gear-stance');
      if (!(await stanceSelect.isVisible())) {
        await page
          .locator('details.gear-preview__dresser-section')
          .filter({ hasText: 'Backdrop and view' })
          .locator('summary')
          .click();
      }
      await page.waitForFunction(
        () => {
          const select = document.querySelector('#gear-stance');
          return select && !select.disabled;
        },
        null,
        { timeout: 30_000 },
      );
      const stanceValues = await stanceSelect
        .locator('option')
        .evaluateAll((nodes) => nodes.map((option) => option.value));
      if (!stanceValues.includes('ar') || !stanceValues.includes('hw'))
        throw new Error(
          `Shadow Warrior lacks expected ar/hw stance options: ${stanceValues.join(',')}`,
        );
      const canvas = page.locator('.gear-preview__scene-viewport canvas');
      await stanceSelect.selectOption('ar');
      const archeryStanceValue = await stanceSelect.inputValue();
      await page.waitForTimeout(1200);
      const archery = await canvas.screenshot({
        path: 'C:/Users/Trevor/AppData/Local/Temp/gear-weapon-shadow-warrior-archery.png',
      });
      await stanceSelect.selectOption('hw');
      const meleeStanceValue = await stanceSelect.inputValue();
      await page.waitForTimeout(1200);
      const melee = await canvas.screenshot({
        path: 'C:/Users/Trevor/AppData/Local/Temp/gear-weapon-shadow-warrior-melee.png',
      });
      rangedPoseHashes = {
        archery: crypto.createHash('sha256').update(archery).digest('hex'),
        melee: crypto.createHash('sha256').update(melee).digest('hex'),
      };
      if (rangedPoseHashes.archery === rangedPoseHashes.melee)
        throw new Error(
          `Shadow Warrior archery/melee captures matched (selected stances ${archeryStanceValue}/${meleeStanceValue}); screenshots are gear-weapon-shadow-warrior-archery.png and -melee.png`,
        );
    }
    careerResults.push({
      career,
      optionCount: optionLabels.length - 1,
      besiegerOptions: optionLabels.filter((label) => /^Besieger/i.test(label)),
      besiegerSelectedDefault: selectedDefaultLabel.startsWith('Besieger'),
      selectedDefaultLabel,
      initialHeldSlotLabels,
      defaultHandednessValidated:
        defaultIds.length > 0 && defaultHandednessValid,
      besiegerSearchRows: besiegerResults[career]?.rows.length ?? null,
      besiegerSearchErrors: besiegerResults[career]?.errors ?? [],
      besiegerSample: (besiegerResults[career]?.rows ?? []).slice(0, 5),
      validOneHandPair,
      twoHandedSolo,
      dualWieldPair,
      rangedOption,
      invalidTwoHandPair,
      oneHandPairApplied:
        career === 'KNIGHT_OF_THE_BLAZING_SUN' && oneHandPairApplied,
      ironbreakerPairApplied:
        career === 'IRON_BREAKER' && ironbreakerPairApplied,
      witchHunterDualWieldApplied:
        career === 'WITCH_HUNTER' && witchHunterDualWieldApplied,
      appliedPairSlots,
      twoHanderClearedOffHand:
        career === 'KNIGHT_OF_THE_BLAZING_SUN' && twoHanderClearedOffHand,
      sample: optionLabels
        .filter((label) =>
          /\bOne-handed\b|\bTwo-handed\b|^Ranged ·/i.test(label),
        )
        .slice(0, 6),
    });
  }
  await page
    .getByRole('button', { name: 'Restore original character' })
    .click();
  await page.waitForFunction(
    (expectedCareer) =>
      document.querySelector('#gear-career')?.value === expectedCareer,
    originalCareer,
  );
  await page.waitForFunction((expectedLabels) => {
    const labels = [
      ...document.querySelectorAll('.gear-preview__slot-select'),
    ].map((button) => button.getAttribute('aria-label'));
    return JSON.stringify(labels) === JSON.stringify(expectedLabels);
  }, originalSlotLabels);
  const restoredHash = new URLSearchParams(
    page.url().split('#gearpreview=')[1] ?? '',
  );
  if (
    restoredHash.has('career') ||
    [...restoredHash.keys()].some(
      (key) => key.startsWith('item_') || key.startsWith('appearance_'),
    )
  ) {
    throw new Error(
      'Restore original character left career or equipment overrides in the share state',
    );
  }
  if (metadataResponses.at(-1) !== 200)
    throw new Error(
      `Held item metadata response was ${metadataResponses.at(-1) ?? 'not observed'}`,
    );
  if (errors.length) throw new Error(`Page errors: ${errors.join('; ')}`);
  meleeScreenshots = {
    oneHandOffHand:
      'C:/Users/Trevor/AppData/Local/Temp/gear-weapon-knight-onehand-offhand.png',
    twoHanded:
      'C:/Users/Trevor/AppData/Local/Temp/gear-weapon-knight-twohand.png',
  };
  console.log(
    JSON.stringify(
      {
        metadataStatus: metadataResponses.at(-1),
        careerResults,
        appliedOneHandPairLabel,
        meleeScreenshots,
        ironbreakerPairApplied,
        witchHunterDualWieldApplied,
        rangedSetApplied,
        rangedPoseHashes,
        originalCareer,
        restoredCareer: await careerSelect.inputValue(),
        originalSlotsRestored: true,
        restoredHash: page.url().split('#')[1],
        pageErrors: errors,
      },
      null,
      2,
    ),
  );
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
