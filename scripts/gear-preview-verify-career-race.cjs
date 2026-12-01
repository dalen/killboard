const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  const heldRequests = [];
  let releaseMetadata = () => {};
  let metadataRouteIntercepted = false;
  const metadataPending = new Promise((resolve) => {
    releaseMetadata = resolve;
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route(
    '**/gear-preview/held-item-metadata.v1.json',
    async (route) => {
      metadataRouteIntercepted = true;
      await metadataPending;
      return route.continue();
    },
  );
  await page.goto(
    'http://127.0.0.1:4176/character/645193/gear-preview#gearpreview=animate=0',
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 60_000 });
  await page.waitForFunction(
    () => document.querySelectorAll('.gear-preview__slot-select').length > 0,
  );
  await page.route('**/graphql', async (route) => {
    let operations = [];
    try {
      const body = route.request().postDataJSON();
      operations = Array.isArray(body) ? body : [body];
    } catch {
      /* Ignore non-JSON requests to routes matching the GraphQL endpoint. */
    }
    const operation = operations.find(
      (entry) =>
        entry?.variables?.career === 'IRON_BREAKER' &&
        /SearchGearPreview(?:Sets|BesiegerWeapons)/.test(
          entry.operationName ?? '',
        ),
    );
    if (!operation) return route.continue();
    let release;
    const pending = new Promise((resolve) => {
      release = resolve;
    });
    heldRequests.push({ operationName: operation.operationName, release });
    await pending;
    return route.continue();
  });

  try {
    const career = page.locator('#gear-career');
    await career.selectOption('IRON_BREAKER');
    const holdDeadline = Date.now() + 20_000;
    while (!heldRequests.length && Date.now() < holdDeadline)
      await page.waitForTimeout(100);
    if (!heldRequests.length)
      throw new Error(
        'No Ironbreaker set request was intercepted for the delayed-response check',
      );
    if (!metadataRouteIntercepted)
      throw new Error(
        'Held-item metadata was not delayed before the first career switch',
      );
    releaseMetadata();
    const weaponHoldDeadline = Date.now() + 20_000;
    while (
      !heldRequests.some(
        ({ operationName }) =>
          operationName === 'SearchGearPreviewBesiegerWeapons',
      ) &&
      Date.now() < weaponHoldDeadline
    )
      await page.waitForTimeout(100);
    if (
      !heldRequests.some(
        ({ operationName }) =>
          operationName === 'SearchGearPreviewBesiegerWeapons',
      )
    )
      throw new Error(
        'Besieger weapon search did not resume after authoritative metadata became available',
      );

    await career.selectOption('SHADOW_WARRIOR');
    await page.waitForFunction(
      () => document.querySelector('#gear-career')?.value === 'SHADOW_WARRIOR',
    );
    await page.waitForFunction(
      () => {
        const status =
          document.querySelector('.gear-preview__dresser [role="status"]')
            ?.textContent ?? '';
        const weapons = document.querySelector('#gear-weapon-set-choice');
        return (
          !status.startsWith('Loading this career') &&
          weapons instanceof HTMLSelectElement &&
          !weapons.disabled
        );
      },
      null,
      { timeout: 45_000 },
    );
    const shadowWarriorLabels = await page
      .locator('#gear-weapon-set-choice option')
      .evaluateAll((options) =>
        options.map((option) => option.textContent.trim()),
      );
    const shadowWarriorSlots = await page
      .locator('.gear-preview__slot-select')
      .evaluateAll((buttons) =>
        buttons.map((button) => button.getAttribute('aria-label')),
      );
    const shadowWarriorStatus = await page
      .locator('.gear-preview__dresser [role="status"]')
      .textContent();

    heldRequests.forEach(({ release }) => release());
    await page.waitForTimeout(1600);
    const finalLabels = await page
      .locator('#gear-weapon-set-choice option')
      .evaluateAll((options) =>
        options.map((option) => option.textContent.trim()),
      );
    const finalSlots = await page
      .locator('.gear-preview__slot-select')
      .evaluateAll((buttons) =>
        buttons.map((button) => button.getAttribute('aria-label')),
      );
    const finalStatus = await page
      .locator('.gear-preview__dresser [role="status"]')
      .textContent();
    const result = {
      delayedOperations: heldRequests.map(({ operationName }) => operationName),
      metadataWasDelayed: metadataRouteIntercepted,
      selectedCareer: await career.inputValue(),
      rangedConfigurationAvailable: finalLabels.some((label) =>
        label.startsWith('Ranged ·'),
      ),
      staleWeaponOptionsApplied:
        JSON.stringify(finalLabels) !== JSON.stringify(shadowWarriorLabels),
      staleEquipmentApplied:
        JSON.stringify(finalSlots) !== JSON.stringify(shadowWarriorSlots),
      staleStatusApplied: finalStatus !== shadowWarriorStatus,
      pageErrors: errors,
    };
    if (
      result.selectedCareer !== 'SHADOW_WARRIOR' ||
      !result.rangedConfigurationAvailable ||
      result.staleWeaponOptionsApplied ||
      result.staleEquipmentApplied ||
      result.staleStatusApplied ||
      errors.length
    ) {
      throw new Error(
        `Stale career response changed the active preview: ${JSON.stringify(result)}`,
      );
    }
    heldRequests.length = 0;
    await career.selectOption('IRON_BREAKER');
    const secondHoldDeadline = Date.now() + 20_000;
    while (!heldRequests.length && Date.now() < secondHoldDeadline)
      await page.waitForTimeout(100);
    if (!heldRequests.length)
      throw new Error(
        'No second Ironbreaker set request was intercepted for the female career race',
      );
    await career.selectOption('WITCH_ELF');
    await page.waitForFunction(
      () => document.querySelector('#gear-career')?.value === 'WITCH_ELF',
    );
    await page.waitForFunction(
      () => {
        const radios = [
          ...document.querySelectorAll('input[name="gear-body"]'),
        ];
        return (
          radios.length === 2 &&
          radios.some(
            (radio) =>
              radio.checked &&
              radio.parentElement?.textContent?.includes('Female'),
          )
        );
      },
      null,
      { timeout: 30_000 },
    );
    await page.waitForFunction(
      () => {
        const status =
          document.querySelector('.gear-preview__dresser [role="status"]')
            ?.textContent ?? '';
        const weapons = document.querySelector('#gear-weapon-set-choice');
        return (
          !status.startsWith('Loading this career') &&
          weapons instanceof HTMLSelectElement &&
          !weapons.disabled
        );
      },
      null,
      { timeout: 45_000 },
    );
    const witchElfSlots = await page
      .locator('.gear-preview__slot-select')
      .evaluateAll((buttons) =>
        buttons.map((button) => button.getAttribute('aria-label')),
      );
    const witchElfStatus = await page
      .locator('.gear-preview__dresser [role="status"]')
      .textContent();
    const witchElfGender = await page
      .locator('input[name="gear-body"]')
      .evaluateAll((radios) =>
        radios.map((radio) => ({
          checked: radio.checked,
          disabled: radio.disabled,
        })),
      );
    heldRequests.forEach(({ release }) => release());
    await page.waitForTimeout(1600);
    const finalWitchElfSlots = await page
      .locator('.gear-preview__slot-select')
      .evaluateAll((buttons) =>
        buttons.map((button) => button.getAttribute('aria-label')),
      );
    const finalWitchElfStatus = await page
      .locator('.gear-preview__dresser [role="status"]')
      .textContent();
    const witchElfResult = {
      delayedOperations: heldRequests.map(({ operationName }) => operationName),
      selectedCareer: await career.inputValue(),
      femaleGenderSelected:
        witchElfGender.some((radio) => radio.checked && !radio.disabled) &&
        witchElfGender.some((radio) => !radio.checked && radio.disabled),
      staleEquipmentApplied:
        JSON.stringify(finalWitchElfSlots) !== JSON.stringify(witchElfSlots),
      staleStatusApplied: finalWitchElfStatus !== witchElfStatus,
      pageErrors: errors,
    };
    if (
      witchElfResult.selectedCareer !== 'WITCH_ELF' ||
      !witchElfResult.femaleGenderSelected ||
      witchElfResult.staleEquipmentApplied ||
      witchElfResult.staleStatusApplied ||
      errors.length
    ) {
      throw new Error(
        `Stale career response changed the female career preview: ${JSON.stringify(witchElfResult)}`,
      );
    }
    await page.locator('.gear-preview__scene-viewport canvas').screenshot({
      path: 'C:/Users/Trevor/AppData/Local/Temp/gear-preview-career-race-witch-elf.png',
    });
    console.log(
      JSON.stringify(
        { shadowWarriorRace: result, witchElfRace: witchElfResult },
        null,
        2,
      ),
    );
  } finally {
    releaseMetadata();
    heldRequests.forEach(({ release }) => release());
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
