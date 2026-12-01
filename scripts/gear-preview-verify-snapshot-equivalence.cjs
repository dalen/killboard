const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const selectedCareer = process.argv[2] ?? 'IRON_BREAKER';
const url = `http://127.0.0.1:4176/character/645193/gear-preview#gearpreview=career=${selectedCareer}&animate=0`;

withGearPreviewBrowser(async (browser) => {
  const collect = async (page, useSnapshot) => {
    const errors = [];
    const operations = [];
    let snapshotResponse = null;
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('request', (request) => {
      if (!request.url().includes('/graphql')) return;
      try {
        const body = request.postDataJSON();
        for (const operation of Array.isArray(body) ? body : [body]) {
          if (
            [
              'GearPreviewClientArmourItems',
              'GearPreviewCareerWeaponCatalog',
            ].includes(operation?.operationName)
          )
            operations.push(operation.operationName);
        }
      } catch {
        /* Ignore non-GraphQL requests. */
      }
    });
    page.on('response', (response) => {
      if (
        response
          .url()
          .endsWith(`/gear-preview/catalogues/v1/${selectedCareer}.json`)
      ) {
        snapshotResponse = {
          status: response.status(),
          contentType: response.headers()['content-type'] ?? '',
        };
      }
    });
    if (!useSnapshot) {
      await page.route(
        `**/gear-preview/catalogues/v1/${selectedCareer}.json`,
        (route) =>
          route.fulfill({
            status: 404,
            contentType: 'text/plain',
            body: 'No test snapshot',
          }),
      );
    }
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page
      .locator('.gear-preview__scene-viewport canvas')
      .waitFor({ state: 'visible', timeout: 60_000 });
    await page.waitForFunction(
      () => {
        const armour = document.querySelector('#gear-armor-set-choice');
        const weapons = document.querySelector('#gear-weapon-set-choice');
        return (
          armour &&
          weapons &&
          !armour.disabled &&
          !weapons.disabled &&
          armour.options.length > 1 &&
          weapons.options.length > 1
        );
      },
      null,
      { timeout: 75_000 },
    );
    const selectors = await page.evaluate(() =>
      Object.fromEntries(
        ['#gear-armor-set-choice', '#gear-weapon-set-choice'].map(
          (selector) => {
            const select = document.querySelector(selector);
            return [
              selector,
              {
                options: [...select.options].map((option) => ({
                  value: option.value,
                  label: option.textContent.trim(),
                  disabled: option.disabled,
                })),
                selectedValue: select.value,
                selectedLabel:
                  select.selectedOptions[0]?.textContent.trim() ?? '',
              },
            ];
          },
        ),
      ),
    );
    const slotIdentities = await page
      .locator('.gear-preview__slot-select')
      .evaluateAll((buttons) =>
        buttons.map((button) => button.getAttribute('aria-label')),
      );
    return { selectors, slotIdentities, operations, snapshotResponse, errors };
  };

  const snapshotPage = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const snapshot = await collect(snapshotPage, true);
  await snapshotPage.close();
  const livePage = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const live = await collect(livePage, false);

  const sameChoices = (left, right) =>
    JSON.stringify(
      [...left.options].sort((a, b) => a.value.localeCompare(b.value)),
    ) ===
    JSON.stringify(
      [...right.options].sort((a, b) => a.value.localeCompare(b.value)),
    );
  const armorSelectorSnapshot = snapshot.selectors['#gear-armor-set-choice'];
  const armorSelectorLive = live.selectors['#gear-armor-set-choice'];
  const weaponSelectorSnapshot = snapshot.selectors['#gear-weapon-set-choice'];
  const weaponSelectorLive = live.selectors['#gear-weapon-set-choice'];
  const sameArmor =
    sameChoices(armorSelectorSnapshot, armorSelectorLive) &&
    armorSelectorSnapshot.selectedValue === armorSelectorLive.selectedValue;
  const sameWeapons =
    sameChoices(weaponSelectorSnapshot, weaponSelectorLive) &&
    weaponSelectorSnapshot.selectedValue === weaponSelectorLive.selectedValue;
  const snapshotArmorByValue = new Map(
    armorSelectorSnapshot.options.map((option) => [option.value, option.label]),
  );
  const liveArmorByValue = new Map(
    armorSelectorLive.options.map((option) => [option.value, option.label]),
  );
  const sameSlotIdentities =
    JSON.stringify(snapshot.slotIdentities) ===
    JSON.stringify(live.slotIdentities);
  const result = {
    selectedCareer,
    snapshotResponse: snapshot.snapshotResponse,
    liveSnapshotResponse: live.snapshotResponse,
    armourOptionCount:
      snapshot.selectors['#gear-armor-set-choice'].options.length - 1,
    weaponOptionCount:
      snapshot.selectors['#gear-weapon-set-choice'].options.length - 1,
    sameArmourChoicesAndDefault: sameArmor,
    sameWeaponChoicesAndDefault: sameWeapons,
    armourOptionsMissingFromSnapshot: armorSelectorLive.options.filter(
      (option) => !snapshotArmorByValue.has(option.value),
    ),
    armourOptionsOnlyInSnapshot: armorSelectorSnapshot.options.filter(
      (option) => !liveArmorByValue.has(option.value),
    ),
    armourSelectedSnapshot: {
      value: armorSelectorSnapshot.selectedValue,
      label: armorSelectorSnapshot.selectedLabel,
    },
    armourSelectedLive: {
      value: armorSelectorLive.selectedValue,
      label: armorSelectorLive.selectedLabel,
    },
    sameEquippedItemIdentities: sameSlotIdentities,
    snapshotPaginatedRequests: snapshot.operations.length,
    livePaginatedRequests: live.operations.length,
    pageErrors: [...snapshot.errors, ...live.errors],
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    snapshot.snapshotResponse?.status !== 200 ||
    !snapshot.snapshotResponse.contentType.includes('application/json') ||
    live.snapshotResponse?.status !== 404 ||
    snapshot.operations.length !== 0 ||
    live.operations.length === 0 ||
    !sameArmor ||
    !sameWeapons ||
    !sameSlotIdentities ||
    result.pageErrors.length
  ) {
    throw new Error(
      `${selectedCareer} snapshot and live catalogue selections, defaults, compatibility results, or item identities differ`,
    );
  }
  await livePage.close();
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
