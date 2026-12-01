const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4192';
const pageErrors = [];
const hairModelResponses = [];

const readAppearance = (page) =>
  page.evaluate(() => {
    const state = new URLSearchParams(
      location.hash.slice(location.hash.indexOf('=') + 1),
    );
    return Object.fromEntries(
      [...state].filter(([key]) =>
        [
          'gender',
          'head',
          'hair',
          'beard',
          'scar',
          'hairColor',
          'beardColor',
          'skinColor',
          'eyeColor',
        ].includes(key),
      ),
    );
  });
const waitForStatus = async (page, expected) =>
  page.waitForFunction(
    (text) =>
      [
        ...document.querySelectorAll(
          '.gear-preview__dresser-fields small[role="status"]',
        ),
      ].some((status) => status.textContent.includes(text)),
    expected,
    { timeout: 60000 },
  );
const halfTurn = async (page) => {
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  const box = await canvas.boundingBox();
  if (!box) throw new Error('Character canvas has no bounds');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + box.height / 2, y, { steps: 18 });
  await page.mouse.up();
  await page.waitForTimeout(700);
};
const captureFrontAndRear = async (page, name) => {
  await page.locator('.gear-preview__stage').screenshot({
    path: `C:/Users/Trevor/AppData/Local/Temp/gear-preview-set-hair-${name}-front.png`,
  });
  await halfTurn(page);
  await page.locator('.gear-preview__stage').screenshot({
    path: `C:/Users/Trevor/AppData/Local/Temp/gear-preview-set-hair-${name}-rear.png`,
  });
  await halfTurn(page);
};
const slotLabels = async (page) =>
  page
    .locator('.gear-preview__slot-select')
    .evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute('aria-label')),
    );
