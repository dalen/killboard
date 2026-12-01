const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.resolve(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4180';
const hiddenSlots = [
  'EVENT',
  'HELM',
  'SHOULDER',
  'BACK',
  'BODY',
  'GLOVES',
  'BELT',
  'BOOTS',
  'JEWELLERY1',
  'JEWELLERY2',
  'JEWELLERY3',
  'JEWELLERY4',
  'TROPHY1',
  'TROPHY2',
  'TROPHY3',
  'TROPHY4',
  'TROPHY5',
  'POCKET1',
  'POCKET2',
  'MAIN_HAND',
  'STANDARD',
  'OFF_HAND',
  'RANGED_WEAPON',
];
const json = (name) =>
  JSON.parse(
    fs.readFileSync(path.join(root, 'public/gear-preview', name), 'utf8'),
  );
const creator = json('character-features.v1.json');
const features = creator.careers.BLACK_ORC.genders['1'];
const art = json('looks.json').arts.find(
  (entry) => entry.career === 'BLACK_ORC' && entry.artId === 251,
);
const artColors = json('figleaf-character-art-colors-source.json').arts.find(
  (entry) => entry.id === art?.artId,
);
const palettes = json('appearance-palettes.json').arts[String(art?.artId)];
const appearance = json('figleaf-appearance.json');
const figureStrings = appearance.strings;
const partPalettes = palettes?.partPalettes ?? {};
const teethFeature = features.find((entry) => entry.label === 'Teeth');
const colorFeature = features.find((entry) => entry.label === 'Teeth colour');
const teethGroup = art?.groups.find(
  (entry) => entry.index === teethFeature?.index,
);
const teethOption = teethGroup?.options.find((entry) => entry.value === 0);
const palette = palettes?.palettes.find((entry) => entry.index === 3);
const faceGroup = art?.groups.find((entry) => entry.index === 0);
const faceOption = faceGroup?.options.find((entry) => entry.value === 0);
const selectedParts = teethOption?.parts ?? [];
const selectedFigureParts = selectedParts.map(
  (name) => appearance.parts[`${name}.figpart`],
);
const sourcePartRows = selectedFigureParts.map((part) =>
  artColors?.figureParts.find((row) => row.figurePartIndex === part?.id),
);
const coloredPartIndexes = sourcePartRows.flatMap((row, index) =>
  row?.colorChoiceA === 3 && row.colorChoiceB === 0 ? [index] : [],
);

assert.equal(
  art?.body,
  'orm',
  'Black Orc appearance source must use the male Orc body',
);
assert.equal(
  art?.gender,
  0,
  'CharacterArt gender 0 must resolve to the creator male feature row',
);
assert.equal(teethFeature?.index, 1, 'Teeth must retain source trait group 1');
assert.equal(
  colorFeature?.index,
  3,
  'Teeth colour must retain source colour trait index 3',
);
assert.equal(
  palette?.colorChoiceIndex,
  0,
  'Black Orc Teeth colour must map palette 3 / colorChoiceIndex 0',
);
assert.equal(
  teethOption?.value,
  0,
  'Teeth 1 must retain its original source choice value',
);
assert.ok(
  faceOption?.parts.includes('base_head_a_01'),
  'Face 1 must resolve to the standard base head',
);
assert.ok(
  selectedParts.length > 0 && selectedFigureParts.every(Boolean),
  'Teeth 1 source FigureParts must exist',
);
assert.ok(
  coloredPartIndexes.length >= 2,
  'Teeth 1 must include two actual source-colored tusk FigureParts',
);
assert.ok(
  coloredPartIndexes.every(
    (index) =>
      sourcePartRows[index].colorChoiceA === 3 &&
      sourcePartRows[index].colorChoiceB === 0 &&
      partPalettes[selectedParts[index]]?.primary === 6 &&
      partPalettes[selectedParts[index]]?.secondary === 3,
  ),
  'Teeth 1 colored tusks must bind colorChoiceA 3 to metal palette 6 and colorChoiceB 0 to teeth palette 3',
);
const creatorIndex = art.groups.length + palette.colorChoiceIndex;
assert.equal(
  creatorIndex,
  colorFeature.index,
  'Wartool lookDyes ordering must map palette choice 0 to source trait index 3',
);
const paletteEndpoints = [0, 8].map((value) =>
  palette.options.find((option) => option.value === value),
);
assert.ok(
  paletteEndpoints.every((option) => option?.availableAtCreation),
  'Both selected source colours must be available at creation',
);
assert.notEqual(
  paletteEndpoints[0]?.color,
  paletteEndpoints[1]?.color,
  'The selected palette endpoints must differ',
);
const assetSuffixes = coloredPartIndexes.flatMap((index) => {
  const part = selectedFigureParts[index];
  const decal = part.decals.find((entry) => entry.textureAtlasId === 1);
  assert.ok(
    decal,
    `FigurePart ${part.id} must provide the source head-atlas decal`,
  );
  const resolve = (id) => figureStrings[String(id)]?.replace(/\.png$/i, '');
  const mask = resolve(decal.maskMale);
  const diffuse = resolve(decal.diffuseMale);
  const specular = resolve(decal.specularMale);
  const tint = resolve(decal.diffuseTintMale);
  assert.ok(
    mask && diffuse && specular && tint,
    `FigurePart ${part.id} texture names must resolve`,
  );
  return [
    `/art/figures/decals/${mask}/diffuse/${diffuse}.png`,
    `/art/figures/decals/${mask}/specular/${specular}.png`,
    `/art/figures/decals/${mask}/tint/${tint}.png`,
  ];
});

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const consoleErrors = [];
  const assetResponses = [];
  const relevantFailures = [];
  const relevantBadResponses = [];
  const relevant = /gear-preview|assets\.warol\.net\/live\/art\/figures\//i;
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('requestfailed', (request) => {
    if (relevant.test(request.url()))
      relevantFailures.push({
        url: request.url(),
        error: request.failure()?.errorText,
      });
  });
  page.on('response', (response) => {
    if (response.status() >= 400 && relevant.test(response.url()))
      relevantBadResponses.push({
        url: response.url(),
        status: response.status(),
      });
    if (/assets\.warol\.net\/live\/art\/figures\//i.test(response.url()))
      assetResponses.push({ url: response.url(), status: response.status() });
  });

  try {
    await page.goto(
      `${baseUrl}/character/645193/gear-preview#gearpreview=career=BLACK_ORC&gender=1&animate=0&rotate=0&hidden=${hiddenSlots.join(',')}`,
      { waitUntil: 'domcontentloaded', timeout: 45_000 },
    );
    const canvas = page.locator('.gear-preview__scene-viewport canvas');
    await canvas.waitFor({ state: 'visible', timeout: 60_000 });
    await page.waitForFunction(
      ({ artId }) => {
        const panel = document.querySelector('.gear-preview__looks-panel');
        return (
          panel?.dataset.career === 'BLACK_ORC' &&
          panel.dataset.gender === '1' &&
          Number(panel.dataset.artId) === artId
        );
      },
      { artId: art.artId },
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
    const expectedModelSuffixes = [
      `/art/figures/${selectedParts[0]}/orm.glb`.toLowerCase(),
    ];
    await group('Teeth')
      .locator('.gear-preview__look-options button')
      .filter({ hasText: /^Teeth 1$/ })
      .click();
    await page.waitForFunction(
      () =>
        new URLSearchParams(location.hash.slice('#gearpreview='.length)).get(
          'trait_1',
        ) === '0',
      undefined,
      { timeout: 15_000 },
    );
    await page.waitForTimeout(2_000);
    const colorButtons = group('Teeth colour').locator(
      '.gear-preview__look-colors button',
    );
    assert.equal(
      await colorButtons.count(),
      colorFeature.optionNames.length,
      'Displayed Teeth colour swatches must match the source feature option count',
    );

    const gpu = await canvas.evaluate((element) => {
      const gl = element.getContext('webgl2') || element.getContext('webgl');
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      return {
        version: gl?.getParameter(gl.VERSION),
        renderer: ext
          ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
          : gl?.getParameter(gl.RENDERER),
      };
    });
    assert.ok(
      gpu.renderer && !/swiftshader|software raster/i.test(gpu.renderer),
      `Hardware WebGL required: ${JSON.stringify(gpu)}`,
    );

    const readFrame = () =>
      canvas.evaluate((element) => {
        const gl = element.getContext('webgl2') || element.getContext('webgl');
        if (!gl) throw new Error('WebGL context not found');
        gl.finish();
        const width = element.width,
          height = element.height;
        const pixels = new Uint8Array(width * height * 4);
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        return { width, height, pixels: Array.from(pixels) };
      });
    const beforePath = path.join(
      os.tmpdir(),
      'gear-preview-black-orc-teeth-colour-dheneb-stone.png',
    );
    const afterPath = path.join(
      os.tmpdir(),
      'gear-preview-black-orc-teeth-colour-granite.png',
    );
    await colorButtons.nth(0).click();
    await page.waitForFunction(
      () =>
        new URLSearchParams(location.hash.slice('#gearpreview='.length)).get(
          'creatorColor_3',
        ) === '0',
      undefined,
      { timeout: 15_000 },
    );
    await page.waitForTimeout(1_500);
    const before = await readFrame();
    await canvas.screenshot({ path: beforePath });

    await colorButtons.nth(8).click();
    await page.waitForFunction(
      () => {
        const state = new URLSearchParams(
          location.hash.slice('#gearpreview='.length),
        );
        return (
          state.get('creatorColor_3') === '8' &&
          state.get('trait_1') === '0' &&
          state.get('head') === 'base_head_a_01'
        );
      },
      undefined,
      { timeout: 15_000 },
    );
    await page.waitForTimeout(1_500);
    const after = await readFrame();
    await canvas.screenshot({ path: afterPath });

    let changedPixels = 0;
    const bounds = {
      left: before.width,
      top: before.height,
      right: -1,
      bottom: -1,
    };
    for (let y = 0; y < before.height; y++)
      for (let x = 0; x < before.width; x++) {
        const i = (y * before.width + x) * 4;
        if (
          Math.max(
            Math.abs(before.pixels[i] - after.pixels[i]),
            Math.abs(before.pixels[i + 1] - after.pixels[i + 1]),
            Math.abs(before.pixels[i + 2] - after.pixels[i + 2]),
          ) > 4
        ) {
          const screenshotY = before.height - 1 - y;
          changedPixels++;
          bounds.left = Math.min(bounds.left, x);
          bounds.top = Math.min(bounds.top, screenshotY);
          bounds.right = Math.max(bounds.right, x);
          bounds.bottom = Math.max(bounds.bottom, screenshotY);
        }
      }
    const textureStatuses = [...new Set(assetSuffixes)].map((suffix) => ({
      suffix,
      response:
        assetResponses.find((response) =>
          response.url.toLowerCase().endsWith(suffix.toLowerCase()),
        ) ?? null,
    }));
    const modelStatuses = expectedModelSuffixes.map((suffix) => ({
      suffix,
      response:
        assetResponses.find((response) =>
          response.url.toLowerCase().endsWith(suffix),
        ) ?? null,
    }));
    const state = await page.evaluate(() => location.hash);
    const result = {
      worktree: root,
      head: execFileSync('git', ['rev-parse', 'HEAD'], {
        cwd: root,
        encoding: 'utf8',
      }).trim(),
      mapping: {
        career: 'BLACK_ORC',
        creatorGender: 1,
        artGender: art.gender,
        body: art.body,
        artId: art.artId,
        feature: {
          index: colorFeature.index,
          label: colorFeature.label,
          colorChoiceIndex: palette.colorChoiceIndex,
          serializedKey: `creatorColor_${colorFeature.index}`,
        },
        teeth: {
          featureIndex: teethFeature.index,
          value: teethOption.value,
          label: teethFeature.optionNames[0],
          parts: selectedParts,
          figureParts: selectedFigureParts.map((part, index) => ({
            id: part.id,
            name: selectedParts[index],
            colorChoiceA: sourcePartRows[index]?.colorChoiceA,
            colorChoiceB: sourcePartRows[index]?.colorChoiceB,
            primaryPalette: partPalettes[selectedParts[index]]?.primary,
            secondaryPalette: partPalettes[selectedParts[index]]?.secondary,
          })),
        },
        endpoints: paletteEndpoints.map((option) => ({
          value: option.value,
          label: colorFeature.optionNames[option.value],
          color: option.color,
        })),
      },
      gpu,
      urlState: state,
      changedPixels,
      changedBounds: changedPixels ? bounds : null,
      textureStatuses,
      modelStatuses,
      loadedFigureModels: assetResponses.filter((response) =>
        /\.glb(?:\?|$)/i.test(response.url),
      ),
      screenshots: [beforePath, afterPath],
      pageErrors,
      consoleErrors,
      relevantFailures,
      relevantBadResponses,
    };
    console.log(JSON.stringify(result, null, 2));

    assert.ok(
      changedPixels >= 5,
      'Changing source Teeth colour must visibly change rendered pixels',
    );
    const stateParams = new URLSearchParams(
      state.replace(/^#gearpreview=/, ''),
    );
    assert.equal(
      stateParams.get('career'),
      'BLACK_ORC',
      'Share state must preserve the selected career',
    );
    assert.equal(
      stateParams.get('gender'),
      '1',
      'Share state must preserve the selected creator gender',
    );
    assert.equal(
      stateParams.get('head'),
      'base_head_a_01',
      'Share state must preserve Face 1',
    );
    assert.equal(
      stateParams.get('trait_1'),
      '0',
      'Share state must preserve Teeth 1 source option index',
    );
    assert.equal(
      stateParams.get('creatorColor_3'),
      '8',
      'Share state must preserve the Teeth colour choice at source feature index 3',
    );
    assert.ok(
      hiddenSlots.every((slot) =>
        stateParams.get('hidden')?.split(',').includes(slot),
      ),
      'Share state must preserve hidden equipment slots for an unobstructed face',
    );
    assert.ok(
      textureStatuses.every(({ response }) => response?.status === 200),
      'All selected Teeth FigurePart diffuse/specular/tint textures must load',
    );
    assert.ok(
      modelStatuses.every(({ response }) => response?.status === 200),
      'The selected Teeth base FigurePart model must load',
    );
    assert.equal(pageErrors.length, 0, 'Preview must not report page errors');
    assert.equal(
      relevantFailures.length,
      0,
      'Preview must not fail Gear Preview or game FigurePart asset requests',
    );
    assert.equal(
      relevantBadResponses.length,
      0,
      'Preview must not return failed Gear Preview or game FigurePart responses',
    );
  } finally {
    await page.close().catch(() => {});
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
