const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4195';
const characterId = process.env.GEAR_PREVIEW_CHARACTER_ID ?? '645193';
const route =
  process.env.GEAR_PREVIEW_URL ??
  `${baseUrl}/character/${characterId}/gear-preview#gearpreview=animate=0`;
const captures = path.join(os.tmpdir(), 'gear-preview-equipment-appearance');
const fs = require('node:fs');
fs.mkdirSync(captures, { recursive: true });

const itemQuery = `query VerifyGearPreviewEquipmentAppearance($id: ID!) {
  character(id: $id) {
    id name items {
      equipSlot
      item { id name iconUrl rarity }
      alternateAppearance { id name iconUrl rarity }
      primaryDye { id name }
      secondaryDye { id name }
    }
  }
}`;

const slotLabels = {
  EVENT: 'Event',
  HELM: 'Helm',
  SHOULDERS: 'Shoulder',
  BACK: 'Back',
  BODY: 'Body',
  GLOVES: 'Gloves',
  BELT: 'Belt',
  BOOTS: 'Boots',
  JEWELLERY1: 'Jewellery 1',
  JEWELLERY2: 'Jewellery 2',
  JEWELLERY3: 'Jewellery 3',
  JEWELLERY4: 'Jewellery 4',
  TROPHY1: 'Trophy 1',
  TROPHY2: 'Trophy 2',
  TROPHY3: 'Trophy 3',
  TROPHY4: 'Trophy 4',
  TROPHY5: 'Trophy 5',
  POCKET1: 'Pocket 1',
  POCKET2: 'Pocket 2',
  MAIN_HAND: 'Main Hand',
  STANDARD: 'Standard',
  OFF_HAND: 'Off Hand',
  RANGED: 'Ranged',
};

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const requestFailures = [];
  const dyeAssetRequests = [];
  const dyeAssetResponses = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('requestfailed', (request) =>
    requestFailures.push({
      url: request.url(),
      error: request.failure()?.errorText,
    }),
  );
  page.on('request', (request) => {
    if (
      /figleaf-item-(?:appearance|switches|tint-sets|source-strings)\.json/.test(
        request.url(),
      )
    )
      dyeAssetRequests.push(request.url());
  });
  page.on('response', (response) => {
    if (
      /figleaf-item-(?:appearance|switches|tint-sets|source-strings)\.json/.test(
        response.url(),
      )
    )
      dyeAssetResponses.push({
        url: response.url(),
        status: response.status(),
      });
  });

  await page.goto(route, {
    waitUntil: 'domcontentloaded',
    timeout: 45000,
  });
  await page
    .locator(
      '.gear-preview__scene-viewport [data-renderer="wartool"][data-renderer-model]',
    )
    .waitFor({ state: 'visible', timeout: 60000 });
  await page
    .getByRole('button', { name: /^Helm: Sovereign Casque of the Savior\./ })
    .waitFor({ state: 'visible', timeout: 60000 });
  await page
    .locator('.gear-preview__stage canvas')
    .waitFor({ state: 'visible', timeout: 60000 });
  await page.waitForTimeout(1800);
  const dyeAssetRequestCountBeforeOpeningTab = dyeAssetRequests.length;
  if (dyeAssetRequestCountBeforeOpeningTab < 4) {
    throw new Error(
      `Expected the imported player dyes to initiate all four appearance-material requests before opening Dyes; got ${dyeAssetRequestCountBeforeOpeningTab}`,
    );
  }
  await page.getByRole('tab', { name: 'Dyes', exact: true }).click();
  await page
    .getByText('Loading game dye masks and material data…', { exact: true })
    .waitFor({ state: 'hidden', timeout: 45000 });
  if (
    dyeAssetResponses.length < 4 ||
    dyeAssetResponses.some(({ status }) => status >= 400)
  ) {
    throw new Error(
      `Player dye material requests did not all finish successfully: ${JSON.stringify(dyeAssetResponses)}`,
    );
  }
  await page.getByRole('tab', { name: 'Looks', exact: true }).click();
  await page.waitForTimeout(1400);

  const profile = await page.evaluate(
    async ({ query, id }) => {
      const response = await fetch(
        'https://production-api.waremu.com/graphql',
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ query, variables: { id } }),
        },
      );
      const result = await response.json();
      if (!response.ok || result.errors?.length || !result.data?.character) {
        throw new Error(
          `Could not read the verified production character fields: ${JSON.stringify(result.errors ?? response.status)}`,
        );
      }
      return result.data.character;
    },
    { query: itemQuery, id: characterId },
  );

  const items = profile.items.filter(({ item }) => item?.id);
  if (!items.length)
    throw new Error(
      `Character ${characterId} has no equipped items in the production API`,
    );
  const paperdollTabs = await page
    .locator('.gear-preview__paperdoll-tabs [role="tab"]')
    .allTextContents();
  if (
    !paperdollTabs.some((label) => label.trim() === 'Equipment') ||
    !paperdollTabs.some((label) => label.trim() === 'Appearance')
  ) {
    throw new Error(
      `Production page is missing the new paperdoll tabs: ${JSON.stringify(paperdollTabs)}`,
    );
  }
  const looksPanel = page.getByRole('tabpanel', { name: 'Looks settings' });
  const desktopLayout = await page.evaluate(() => {
    const rect = (selector) => {
      const element = document.querySelector(selector);
      if (!element) return null;
      const box = element.getBoundingClientRect();
      return {
        left: Math.round(box.left),
        right: Math.round(box.right),
        width: Math.round(box.width),
        height: Math.round(box.height),
      };
    };
    const stage = rect('.gear-preview__stage');
    const leftSlots = rect('.gear-preview__slots--left');
    const rightSlots = rect('.gear-preview__slots--right');
    return {
      viewport: innerWidth,
      preview: rect('.gear-preview'),
      window: rect('.gear-preview__window'),
      stage,
      leftToStage:
        stage && leftSlots ? Math.round(stage.left - leftSlots.right) : null,
      stageToRight:
        stage && rightSlots ? Math.round(rightSlots.left - stage.right) : null,
    };
  });
  if (
    desktopLayout.viewport === 1920 &&
    (desktopLayout.preview.width > 1620 ||
      desktopLayout.window.width > 880 ||
      desktopLayout.stage.width !== 640 ||
      desktopLayout.leftToStage > 10 ||
      desktopLayout.stageToRight > 10)
  ) {
    throw new Error(
      `Desktop layout margins/slot spacing do not match the approved compact geometry: ${JSON.stringify(desktopLayout)}`,
    );
  }
  const appearanceSelectLabels = await looksPanel
    .locator('.gear-preview__look-group select')
    .evaluateAll((selects) =>
      selects.map((select) => select.getAttribute('aria-label')),
    );
  const appearanceColorSwatches = await looksPanel
    .locator('.gear-preview__look-colors button')
    .count();
  if (
    !appearanceSelectLabels.some((label) => /face/i.test(label ?? '')) ||
    !appearanceSelectLabels.some((label) => /hair/i.test(label ?? '')) ||
    !appearanceSelectLabels.some((label) => /beard/i.test(label ?? '')) ||
    appearanceColorSwatches < 10
  ) {
    throw new Error(
      `Expected compact face/hair/beard selectors and retained appearance colour swatches; got ${JSON.stringify({ appearanceSelectLabels, appearanceColorSwatches })}`,
    );
  }
  if (await page.locator('.gear-preview__set-cycle-buttons:visible').count()) {
    throw new Error(
      'Desktop set navigation still shows previous/next buttons beside its dropdown',
    );
  }
  const capture = async (name) =>
    page.screenshot({ path: path.join(captures, `${name}-1920x1080.png`) });
  await capture('equipment-looks');

  const decorated = items.find(
    ({ primaryDye, secondaryDye, alternateAppearance }) =>
      (primaryDye || secondaryDye) && alternateAppearance,
  );
  const dyeTarget =
    decorated ??
    items.find(({ primaryDye, secondaryDye }) => primaryDye || secondaryDye);
  if (!dyeTarget)
    throw new Error(
      'Regression character has no API-applied dye to verify on item hover',
    );
  const label = slotLabels[dyeTarget.equipSlot];
  if (!label)
    throw new Error(`No paperdoll label mapping for ${dyeTarget.equipSlot}`);
  const equippedButton = page
    .locator(
      `.gear-preview__slots button[aria-label^="${label}: ${dyeTarget.item.name}."]`,
    )
    .first();
  await equippedButton.waitFor({ state: 'visible', timeout: 30000 });
  await equippedButton.hover();
  const tooltip = page.locator('.gear-preview__item-tooltip').last();
  await tooltip.waitFor({ state: 'visible', timeout: 15000 });
  const tooltipText = await tooltip.innerText();
  const dyeNames = [
    dyeTarget.primaryDye?.name,
    dyeTarget.secondaryDye?.name,
  ].filter(Boolean);
  if (
    dyeNames.length &&
    !tooltipText.includes(`The item has been dyed ${dyeNames.join(' and ')}`)
  ) {
    throw new Error(
      `Expected only the API-applied dye values in ${dyeTarget.item.name}'s tooltip; got: ${tooltipText}`,
    );
  }
  if (
    dyeTarget.alternateAppearance &&
    !tooltipText.includes(
      `Alternate appearance applied\n${dyeTarget.alternateAppearance.name}`,
    )
  ) {
    throw new Error(
      `Expected the API alternate appearance after requirements and before item set details; got: ${tooltipText}`,
    );
  }
  const tooltipSetPosition = tooltipText.indexOf(
    'Alternate appearance applied',
  );
  const tooltipSetNamePosition = dyeTarget.item?.itemSet?.name
    ? tooltipText.indexOf(dyeTarget.item.itemSet.name)
    : -1;
  if (
    tooltipSetPosition >= 0 &&
    tooltipSetNamePosition >= 0 &&
    tooltipSetPosition > tooltipSetNamePosition
  ) {
    throw new Error(
      'Alternate appearance details appear after item set information',
    );
  }
  const equippedIconBefore = await equippedButton
    .locator('.gear-preview__slot-icon img')
    .getAttribute('src');
  await capture('equipped-item-tooltip');

  const characterCanvas = page.locator('.gear-preview__stage canvas');
  const appearanceBefore = await characterCanvas.evaluate((canvas) =>
    canvas.toDataURL(),
  );
  const trophySlot = items.find(({ equipSlot }) =>
    equipSlot.startsWith('TROPHY'),
  )?.equipSlot;
  const trophyButton = trophySlot
    ? page
        .locator(
          `.gear-preview__slots button[aria-label^="${slotLabels[trophySlot]}:"]`,
        )
        .first()
    : null;
  const trophyIconBefore = trophyButton
    ? await trophyButton.locator('img').getAttribute('src')
    : null;
  await page.getByRole('tab', { name: 'Appearance', exact: true }).click();
  await page.waitForTimeout(500);
  const appearanceAfter = await characterCanvas.evaluate((canvas) =>
    canvas.toDataURL(),
  );
  if (appearanceAfter !== appearanceBefore)
    throw new Error(
      'Changing paperdoll mode changed the rendered character canvas',
    );
  await capture('appearance-looks');

  const appearanceTarget = items.find(
    ({ alternateAppearance }) => alternateAppearance,
  );
  if (appearanceTarget) {
    const appearanceLabel = slotLabels[appearanceTarget.equipSlot];
    const appearanceButton = page
      .locator(`.gear-preview__slots button[aria-label^="${appearanceLabel}:"]`)
      .first();
    const icon = appearanceButton.locator('.gear-preview__slot-icon img');
    const displayedIcon = await icon.getAttribute('src');
    if (
      !displayedIcon?.endsWith(
        appearanceTarget.alternateAppearance.iconUrl.split('/').pop(),
      )
    ) {
      throw new Error(
        `Appearance mode did not show ${appearanceTarget.alternateAppearance.name}'s original item icon`,
      );
    }
    await appearanceButton.hover();
    const appearanceTooltip = page
      .locator('.gear-preview__appearance-tooltip')
      .last();
    await appearanceTooltip.waitFor({ state: 'visible', timeout: 15000 });
    const appearanceText = await appearanceTooltip.innerText();
    if (
      !appearanceText.includes('Appearance') ||
      !appearanceText.includes(appearanceTarget.alternateAppearance.name)
    ) {
      throw new Error(
        `Appearance item tooltip is incomplete: ${appearanceText}`,
      );
    }
    await capture('appearance-item-tooltip');
  }
  let trophyHiddenInAppearance = false;
  if (trophyButton && trophyIconBefore) {
    const trophyIconInAppearance = await trophyButton
      .locator('img')
      .getAttribute('src');
    const trophyLabelInAppearance =
      await trophyButton.getAttribute('aria-label');
    const trophyContainer = trophyButton.locator('xpath=..');
    const trophyMuted = await trophyContainer.evaluate((element) =>
      element.classList.contains('is-appearance-muted'),
    );
    if (
      trophyIconInAppearance === trophyIconBefore ||
      !trophyLabelInAppearance?.includes('No alternate appearance') ||
      !trophyMuted
    ) {
      throw new Error(
        'Trophy slots must use muted empty-slot art in Appearance mode',
      );
    }
    trophyHiddenInAppearance = true;
  }
  const nonCustomSlot = page
    .locator('.gear-preview__slots button[aria-label^="Jewellery 1:"]')
    .first();
  if (await nonCustomSlot.count()) {
    const nonCustomSlotContainer = nonCustomSlot.locator('xpath=..');
    if (
      !(await nonCustomSlotContainer.evaluate((element) =>
        element.classList.contains('is-appearance-muted'),
      )) ||
      (await nonCustomSlot
        .locator('.gear-preview__slot-icon.item-figure')
        .count())
    ) {
      throw new Error(
        'A noncustomizable jewelry slot was not muted and shown with empty-slot art in Appearance mode',
      );
    }
  }
  await page.getByRole('tab', { name: 'Equipment', exact: true }).click();
  const canvasAfterReturning = await characterCanvas.evaluate((canvas) =>
    canvas.toDataURL(),
  );
  if (canvasAfterReturning !== appearanceBefore)
    throw new Error('Returning to Equipment mode changed the character render');
  const equippedIconAfter = await equippedButton
    .locator('.gear-preview__slot-icon img')
    .getAttribute('src');
  if (equippedIconAfter !== equippedIconBefore)
    throw new Error('Switching paperdoll modes changed the equipped item icon');
  let trophyRestoredInEquipment = false;
  if (trophyButton && trophyIconBefore) {
    const trophyIconAfter = await trophyButton
      .locator('img')
      .getAttribute('src');
    if (trophyIconAfter !== trophyIconBefore)
      throw new Error(
        'Returning to Equipment mode did not restore the trophy item',
      );
    trophyRestoredInEquipment = true;
  }
  await equippedButton.hover();
  await page
    .locator('.gear-preview__item-tooltip')
    .last()
    .waitFor({ state: 'visible', timeout: 15000 });
  const tooltipAfterToggle = await page
    .locator('.gear-preview__item-tooltip')
    .last()
    .innerText();
  if (tooltipAfterToggle !== tooltipText)
    throw new Error(
      'Switching paperdoll modes changed equipped item tooltip data',
    );
  await page.getByRole('tab', { name: 'Dyes', exact: true }).click();
  const dyePanelText = await page
    .getByRole('tabpanel', { name: 'Dye settings' })
    .innerText();
  if (
    /Current player dyes|Equipped appearance|Appearance items/i.test(
      dyePanelText,
    )
  ) {
    throw new Error(
      `Redundant equipped item or dye summary remains in the Dyes panel: ${dyePanelText}`,
    );
  }
  if (
    !(await page
      .getByRole('combobox', { name: 'Armour slot to dye' })
      .count()) ||
    !(await page.getByRole('group', { name: 'Game dye palette' }).count())
  ) {
    throw new Error(
      'Dyes panel lost its slot selector or dye palette controls',
    );
  }
  await capture('dyes-controls');

  const clearDyesHash = new URLSearchParams({ animate: '0' });
  for (const entry of items.filter(
    ({ primaryDye, secondaryDye }) => primaryDye || secondaryDye,
  )) {
    clearDyesHash.set(`dye_primary_${entry.equipSlot}`, '0');
    clearDyesHash.set(`dye_secondary_${entry.equipSlot}`, '0');
  }
  const clearPage = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
  });
  await clearPage.goto(
    `${baseUrl}/character/${characterId}/gear-preview#gearpreview=${clearDyesHash}`,
    {
      waitUntil: 'domcontentloaded',
      timeout: 45000,
    },
  );
  await clearPage
    .locator(
      '.gear-preview__scene-viewport [data-renderer="wartool"][data-renderer-model]',
    )
    .waitFor({ state: 'visible', timeout: 60000 });
  await clearPage
    .locator('.gear-preview__stage canvas')
    .waitFor({ state: 'visible', timeout: 60000 });
  await clearPage.getByRole('tab', { name: 'Dyes', exact: true }).click();
  await clearPage
    .getByText('Loading game dye masks and material data…', { exact: true })
    .waitFor({ state: 'hidden', timeout: 45000 });
  await clearPage.waitForTimeout(2500);
  const canvasFingerprint = async (targetPage) =>
    targetPage.locator('.gear-preview__stage canvas').evaluate((canvas) => {
      const data = canvas.toDataURL();
      let hash = 2166136261;
      for (let index = 0; index < data.length; index += 137)
        hash = Math.imul(hash ^ data.charCodeAt(index), 16777619);
      return `${data.length}:${hash >>> 0}`;
    });
  const profileDyeCanvas = await canvasFingerprint(page);
  const clearedDyeCanvas = await canvasFingerprint(clearPage);
  await clearPage.close();
  if (profileDyeCanvas === clearedDyeCanvas) {
    throw new Error(
      'Production profile dyes and explicit no-dye share state produced identical character pixels',
    );
  }

  const result = {
    route: page.url(),
    paperdollTabs: paperdollTabs.map((label) => label.trim()),
    character: profile.name,
    equipmentCount: items.length,
    desktopLayout,
    dyeAssetRequestsStartedBeforeOpeningTab:
      dyeAssetRequestCountBeforeOpeningTab,
    dyeAssetResponses,
    dyeAssetRequestCountBeforeOpeningTab,
    dyeAssetRequestCountAfterOpeningTab: dyeAssetRequests.length,
    appearanceSelectLabels,
    appearanceColorSwatches,
    dyeTarget: {
      slot: dyeTarget.equipSlot,
      item: dyeTarget.item.name,
      dyes: dyeNames,
      alternateAppearance: dyeTarget.alternateAppearance?.name ?? null,
    },
    appearanceItem: appearanceTarget
      ? {
          slot: appearanceTarget.equipSlot,
          name: appearanceTarget.alternateAppearance.name,
        }
      : null,
    equipmentAppearanceToggleKeepsCanvas:
      appearanceBefore === appearanceAfter &&
      appearanceBefore === canvasAfterReturning,
    profileDyeCanvasDiffersFromClearedDyes:
      profileDyeCanvas !== clearedDyeCanvas,
    trophyHiddenInAppearance,
    trophyRestoredInEquipment,
    dyePanelHasControlsOnly: true,
    pageErrors,
    requestFailures,
    screenshots: captures,
  };
  console.log(JSON.stringify(result, null, 2));
  if (pageErrors.length)
    throw new Error(`Browser page errors: ${pageErrors.join(' | ')}`);
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
