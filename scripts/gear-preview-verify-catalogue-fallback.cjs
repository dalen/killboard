const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  const catalogueOperations = [];
  let ironbreakerSnapshotResponse = null;
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    try {
      const body = request.postDataJSON();
      for (const operation of Array.isArray(body) ? body : [body]) {
        if (
          [
            'GearPreviewCareerWeaponCatalog',
            'GearPreviewClientArmourItems',
          ].includes(operation?.operationName)
        ) {
          catalogueOperations.push(operation.operationName);
        }
      }
    } catch {
      /* Non-GraphQL requests are irrelevant to this check. */
    }
  });
  page.on('response', (response) => {
    if (
      response.url().endsWith('/gear-preview/catalogues/v1/IRON_BREAKER.json')
    ) {
      ironbreakerSnapshotResponse = {
        status: response.status(),
        contentType: response.headers()['content-type'] ?? '',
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
  const missingSnapshotType = await page.evaluate(async () => {
    const response = await fetch(
      '/gear-preview/catalogues/v1/SWORD_MASTER.json',
    );
    return {
      status: response.status,
      contentType: response.headers.get('content-type'),
    };
  });
  const careerSelect = page.locator('#gear-career');
  await careerSelect.selectOption('SWORD_MASTER');
  const armorSelect = page.locator('#gear-armor-set-choice');
  const weaponSelect = page.locator('#gear-weapon-set-choice');
  await page.waitForFunction(
    () => {
      const armor = document.querySelector('#gear-armor-set-choice');
      const weapons = document.querySelector('#gear-weapon-set-choice');
      return (
        armor &&
        weapons &&
        !armor.disabled &&
        !weapons.disabled &&
        armor.options.length > 1 &&
        weapons.options.length > 1
      );
    },
    null,
    { timeout: 90_000 },
  );
  const result = {
    selectedCareer: await careerSelect.inputValue(),
    missingSnapshotType,
    armourOptions: (await armorSelect.locator('option').count()) - 1,
    weaponOptions: (await weaponSelect.locator('option').count()) - 1,
    status:
      (
        await page
          .locator('.gear-preview__dresser [role="status"]')
          .textContent()
      )?.trim() ?? '',
    liveCatalogueRequests: catalogueOperations.length,
    pageErrors: errors,
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    result.selectedCareer !== 'SWORD_MASTER' ||
    result.armourOptions < 1 ||
    result.weaponOptions < 1 ||
    result.liveCatalogueRequests < 1 ||
    errors.length
  )
    throw new Error(
      'A career without a static snapshot did not recover through the live catalogue path',
    );

  const liveOperationCount = catalogueOperations.length;
  await careerSelect.selectOption('IRON_BREAKER');
  await page.waitForFunction(
    () => {
      const armor = document.querySelector('#gear-armor-set-choice');
      const weapons = document.querySelector('#gear-weapon-set-choice');
      return (
        armor &&
        weapons &&
        !armor.disabled &&
        !weapons.disabled &&
        armor.options.length > 1 &&
        weapons.options.length > 1
      );
    },
    null,
    { timeout: 45_000 },
  );
  const snapshotResult = {
    selectedCareer: await careerSelect.inputValue(),
    response: ironbreakerSnapshotResponse,
    armourOptions: (await armorSelect.locator('option').count()) - 1,
    weaponOptions: (await weaponSelect.locator('option').count()) - 1,
    addedLiveCatalogueRequests: catalogueOperations.length - liveOperationCount,
    selectedDefault:
      (await weaponSelect.locator('option:checked').textContent())?.trim() ??
      '',
    pageErrors: errors,
  };
  console.log(
    JSON.stringify({ snapshotBackedCatalogue: snapshotResult }, null, 2),
  );
  if (
    snapshotResult.selectedCareer !== 'IRON_BREAKER' ||
    snapshotResult.response?.status !== 200 ||
    !snapshotResult.response.contentType.includes('application/json') ||
    snapshotResult.armourOptions < 1 ||
    snapshotResult.weaponOptions < 1 ||
    snapshotResult.addedLiveCatalogueRequests !== 0 ||
    errors.length
  ) {
    throw new Error(
      'The validated Ironbreaker snapshot did not replace the paginated live catalogue path',
    );
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
