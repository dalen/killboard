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
const skinFeature = features.find((entry) => entry.index === 4);
const palette = paletteArt?.palettes.find((entry) => entry.index === 4);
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
  skinFeature?.label !== 'Skin colour' ||
  skinFeature.optionNames[0] !== 'Ivory' ||
  skinFeature.optionNames[4] !== 'Dark' ||
  palette?.colorChoiceIndex !== 1
) {
  throw new Error(
    'Female Zealot source Skin colour feature/palette mapping changed unexpectedly',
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
  !face.availableAtCreation ||
  !figurePart ||
  sourcePart?.choiceGroup !== 0 ||
  sourcePart?.choiceOption !== 0 ||
  sourcePart.colorChoiceA !== 1 ||
  sourcePart.colorChoiceB !== 2 ||
  paletteArt.partPalettes.base_head_a_01?.primary !== 4 ||
  paletteArt.partPalettes.base_head_a_01?.secondary !== 5 ||
  !locations?.locations.includes(20)
) {
  throw new Error(
    'Female Zealot Face 1 FigurePart 2 skin/eye channel mapping changed unexpectedly',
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
// Wartool figurePartDyes.resolveSource resolves race 3/gender 2 through chaosHumanFemale.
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
    `TintSet snapshot missing female Zealot face tuples: ${tintSets.join('; ')}`,
  );
const colors = [0, 4].map((value) =>
  palette.options.find((option) => option.value === value),
);
if (
  colors[0]?.color?.toLowerCase() !== '#8a786b' ||
  colors[1]?.color?.toLowerCase() !== '#5c3e2e' ||
  colors.some((option) => !option?.availableAtCreation)
) {
  throw new Error(
    'Expected source palette endpoints Ivory and Dark are not available',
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
      () => {
        const state = new URLSearchParams(
          location.hash.slice('#gearpreview='.length),
        );
        return state.get('head') === 'base_head_a_01';
      },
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

    const facePixels = () =>
      canvas.evaluate((node) => {
        const gl = node.getContext('webgl2') || node.getContext('webgl');
        if (!gl) throw new Error('WebGL context not found');
        gl.finish();
        const area = { left: 0.39, top: 0.17, width: 0.22, height: 0.18 };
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
    await skin.nth(0).click();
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
    const ivory = await facePixels();
    const beforePath = path.join(
      os.tmpdir(),
      'gear-preview-zealot-female-skin-ivory.png',
    );
    await canvas.screenshot({ path: beforePath });
    await skin.nth(4).click();
    await page.waitForFunction(
      () => {
        const state = new URLSearchParams(
          location.hash.slice('#gearpreview='.length),
        );
        return (
          state.get('head') === 'base_head_a_01' &&
          state.get('skinColor') === '4' &&
          state.get('trait_1') === '13' &&
          state.get('item_HELM') === '0'
        );
      },
      undefined,
      { timeout: 15_000 },
    );
    await page.waitForTimeout(1200);
    const dark = await facePixels();
    const afterPath = path.join(
      os.tmpdir(),
      'gear-preview-zealot-female-skin-dark.png',
    );
    await canvas.screenshot({ path: afterPath });
    let changedPixels = 0,
      minX = Infinity,
      minY = Infinity,
      maxX = -1,
      maxY = -1;
    for (let y = 0; y < ivory.height; y++)
      for (let x = 0; x < ivory.width; x++) {
        const i = (y * ivory.width + x) * 4;
        const delta = Math.max(
          Math.abs(ivory.pixels[i] - dark.pixels[i]),
          Math.abs(ivory.pixels[i + 1] - dark.pixels[i + 1]),
          Math.abs(ivory.pixels[i + 2] - dark.pixels[i + 2]),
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
        `Ivory→Dark changed only ${changedPixels} face-region pixels; rendered skin result is not visibly established`,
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
            face: {
              label: 'Face 1',
              traitIndex: 0,
              traitValue: 0,
              part: 'base_head_a_01',
              figurePartId: figurePart.id,
              locations: locations.locations,
            },
            skin: {
              label: skinFeature.label,
              traitIndex: skinFeature.index,
              colorChoiceIndex: palette.colorChoiceIndex,
              primaryPalette: 4,
              endpointIvory: colors[0].color,
              endpointDark: colors[1].color,
            },
            sourceFigurePart: {
              colorChoiceA: sourcePart.colorChoiceA,
              colorChoiceB: sourcePart.colorChoiceB,
              artSwitches: {
                mask: 3,
                diffuse: 3,
                specular: 5,
                diffuseTint: 4,
                specularTint: 4,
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
          changedFaceRegion: {
            changedPixels,
            bounds: [minX, minY, maxX, maxY],
            sampleSize: [ivory.width, ivory.height],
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