const waitForEmptySlots = async (page) =>
  page.waitForFunction(
    () => {
      const slots = [
        ...document.querySelectorAll('.gear-preview__slot-select'),
      ];
      return (
        slots.length > 0 &&
        slots.every((button) =>
          button.getAttribute('aria-label')?.includes(': Empty.'),
        )
      );
    },
    undefined,
    { timeout: 30000 },
  );

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('response', (response) => {
    if (
      /\/art\/figures\/base_hair_e_01\/emm\.glb(?:[?#].*)?$/i.test(
        response.url(),
      )
    )
      hairModelResponses.push({
        status: response.status(),
        url: response.url(),
      });
  });
  await page.goto(
    `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0&hair=base_hair_e_01&hairColor=12`,
    { waitUntil: 'domcontentloaded', timeout: 45000 },
  );
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 60000 });
  await page.locator('#gear-career').selectOption('KNIGHT_OF_THE_BLAZING_SUN');
  await page.waitForFunction(
    () =>
      document.querySelector('#gear-career')?.value ===
      'KNIGHT_OF_THE_BLAZING_SUN',
    undefined,
    { timeout: 30000 },
  );
  await page.waitForFunction(
    () => {
      const armor = document.querySelector('#gear-armor-set-choice');
      const weapon = document.querySelector('#gear-weapon-set-choice');
      return (
        armor instanceof HTMLSelectElement &&
        !armor.disabled &&
        armor.options.length > 2 &&
        weapon instanceof HTMLSelectElement &&
        !weapon.disabled &&
        weapon.options.length > 2
      );
    },
    undefined,
    { timeout: 60000 },
  );
  await waitForStatus(
    page,
    'Loaded the compatible Sovereign armour and Besieger weapon configuration.',
  );
  await page
    .getByRole('button', { name: 'Clear equipment', exact: true })
    .click();
  await waitForEmptySlots(page);
  await page.waitForTimeout(900);
  const slotsAfterClearSettled = await slotLabels(page);
  const statusAfterClearSettled = await page
    .locator('.gear-preview__dresser-fields small[role="status"]')
    .textContent()
    .catch(() => '');
  const hairGroup = page
    .locator('.gear-preview__look-group')
    .filter({ has: page.locator('strong', { hasText: /^Hair$/ }) });
  const hairOne = hairGroup.getByRole('button', {
    name: 'Hair 1',
    exact: true,
  });
  await hairOne.waitFor({ state: 'visible', timeout: 30000 });
  await hairOne.click();
  await page.waitForTimeout(250);
  if ((await hairOne.getAttribute('aria-pressed')) !== 'true')
    throw new Error('Hair 1 did not become the selected appearance option');
  const appearanceBefore = await readAppearance(page);
  if (appearanceBefore.hair !== 'base_hair_e_01')
    throw new Error(
      `Expected the verified hairstyle base_hair_e_01, got ${appearanceBefore.hair}`,
    );

  const status = page.locator(
    '.gear-preview__dresser-fields small[role="status"]',
  );
  const bareBeforeSlots = await slotLabels(page);
  const remainingBefore = bareBeforeSlots.filter(
    (slot) => !slot.includes(': Empty.'),
  );
  if (remainingBefore.length)
    throw new Error(
      `Bare baseline still has equipped items: ${JSON.stringify(remainingBefore)}; afterClear=${JSON.stringify(slotsAfterClearSettled)}; status=${statusAfterClearSettled}`,
    );
  const bareBeforeAppearance = await readAppearance(page);
  await captureFrontAndRear(page, 'bare-before-cycle');

  const armor = page.locator('#gear-armor-set-choice');
  await page.waitForFunction(
    () => {
      const select = document.querySelector('#gear-armor-set-choice');
      return (
        select instanceof HTMLSelectElement &&
        !select.disabled &&
        [...select.options].some((option) => option.value === '6009')
      );
    },
    undefined,
    { timeout: 60000 },
  );
  const armorOptionLabel = await armor
    .locator('option[value="6009"]')
    .textContent();
  await armor.selectOption('6009');
  const loaded6009Message = await page.waitForFunction(
    () =>
      [
        ...document.querySelectorAll(
          '.gear-preview__dresser-fields small[role="status"]',
        ),
      ]
        .map((entry) => entry.textContent)
        .find((text) => text.startsWith('Loaded ')) ?? null,
    undefined,
    { timeout: 60000 },
  );
  const armor6009Status = await status.textContent();
  const armor6009Slots = await slotLabels(page);
  const armor6009Appearance = await readAppearance(page);
  await page.waitForTimeout(1000);
  await captureFrontAndRear(page, 'set-6009');

  const armorStatusBeforeCycle = await status.textContent();
  await page.locator('#gear-armor-set-next').click();
  const nextArmor = await armor.inputValue();
  await page.waitForFunction(
    (oldValue) =>
      document.querySelector('#gear-armor-set-choice')?.value !== oldValue,
    '6009',
    { timeout: 30000 },
  );
  await page.waitForFunction(
    (oldText) => {
      const current =
        document.querySelector(
          '.gear-preview__dresser-fields small[role="status"]',
        )?.textContent ?? '';
      return current !== oldText && current.startsWith('Loaded ');
    },
    armorStatusBeforeCycle,
    { timeout: 60000 },
  );
  const cycledSetStatus = await status.textContent();
  const cycledSetSlots = await slotLabels(page);
  const cycledSetAppearance = await readAppearance(page);
  const cycledSetHasHelm = cycledSetSlots.some(
    (slot) => slot.startsWith('Helm:') && !slot.includes(': Empty.'),
  );

  await page
    .getByRole('button', { name: 'Clear equipment', exact: true })
    .click();
  await waitForEmptySlots(page);
  await page.waitForTimeout(900);
  const bareAfterSlots = await slotLabels(page);
  const bareAfterAppearance = await readAppearance(page);
  await captureFrontAndRear(page, 'bare-after-cycle');

  const result = {
    career: await page.locator('#gear-career').inputValue(),
    appearanceBefore,
    bareBeforeAppearance,
    armor6009Appearance,
    cycledSetAppearance,
    bareAfterAppearance,
    hairModelResponses,
    armor6009: {
      value: '6009',
      label: armorOptionLabel?.trim(),
      status: armor6009Status,
      populatedSlots: armor6009Slots.filter(
        (slot) => !slot.includes(': Empty.'),
      ),
    },
    cycledSet: {
      value: nextArmor,
      status: cycledSetStatus,
      populatedSlots: cycledSetSlots.filter(
        (slot) => !slot.includes(': Empty.'),
      ),
      hasHelm: cycledSetHasHelm,
    },
    bareBeforeSlots,
    bareAfterSlots,
    pageErrors,
  };
  console.log(JSON.stringify(result, null, 2));
  const stableAppearance = [
    bareBeforeAppearance,
    armor6009Appearance,
    cycledSetAppearance,
    bareAfterAppearance,
  ].every(
    (appearance) =>
      JSON.stringify(appearance) === JSON.stringify(appearanceBefore),
  );
  const allBare = [...bareBeforeSlots, ...bareAfterSlots].every((slot) =>
    slot.includes(': Empty.'),
  );
  if (
    result.career !== 'KNIGHT_OF_THE_BLAZING_SUN' ||
    !stableAppearance ||
    !allBare ||
    cycledSetHasHelm ||
    !hairModelResponses.some((entry) => entry.status === 200) ||
    pageErrors.length
  )
    process.exitCode = 2;
  await page.close();
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
