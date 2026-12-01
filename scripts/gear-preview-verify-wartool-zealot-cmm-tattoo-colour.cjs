const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.join(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4192';
const readJson = (relativePath) =>
  JSON.parse(fs.readFileSync(path.join(root, relativePath), 'utf8'));

const looks = readJson('public/gear-preview/looks.json').arts.find(
  (art) => art.artId === 18,
);
const features = readJson('public/gear-preview/character-features.v1.json')
  .careers.ZEALOT.genders['1'];
const paletteArt = readJson('public/gear-preview/appearance-palettes.json')
  .arts['18'];
const palette = paletteArt?.palettes.find((entry) => entry.index === 7);
const hairPalette = paletteArt?.palettes.find((entry) => entry.index === 4);
const sourceArt = readJson(
  'public/gear-preview/figleaf-character-art-colors-source.json',
).arts.find((art) => art.id === 18);
const figurePart = readJson('public/gear-preview/figleaf-appearance.json')
  .parts['cm_base_bacc_07.figpart'];
const observedFigureParts = Object.fromEntries(
  ['base_body_01', 'base_head_a_02', 'base_hair_c_01', 'cm_base_bacc_07'].map(
    (part) => [
      part,
      readJson('public/gear-preview/figleaf-appearance.json').parts[
        `${part}.figpart`
      ]?.id,
    ],
  ),
);

if (
  !looks ||
  looks.career !== 'ZEALOT' ||
  looks.body !== 'cmm' ||
  looks.race !== 3 ||
  looks.gender !== 1
) {
  throw new Error(
    'Expected source-backed male Chaos Zealot CMM art 18 was not found',
  );
}
if (
  looks.groups[1]?.options
    .find((option) => option.value === 0)
    ?.parts.includes('cm_base_bacc_07') !== true
) {
  throw new Error('Zealot Tattoo 1 no longer selects cm_base_bacc_07');
}
if (
  features.find((feature) => feature.index === 1)?.label !== 'Tattoo' ||
  features.find((feature) => feature.index === 7)?.label !== 'Tattoo colour'
) {
  throw new Error(
    'Zealot male creator trait indices no longer identify Tattoo / Tattoo colour',
  );
}
const colorChoice = sourceArt?.figureParts.find(
  (part) => part.figurePartIndex === figurePart?.id,
);
if (
  !palette ||
  !colorChoice ||
  colorChoice.choiceGroup !== 1 ||
  colorChoice.choiceOption !== 0 ||
  colorChoice.colorChoiceA !== 3 ||
  colorChoice.colorChoiceB !== -1 ||
  sourceArt.partChoices.length !== 4 ||
  palette?.colorChoiceIndex !== 3 ||
  paletteArt.partPalettes.cm_base_bacc_07?.primary !== 7 ||
  paletteArt.partPalettes.cm_base_bacc_07?.secondary != null
) {
  throw new Error(
    'Zealot Tattoo 1 FigurePart palette binding no longer matches the source trait byte',
  );
}
const swatches = [0, 1].map((value) =>
  palette.options.find((option) => option.value === value),
);
if (
  swatches[0]?.color?.toLowerCase() !== '#062423' ||
  swatches[1]?.color?.toLowerCase() !== '#2c1f59'
) {
  throw new Error(
    'Zealot tattoo-colour endpoint swatches changed from the expected source entries',
  );
}
const hairSwatch = hairPalette?.options.find((option) => option.value === 9);
if (hairSwatch?.color?.toLowerCase() !== '#635342')
  throw new Error('Expected light Kommando Khaki hair swatch is unavailable');
const decal = figurePart.decals.find((entry) => entry.textureAtlasId === 0);
if (!decal || decal.maskMale !== 533144 || decal.diffuseMale !== 533144) {
  throw new Error(
    'Zealot male CMM tattoo decal mask/diffuse source changed unexpectedly',
  );
}
const partBindings = paletteArt.partPalettes;
if (
  partBindings.cm_base_bacc_07?.primary !== 7 ||
  partBindings.base_hair_c_01?.primary !== 4 ||
  partBindings.base_head_a_02?.primary !== 5 ||
  partBindings.base_head_a_02?.secondary !== 6 ||
  Object.entries(partBindings).some(
    ([part, binding]) =>
      !part.startsWith('cm_base_bacc_') &&
      (binding.primary === 7 || binding.secondary === 7),
  )
) {
  throw new Error(
    'Art18 tattoo-colour palette is no longer isolated to tattoo FigureParts',
  );
}

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const consoleErrors = [];
  const knownDevelopmentWarnings = [];
  const failedRelevantRequests = [];
  const knownOptionalAssetFailures = [];
  const targetAssetFailures = [];
  const unrelatedAssetFailures = [];
  const loadedTargetResponses = [];
  const isRelevant = (url) =>
    /figleaf|decal|gear-preview|assets\.warol/i.test(url);
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    if (
      /decal-sizes\.json|cmm_base_hair_c_spec_01/i.test(text) ||
      text.includes('Accessing element.ref was removed in React 19') ||
      text.includes('Each child in a list should have a unique "key" prop.')
    ) {
      knownDevelopmentWarnings.push(text);
    } else consoleErrors.push(text);
  });
  page.on('requestfailed', (request) => {
    if (isRelevant(request.url()))
      failedRelevantRequests.push({
        url: request.url(),
        error: request.failure()?.errorText ?? 'request failed',
      });
  });
  page.on('response', (response) => {
    if (response.status() >= 400 && isRelevant(response.url())) {
      const failure = { url: response.url(), status: response.status() };
      if (/decal-sizes\.json|cmm_base_hair_c_spec_01/i.test(response.url()))
        knownOptionalAssetFailures.push(failure);
      else if (
        /cm_base_bacc_07|base_body_01\/cmm\.glb|base_head_a_02|base_hair_a_01|decals\/cmm_base_hair_a/i.test(
          response.url(),
        )
      )
        targetAssetFailures.push(failure);
      else unrelatedAssetFailures.push(failure);
    }
    if (
      /figleaf-item-tint-sets\.json|art\/figures\/|decals\/|cm_base_bacc_07|cmm_base_bacc_01_tint_01/i.test(
        response.url(),
      )
    ) {
      loadedTargetResponses.push({
        url: response.url(),
        status: response.status(),
      });
    }
  });

  await page.goto(
    `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`,
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  await canvas.waitFor({ state: 'visible', timeout: 60_000 });
  const careerSelect = page.locator('#gear-career');
  await careerSelect.selectOption('ZEALOT');
  await page.locator('input[name="gear-body"]').nth(0).check();
  await page.waitForFunction(
    () => {
      const panel = document.querySelector('.gear-preview__looks-panel');
      return (
        panel?.dataset.career === 'ZEALOT' &&
        panel.dataset.gender === '1' &&
        panel.dataset.artId === '18'
      );
    },
    undefined,
    { timeout: 60_000 },
  );

  await page
    .getByRole('button', { name: 'Clear equipment', exact: true })
    .waitFor({ state: 'visible', timeout: 30_000 });
  await page.waitForFunction(
    () => {
      const body = [
        ...document.querySelectorAll('.gear-preview__slot-select'),
      ].find((button) =>
        button.getAttribute('aria-label')?.startsWith('Body:'),
      );
      return /Sovereign/.test(body?.getAttribute('aria-label') ?? '');
    },
    undefined,
    { timeout: 60_000 },
  );
  await page
    .getByRole('button', { name: 'Clear equipment', exact: true })
    .click();
  await page
    .getByRole('status')
    .filter({ hasText: 'Cleared all equipment slots.' })
    .waitFor({ state: 'visible', timeout: 15_000 });
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('.gear-preview__slot-select')].every(
        (button) => button.getAttribute('aria-label')?.includes(': Empty.'),
      ),
    undefined,
    { timeout: 20_000 },
  );

  const tattooChoice = page.getByRole('button', {
    name: 'Tattoo 1',
    exact: true,
  });
  await tattooChoice.waitFor({ state: 'visible', timeout: 30_000 });
  await tattooChoice.click();
  await page.waitForFunction(
    () => {
      const group = [
        ...document.querySelectorAll('.gear-preview__look-group'),
      ].find(
        (entry) =>
          entry.querySelector('strong')?.textContent?.trim() === 'Tattoo',
      );
      return (
        group
          ?.querySelector('button[aria-pressed="true"]')
          ?.textContent?.trim() === 'Tattoo 1'
      );
    },
    undefined,
    { timeout: 15_000 },
  );

  const group = (name) =>
    page.locator('.gear-preview__look-group').filter({
      has: page.locator('strong', { hasText: new RegExp(`^${name}$`) }),
    });
  const tattooColorGroup = group('Tattoo colour');
  const colorSwatches = tattooColorGroup.locator('button');
  if ((await colorSwatches.count()) !== palette.options.length) {
    throw new Error(
      `Tattoo colour swatch count differs from art 18 source palette: ${await colorSwatches.count()} vs ${palette.options.length}`,
    );
  }

  const capturePixels = async () =>
    (await canvas.screenshot()).toString('base64');
  const comparePixels = async (first, second) =>
    page.evaluate(
      async ([leftBase64, rightBase64]) => {
        const draw = async (base64) => {
          const image = new Image();
          image.src = `data:image/png;base64,${base64}`;
          await image.decode();
          const canvas = document.createElement('canvas');
          canvas.width = image.width;
          canvas.height = image.height;
          const context = canvas.getContext('2d');
          context.drawImage(image, 0, 0);
          return { width: image.width, height: image.height, context };
        };
        const [left, right] = await Promise.all([
          draw(leftBase64),
          draw(rightBase64),
        ]);
        const regions = {
          hair: { x: 0.44, y: 0.04, w: 0.12, h: 0.08 },
          face: { x: 0.44, y: 0.08, w: 0.12, h: 0.08 },
          tattooChest: { x: 0.31, y: 0.16, w: 0.38, h: 0.17 },
          abdomen: { x: 0.35, y: 0.34, w: 0.3, h: 0.16 },
          leftArmSkin: { x: 0.33, y: 0.27, w: 0.05, h: 0.17 },
          rightArmSkin: { x: 0.62, y: 0.27, w: 0.05, h: 0.17 },
          legSkin: { x: 0.43, y: 0.58, w: 0.14, h: 0.23 },
          upperBack: { x: 0.3, y: 0.13, w: 0.4, h: 0.17 },
          lowerBack: { x: 0.34, y: 0.31, w: 0.32, h: 0.18 },
          background: { x: 0.04, y: 0.24, w: 0.16, h: 0.38 },
        };
        return Object.fromEntries(
          Object.entries(regions).map(([name, roi]) => {
            const x = Math.floor(left.width * roi.x),
              y = Math.floor(left.height * roi.y);
            const width = Math.floor(left.width * roi.w),
              height = Math.floor(left.height * roi.h);
            const a = left.context.getImageData(x, y, width, height).data;
            const b = right.context.getImageData(x, y, width, height).data;
            let changed = 0,
              hashA = 2166136261,
              hashB = 2166136261;
            for (let i = 0; i < a.length; i += 4) {
              const delta = Math.max(
                Math.abs(a[i] - b[i]),
                Math.abs(a[i + 1] - b[i + 1]),
                Math.abs(a[i + 2] - b[i + 2]),
              );
              if (delta > 12) changed++;
              for (let c = 0; c < 4; c++) {
                hashA = Math.imul(hashA ^ a[i + c], 16777619);
                hashB = Math.imul(hashB ^ b[i + c], 16777619);
              }
            }
            return [
              name,
              {
                changedPixels: changed,
                hashA: hashA >>> 0,
                hashB: hashB >>> 0,
                width,
                height,
              },
            ];
          }),
        );
      },
      [first, second],
    );
  const hashState = () =>
    page.evaluate(() =>
      Object.fromEntries(
        [
          ...new URLSearchParams(
            location.hash.slice('#gearpreview='.length),
          ).entries(),
        ].filter(([key]) => /^(trait_[0-3]|creatorColor_[4-7])$/.test(key)),
      ),
    );
  const appearanceSelections = () =>
    page
      .locator('.gear-preview__look-group')
      .evaluateAll((groups) =>
        Object.fromEntries(
          groups.map((entry) => [
            entry.querySelector('strong')?.textContent?.trim(),
            entry
              .querySelector('button[aria-pressed="true"]')
              ?.textContent?.trim() ?? null,
          ]),
        ),
      );
  const selected = async (label, value) =>
    group(label)
      .getByRole('button', { name: value, exact: true })
      .getAttribute('aria-pressed');
  const gpuRenderer = await canvas.evaluate((node) => {
    const context = node.getContext('webgl2') || node.getContext('webgl');
    if (!context) return { version: 'none', renderer: 'none' };
    const extension = context.getExtension('WEBGL_debug_renderer_info');
    return {
      version: context.getParameter(context.VERSION),
      renderer: extension
        ? context.getParameter(extension.UNMASKED_RENDERER_WEBGL)
        : context.getParameter(context.RENDERER),
    };
  });

  const tintSetsResponsePromise = page.waitForResponse(
    (response) =>
      response.url().includes('/gear-preview/figleaf-item-tint-sets.json') &&
      response.status() === 200,
    { timeout: 15_000 },
  );
  await colorSwatches.nth(0).click();
  const tintSetsResponse = await tintSetsResponsePromise;
  const tintSetAsset = await tintSetsResponse.json();
  const tintSetFields = Object.fromEntries(
    tintSetAsset.fields.map((field, index) => [field, index]),
  );
  const runtimeTintSet = tintSetAsset.rows.find(
    (row) =>
      row[tintSetFields.maskSourceIndex] === 533144 &&
      row[tintSetFields.colorSourceIndex] === 533144 &&
      row[tintSetFields.tintSourceIndex] === 533138,
  );
  if (!runtimeTintSet)
    throw new Error(
      'Runtime tint-set snapshot did not contain the exact Zealot tattoo source tuple',
    );
  await page.waitForTimeout(1_500);
  const faceChoice = group('Face').getByRole('button', {
    name: 'Face 1',
    exact: true,
  });
  const hairChoice = group('Hair').getByRole('button', {
    name: 'Hair 2',
    exact: true,
  });
  const hairColorSwatches = group('Hair colour').locator('button');
  const hairColorChoice = hairColorSwatches.nth(9);
  if ((await faceChoice.getAttribute('aria-pressed')) !== 'true')
    await faceChoice.click();
  if ((await hairChoice.getAttribute('aria-pressed')) !== 'true')
    await hairChoice.click();
  if ((await hairColorChoice.getAttribute('aria-pressed')) !== 'true')
    await hairColorChoice.click();
  if ((await hairColorChoice.getAttribute('aria-pressed')) !== 'true')
    throw new Error('Hair colour Kommando Khaki did not become selected');
  await page.waitForTimeout(1_000);
  const captureFacing = async (name) => {
    const bounds = await canvas.boundingBox();
    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + bounds.height / 2;
    const delta = bounds.height * 0.45;
    const turnToRear = async () => {
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + delta, y, { steps: 12 });
      await page.mouse.up();
      await page.waitForTimeout(1_000);
    };
    const frontPath = path.join(
      os.tmpdir(),
      `gear-preview-wartool-zealot-cmm-tattoo-${name}-front.png`,
    );
    const rearPath = path.join(
      os.tmpdir(),
      `gear-preview-wartool-zealot-cmm-tattoo-${name}-rear.png`,
    );
    await canvas.screenshot({ path: frontPath });
    await turnToRear();
    await canvas.screenshot({ path: rearPath });
    await page.mouse.move(x + delta, y);
    await page.mouse.down();
    await page.mouse.move(x, y, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(1_000);
    return { frontPath, rearPath };
  };
  const baselineState = await hashState();
  const appearanceBefore = await appearanceSelections();
  const tealFront = await capturePixels();
  await page.waitForTimeout(500);
  const stableFront = await capturePixels();
  const stabilityDiff = await comparePixels(tealFront, stableFront);
  const tealFrontPath = path.join(
    os.tmpdir(),
    'gear-preview-wartool-zealot-cmm-tattoo-teal-front.png',
  );
  await canvas.screenshot({ path: tealFrontPath });
  await colorSwatches.nth(1).click();
  await page.waitForFunction(
    () => {
      const prefix = '#gearpreview=';
      if (!window.location.hash.startsWith(prefix)) return false;
      const state = new URLSearchParams(
        window.location.hash.slice(prefix.length),
      );
      return (
        state.get('trait_1') === '0' && state.get('creatorColor_7') === '1'
      );
    },
    undefined,
    { timeout: 15_000 },
  );
  await page.waitForTimeout(1_200);
  const purpleFront = await capturePixels();
  const purpleFrontPath = path.join(
    os.tmpdir(),
    'gear-preview-wartool-zealot-cmm-tattoo-purple-front.png',
  );
  await canvas.screenshot({ path: purpleFrontPath });
  const frontDiff = await comparePixels(tealFront, purpleFront);
  const afterColorState = await hashState();
  const appearanceAfter = await appearanceSelections();
  const rearBounds = await canvas.boundingBox();
  const rearX = rearBounds.x + rearBounds.width / 2;
  const rearY = rearBounds.y + rearBounds.height / 2;
  const rearDelta = rearBounds.height * 0.45;
  await page.mouse.move(rearX, rearY);
  await page.mouse.down();
  await page.mouse.move(rearX + rearDelta, rearY, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(1_000);
  const rearPurpleFirst = await capturePixels();
  const purpleRearPath = path.join(
    os.tmpdir(),
    'gear-preview-wartool-zealot-cmm-tattoo-purple-rear.png',
  );
  await canvas.screenshot({ path: purpleRearPath });
  await colorSwatches.nth(0).click();
  await page.waitForTimeout(1_200);
  const rearTeal = await capturePixels();
  const tealRearPath = path.join(
    os.tmpdir(),
    'gear-preview-wartool-zealot-cmm-tattoo-teal-rear.png',
  );
  await canvas.screenshot({ path: tealRearPath });
  await colorSwatches.nth(1).click();
  await page.waitForTimeout(1_200);
  const rearPurpleSecond = await capturePixels();
  const rearDiff = await comparePixels(rearTeal, rearPurpleSecond);
  const rearRepeatDiff = await comparePixels(rearPurpleFirst, rearPurpleSecond);
  await page.mouse.move(rearX + rearDelta, rearY);
  await page.mouse.down();
  await page.mouse.move(rearX, rearY, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(1_000);
  const tealCaptures = { frontPath: tealFrontPath, rearPath: tealRearPath };
  const purpleCaptures = {
    frontPath: purpleFrontPath,
    rearPath: purpleRearPath,
  };

  const tattooNone = group('Tattoo').getByRole('button', {
    name: 'None',
    exact: true,
  });
  await tattooNone.click();
  await page.waitForFunction(
    () =>
      new URLSearchParams(location.hash.slice('#gearpreview='.length)).get(
        'trait_1',
      ) === '13',
    undefined,
    { timeout: 15_000 },
  );
  const noneCaptures = await captureFacing('none');
  const noneSelected = await tattooNone.getAttribute('aria-pressed');
  const colorAfterRemoval = await colorSwatches
    .nth(1)
    .getAttribute('aria-pressed');
  const noneFrontPixels = await capturePixels();
  const removalDiff = await comparePixels(purpleFront, noneFrontPixels);
  await tattooChoice.click();
  await page.waitForFunction(
    () =>
      new URLSearchParams(location.hash.slice('#gearpreview='.length)).get(
        'trait_1',
      ) === '0',
    undefined,
    { timeout: 15_000 },
  );
  const colorAfterReapply = await colorSwatches
    .nth(1)
    .getAttribute('aria-pressed');
  const reappliedFrontPixels = await capturePixels();
  const reapplyDiff = await comparePixels(purpleFront, reappliedFrontPixels);
  const reapplyCaptures = await captureFacing('reapplied');

  await page
    .getByRole('button', { name: 'Equip default Sovereign set', exact: true })
    .click();
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('.gear-preview__slot-select')].some(
        (button) => !button.getAttribute('aria-label')?.includes(': Empty.'),
      ),
    undefined,
    { timeout: 30_000 },
  );
  const colorWhileEquipped = await colorSwatches
    .nth(1)
    .getAttribute('aria-pressed');
  const tattooWhileEquipped = await tattooChoice.getAttribute('aria-pressed');
  await page.waitForTimeout(1_500);
  const equippedFrontPixels = await capturePixels();
  const equippedCaptures = await captureFacing('equipped');
  await page
    .getByRole('button', { name: 'Clear equipment', exact: true })
    .click();
  await page
    .getByRole('status')
    .filter({ hasText: 'Cleared all equipment slots.' })
    .waitFor({ state: 'visible', timeout: 15_000 });
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('.gear-preview__slot-select')].every(
        (button) => button.getAttribute('aria-label')?.includes(': Empty.'),
      ),
    undefined,
    { timeout: 20_000 },
  );
  const colorAfterEquipmentRemoval = await colorSwatches
    .nth(1)
    .getAttribute('aria-pressed');
  const tattooAfterEquipmentRemoval =
    await tattooChoice.getAttribute('aria-pressed');
  await page.waitForTimeout(1_500);
  const restoredFrontPixels = await capturePixels();
  const equipmentRemovalDiff = await comparePixels(
    reappliedFrontPixels,
    restoredFrontPixels,
  );
  const equipmentRoundTripCaptures = await captureFacing('equipment-removed');
  const finalHashState = await hashState();
  const encodedSourceSelection = await page.evaluate(() => {
    const state = new URLSearchParams(
      window.location.hash.slice('#gearpreview='.length),
    );
    return {
      tattooTraitIndex1: state.get('trait_1'),
      tattooColourFeatureIndex7: state.get('creatorColor_7'),
    };
  });
  await captureFacing('purple');
  const stable = (diff) =>
    diff.hair.changedPixels <= 5 &&
    diff.face.changedPixels <= 5 &&
    diff.abdomen.changedPixels <= 20 &&
    diff.leftArmSkin.changedPixels <= 5 &&
    diff.rightArmSkin.changedPixels <= 5 &&
    diff.legSkin.changedPixels <= 5 &&
    diff.background.changedPixels <= 5;
  const nonTattooAppearanceStable = Object.entries(appearanceBefore)
    .filter(([label]) => label !== 'Tattoo colour')
    .every(([label, selected]) => appearanceAfter[label] === selected);

  const result = {
    source: {
      career: looks.career,
      body: looks.body,
      race: looks.race,
      gender: looks.gender,
      artId: looks.artId,
      traitBytes: { tattoo: 1, tattooColour: 7 },
      selectedTattoo: 'cm_base_bacc_07',
      figurePartId: figurePart.id,
      figurePartTuple: {
        figurePartIndex: colorChoice.figurePartIndex,
        choiceGroup: colorChoice.choiceGroup,
        choiceOption: colorChoice.choiceOption,
        colorChoiceA: colorChoice.colorChoiceA,
        colorChoiceB: colorChoice.colorChoiceB,
      },
      paletteIndex: 7,
      paletteColorChoiceIndex: palette.colorChoiceIndex,
      relevantPartPalettes: Object.fromEntries(
        [
          'base_body_01',
          'base_head_a_02',
          'base_hair_c_01',
          'cm_base_bacc_07',
        ].map((part) => [part, partBindings[part]]),
      ),
      relevantFigurePartIds: observedFigureParts,
      originalWartoolMapping:
        'traitLook lookDyes uses art.partChoices.length + colorChoice index; for Art18, tattoo color choice 3 uses native trait byte 7 and only the selected Tattoo FigurePart colorChoiceA=3 consumes palette entry 7.',
      originalClientMapping:
        'RoRDLL notes: CharacterArt color is a native 15-byte feature tuple; client enumerates auxiliary category 7. The Art18 source feature table names byte 7 Tattoo colour.',
      swatches: swatches.map(({ value, color, diffuse }) => ({
        value,
        color,
        diffuse,
      })),
      maleDecal: {
        atlas: decal.textureAtlasId,
        mask: decal.maskMale,
        diffuse: decal.diffuseMale,
        tint: decal.diffuseTintMale,
      },
    },
    runtime: {
      career: await careerSelect.inputValue(),
      renderer: document
        .querySelector('.gear-preview__scene-viewport [data-renderer-model]')
        ?.getAttribute('data-renderer'),
      gender: await page.locator('input[name="gear-body"]').nth(0).isChecked(),
      artId: await page
        .locator('.gear-preview__looks-panel')
        .getAttribute('data-art-id'),
      tattooSelected: await tattooChoice.getAttribute('aria-pressed'),
      tattooColourSelected: await colorSwatches
        .nth(1)
        .getAttribute('aria-pressed'),
      face1Selected: await faceChoice.getAttribute('aria-pressed'),
      hair2Selected: await hairChoice.getAttribute('aria-pressed'),
      hairColourSelected: await hairColorChoice.getAttribute('aria-pressed'),
      hairColour: 'Kommando Khaki (#635342)',
      appearanceBefore,
      appearanceAfter,
      nonTattooAppearanceStable,
      encodedSourceSelection,
      baselineState,
      afterColorState,
      finalHashState,
      regionDiffs: {
        baselineStability: stabilityDiff,
        frontTealToPurple: frontDiff,
        rearTealToPurple: rearDiff,
        rearPurpleRepeat: rearRepeatDiff,
        patternRemoval: removalDiff,
        patternReapply: reapplyDiff,
        equipmentRemoved: equipmentRemovalDiff,
      },
      transitions: {
        tattooRemoved: noneSelected === 'true',
        selectedColourSurvivedRemoval: colorAfterRemoval === 'true',
        selectedColourSurvivedReapplication: colorAfterReapply === 'true',
        tattooAndColourSurvivedEquipment:
          tattooWhileEquipped === 'true' && colorWhileEquipped === 'true',
        tattooAndColourSurvivedEquipmentRemoval:
          tattooAfterEquipmentRemoval === 'true' &&
          colorAfterEquipmentRemoval === 'true',
      },
      captures: {
        teal: tealCaptures,
        purple: purpleCaptures,
        tattooNone: noneCaptures,
        reapplied: reapplyCaptures,
        equipped: equippedCaptures,
        equipmentRemoved: equipmentRoundTripCaptures,
        purpleFront: purpleFrontPath,
      },
      runtimeTintSet: runtimeTintSet.map((value, index) => ({
        field: tintSetAsset.fields[index],
        value,
      })),
      loadedTargetResponses,
      renderedStates: {
        removedPattern: noneSelected,
        tattooReapplied: await tattooChoice.getAttribute('aria-pressed'),
      },
      pageErrors,
      consoleErrors,
      knownDevelopmentWarnings,
      knownOptionalAssetFailures,
      targetAssetFailures,
      unrelatedAssetFailures,
      gpuRenderer,
      failedRelevantRequests,
    },
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    result.runtime.renderer !== 'wartool' ||
    result.runtime.career !== 'ZEALOT' ||
    !result.runtime.gender ||
    result.runtime.artId !== '18' ||
    result.runtime.tattooSelected !== 'true' ||
    result.runtime.tattooColourSelected !== 'true' ||
    result.runtime.face1Selected !== 'true' ||
    result.runtime.hair2Selected !== 'true' ||
    result.runtime.hairColourSelected !== 'true' ||
    result.runtime.encodedSourceSelection.tattooTraitIndex1 !== '0' ||
    result.runtime.encodedSourceSelection.tattooColourFeatureIndex7 !== '1' ||
    JSON.stringify(swatches[0]?.diffuse) !== JSON.stringify([6, 36, 35, 255]) ||
    JSON.stringify(swatches[1]?.diffuse) !==
      JSON.stringify([44, 31, 89, 255]) ||
    runtimeTintSet[tintSetFields.maxDye2Red] !== 255 ||
    !loadedTargetResponses.some(
      ({ url, status }) =>
        status === 200 &&
        /decals\/cmm_base_bacc_07\/diffuse\/cmm_base_bacc_07\.png/.test(url),
    ) ||
    !loadedTargetResponses.some(
      ({ url, status }) =>
        status === 200 &&
        /decals\/cmm_base_bacc_07\/tint\/cmm_base_bacc_01_tint_01\.png/.test(
          url,
        ),
    ) ||
    !loadedTargetResponses.some(
      ({ url, status }) =>
        status === 200 && /art\/figures\/base_body_01\/cmm\.glb/.test(url),
    ) ||
    !stable(stabilityDiff) ||
    !stable(frontDiff) ||
    frontDiff.tattooChest.changedPixels < 20 ||
    rearDiff.hair.changedPixels > 5 ||
    rearDiff.abdomen.changedPixels > 20 ||
    rearDiff.leftArmSkin.changedPixels > 5 ||
    rearDiff.rightArmSkin.changedPixels > 5 ||
    rearDiff.legSkin.changedPixels > 5 ||
    rearDiff.background.changedPixels > 5 ||
    rearDiff.upperBack.changedPixels < 20 ||
    rearDiff.lowerBack.changedPixels > 20 ||
    !nonTattooAppearanceStable ||
    !result.runtime.transitions.tattooRemoved ||
    !result.runtime.transitions.selectedColourSurvivedRemoval ||
    !result.runtime.transitions.selectedColourSurvivedReapplication ||
    !result.runtime.transitions.tattooAndColourSurvivedEquipment ||
    !result.runtime.transitions.tattooAndColourSurvivedEquipmentRemoval ||
    removalDiff.tattooChest.changedPixels < 20 ||
    reapplyDiff.tattooChest.changedPixels > 200 ||
    equipmentRemovalDiff.tattooChest.changedPixels > 200 ||
    !/NVIDIA|ANGLE.*D3D/i.test(gpuRenderer.renderer) ||
    /SwiftShader/i.test(gpuRenderer.renderer) ||
    pageErrors.length ||
    failedRelevantRequests.length ||
    targetAssetFailures.length
  ) {
    throw new Error(
      'Male Zealot Tattoo colour swatches did not change the frozen torso render cleanly',
    );
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
