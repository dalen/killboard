const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4192';
const renderer = 'wartool';
const pageErrors = [];
const missingEquipmentModels = [];

const waitForSelectedValue = async (page, selector, value) =>
  page.waitForFunction(
    ([selectSelector, selectedValue]) =>
      document.querySelector(selectSelector)?.value === selectedValue,
    [selector, value],
    { timeout: 60000 },
  );
const waitForSetLoad = async (page, previousStatus) =>
  page.waitForFunction(
    (previous) => {
      const statuses = [
        ...document.querySelectorAll(
          '.gear-preview__dresser-fields small[role="status"]',
        ),
      ];
      const status = statuses.at(-1);
      return Boolean(
        status &&
        status.textContent !== previous &&
        status.textContent.startsWith('Loaded '),
      );
    },
    previousStatus,
    { timeout: 60000 },
  );
const readSetStatus = async (page) =>
  page
    .locator('.gear-preview__dresser-fields small[role="status"]')
    .last()
    .textContent()
    .catch(() => '');
const rotateHalfTurn = async (page) => {
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  const box = await canvas.boundingBox();
  if (!box)
    throw new Error('Character canvas has no bounds for rear-view inspection');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + box.height / 2, y, { steps: 18 });
  await page.mouse.up();
  await page.waitForTimeout(700);
};
const capturePair = async (page, label) => {
  const prefix = `C:/Users/Trevor/AppData/Local/Temp/gear-preview-set-cycle-${label}`;
  await page
    .locator('.gear-preview__stage')
    .screenshot({ path: `${prefix}-front.png` });
  await rotateHalfTurn(page);
  await page
    .locator('.gear-preview__stage')
    .screenshot({ path: `${prefix}-back.png` });
  await rotateHalfTurn(page);
};

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('response', (response) => {
    if (
      response.status() >= 400 &&
      /\/art\/(?:figures|equipment)\//i.test(response.url())
    )
      missingEquipmentModels.push({
        status: response.status(),
        url: response.url(),
      });
  });
  await page.goto(
    `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`,
    { waitUntil: 'domcontentloaded', timeout: 45000 },
  );
  await page
    .locator(
      '.gear-preview__scene-viewport [data-renderer="wartool"][data-renderer-model]',
    )
    .waitFor({ state: 'visible', timeout: 60000 });
  const activeRenderer = await page
    .locator('.gear-preview__scene-viewport [data-renderer-model]')
    .getAttribute('data-renderer');
  if (activeRenderer !== renderer)
    throw new Error(
      `Expected active WarTool renderer, got ${activeRenderer ?? 'unmounted renderer'}`,
    );
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 60000 });
  await page.locator('#gear-career').selectOption('KNIGHT_OF_THE_BLAZING_SUN');
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('[role="status"]')].some((status) =>
        status.textContent?.startsWith(
          'Loaded the compatible Sovereign armour and Besieger weapon configuration.',
        ),
      ),
    undefined,
    { timeout: 60000 },
  );

  const armor = page.locator('#gear-armor-set-choice');
  await page.waitForFunction(
    () => {
      const select = document.querySelector('#gear-armor-set-choice');
      return (
        select instanceof HTMLSelectElement &&
        !select.disabled &&
        select.options.length > 2
      );
    },
    undefined,
    { timeout: 60000 },
  );
  const armorOptions = await armor.locator('option').evaluateAll((options) =>
    options
      .filter((option) => option.value)
      .map((option) => ({
        value: option.value,
        label: option.textContent.trim(),
      })),
  );
  let armorBefore = await armor.inputValue();
  if (!armorBefore) {
    armorBefore = armorOptions[0]?.value ?? '';
  }
  const initialArmorStatus = await readSetStatus(page);
  if (!armorBefore) {
    await armor.selectOption(armorOptions[0]?.value ?? '');
    armorBefore = await armor.inputValue();
    await waitForSelectedValue(page, '#gear-armor-set-choice', armorBefore);
    await waitForSetLoad(page, initialArmorStatus);
  }
  await page.waitForTimeout(350);
  const armorSlotsBefore = await page
    .locator('.gear-preview__slot-select')
    .evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute('aria-label')),
    );
  if (
    !armorSlotsBefore.some(
      (slot) => slot?.startsWith('Body: ') && !slot.includes('Empty.'),
    )
  ) {
    throw new Error(
      'Initial armour set ' +
        armorBefore +
        ' did not hydrate before cycling: ' +
        JSON.stringify(armorSlotsBefore),
    );
  }
  const armorStatusBeforeNext = await readSetStatus(page);
  await page.locator('#gear-armor-set-next').click();
  await page.waitForFunction(
    (previous) =>
      document.querySelector('#gear-armor-set-choice')?.value !== previous,
    armorBefore,
    { timeout: 60000 },
  );
  const armorNext = await armor.inputValue();
  await waitForSelectedValue(page, '#gear-armor-set-choice', armorNext);
  await waitForSetLoad(page, armorStatusBeforeNext);
  await page.waitForTimeout(1800);
  const armorSlotsNext = await page
    .locator('.gear-preview__slot-select')
    .evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute('aria-label')),
    );
  await capturePair(page, 'armored-front-cycle');
  const armorShareUrl = page.url();
  const armorStatusBeforePrevious = await readSetStatus(page);
  await page.locator('#gear-armor-set-previous').click();
  await waitForSelectedValue(page, '#gear-armor-set-choice', armorBefore);
  await waitForSetLoad(page, armorStatusBeforePrevious);
  const armorPrevious = await armor.inputValue();
  await page.waitForTimeout(1800);
  await capturePair(page, 'armored-returned');
  await page.goto(armorShareUrl, { waitUntil: 'domcontentloaded' });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page
    .locator(
      '.gear-preview__scene-viewport [data-renderer="wartool"][data-renderer-model]',
    )
    .waitFor({ state: 'visible', timeout: 60000 });
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('.gear-preview__slot-select')].some(
        (button) =>
          button
            .getAttribute('aria-label')
            ?.startsWith('Body: Corslet of the Braggart.'),
      ),
    undefined,
    { timeout: 60000 },
  );
  const armorSlotsRestored = await page
    .locator('.gear-preview__slot-select')
    .evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute('aria-label')),
    );
  const normalizedShareState = (value) =>
    [...new URL(value).hash.slice('#gearpreview='.length).split('&')]
      .sort()
      .join('&');
  const expectedArmorSlots = armorSlotsNext.slice(1, 8);
  const restoredArmorSlots = armorSlotsRestored.slice(1, 8);
  const armorShareStateRestored =
    JSON.stringify(restoredArmorSlots) === JSON.stringify(expectedArmorSlots) &&
    normalizedShareState(page.url()) === normalizedShareState(armorShareUrl);
  if (!armorShareStateRestored)
    throw new Error(
      JSON.stringify({
        message:
          'Braggart equipment slot state did not survive shared-link reload',
        shareHashMatches:
          normalizedShareState(page.url()) ===
          normalizedShareState(armorShareUrl),
        slotDifferences: expectedArmorSlots
          .map((expected, index) => ({
            expected,
            restored: restoredArmorSlots[index],
          }))
          .filter(({ expected, restored }) => expected !== restored),
      }),
    );
  await page.waitForTimeout(1800);
  await page
    .getByRole('button', { name: 'Clear equipment', exact: true })
    .click();
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('.gear-preview__slot-select')].every(
        (button) => button.getAttribute('aria-label')?.includes(': Empty.'),
      ),
    undefined,
    { timeout: 30000 },
  );
  await page.waitForTimeout(1800);
  await capturePair(page, 'unarmored-base');

  const weapon = page.locator('#gear-weapon-set-choice');
  await page.waitForFunction(
    () => {
      const select = document.querySelector('#gear-weapon-set-choice');
      return (
        select instanceof HTMLSelectElement &&
        !select.disabled &&
        select.options.length > 2
      );
    },
    undefined,
    { timeout: 60000 },
  );
  let weaponBefore = await weapon.inputValue();
  if (!weaponBefore) {
    const firstWeaponOption = await weapon
      .locator('option')
      .evaluateAll(
        (options) => options.find((option) => option.value)?.value ?? '',
      );
    weaponBefore = firstWeaponOption;
  }
  const initialWeaponStatus = await readSetStatus(page);
  await weapon.selectOption(weaponBefore);
  await waitForSelectedValue(page, '#gear-weapon-set-choice', weaponBefore);
  await waitForSetLoad(page, initialWeaponStatus);
  await page.waitForTimeout(350);
  const weaponSlotsBefore = await page
    .locator('.gear-preview__slot-select')
    .evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute('aria-label')),
    );
  const weaponStatusBeforeNext = await readSetStatus(page);
  await page.locator('#gear-weapon-set-next').click();
  await page.waitForFunction(
    (previous) =>
      document.querySelector('#gear-weapon-set-choice')?.value !== previous,
    weaponBefore,
    { timeout: 60000 },
  );
  const weaponNext = await weapon.inputValue();
  await waitForSelectedValue(page, '#gear-weapon-set-choice', weaponNext);
  await waitForSetLoad(page, weaponStatusBeforeNext);
  await page.waitForTimeout(1800);
  const weaponSlotsNext = await page
    .locator('.gear-preview__slot-select')
    .evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute('aria-label')),
    );
  await capturePair(page, 'weapon-set-armored');
  const weaponStatusBeforePrevious = await readSetStatus(page);
  await page.locator('#gear-weapon-set-previous').click();
  await waitForSelectedValue(page, '#gear-weapon-set-choice', weaponBefore);
  await waitForSetLoad(page, weaponStatusBeforePrevious);
  const weaponPrevious = await weapon.inputValue();
  await page.waitForTimeout(1800);
  await capturePair(page, 'weapon-set-returned');

  const result = {
    renderer: activeRenderer,
    career: await page.locator('#gear-career').inputValue(),
    armorOptions: armorOptions.length,
    armorBefore,
    armorBeforeLabel: armorOptions.find(
      (option) => option.value === armorBefore,
    )?.label,
    armorSlotsBefore,
    armorNext,
    armorNextLabel: armorOptions.find((option) => option.value === armorNext)
      ?.label,
    armorSlotsNext,
    armorSlotsRestored,
    armorShareStateRestored,
    armorPrevious,
    armorSelectionChangesSlots:
      JSON.stringify(armorSlotsBefore) !== JSON.stringify(armorSlotsNext),
    weaponOptions: (await weapon.locator('option').count()) - 1,
    weaponBefore,
    weaponNext,
    weaponPrevious,
    weaponSelectionChangesSlots:
      JSON.stringify(weaponSlotsBefore) !== JSON.stringify(weaponSlotsNext),
    pageErrors,
    missingEquipmentModels,
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    result.renderer !== 'wartool' ||
    result.career !== 'KNIGHT_OF_THE_BLAZING_SUN' ||
    !armorBefore ||
    !armorNext ||
    armorBefore === armorNext ||
    armorPrevious !== armorBefore ||
    !result.armorSelectionChangesSlots ||
    !weaponBefore ||
    !weaponNext ||
    weaponBefore === weaponNext ||
    weaponPrevious !== weaponBefore ||
    !result.weaponSelectionChangesSlots ||
    pageErrors.length
  )
    process.exitCode = 2;
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
