const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.join(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const heldMetadata = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/held-item-metadata.v1.json'),
    'utf8',
  ),
).items;

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const graphQLErrors = [];
  const apiItems = [];
  const charmAssetResponses = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('response', async (response) => {
    if (response.url().includes('/art/equipment/de_chalice_1h_t1_02.glb'))
      charmAssetResponses.push({
        url: response.url(),
        status: response.status(),
      });
    if (!response.url().includes('/graphql')) return;
    try {
      const payload = await response.json();
      for (const result of Array.isArray(payload) ? payload : [payload]) {
        if (result.errors?.length) {
          const request = response.request();
          let operation = 'unknown';
          try {
            operation = request.postDataJSON()?.operationName ?? 'unknown';
          } catch {
            /* Ignore non-JSON bodies. */
          }
          graphQLErrors.push(
            ...result.errors.map((error) => ({
              operation,
              message: error.message,
            })),
          );
        }
        apiItems.push(...(result.data?.items?.nodes ?? []));
      }
    } catch {
      /* Ignore unrelated or non-JSON responses. */
    }
  });
  await page.goto(
    `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`,
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 60_000 });
  const careerSelect = page.locator('#gear-career');
  await careerSelect.selectOption('WARRIOR_PRIEST');
  const weaponSelect = page.locator('#gear-weapon-set-choice');
  await page.waitForFunction(
    () =>
      document.querySelector('#gear-career')?.value === 'WARRIOR_PRIEST' &&
      document.querySelector('#gear-weapon-set-choice') instanceof
        HTMLSelectElement &&
      !document.querySelector('#gear-weapon-set-choice').disabled &&
      document.querySelector('#gear-weapon-set-choice').options.length > 1,
    undefined,
    { timeout: 90_000 },
  );
  await page.waitForFunction(
    () => {
      const armour = document.querySelector('#gear-armor-set-choice');
      const body =
        [...document.querySelectorAll('.gear-preview__slot-select')]
          .find((button) =>
            button.getAttribute('aria-label')?.startsWith('Body:'),
          )
          ?.getAttribute('aria-label') ?? '';
      return (
        armour instanceof HTMLSelectElement &&
        !!armour.value &&
        body.startsWith('Body:') &&
        !body.includes('Empty')
      );
    },
    undefined,
    { timeout: 45_000 },
  );
  await page.waitForTimeout(1_500);
  const defaultArmour = await page
    .locator('#gear-armor-set-choice option:checked')
    .textContent();
  const choices = await weaponSelect.locator('option').evaluateAll((options) =>
    options
      .map((option) => ({
        value: option.value,
        label: option.textContent?.trim() ?? '',
      }))
      .filter((option) => option.value),
  );
  const pairChoice = choices.find(
    (option) =>
      /^One-handed ·/.test(option.label) && !option.value.endsWith(':none'),
  );
  const charmChoice = choices.find(
    (option) =>
      /^One-handed ·/.test(option.label) &&
      /charm/i.test(option.label) &&
      !option.value.endsWith(':none'),
  );
  const twoHandChoice = choices.find(
    (option) =>
      /^Two-handed ·/.test(option.label) && option.value.endsWith(':none'),
  );
  const invalidTwoHandPair = choices.filter(
    (option) =>
      /^Two-handed ·/.test(option.label) && !option.value.endsWith(':none'),
  );
  if (!pairChoice || !twoHandChoice || invalidTwoHandPair.length)
    throw new Error(
      'Warrior Priest options lack a valid one-hand pair or standalone two-hander, or contain an invalid 2H/off-hand pair',
    );
  const slotLabels = async () =>
    Object.fromEntries(
      await Promise.all(
        ['Main Hand', 'Off Hand'].map(async (slot) => [
          slot,
          await page
            .getByRole('button', { name: new RegExp('^' + slot + ':') })
            .getAttribute('aria-label'),
        ]),
      ),
    );
  const inspectCurrentItems = async () => {
    const labels = await slotLabels();
    return Object.fromEntries(
      Object.entries(labels).map(([slot, label]) => {
        const name = label.match(new RegExp('^' + slot + ': (.*?)\\.'))?.[1];
        const item = apiItems.find((entry) => entry.name === name);
        const metadata = item ? heldMetadata[item.id] : undefined;
        return [
          slot,
          {
            label,
            itemId: item?.id,
            modelId: item?.modelId,
            twoHanded: metadata?.[4],
            slotId: metadata?.[3],
            career: item?.careerRestriction,
          },
        ];
      }),
    );
  };
  await weaponSelect.selectOption(pairChoice.value);
  await page.waitForFunction(
    () =>
      ['Main Hand', 'Off Hand'].every((slot) => {
        const label =
          [...document.querySelectorAll('.gear-preview__slot-select')]
            .find((button) =>
              button.getAttribute('aria-label')?.startsWith(slot + ':'),
            )
            ?.getAttribute('aria-label') ?? '';
        return label && !label.includes('Empty');
      }),
    undefined,
    { timeout: 30_000 },
  );
  await page.waitForTimeout(1_500);
  const oneHandPair = await inspectCurrentItems();
  await page.locator('.gear-preview__scene-viewport canvas').screenshot({
    path: path.join(
      os.tmpdir(),
      'gear-preview-warrior-priest-onehand-pair.png',
    ),
  });
  if (charmChoice) {
    await weaponSelect.selectOption(charmChoice.value);
    await page.waitForFunction(
      () =>
        ['Main Hand', 'Off Hand'].every((slot) => {
          const label =
            [...document.querySelectorAll('.gear-preview__slot-select')]
              .find((button) =>
                button.getAttribute('aria-label')?.startsWith(slot + ':'),
              )
              ?.getAttribute('aria-label') ?? '';
          return label && !label.includes('Empty');
        }),
      undefined,
      { timeout: 30_000 },
    );
  }
  const charmPair = charmChoice ? await inspectCurrentItems() : undefined;
  await weaponSelect.selectOption(twoHandChoice.value);
  await page.waitForFunction(
    () => {
      const labels = [
        ...document.querySelectorAll('.gear-preview__slot-select'),
      ].map((button) => button.getAttribute('aria-label') ?? '');
      return (
        labels.some(
          (label) => label.startsWith('Main Hand:') && !label.includes('Empty'),
        ) &&
        labels.some(
          (label) => label.startsWith('Off Hand:') && label.includes('Empty'),
        )
      );
    },
    undefined,
    { timeout: 30_000 },
  );
  const twoHand = await inspectCurrentItems();
  await page.waitForTimeout(1_500);
  await page.locator('.gear-preview__scene-viewport canvas').screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-warrior-priest-twohand.png'),
  });
  await page
    .getByRole('button', { name: /Equip default Sovereign set/i })
    .click();
  await page.waitForFunction(
    () => {
      const selected =
        document.querySelector('#gear-armor-set-choice option:checked')
          ?.textContent ?? '';
      return /sovereign/i.test(selected);
    },
    undefined,
    { timeout: 30_000 },
  );
  const buttonAppliedSet = await page
    .locator('#gear-armor-set-choice option:checked')
    .textContent();
  await careerSelect.selectOption('SWORD_MASTER');
  await page.waitForFunction(
    () => {
      const career = document.querySelector('#gear-career');
      const armour = document.querySelector('#gear-armor-set-choice');
      const weapons = document.querySelector('#gear-weapon-set-choice');
      const body =
        [...document.querySelectorAll('.gear-preview__slot-select')]
          .find((button) =>
            button.getAttribute('aria-label')?.startsWith('Body:'),
          )
          ?.getAttribute('aria-label') ?? '';
      return (
        career?.value === 'SWORD_MASTER' &&
        armour instanceof HTMLSelectElement &&
        !!armour.value &&
        weapons instanceof HTMLSelectElement &&
        !weapons.disabled &&
        body.startsWith('Body:') &&
        !body.includes('Empty')
      );
    },
    undefined,
    { timeout: 90_000 },
  );
  const swordmaster = {
    armourSet: await page
      .locator('#gear-armor-set-choice option:checked')
      .textContent(),
    armourOptions: await page.locator('#gear-armor-set-choice option').count(),
    weaponOptions: await page.locator('#gear-weapon-set-choice option').count(),
  };
  await careerSelect.selectOption('CHOSEN');
  await page.waitForFunction(
    () => {
      const armour = document.querySelector('#gear-armor-set-choice');
      const weapons = document.querySelector('#gear-weapon-set-choice');
      return (
        document.querySelector('#gear-career')?.value === 'CHOSEN' &&
        armour instanceof HTMLSelectElement &&
        !!armour.value &&
        weapons instanceof HTMLSelectElement &&
        !weapons.disabled &&
        weapons.options.length > 2
      );
    },
    undefined,
    { timeout: 90_000 },
  );
  await page.waitForTimeout(1_500);
  const chosenOptions = await weaponSelect
    .locator('option')
    .evaluateAll((options) =>
      options
        .map((option) => ({
          value: option.value,
          label: option.textContent?.trim() ?? '',
        }))
        .filter((option) => option.value),
    );
  const chosenPairChoice = chosenOptions.find(
    (option) =>
      /^One-handed ·/.test(option.label) &&
      !/broken pipe/i.test(option.label) &&
      !option.value.endsWith(':none'),
  );
  const chosenTwoHandChoice = chosenOptions.find(
    (option) =>
      /^Two-handed ·/.test(option.label) && option.value.endsWith(':none'),
  );
  const chosenInvalidTwoHandPairs = chosenOptions.filter(
    (option) =>
      /^Two-handed ·/.test(option.label) && !option.value.endsWith(':none'),
  );
  if (
    !chosenPairChoice ||
    !chosenTwoHandChoice ||
    chosenInvalidTwoHandPairs.length
  )
    throw new Error(
      'Chosen lacks a valid one-hand pair or standalone two-hander, or contains an invalid 2H/off-hand pair',
    );
  await weaponSelect.selectOption(chosenPairChoice.value);
  await page.waitForFunction(
    () =>
      ['Main Hand', 'Off Hand'].every((slot) => {
        const label =
          [...document.querySelectorAll('.gear-preview__slot-select')]
            .find((button) =>
              button.getAttribute('aria-label')?.startsWith(slot + ':'),
            )
            ?.getAttribute('aria-label') ?? '';
        return label && !label.includes('Empty');
      }),
    undefined,
    { timeout: 30_000 },
  );
  await page.waitForTimeout(1_500);
  const chosenOneHandPair = await inspectCurrentItems();
  await page.locator('.gear-preview__scene-viewport canvas').screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-chosen-onehand-pair.png'),
  });
  await weaponSelect.selectOption(chosenTwoHandChoice.value);
  await page.waitForFunction(
    () => {
      const labels = [
        ...document.querySelectorAll('.gear-preview__slot-select'),
      ].map((button) => button.getAttribute('aria-label') ?? '');
      return (
        labels.some(
          (label) => label.startsWith('Main Hand:') && !label.includes('Empty'),
        ) &&
        labels.some(
          (label) => label.startsWith('Off Hand:') && label.includes('Empty'),
        )
      );
    },
    undefined,
    { timeout: 30_000 },
  );
  await page.waitForTimeout(1_500);
  const chosenTwoHand = await inspectCurrentItems();
  await page.locator('.gear-preview__scene-viewport canvas').screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-chosen-twohand.png'),
  });
  await careerSelect.selectOption('DISCIPLE_OF_KHAINE');
  await page.waitForFunction(
    () => {
      const armour = document.querySelector('#gear-armor-set-choice');
      const weapons = document.querySelector('#gear-weapon-set-choice');
      return (
        document.querySelector('#gear-career')?.value ===
          'DISCIPLE_OF_KHAINE' &&
        armour instanceof HTMLSelectElement &&
        !!armour.value &&
        weapons instanceof HTMLSelectElement &&
        !weapons.disabled &&
        weapons.options.length > 2
      );
    },
    undefined,
    { timeout: 90_000 },
  );
  const dokOptions = await weaponSelect
    .locator('option')
    .evaluateAll((options) =>
      options
        .map((option) => ({
          value: option.value,
          label: option.textContent?.trim() ?? '',
        }))
        .filter((option) => option.value),
    );
  const charmPairChoice = dokOptions.find(
    (option) =>
      /^One-handed ·/.test(option.label) &&
      option.value.includes('+charm:') &&
      !option.value.endsWith(':none'),
  );
  const dokTwoHandChoices = dokOptions.filter((option) =>
    /^Two-handed ·/.test(option.label),
  );
  if (!charmPairChoice || dokTwoHandChoices.length) {
    console.log(
      JSON.stringify(
        {
          discipleOfKhaine: {
            optionCount: dokOptions.length,
            options: dokOptions.slice(0, 40),
          },
        },
        null,
        2,
      ),
    );
    throw new Error(
      'Disciple of Khaine must provide its source-defined 1H/charm pair and no great-weapon option',
    );
  }
  await weaponSelect.selectOption(charmPairChoice.value);
  await page.waitForFunction(
    () =>
      ['Main Hand', 'Off Hand'].every((slot) => {
        const label =
          [...document.querySelectorAll('.gear-preview__slot-select')]
            .find((button) =>
              button.getAttribute('aria-label')?.startsWith(slot + ':'),
            )
            ?.getAttribute('aria-label') ?? '';
        return label && !label.includes('Empty');
      }),
    undefined,
    { timeout: 30_000 },
  );
  await page.waitForTimeout(1_500);
  const dokCharmPair = await inspectCurrentItems();
  await page.locator('.gear-preview__scene-viewport canvas').screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-dok-charm-pair.png'),
  });
  await careerSelect.selectOption('SLAYER');
  await page.waitForFunction(
    () => {
      const weapons = document.querySelector('#gear-weapon-set-choice');
      return (
        document.querySelector('#gear-career')?.value === 'SLAYER' &&
        weapons instanceof HTMLSelectElement &&
        !weapons.disabled &&
        weapons.options.length > 2
      );
    },
    undefined,
    { timeout: 90_000 },
  );
  const slayerOptions = await weaponSelect
    .locator('option')
    .evaluateAll((options) =>
      options
        .map((option) => ({
          value: option.value,
          label: option.textContent?.trim() ?? '',
        }))
        .filter((option) => option.value),
    );
  const slayerPairChoice = slayerOptions.find(
    (option) =>
      /^One-handed ·/.test(option.label) && !option.value.endsWith(':none'),
  );
  const slayerTwoHandChoice = slayerOptions.find(
    (option) =>
      /^Two-handed ·/.test(option.label) && option.value.endsWith(':none'),
  );
  const slayerInvalidTwoHandPairs = slayerOptions.filter(
    (option) =>
      /^Two-handed ·/.test(option.label) && !option.value.endsWith(':none'),
  );
  if (
    !slayerPairChoice ||
    !slayerTwoHandChoice ||
    slayerInvalidTwoHandPairs.length
  )
    throw new Error(
      'Slayer lacks a valid dual-wield pair or standalone 2H option, or contains an invalid 2H/off-hand pair',
    );
  await weaponSelect.selectOption(slayerPairChoice.value);
  await page.waitForFunction(
    () =>
      ['Main Hand', 'Off Hand'].every((slot) => {
        const label =
          [...document.querySelectorAll('.gear-preview__slot-select')]
            .find((button) =>
              button.getAttribute('aria-label')?.startsWith(slot + ':'),
            )
            ?.getAttribute('aria-label') ?? '';
        return label && !label.includes('Empty');
      }),
    undefined,
    { timeout: 30_000 },
  );
  await page.waitForTimeout(1_500);
  const slayerOneHandPair = await inspectCurrentItems();
  await page.locator('.gear-preview__scene-viewport canvas').screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-slayer-dual-wield.png'),
  });
  await weaponSelect.selectOption(slayerTwoHandChoice.value);
  await page.waitForFunction(
    () => {
      const labels = [
        ...document.querySelectorAll('.gear-preview__slot-select'),
      ].map((button) => button.getAttribute('aria-label') ?? '');
      return (
        labels.some(
          (label) => label.startsWith('Main Hand:') && !label.includes('Empty'),
        ) &&
        labels.some(
          (label) => label.startsWith('Off Hand:') && label.includes('Empty'),
        )
      );
    },
    undefined,
    { timeout: 30_000 },
  );
  await page.waitForTimeout(1_500);
  const slayerTwoHand = await inspectCurrentItems();
  await page.locator('.gear-preview__scene-viewport canvas').screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-slayer-twohand.png'),
  });
  await careerSelect.selectOption('BRIGHT_WIZARD');
  await page.waitForFunction(
    () => {
      const weapons = document.querySelector('#gear-weapon-set-choice');
      return (
        document.querySelector('#gear-career')?.value === 'BRIGHT_WIZARD' &&
        weapons instanceof HTMLSelectElement &&
        !weapons.disabled &&
        weapons.options.length > 2
      );
    },
    undefined,
    { timeout: 90_000 },
  );
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('.gear-preview__slot-select')].some(
        (button) =>
          button.getAttribute('aria-label')?.startsWith('Main Hand:') &&
          /Besieger/i.test(button.getAttribute('aria-label') ?? ''),
      ),
    undefined,
    { timeout: 45_000 },
  );
  const brightWizardOptions = await weaponSelect
    .locator('option')
    .evaluateAll((options) =>
      options
        .map((option) => ({
          value: option.value,
          label: option.textContent?.trim() ?? '',
        }))
        .filter((option) => option.value),
    );
  const staffChoice = brightWizardOptions.find((option) =>
    option.value.startsWith('weapon-config:staff+'),
  );
  if (!staffChoice) {
    console.log(
      JSON.stringify(
        {
          brightWizard: {
            optionCount: brightWizardOptions.length,
            options: brightWizardOptions
              .filter(
                (option) =>
                  /staff|stave/i.test(option.label) ||
                  /staff/.test(option.value),
              )
              .slice(0, 20),
          },
        },
        null,
        2,
      ),
    );
    throw new Error(
      'Bright Wizard does not expose its career-appropriate staff configuration',
    );
  }
  const staffItemId = staffChoice.value.split(':')[2];
  const staffItem = JSON.parse(
    fs.readFileSync(
      path.join(root, 'public/gear-preview/catalogues/v1/BRIGHT_WIZARD.json'),
      'utf8',
    ),
  ).weapons.find((item) => item.id === staffItemId);
  if (!staffItem)
    throw new Error(
      `Bright Wizard snapshot lacks selected staff item ${staffItemId}`,
    );
  await weaponSelect.selectOption(staffChoice.value);
  await page
    .waitForFunction(
      (name) => {
        const labels = [
          ...document.querySelectorAll('.gear-preview__slot-select'),
        ].map((button) => button.getAttribute('aria-label') ?? '');
        const main =
          labels.find((label) => label.startsWith('Main Hand:')) ?? '';
        return (
          main.includes(name) &&
          labels.some(
            (label) => label.startsWith('Off Hand:') && label.includes('Empty'),
          )
        );
      },
      staffItem.name,
      { timeout: 30_000 },
    )
    .catch(async () => {
      const labels = await page
        .locator('.gear-preview__slot-select')
        .evaluateAll((buttons) =>
          buttons.map((button) => button.getAttribute('aria-label')),
        );
      throw new Error(
        `Bright Wizard staff item ${staffItem.name} did not replace the Besieger default: ${JSON.stringify(labels)}`,
      );
    });
  await page.waitForTimeout(1_500);
  const brightWizardStaff = await inspectCurrentItems();
  await page.locator('.gear-preview__scene-viewport canvas').screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-bright-wizard-staff.png'),
  });
  const knownMissingSlayerHairErrors = pageErrors.filter((error) =>
    error.includes('dw_base_hair_sl_c_01/dwm.glb'),
  );
  const unexpectedPageErrors = pageErrors.filter(
    (error) => !error.includes('dw_base_hair_sl_c_01/dwm.glb'),
  );
  const result = {
    warriorPriest: {
      defaultArmour,
      optionCount: choices.length,
      pairChoice,
      charmChoice,
      twoHandChoice,
      invalidTwoHandPair,
      oneHandPair,
      charmPair,
      twoHand,
    },
    swordmaster,
    chosen: {
      optionCount: chosenOptions.length,
      pairChoice: chosenPairChoice,
      twoHandChoice: chosenTwoHandChoice,
      invalidTwoHandPairs: chosenInvalidTwoHandPairs,
      oneHandPair: chosenOneHandPair,
      twoHand: chosenTwoHand,
    },
    discipleOfKhaine: {
      optionCount: dokOptions.length,
      charmPairChoice,
      twoHandChoices: dokTwoHandChoices,
      charmPair: dokCharmPair,
      charmAssetResponses,
    },
    slayer: {
      optionCount: slayerOptions.length,
      pairChoice: slayerPairChoice,
      twoHandChoice: slayerTwoHandChoice,
      invalidTwoHandPairs: slayerInvalidTwoHandPairs,
      oneHandPair: slayerOneHandPair,
      twoHand: slayerTwoHand,
    },
    brightWizard: {
      optionCount: brightWizardOptions.length,
      staffChoice,
      staff: brightWizardStaff,
    },
    pageErrors,
    knownMissingSlayerHairErrors,
    graphQLErrors,
  };
  result.sovereignButtonSet = buttonAppliedSet;
  console.log(JSON.stringify(result, null, 2));
  if (
    !/sovereign/i.test(defaultArmour ?? '') ||
    Object.values(oneHandPair).some(
      (item) => item.twoHanded !== false || !item.itemId,
    ) ||
    twoHand['Main Hand'].twoHanded !== true ||
    twoHand['Main Hand'].itemId == null ||
    !twoHand['Off Hand'].label.includes('Empty') ||
    !/sovereign/i.test(buttonAppliedSet ?? '') ||
    !/sovereign/i.test(swordmaster.armourSet ?? '') ||
    swordmaster.armourOptions < 2 ||
    swordmaster.weaponOptions < 2 ||
    Object.values(chosenOneHandPair).some(
      (item) => item.twoHanded !== false || !item.itemId,
    ) ||
    chosenTwoHand['Main Hand'].twoHanded !== true ||
    !chosenTwoHand['Main Hand'].itemId ||
    !chosenTwoHand['Off Hand'].label.includes('Empty') ||
    Object.values(dokCharmPair).some(
      (item) => item.twoHanded !== false || !item.itemId,
    ) ||
    Object.values(slayerOneHandPair).some(
      (item) => item.twoHanded !== false || !item.itemId,
    ) ||
    slayerTwoHand['Main Hand'].twoHanded !== true ||
    !slayerTwoHand['Main Hand'].itemId ||
    !slayerTwoHand['Off Hand'].label.includes('Empty') ||
    !brightWizardStaff['Main Hand'].itemId ||
    !brightWizardStaff['Off Hand'].label.includes('Empty') ||
    !charmAssetResponses.some((asset) => asset.status === 200) ||
    !knownMissingSlayerHairErrors.length ||
    unexpectedPageErrors.length ||
    graphQLErrors.length
  ) {
    throw new Error(
      'Warrior Priest one-hand/two-hand career compatibility did not match authoritative item metadata and slot replacement',
    );
  }
  if (
    charmChoice &&
    Object.values(charmPair).some(
      (item) => item.twoHanded !== false || !item.itemId,
    )
  )
    throw new Error(
      'Warrior Priest hammer/charm option conflicts with authoritative one-hand metadata',
    );
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
