const fs = require('node:fs');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.resolve(__dirname, '..');
const creator = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/character-features.v1.json'),
    'utf8',
  ),
);
const looks = JSON.parse(
  fs.readFileSync(path.join(root, 'public/gear-preview/looks.json'), 'utf8'),
);
const palettes = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/appearance-palettes.json'),
    'utf8',
  ),
);
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const normalize = (value) => value.trim().toLowerCase();
const colorsFeature = (feature) => /colou?r/i.test(feature.label);
const maleOnlyCareers = new Set([
  'SLAYER',
  'BLACK_ORC',
  'CHOPPA',
  'SHAMAN',
  'SQUIG_HERDER',
  'CHOSEN',
  'MARAUDER',
]);
const femaleOnlyCareers = new Set(['WITCH_ELF']);
const supportedGenders = (career) =>
  maleOnlyCareers.has(career)
    ? [1]
    : femaleOnlyCareers.has(career)
      ? [2]
      : Object.keys(creator.careers[career].genders).map(Number);
// This missing client asset is already recorded as an isolated Slayer limitation.
// ScryTome omits a choice whose FigurePart cannot resolve; it must not create a
// duplicate None or make the rest of the career's controls disappear.
const knownUnavailableParts = new Set(['dw_base_hair_sl_c_01']);

