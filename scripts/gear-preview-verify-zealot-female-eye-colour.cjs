const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.join(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4180';
const readJson = (relativePath) =>
  JSON.parse(fs.readFileSync(path.join(root, relativePath), 'utf8'));
const look = readJson('public/gear-preview/looks.json').arts.find(
  (art) => art.artId === 16,
);
const features = readJson('public/gear-preview/character-features.v1.json')
  .careers.ZEALOT.genders['2'];
const paletteArt = readJson('public/gear-preview/appearance-palettes.json')
  .arts['16'];
const eyeFeature = features.find((entry) => entry.index === 5);
const skinFeature = features.find((entry) => entry.index === 4);
const eyePalette = paletteArt?.palettes.find((entry) => entry.index === 5);
const skinPalette = paletteArt?.palettes.find((entry) => entry.index === 4);
const sourceArt = readJson(
  'public/gear-preview/figleaf-character-art-colors-source.json',
).arts.find((art) => art.id === 16);
const figurePart = readJson('public/gear-preview/figleaf-appearance.json')
  .parts['base_head_a_01.figpart'];
const appearance = readJson('public/gear-preview/figleaf-appearance.json');
const switches = appearance.switches;
const strings = {
  ...appearance.strings,
  ...readJson('public/gear-preview/figleaf-switch-strings.json'),
};
const locations = readJson('public/gear-preview/figure-part-locations.v1.json')
  .parts['2'];
const tintRows = readJson('public/gear-preview/figleaf-item-tint-sets.json');

if (
  !look ||
  look.career !== 'ZEALOT' ||
  look.body !== 'cmf' ||
  look.race !== 3 ||
  look.gender !== 2
) {
  throw new Error('Expected female Chaos Zealot Art 16 was not found');
}
if (
  eyeFeature?.label !== 'Eye colour' ||
  eyeFeature.optionNames[0] !== 'Sky Blue' ||
  eyeFeature.optionNames[9] !== 'Black' ||
  eyePalette?.colorChoiceIndex !== 2 ||
  skinFeature?.label !== 'Skin colour'
) {
  throw new Error(
    'Female Zealot source Eye colour/Skin colour feature mapping changed unexpectedly',
  );
}
const face = look.groups
  .find((group) => group.index === 0)
  ?.options.find((option) => option.value === 0);
const sourcePart = sourceArt?.figureParts.find(
  (part) => part.figurePartIndex === figurePart?.id,
);
if (
  !face?.parts.includes('base_head_a_01') ||
  !figurePart ||
  !locations?.locations.includes(20) ||
  sourcePart?.choiceGroup !== 0 ||
  sourcePart?.choiceOption !== 0 ||
  sourcePart.colorChoiceA !== 1 ||
  sourcePart.colorChoiceB !== 2 ||
  paletteArt.partPalettes.base_head_a_01?.primary !== 4 ||
  paletteArt.partPalettes.base_head_a_01?.secondary !== 5
) {
  throw new Error(
    'FigurePart 2 Face 1 no longer maps primary skin choice A1 and secondary eye choice B2',
  );
}
const decal = figurePart.decals.find((entry) => entry.textureAtlasId === 1);
if (
  !decal ||
  decal.maskArtSwitch !== 3 ||
  decal.diffuseArtSwitch !== 3 ||
  decal.specularArtSwitch !== 5 ||
  decal.diffuseTintArtSwitch !== 4 ||
  decal.specularTintSwitch !== 4
) {
  throw new Error(
    'Face 1 FigurePart ArtSwitch source binding changed unexpectedly',
  );
}
const bodySlot = 'chaosHumanFemale';
const resolved = {
  mask: switches['3']?.decalValues?.[bodySlot],
  diffuse: switches['3']?.decalValues?.[bodySlot],
  specular: switches['5']?.decalValues?.[bodySlot],
  diffuseTint: switches['4']?.decalValues?.[bodySlot],
  specularTint: switches['4']?.decalValues?.[bodySlot],
};
if (
  resolved.mask !== 983 ||
  resolved.diffuse !== 983 ||
  resolved.specular !== 984 ||
  resolved.diffuseTint !== 985 ||
  resolved.specularTint !== 985
) {
  throw new Error(
    `Wartool race/gender FigurePart resolution changed: ${JSON.stringify(resolved)}`,
  );
}
const tintField = Object.fromEntries(
  tintRows.fields.map((field, index) => [field, index]),
);
const tintSetKeys = new Set(
  tintRows.rows.map(
    (row) =>
      `${row[tintField.maskSourceIndex]},${row[tintField.colorSourceIndex]},${row[tintField.tintSourceIndex]}`,
  ),
);
const tintSets = [
  `${resolved.diffuse},${resolved.diffuse},${resolved.diffuseTint}`,
  `${resolved.diffuse},${resolved.specular},${resolved.specularTint}`,
];
if (tintSets.some((key) => !tintSetKeys.has(key)))
  throw new Error(
    `TintSet snapshot missing female Zealot head tuples: ${tintSets.join('; ')}`,
  );
const eyeColors = [0, 9].map((value) =>
  eyePalette.options.find((option) => option.value === value),
);
const skinColor = skinPalette.options.find((option) => option.value === 2);
if (
  eyeColors[0]?.color?.toLowerCase() !== '#4e5669' ||
  eyeColors[1]?.color?.toLowerCase() !== '#0a0a0a' ||
  eyeColors.some((option) => !option?.availableAtCreation) ||
  skinColor?.color?.toLowerCase() !== '#ad9586' ||
  !skinColor.availableAtCreation
) {
  throw new Error(
    'Selected Sky Blue/Black eye endpoints or preserved Celtic skin selection are unavailable',
  );
}

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const consoleErrors = [];
  const failedRelevantRequests = [];
  const badRelevantResponses = [];
  const targetResponses = [];
  const targetAsset =
    /figleaf-item-tint-sets\.json|base_head_a_01|cmf_base_head_a_01/i;
  const relevant =
    /gear-preview|figleaf|art\/figures\/decals|base_head_a_01|cmf_base_head_a_01/i;
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('requestfailed', (request) => {
    if (relevant.test(request.url()))
      failedRelevantRequests.push({
        url: request.url(),
        error: request.failure()?.errorText ?? 'request failed',
      });
  });
  page.on('response', (response) => {
    if (response.status() >= 400 && relevant.test(response.url()))
      badRelevantResponses.push({
        url: response.url(),
        status: response.status(),
      });
    if (targetAsset.test(response.url()))
      targetResponses.push({ url: response.url(), status: response.status() });
  });

  try {
    await page.goto(
      `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`,
      { waitUntil: 'domcontentloaded', timeout: 45_000 },
    );
    const canvas = page.locator('.gear-preview__scene-viewport canvas');
    await canvas.waitFor({ state: 'visible', timeout: 60_000 });
    await page.locator('#gear-career').selectOption('ZEALOT');
    await page.locator('input[name="gear-body"]').nth(1).check();
    await page.waitForFunction(
      () => {
        const panel = document.querySelector('.gear-preview__looks-panel');
        return (
          panel?.dataset.career === 'ZEALOT' &&
          panel.dataset.gender === '2' &&
          panel.dataset.artId === '16'
        );
      },
      undefined,
      { timeout: 45_000 },
    );

    const group = (name) =>
      page
        .locator('.gear-preview__looks-panel .gear-preview__look-group')
        .filter({
          has: page.locator('strong', { hasText: new RegExp(`^${name}$`) }),
        });
    await group('Face')
      .locator('.gear-preview__look-options button')
      .filter({ hasText: /^Face 1$/ })
      .click();
    await page.waitForFunction(
      () =>
        new URLSearchParams(location.hash.slice('#gearpreview='.length)).get(
          'head',
        ) === 'base_head_a_01',
      undefined,
      { timeout: 15_000 },
    );
    await group('Tattoo')
      .locator('.gear-preview__look-options button')
      .filter({ hasText: /^None$/ })
      .click();
    await page.waitForFunction(
      () =>
        new URLSearchParams(location.hash.slice('#gearpreview='.length)).get(
          'trait_1',
        ) === '13',
      undefined,
      { timeout: 15_000 },
    );
    const helmSelect = page.locator('#gear-helm-choice');
    await helmSelect.waitFor({ state: 'visible', timeout: 20_000 });
    await page.waitForFunction(
      () => {
        const select = document.querySelector('#gear-helm-choice');
        return select instanceof HTMLSelectElement && !select.disabled;
      },
      undefined,
      { timeout: 60_000 },
    );
    await helmSelect.selectOption('0');
    await page.waitForFunction(
      () =>
        new URLSearchParams(location.hash.slice('#gearpreview='.length)).get(
          'item_HELM',
        ) === '0',
      undefined,
      { timeout: 15_000 },
    );

    const skin = group('Skin colour').locator(
      '.gear-preview__look-colors button',
    );
    if ((await skin.count()) !== skinFeature.optionNames.length)
      throw new Error(
        `Skin palette control count differs from source: ${await skin.count()}`,
      );
    await skin.nth(2).click();
    await page.waitForFunction(
      () =>
        new URLSearchParams(location.hash.slice('#gearpreview='.length)).get(
          'skinColor',
        ) === '2',
      undefined,
      { timeout: 15_000 },
    );
    const eye = group('Eye colour').locator(
      '.gear-preview__look-colors button',
    );
    if ((await eye.count()) !== eyeFeature.optionNames.length)
      throw new Error(
        `Eye palette control count differs from source: ${await eye.count()}`,
      );
    const gpu = await canvas.evaluate((node) => {
      const gl = node.getContext('webgl2') || node.getContext('webgl');
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      return {
        version: gl?.getParameter(gl.VERSION),
        renderer: ext
          ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
          : gl?.getParameter(gl.RENDERER),
      };
    });
    if (!gpu.renderer || /swiftshader|software raster/i.test(gpu.renderer))
      throw new Error(
        `Hardware WebGL was not confirmed: ${JSON.stringify(gpu)}`,
      );

    const readRegion = (region) =>
      canvas.evaluate((node, area) => {
        const gl = node.getContext('webgl2') || node.getContext('webgl');
        if (!gl) throw new Error('WebGL context not found');
        gl.finish();
        const x = Math.floor(node.width * area.left),
          y = Math.floor(node.height * area.top);
        const width = Math.floor(node.width * area.width),
          height = Math.floor(node.height * area.height);
        const pixels = new Uint8Array(width * height * 4);
        gl.readPixels(
          x,
          node.height - y - height,
          width,
          height,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          pixels,
        );
        return { width, height, pixels: Array.from(pixels) };
      }, region);
    // The female head is small in the fitted character; sample the iris band
    // itself, with a separate cheek patch as an unaffected skin control.
    const eyeRegion = { left: 0.455, top: 0.14, width: 0.095, height: 0.055 };
    const skinRegion = { left: 0.47, top: 0.22, width: 0.07, height: 0.05 };
    const tintReady = page
      .waitForResponse(
        (response) =>
          /figleaf-item-tint-sets\.json/.test(response.url()) &&
          response.status() === 200,
        { timeout: 20_000 },
      )
      .catch(() => undefined);
    await eye.nth(0).click();
    const tintResponse = await tintReady;
    if (
      !tintResponse &&
      !targetResponses.some(
        ({ url, status }) =>
          url.includes('figleaf-item-tint-sets.json') && status === 200,
      )
    ) {
      throw new Error('Figleaf TintSet catalogue was not loaded successfully');
    }
    await page.waitForTimeout(1200);
    const blueEyes = {
      eye: await readRegion(eyeRegion),
      skin: await readRegion(skinRegion),
    };
    const beforePath = path.join(
      os.tmpdir(),
      'gear-preview-zealot-female-eyes-sky-blue.png',
    );
    await canvas.screenshot({ path: beforePath });
    await eye.nth(9).click();
    await page.waitForFunction(
      () => {
        const state = new URLSearchParams(
          location.hash.slice('#gearpreview='.length),
        );
        return (
          state.get('head') === 'base_head_a_01' &&
          state.get('skinColor') === '2' &&
          state.get('eyeColor') === '9' &&
          state.get('trait_1') === '13' &&
          state.get('item_HELM') === '0'
        );
      },
      undefined,
      { timeout: 15_000 },
    );
    await page.waitForTimeout(1200);
    const blackEyes = {
      eye: await readRegion(eyeRegion),
      skin: await readRegion(skinRegion),
    };
    const afterPath = path.join(
      os.tmpdir(),
      'gear-preview-zealot-female-eyes-black.png',
    );
    await canvas.screenshot({ path: afterPath });
    const countChanged = (before, after) => {
      let count = 0;
      for (let y = 0; y < before.height; y++)
        for (let x = 0; x < before.width; x++) {
          const i = (y * before.width + x) * 4;
          if (
            Math.max(
              Math.abs(before.pixels[i] - after.pixels[i]),
              Math.abs(before.pixels[i + 1] - after.pixels[i + 1]),
              Math.abs(before.pixels[i + 2] - after.pixels[i + 2]),
            ) > 4
          )
            count++;
        }
      return count;
    };
    const changedEyePixels = countChanged(blueEyes.eye, blackEyes.eye);
    const changedSkinPixels = countChanged(blueEyes.skin, blackEyes.skin);
    if (changedEyePixels < 5 || changedSkinPixels !== 0) {
      console.error(
        JSON.stringify(
          {
            gpu,
            eyeRegion,
            skinRegion,
            changedEyePixels,
            changedSkinPixels,
            urlState: await page.evaluate(() => location.hash),
            targetResponses,
            pageErrors,
            consoleErrors,
            failedRelevantRequests,
            badRelevantResponses,
          },
          null,
          2,
        ),
      );
      throw new Error(
        `Eye-only channel check failed: ${JSON.stringify({ changedEyePixels, changedSkinPixels })}`,
      );
    }
    const badTargetResponses = badRelevantResponses.filter(({ url }) =>
      targetAsset.test(url),
    );
    const failedTargetRequests = failedRelevantRequests.filter(({ url }) =>
      targetAsset.test(url),
    );
    if (
      pageErrors.length ||
      badTargetResponses.length ||
      failedTargetRequests.length
    ) {
      throw new Error(
        `Target browser errors: ${JSON.stringify({ pageErrors, badTargetResponses, failedTargetRequests })}`,
      );
    }
    console.log(
      JSON.stringify(
        {
          worktree: root,
          head: require('node:child_process')
            .execFileSync('git', ['rev-parse', 'HEAD'], {
              cwd: root,
              encoding: 'utf8',
            })
            .trim(),
          mapping: {
            career: look.career,
            gender: look.gender,
            artId: look.artId,
            body: look.body,
            face: {
              label: 'Face 1',
              traitIndex: 0,
              traitValue: 0,
              part: 'base_head_a_01',
              figurePartId: figurePart.id,
              locations: locations.locations,
            },
            sourceFigurePart: {
              colorChoiceA: sourcePart.colorChoiceA,
              colorChoiceB: sourcePart.colorChoiceB,
              primarySkinPalette: 4,
              secondaryEyePalette: 5,
              skinTraitIndex: 4,
              eyeTraitIndex: eyeFeature.index,
              eyeColorChoiceIndex: eyePalette.colorChoiceIndex,
              bodySlot,
              ...resolved,
              sourceFiles: Object.fromEntries(
                Object.entries(resolved).map(([key, id]) => [
                  key,
                  strings[String(id)] ?? null,
                ]),
              ),
              tintSets,
            },
            swatches: {
              skin: {
                value: 2,
                label: skinFeature.optionNames[2],
                color: skinColor.color,
              },
              eyes: [
                {
                  value: 0,
                  label: eyeFeature.optionNames[0],
                  color: eyeColors[0].color,
                },
                {
                  value: 9,
                  label: eyeFeature.optionNames[9],
                  color: eyeColors[1].color,
                },
              ],
            },
          },
          gpu,
          regionPixelChanges: {
            eye: changedEyePixels,
            skin: changedSkinPixels,
            eyeRegion,
            skinRegion,
          },
          urlState: await page.evaluate(() => location.hash),
          screenshots: [beforePath, afterPath],
          targetResponses,
          pageErrors,
          consoleErrors,
          failedRelevantRequests,
          badRelevantResponses,
        },
        null,
        2,
      ),
    );
  } finally {
    await page.close().catch(() => {});
  }
});
