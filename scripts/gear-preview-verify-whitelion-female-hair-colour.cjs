const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.join(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4180';
const readJson = (relativePath) =>
  JSON.parse(fs.readFileSync(path.join(root, relativePath), 'utf8'));
const look = readJson('public/gear-preview/looks.json').arts.find(
  (art) => art.artId === 236,
);
const features = readJson('public/gear-preview/character-features.v1.json')
  .careers.WHITE_LION.genders['2'];
const paletteArt = readJson('public/gear-preview/appearance-palettes.json')
  .arts['236'];
const hairFeature = features.find((entry) => entry.index === 3);
const colorFeature = features.find((entry) => entry.index === 4);
const palette = paletteArt?.palettes.find((entry) => entry.index === 4);
const sourceArt = readJson(
  'public/gear-preview/figleaf-character-art-colors-source.json',
).arts.find((art) => art.id === 236);
const figurePart = readJson('public/gear-preview/figleaf-appearance.json')
  .parts['base_hair_b_01.figpart'];
const appearance = readJson('public/gear-preview/figleaf-appearance.json');
const switches = appearance.switches;
const strings = {
  ...appearance.strings,
  ...readJson('public/gear-preview/figleaf-switch-strings.json'),
};
const locations = readJson('public/gear-preview/figure-part-locations.v1.json')
  .parts['36'];
const tintRows = readJson('public/gear-preview/figleaf-item-tint-sets.json');

if (
  !look ||
  look.career !== 'WHITE_LION' ||
  look.body !== 'hef' ||
  look.race !== 4 ||
  look.gender !== 2
) {
  throw new Error('Expected female White Lion Art 236 was not found');
}
if (
  hairFeature?.label !== 'Hair' ||
  colorFeature?.label !== 'Hair colour' ||
  hairFeature.optionNames[0] !== 'Hair 1' ||
  colorFeature.optionNames[0] !== 'Desert Yellow'
) {
  throw new Error(
    'Female White Lion creator labels/order no longer match the source definitions',
  );
}
const hairChoice = look.groups
  .find((group) => group.index === 3)
  ?.options.find((option) => option.value === 0);
const sourcePart = sourceArt?.figureParts.find(
  (part) => part.figurePartIndex === figurePart?.id,
);
if (
  !hairChoice?.parts.includes('base_hair_b_01') ||
  !hairChoice.availableAtCreation ||
  !figurePart ||
  sourcePart?.choiceGroup !== 3 ||
  sourcePart?.choiceOption !== 0 ||
  sourcePart.colorChoiceA !== 0 ||
  sourcePart.colorChoiceB !== 3 ||
  palette?.colorChoiceIndex !== 0 ||
  paletteArt.partPalettes.base_hair_b_01?.primary !== 4 ||
  !locations?.locations.includes(23)
) {
  throw new Error(
    'Hair 1 FigurePart 36 → Hair colour source binding changed unexpectedly',
  );
}
const sourceDecal = figurePart.decals.find(
  (decal) => ((decal.variants >>> 0) & 0x11111111) >>> 0 === 0x11111111,
);
if (
  !sourceDecal ||
  sourceDecal.maskArtSwitch !== 36 ||
  sourceDecal.diffuseArtSwitch !== 36 ||
  sourceDecal.specularArtSwitch !== 38 ||
  sourceDecal.diffuseTintArtSwitch !== 37 ||
  sourceDecal.specularTintSwitch !== 37
) {
  throw new Error(
    'Source ArtSwitch tuple for female Hair 1 changed unexpectedly',
  );
}
// Wartool figurePartDyes.resolveSource selects the body-specific ArtSwitch slot (elfFemale for race 4/gender 2).
const bodySlot = 'elfFemale';
const resolved = {
  mask: switches['36']?.decalValues?.[bodySlot],
  diffuse: switches['36']?.decalValues?.[bodySlot],
  specular: switches['38']?.decalValues?.[bodySlot],
  diffuseTint: switches['37']?.decalValues?.[bodySlot],
  specularTint: switches['37']?.decalValues?.[bodySlot],
};
if (
  resolved.mask !== 20101 ||
  resolved.diffuse !== 20101 ||
  resolved.specular !== 20112 ||
  resolved.diffuseTint !== 20113 ||
  resolved.specularTint !== 20113
) {
  throw new Error(
    `Wartool race/gender ArtSwitch resolution no longer yields expected female IDs: ${JSON.stringify(resolved)}`,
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
    `Authorized TintSet snapshot is missing resolved hair tuples: ${tintSets.join('; ')}`,
  );
const colors = [0, 2].map((value) =>
  palette.options.find((option) => option.value === value),
);
if (
  colors[0]?.color?.toLowerCase() !== '#87785d' ||
  colors[1]?.color?.toLowerCase() !== '#634632' ||
  colors.some((option) => !option?.availableAtCreation)
) {
  throw new Error(
    'Selected source palette endpoints Desert Yellow and Scorched Brown are unavailable',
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
    /figleaf-item-tint-sets\.json|base_hair_b_01|hef_base_hair_b/i;
  const relevant =
    /gear-preview|figleaf|art\/figures\/decals|base_hair_b_01|hef_base_hair_b/i;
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
    await page.locator('#gear-career').selectOption('WHITE_LION');
    await page.locator('input[name="gear-body"]').nth(1).check();
    await page.waitForFunction(
      () => {
        const panel = document.querySelector('.gear-preview__looks-panel');
        return (
          panel?.dataset.career === 'WHITE_LION' &&
          panel.dataset.gender === '2' &&
          panel.dataset.artId === '236'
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
    await group('Circlet')
      .locator('.gear-preview__look-options button')
      .filter({ hasText: /^None$/ })
      .click();
    await page.waitForFunction(
      () =>
        new URLSearchParams(location.hash.slice('#gearpreview='.length)).get(
          'trait_1',
        ) === '6',
      undefined,
      { timeout: 15_000 },
    );
    const hair = group('Hair').locator('.gear-preview__look-options button');
    await hair.filter({ hasText: /^Hair 1$/ }).click();
    await page.waitForFunction(
      () => {
        const state = new URLSearchParams(
          location.hash.slice('#gearpreview='.length),
        );
        return state.get('hair') === 'base_hair_b_01';
      },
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
      () => {
        const state = new URLSearchParams(
          location.hash.slice('#gearpreview='.length),
        );
        return state.get('item_HELM') === '0';
      },
      undefined,
      { timeout: 15_000 },
    );

    const hairColor = group('Hair colour').locator(
      '.gear-preview__look-colors button',
    );
    if ((await hairColor.count()) !== colorFeature.optionNames.length) {
      throw new Error(
        `Hair colour swatch count differs from source: ${await hairColor.count()} vs ${colorFeature.optionNames.length}`,
      );
    }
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

    const hairRegionPixels = () =>
      canvas.evaluate((node) => {
        const gl = node.getContext('webgl2') || node.getContext('webgl');
        if (!gl) throw new Error('WebGL context not found');
        gl.finish();
        const area = { left: 0.31, top: 0.035, width: 0.38, height: 0.31 };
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
      });
    const tintReady = page
      .waitForResponse(
        (response) =>
          /figleaf-item-tint-sets\.json/.test(response.url()) &&
          response.status() === 200,
        { timeout: 20_000 },
      )
      .catch(() => undefined);
    await hairColor.nth(0).click();
    const tintResponse = await tintReady;
    if (
      !tintResponse &&
      !targetResponses.some(
        ({ url, status }) =>
          url.includes('figleaf-item-tint-sets.json') && status === 200,
      )
    ) {
      throw new Error('Figleaf TintSet catalogue did not load successfully');
    }
    await page.waitForTimeout(1200);
    const desert = await hairRegionPixels();
    const beforePath = path.join(
      os.tmpdir(),
      'gear-preview-whitelion-female-hair-desert-yellow.png',
    );
    await canvas.screenshot({ path: beforePath });
    await hairColor.nth(2).click();
    await page.waitForFunction(
      () => {
        const state = new URLSearchParams(
          location.hash.slice('#gearpreview='.length),
        );
        return (
          state.get('hair') === 'base_hair_b_01' &&
          state.get('hairColor') === '2'
        );
      },
      undefined,
      { timeout: 15_000 },
    );
    await page.waitForTimeout(1200);
    const scorched = await hairRegionPixels();
    const afterPath = path.join(
      os.tmpdir(),
      'gear-preview-whitelion-female-hair-scorched-brown.png',
    );
    await canvas.screenshot({ path: afterPath });
    let changedPixels = 0,
      minX = Infinity,
      minY = Infinity,
      maxX = -1,
      maxY = -1;
    for (let y = 0; y < desert.height; y++)
      for (let x = 0; x < desert.width; x++) {
        const i = (y * desert.width + x) * 4;
        const delta = Math.max(
          Math.abs(desert.pixels[i] - scorched.pixels[i]),
          Math.abs(desert.pixels[i + 1] - scorched.pixels[i + 1]),
          Math.abs(desert.pixels[i + 2] - scorched.pixels[i + 2]),
        );
        if (delta > 4) {
          changedPixels++;
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
        }
      }
    if (changedPixels < 40)
      throw new Error(
        `Hair endpoints changed only ${changedPixels} head-region pixels; inspect for occlusion or missing tint composition`,
      );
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
            hair: {
              label: hairFeature.label,
              traitIndex: 3,
              traitValue: 0,
              part: 'base_hair_b_01',
              figurePartId: figurePart.id,
              locations: locations.locations,
            },
            hairColor: {
              label: colorFeature.label,
              traitColorIndex: 4,
              colorChoiceIndex: 0,
              primaryPalette: 4,
              secondaryPalette: 7,
              desertYellow: colors[0].color,
              scorchedBrown: colors[1].color,
              sourceOptions: [0, 2],
            },
            sourceFigurePart: {
              colorChoiceA: sourcePart.colorChoiceA,
              colorChoiceB: sourcePart.colorChoiceB,
              variantMask: sourceDecal.variants >>> 0,
              artSwitches: {
                mask: 36,
                diffuse: 36,
                specular: 38,
                diffuseTint: 37,
                specularTint: 37,
              },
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
          },
          gpu,
          changedHairRegion: {
            changedPixels,
            bounds: [minX, minY, maxX, maxY],
            sampleSize: [desert.width, desert.height],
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