function expectedControls(career, gender, artId) {
  const features = creator.careers[career]?.genders[String(gender)] ?? [];
  const art = looks.arts.find((candidate) => candidate.artId === Number(artId));
  if (
    !art ||
    art.career !== career ||
    (art.gender !== 0 && art.gender !== Number(gender))
  ) {
    throw new Error(
      `No source CharacterArt for ${career} gender ${gender} art ${artId}`,
    );
  }
  const groups = new Map(art.groups.map((group) => [group.index, group]));
  const parts = features
    .filter((feature) => !colorsFeature(feature))
    .flatMap((feature) => {
      const group = groups.get(feature.index);
      if (!group) return [];
      const options = group.options
        .filter((option) => {
          const name = feature.optionNames[option.value]?.trim();
          const resolvedParts = option.parts.filter(
            (part) => !knownUnavailableParts.has(part),
          );
          return (
            Boolean(name) &&
            (resolvedParts.length > 0 ||
              (name.toLowerCase() === 'none' && option.parts.length === 0))
          );
        })
        .map((option) => feature.optionNames[option.value]);
      return options.length
        ? [
            {
              kind: 'part',
              index: feature.index,
              label: feature.label,
              options,
            },
          ]
        : [];
    });
  const coreLabels = ['face', 'hair', 'beard'];
  const core = coreLabels.flatMap((label) =>
    parts.filter((part) => normalize(part.label) === label),
  );
  const detail = parts.filter(
    (part) => !coreLabels.includes(normalize(part.label)),
  );
  const color = features.filter(colorsFeature).flatMap((feature) => {
    const palette = palettes.arts[String(artId)]?.palettes.find(
      (candidate) => candidate.index === feature.index,
    );
    if (!palette) return [];
    const options = palette.options.flatMap((option) => {
      const label = feature.optionNames[option.value];
      return label
        ? [
            {
              label,
              available: option.availableAtCreation,
              value: option.value,
            },
          ]
        : [];
    });
    return options.length
      ? [{ kind: 'color', index: feature.index, label: feature.label, options }]
      : [];
  });
  return { art, controls: [...core, ...detail, ...color] };
}

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const failedAssetRequests = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('requestfailed', (request) => {
    if (
      /gear-preview\/(?:looks|character-features|appearance-palettes|figure-part|figleaf)|assets\.warol.*figures/i.test(
        request.url(),
      )
    ) {
      failedAssetRequests.push(request.url());
    }
  });
  await page.goto(
    `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`,
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 60_000 });
  await page
    .locator('.gear-preview__looks-panel')
    .waitFor({ state: 'visible', timeout: 30_000 });

  const careerSelect = page.locator('#gear-career');
  const careerValues = Object.keys(creator.careers);
  const results = [];
  const unsupportedGenderChecks = [];
  for (const career of careerValues) {
    await careerSelect.selectOption(career);
    await page.waitForFunction(
      (expectedCareer) =>
        document.querySelector('.gear-preview__looks-panel')?.dataset.career ===
          expectedCareer &&
        document.querySelector('.gear-preview__looks-panel')?.dataset.artId,
      career,
      { timeout: 30_000 },
    );
    const genders = supportedGenders(career);
    for (const gender of Object.keys(creator.careers[career].genders)
      .map(Number)
      .filter((candidate) => !genders.includes(candidate))) {
      const unsupportedLabel = gender === 2 ? 'Female' : 'Male';
      const disabled = await page
        .getByLabel(unsupportedLabel, { exact: true })
        .isDisabled();
      unsupportedGenderChecks.push({ career, gender, disabled });
    }
    for (const gender of genders) {
      if (
        Number(
          await page
            .locator('.gear-preview__looks-panel')
            .getAttribute('data-gender'),
        ) !== gender
      ) {
        const genderLabel = gender === 2 ? 'Female' : 'Male';
        const radioState = await page
          .getByLabel(genderLabel, { exact: true })
          .evaluate((input) => ({
            disabled: input.disabled,
            checked: input.checked,
          }));
        if (radioState.disabled) {
          const current = await page
            .locator('.gear-preview__looks-panel')
            .evaluate((panel) => ({
              career: panel.dataset.career,
              gender: panel.dataset.gender,
              artId: panel.dataset.artId,
            }));
          results.push({
            career,
            gender,
            issue: 'source-supported gender control is disabled',
            current,
            radioState,
          });
          break;
        }
        await page.getByLabel(genderLabel, { exact: true }).check();
      }
      await page.waitForFunction(
        ({ career: expectedCareer, gender: expectedGender }) => {
          const panel = document.querySelector('.gear-preview__looks-panel');
          return (
            panel?.dataset.career === expectedCareer &&
            Number(panel.dataset.gender) === expectedGender &&
            panel.dataset.artId
          );
        },
        { career, gender },
        { timeout: 30_000 },
      );
      const snapshot = await page
        .locator('.gear-preview__looks-panel')
        .evaluate((panel) => ({
          career: panel.dataset.career,
          gender: Number(panel.dataset.gender),
          artId: Number(panel.dataset.artId),
          controls: [
            ...panel.querySelectorAll('.gear-preview__look-group'),
          ].map((section) => {
            const label =
              section.querySelector(':scope > strong')?.textContent?.trim() ??
              '';
            const swatches = section.querySelector(
              '.gear-preview__look-colors',
            );
            const buttons = [
              ...section.querySelectorAll('.gear-preview__look-options button'),
            ];
            return swatches
              ? {
                  kind: 'color',
                  label,
                  options: [...swatches.querySelectorAll('button')].map(
                    (button) => ({
                      label: button.getAttribute('aria-label'),
                      enabled: !button.disabled,
                    }),
                  ),
                  selected: [
                    ...swatches.querySelectorAll('button[aria-pressed="true"]'),
                  ].length,
                }
              : {
                  kind: 'part',
                  label,
                  options: buttons.map((button) => button.textContent.trim()),
                  titles: buttons.map((button) => button.title),
                  selected: buttons.filter(
                    (button) => button.getAttribute('aria-pressed') === 'true',
                  ).length,
                };
          }),
        }));
      const expected = expectedControls(career, gender, snapshot.artId);
      const actualSignature = snapshot.controls.map(
        ({ kind, label, options }) =>
          `${kind}:${label}:${options.map((option) => (typeof option === 'string' ? option : option.label)).join('|')}`,
      );
      const expectedSignature = expected.controls.map(
        ({ kind, label, options }) =>
          `${kind}:${label}:${options.map((option) => (typeof option === 'string' ? option : option.label)).join('|')}`,
      );
      const duplicates = snapshot.controls.flatMap((control) =>
        control.kind === 'part'
          ? control.options
              .filter(
                (name, index) =>
                  normalize(name) === 'none' &&
                  control.options.findIndex(
                    (candidate) => normalize(candidate) === 'none',
                  ) !== index,
              )
              .map(() => `${control.label}: duplicate None`)
          : [],
      );
      const selectedErrors = snapshot.controls
        .filter((control) => control.selected !== 1)
        .map(
          (control) => `${control.label}: ${control.selected} selected choices`,
        );
      const expectedColors = expected.controls.filter(
        (control) => control.kind === 'color',
      );
      const actualColors = snapshot.controls.filter(
        (control) => control.kind === 'color',
      );
      const restrictionErrors = expectedColors.flatMap((control, index) => {
        const actual = actualColors[index];
        return control.options.flatMap((option, optionIndex) =>
          actual?.options[optionIndex]?.enabled === option.available
            ? []
            : [
                `${control.label} ${option.label}: availableAtCreation=${option.available}, enabled=${actual?.options[optionIndex]?.enabled}`,
              ],
        );
      });
      const mismatch =
        JSON.stringify(actualSignature) !== JSON.stringify(expectedSignature);
      results.push({
        career,
        gender,
        body: expected.art.body,
        artId: snapshot.artId,
        controls: snapshot.controls.length,
        mismatch,
        duplicates,
        selectedErrors,
        restrictionErrors,
        ...(mismatch
          ? { expected: expectedSignature, actual: actualSignature }
          : {}),
      });
      if (
        mismatch ||
        duplicates.length ||
        selectedErrors.length ||
        restrictionErrors.length
      )
        break;
    }
    if (
      results.at(-1)?.mismatch ||
      results.at(-1)?.issue ||
      results.at(-1)?.duplicates?.length ||
      results.at(-1)?.selectedErrors?.length ||
      results.at(-1)?.restrictionErrors?.length
    )
      break;
    await page.waitForTimeout(350);
  }

  // Exercise state cleanup with a creator option and a generic creator colour, then switch body.
  const metalGroup = page
    .locator('.gear-preview__looks-panel .gear-preview__look-group')
    .filter({ has: page.locator('strong', { hasText: /^Metal colour$/ }) });
  if (await metalGroup.count()) {
    const swatches = metalGroup.locator('.gear-preview__look-colors button');
    const lastEnabled = await swatches.evaluateAll((buttons) =>
      buttons
        .map((button, index) => (button.disabled ? -1 : index))
        .filter((index) => index >= 0)
        .at(-1),
    );
    if (lastEnabled > 0) await swatches.nth(lastEnabled).click();
  }
  const detailGroup = page
    .locator('.gear-preview__looks-panel .gear-preview__look-group')
    .filter({ has: page.locator('strong', { hasText: /^Jewellery$/ }) });
  if (await detailGroup.count()) {
    const candidates = detailGroup.locator(
      '.gear-preview__look-options button',
    );
    if ((await candidates.count()) > 1) await candidates.nth(1).click();
  }
  // Changing Ironbreaker hair colour also colours the selected beard: this art
  // binds both FigureParts to the same creator palette and has no Beard colour row.
  await careerSelect.selectOption('IRON_BREAKER');
  await page.waitForFunction(
    () =>
      document.querySelector('.gear-preview__looks-panel')?.dataset.career ===
        'IRON_BREAKER' &&
      Number(
        document.querySelector('.gear-preview__looks-panel')?.dataset.gender,
      ) === 1,
    { timeout: 30_000 },
  );
  await page
    .getByRole('button', { name: 'Clear equipment', exact: true })
    .click();
  await page
    .getByRole('status')
    .filter({ hasText: 'Cleared all equipment slots.' })
    .waitFor({ state: 'visible', timeout: 20_000 });
  const hairOptions = page
    .locator('.gear-preview__looks-panel .gear-preview__look-group')
    .filter({ has: page.locator('strong', { hasText: /^Hair$/ }) })
    .locator('.gear-preview__look-options button');
  await hairOptions.filter({ hasText: /^None$/ }).click();
  const beardOptions = page
    .locator('.gear-preview__looks-panel .gear-preview__look-group')
    .filter({ has: page.locator('strong', { hasText: /^Beard$/ }) })
    .locator('.gear-preview__look-options button');
  await beardOptions.first().click();
  const hairColorGroup = page
    .locator('.gear-preview__looks-panel .gear-preview__look-group')
    .filter({ has: page.locator('strong', { hasText: /^Hair colour$/ }) });
  if (
    await page
      .locator('.gear-preview__looks-panel .gear-preview__look-group')
      .filter({ has: page.locator('strong', { hasText: /^Beard colour$/ }) })
      .count()
  ) {
    throw new Error(
      'The character has a synthetic Beard colour control despite sharing the creator Hair colour palette.',
    );
  }
  const hairColors = hairColorGroup.locator(
    '.gear-preview__look-colors button',
  );
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  const headHash = () =>
    canvas.evaluate((node) => {
      const gl = node.getContext('webgl2') || node.getContext('webgl');
      if (!gl) return 'no-webgl';
      gl.finish();
      const left = Math.floor(node.width * 0.36),
        top = Math.floor(node.height * 0.29),
        width = Math.floor(node.width * 0.28),
        height = Math.floor(node.height * 0.24);
      const pixels = new Uint8Array(width * height * 4);
      gl.readPixels(
        left,
        node.height - top - height,
        width,
        height,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        pixels,
      );
      let hash = 2166136261;
      for (const pixel of pixels) hash = Math.imul(hash ^ pixel, 16777619);
      return hash >>> 0;
    });
  const firstHairColor = await hairColors.evaluateAll((buttons) =>
    buttons.findIndex((button) => !button.disabled),
  );
  const lastHairColor = await hairColors.evaluateAll((buttons) =>
    buttons
      .map((button, index) => (button.disabled ? -1 : index))
      .filter((index) => index >= 0)
      .at(-1),
  );
  await hairColors.nth(firstHairColor).click();
  await page.waitForTimeout(1_000);
  const beardHairColorBefore = await headHash();
  await hairColors.nth(lastHairColor).click();
  await page.waitForTimeout(1_500);
  const beardHairColorAfter = await headHash();
  await page.screenshot({
    path: path.join(
      require('node:os').tmpdir(),
      'gear-preview-ironbreaker-shared-hair-beard-palette.png',
    ),
  });
  const sharedBeardHairPalette =
    palettes.arts['138']?.partPalettes?.base_beard_a_01?.primary === 4;
  const sharedPaletteRenderChanged =
    beardHairColorBefore !== beardHairColorAfter;

  // Seed non-default creator detail and colour state, then prove a body switch
  // clears both source-indexed controls instead of carrying stale values over.
  await careerSelect.selectOption('IRON_BREAKER');
  await page.waitForFunction(
    () =>
      document.querySelector('.gear-preview__looks-panel')?.dataset.career ===
        'IRON_BREAKER' &&
      Number(
        document.querySelector('.gear-preview__looks-panel')?.dataset.gender,
      ) === 1,
    { timeout: 30_000 },
  );
  const initialMetal = page
    .locator('.gear-preview__looks-panel .gear-preview__look-group')
    .filter({ has: page.locator('strong', { hasText: /^Metal colour$/ }) })
    .locator('.gear-preview__look-colors button');
  await initialMetal.first().waitFor({ state: 'visible', timeout: 20_000 });
  await initialMetal.last().click();
  const initialJewellery = page
    .locator('.gear-preview__looks-panel .gear-preview__look-group')
    .filter({ has: page.locator('strong', { hasText: /^Jewellery$/ }) })
    .locator('.gear-preview__look-options button');
  await initialJewellery.nth(1).click();
  await page.waitForFunction(
    () =>
      location.hash.includes('creatorColor_') &&
      /trait_\d+=/.test(location.hash),
    { timeout: 10_000 },
  );
  const resetSeeded = true;
  await page.getByLabel('Female', { exact: true }).check({ force: true });
  await page.waitForFunction(
    () =>
      Number(
        document.querySelector('.gear-preview__looks-panel')?.dataset.gender,
      ) === 2,
    { timeout: 20_000 },
  );
  await page.waitForFunction(
    () =>
      !location.hash.includes('creatorColor_') &&
      !/trait_\d+=/.test(location.hash),
    { timeout: 10_000 },
  );
  const resetCleared = true;
  const resetCheck = {
    seeded: resetSeeded,
    clearedOnGenderSwitch: resetCleared,
  };

  const knownAssetError = (message) =>
    message.includes('/dw_base_hair_sl_c_01/dwm.glb');
  const knownUnavailableAssetErrors = pageErrors.filter(knownAssetError);
  const unexpectedPageErrors = pageErrors.filter(
    (message) => !knownAssetError(message),
  );
  const result = {
    careerGenderCases: results.length,
    expectedCases: Object.keys(creator.careers).reduce(
      (total, career) => total + supportedGenders(career).length,
      0,
    ),
    unsupportedGenderChecks,
    results,
    sharedBeardHairPalette,
    sharedPaletteRenderChanged,
    resetCheck,
    knownUnavailableAssetErrors,
    pageErrors: unexpectedPageErrors,
    failedAssetRequests,
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    results.length !== result.expectedCases ||
    results.some(
      (entry) =>
        entry.mismatch ||
        entry.duplicates.length ||
        entry.selectedErrors.length ||
        entry.restrictionErrors.length,
    ) ||
    unsupportedGenderChecks.some((entry) => !entry.disabled) ||
    !sharedBeardHairPalette ||
    !sharedPaletteRenderChanged ||
    (resetCheck.seeded && resetCheck.clearedOnGenderSwitch === false) ||
    unexpectedPageErrors.length ||
    failedAssetRequests.length
  ) {
    throw new Error(
      'The rendered Looks controls diverge from source career/gender appearance data.',
    );
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
