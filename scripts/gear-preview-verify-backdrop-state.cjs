const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4192';
const errors = [];

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(
    `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`,
    { waitUntil: 'domcontentloaded', timeout: 45000 },
  );
  await page
    .locator('summary')
    .filter({ hasText: 'Backdrop and view' })
    .click();
  const backdrop = page.locator('#gear-backdrop');
  await backdrop.waitFor({ state: 'visible', timeout: 60000 });
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 60000 });
  const expectedLabels = {
    archmage2: 'Ancient Elven Ruins',
    brightWizard2: 'Imperial Tavern',
    chosen2: 'Chaos Sanctum',
    engineer2: 'Dwarven Stronghold',
    knight2: 'Imperial Fortress',
    shadowWarrior2: 'Twilight Valley',
    whiteLion2: 'Coastal Highlands',
    witchHunter1: 'Gothic Cathedral',
    blackOrc2: 'Greenskin Warfront',
    magus2: 'Chaos Ritual Chamber',
    marauder3: 'Frostbound Cavern',
    sorceress2: 'Ashen Expanse',
    squigHerder3: 'Badlands Canyon',
    witchElf2: 'Dark Elf Forest',
  };
  const displayedLabels = await backdrop.evaluate((select) =>
    Object.fromEntries(
      [...select.options].map((option) => [
        option.value,
        option.textContent.trim(),
      ]),
    ),
  );
  for (const [value, label] of Object.entries(expectedLabels)) {
    if (displayedLabels[value] !== label)
      throw new Error(
        `Backdrop ${value} should display ${label}, got ${displayedLabels[value]}`,
      );
  }
  const initial = await backdrop.inputValue();
  await page.screenshot({
    path: 'C:/Users/Trevor/AppData/Local/Temp/gear-preview-backdrop-default.png',
    fullPage: true,
  });
  if (initial !== 'dark')
    throw new Error(
      `Default backdrop should be golden hall/stone platform, got ${initial}`,
    );

  const captures = {};
  const imageBackdrops = [
    'archmage2',
    'brightWizard2',
    'chosen2',
    'engineer2',
    'knight2',
    'shadowWarrior2',
    'whiteLion2',
    'witchHunter1',
    'blackOrc2',
    'magus2',
    'marauder3',
    'sorceress2',
    'squigHerder3',
    'witchElf2',
  ];
  const imageFiles = {
    archmage2: 'archmage-masteries-2.png',
    brightWizard2: 'bright-wizard-masteries-2.png',
    chosen2: 'chosen-masteries-2.png',
    engineer2: 'engineer-masteries-2.png',
    knight2: 'knight-masteries-2.png',
    shadowWarrior2: 'shadow-warrior-masteries-2.png',
    whiteLion2: 'white-lion-masteries-2.png',
    witchHunter1: 'witch-hunter-masteries-1.png',
    blackOrc2: 'black-orc-masteries-2.png',
    magus2: 'magus-masteries-2.png',
    marauder3: 'marauder-masteries-3.png',
    sorceress2: 'sorceress-masteries-2.png',
    squigHerder3: 'squig-herder-masteries-3.png',
    witchElf2: 'witch-elf-masteries-2.png',
  };
  for (const choice of [
    'grey',
    'stone',
    'forest',
    'ember',
    ...imageBackdrops,
  ]) {
    await backdrop.selectOption(choice);
    await page.waitForFunction(
      (value) =>
        new URLSearchParams(
          location.hash.slice(location.hash.indexOf('=') + 1),
        ).get('backdrop') === value,
      choice,
      { timeout: 15000 },
    );
    captures[choice] = await page
      .locator('.gear-preview__stage')
      .evaluate((stage) => ({
        color: getComputedStyle(stage).backgroundColor,
        image: getComputedStyle(stage).backgroundImage,
      }));
    if (
      imageBackdrops.includes(choice) &&
      !captures[choice].image.includes(
        `/gear-preview/backdrops/${imageFiles[choice]}`,
      )
    ) {
      throw new Error(
        `Backdrop ${choice} did not resolve to its original client image: ${captures[choice].image}`,
      );
    }
    await page.locator('.gear-preview__stage').screenshot({
      path: `C:/Users/Trevor/AppData/Local/Temp/gear-preview-backdrop-${choice}.png`,
    });
  }
  await backdrop.selectOption('squigHerder3');
  await page.waitForFunction(
    () =>
      new URLSearchParams(
        location.hash.slice(location.hash.indexOf('=') + 1),
      ).get('backdrop') === 'squigHerder3',
    null,
    { timeout: 15000 },
  );
  const afterSelection = await backdrop.inputValue();
  const selectedBackdropHash = page.url();

  const populatedSlotLabel = await page
    .locator('.gear-preview__slot-select')
    .evaluateAll((buttons) =>
      buttons
        .find((button) =>
          button
            .getAttribute('aria-label')
            ?.includes('Click for equipment options.'),
        )
        ?.getAttribute('aria-label'),
    );
  if (!populatedSlotLabel)
    throw new Error(
      'No equipped slot was available for the equipment-change persistence check',
    );
  await page
    .getByRole('button', { name: populatedSlotLabel, exact: true })
    .click();
  const removeButton = page
    .getByRole('group', { name: /item actions$/ })
    .getByRole('button', { name: 'Remove', exact: true });
  await removeButton.waitFor({ state: 'visible', timeout: 10000 });
  await removeButton.click();
  await page.waitForTimeout(300);
  const afterEquipmentChange = await backdrop.inputValue();

  await page.locator('#gear-career').selectOption('WITCH_HUNTER');
  await page.waitForFunction(
    () => document.querySelector('#gear-career')?.value === 'WITCH_HUNTER',
    null,
    { timeout: 30000 },
  );
  await page.waitForTimeout(1200);
  const afterCareerSwitch = await backdrop.inputValue();

  await page.locator('#gear-import-character').fill('Emissary');
  await page.locator('.gear-preview__import button[type="submit"]').click();
  await page.waitForFunction(
    () => location.pathname === '/character/645193/gear-preview',
    null,
    { timeout: 30000 },
  );
  await page
    .locator('#gear-backdrop')
    .waitFor({ state: 'visible', timeout: 60000 });
  await page.waitForTimeout(1000);
  const afterImport = await page.locator('#gear-backdrop').inputValue();
  const importUrl = page.url();
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 45000 });
  await page
    .locator('summary')
    .filter({ hasText: 'Backdrop and view' })
    .click();
  await page
    .locator('#gear-backdrop')
    .waitFor({ state: 'visible', timeout: 60000 });
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 60000 });
  await page.waitForTimeout(1200);
  const afterReload = await page.locator('#gear-backdrop').inputValue();
  await page.screenshot({
    path: 'C:/Users/Trevor/AppData/Local/Temp/gear-preview-backdrop-shared-reload.png',
    fullPage: true,
  });

  await page.getByRole('button', { name: 'Reset look', exact: true }).click();
  await page.waitForFunction(
    () => document.querySelector('#gear-backdrop')?.value === 'dark',
    null,
    { timeout: 15000 },
  );
  const afterReset = await page.locator('#gear-backdrop').inputValue();
  await page.waitForTimeout(1200);
  await page.screenshot({
    path: 'C:/Users/Trevor/AppData/Local/Temp/gear-preview-backdrop-reset.png',
    fullPage: true,
  });

  const result = {
    initial,
    displayedLabels: Object.fromEntries(
      Object.entries(displayedLabels).filter(([value]) =>
        imageBackdrops.includes(value),
      ),
    ),
    afterSelection,
    afterEquipmentChange,
    afterCareerSwitch,
    afterImport,
    afterReload,
    afterReset,
    selectedBackdropHash,
    importUrl,
    captures,
    errors,
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    initial !== 'dark' ||
    afterSelection !== 'squigHerder3' ||
    afterEquipmentChange !== 'squigHerder3' ||
    afterCareerSwitch !== 'squigHerder3' ||
    afterImport !== 'squigHerder3' ||
    afterReload !== 'squigHerder3' ||
    afterReset !== 'dark' ||
    captures.grey.color !== 'rgb(47, 47, 47)' ||
    errors.length
  )
    process.exitCode = 2;
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
