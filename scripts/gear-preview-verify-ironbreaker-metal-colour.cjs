const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.join(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const readJson = (relativePath) =>
  JSON.parse(fs.readFileSync(path.join(root, relativePath), 'utf8'));
const looks = readJson('public/gear-preview/looks.json').arts.find(
  (art) => art.artId === 138,
);
const features = readJson('public/gear-preview/character-features.v1.json')
  .careers.IRON_BREAKER.genders['1'];
const paletteArt = readJson('public/gear-preview/appearance-palettes.json')
  .arts['138'];
const palette = paletteArt?.palettes.find((entry) => entry.index === 7);
const sourceArt = readJson(
  'public/gear-preview/figleaf-character-art-colors-source.json',
).arts.find((art) => art.id === 138);
const figurePart = readJson('public/gear-preview/figleaf-appearance.json')
  .parts['dw_base_jewelry_combo_01.figpart'];
const locations = readJson('public/gear-preview/figure-part-locations.v1.json')
  .parts['677'];
const tintRows = readJson('public/gear-preview/figleaf-item-tint-sets.json');

if (
  !looks ||
  looks.career !== 'IRON_BREAKER' ||
  looks.body !== 'dwm' ||
  looks.race !== 1 ||
  looks.gender !== 1
) {
  throw new Error('Expected male Ironbreaker appearance Art 138 was not found');
}
if (
  features.find((feature) => feature.index === 3)?.label !== 'Jewellery' ||
  features.find((feature) => feature.index === 7)?.label !== 'Metal colour' ||
  features
    .find((feature) => feature.index === 7)
    ?.optionNames.slice(0, 5)
    .join('|') !== 'Gold|Silver|Bronze|Iron|Dinge'
) {
  throw new Error(
    'Source creator features no longer map Jewelry 1 and Metal colour to indices 3 and 7',
  );
}
const jewelry = looks.groups
  .find((group) => group.index === 3)
  ?.options.find((option) => option.value === 0);
const fpSource = sourceArt?.figureParts.find(
  (part) => part.figurePartIndex === figurePart?.id,
);
if (
  !jewelry?.parts.includes('dw_base_jewelry_combo_01') ||
  !figurePart ||
  !locations?.locations.includes(27) ||
  fpSource?.choiceGroup !== 3 ||
  fpSource?.choiceOption !== 0 ||
  fpSource.colorChoiceA !== 3 ||
  fpSource.colorChoiceB !== -1 ||
  palette?.colorChoiceIndex !== 3 ||
  paletteArt.partPalettes.dw_base_jewelry_combo_01?.primary !== 7 ||
  paletteArt.partPalettes.dw_base_jewelry_combo_01?.secondary != null
) {
  throw new Error(
    'Jewelry 1 FigurePart 677 → Metal colour binding no longer matches Art 138 source data',
  );
}
const swatches = [0, 1].map((value) =>
  palette.options.find((option) => option.value === value),
);
if (
  swatches[0]?.color?.toLowerCase() !== '#5c4c2c' ||
  swatches[1]?.color?.toLowerCase() !== '#404040'
) {
  throw new Error(
    'Art 138 Metal colour endpoint swatches changed from the source palette',
  );
}
const decal = figurePart.decals.find((entry) => entry.textureAtlasId === 1);
if (
  !decal ||
  decal.maskMale !== 8883 ||
  decal.diffuseMale !== 8883 ||
  decal.specularMale !== 8884 ||
  decal.diffuseTintMale !== 8885 ||
  decal.specularTintMale !== 8885
) {
  throw new Error(
    'Male FigurePart 677 Figleaf atlas mapping changed unexpectedly',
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
for (const key of ['8883,8883,8885', '8883,8884,8885']) {
  if (!tintSetKeys.has(key))
    throw new Error(`Authorized supplemental TintSet tuple is missing: ${key}`);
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
  const relevant =
    /gear-preview|figleaf|art\/figures\/decals|dw_base_jewelry_combo_01|dwm_base_jewelry_01/i;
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
    if (
      /figleaf-item-tint-sets\.json|dw_base_jewelry_combo_01|dwm_base_jewelry_01/i.test(
        response.url(),
      )
    ) {
      targetResponses.push({ url: response.url(), status: response.status() });
    }
  });

  try {
    await page.goto(
      `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`,
      { waitUntil: 'domcontentloaded', timeout: 45_000 },
    );
    const canvas = page.locator('.gear-preview__scene-viewport canvas');
    await canvas.waitFor({ state: 'visible', timeout: 60_000 });
    await page.locator('#gear-career').selectOption('IRON_BREAKER');
    await page.locator('input[name="gear-body"]').first().check();
    await page.waitForFunction(
      () => {
        const panel = document.querySelector('.gear-preview__looks-panel');
        return (
          panel?.dataset.career === 'IRON_BREAKER' &&
          panel.dataset.gender === '1' &&
          panel.dataset.artId === '138'
        );
      },
      undefined,
      { timeout: 45_000 },
    );
    await page
      .getByRole('button', { name: 'Clear equipment', exact: true })
      .click();
    await page
      .getByRole('status')
      .filter({ hasText: 'Cleared all equipment slots.' })
      .waitFor({ state: 'visible', timeout: 20_000 });
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll('.gear-preview__slot-select')].every(
          (button) => button.getAttribute('aria-label')?.includes(': Empty.'),
        ),
      undefined,
      { timeout: 20_000 },
    );

    const group = (name) =>
      page
        .locator('.gear-preview__looks-panel .gear-preview__look-group')
        .filter({
          has: page.locator('strong', { hasText: new RegExp(`^${name}$`) }),
        });
    const jewelryControls = group('Jewellery').locator(
      '.gear-preview__look-options button',
    );
    const jewelryOne = jewelryControls.filter({ hasText: /^Jewelry 1$/ });
    await jewelryOne.click();
    await page.waitForFunction(
      () => {
        const state = new URLSearchParams(
          location.hash.slice('#gearpreview='.length),
        );
        return state.get('trait_3') === '0';
      },
      undefined,
      { timeout: 15_000 },
    );

    const metal = group('Metal colour').locator(
      '.gear-preview__look-colors button',
    );
    if ((await metal.count()) !== 5)
      throw new Error(
        `Expected five enabled source-defined Metal colour options, got ${await metal.count()}`,
      );
    const gpu = await canvas.evaluate((node) => {
      const gl = node.getContext('webgl2') || node.getContext('webgl');
      const extension = gl?.getExtension('WEBGL_debug_renderer_info');
      return {
        version: gl?.getParameter(gl.VERSION),
        renderer: extension
          ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL)
          : gl?.getParameter(gl.RENDERER),
      };
    });
    if (!gpu.renderer || /swiftshader|software raster/i.test(gpu.renderer))
      throw new Error(
        `Hardware WebGL was not confirmed: ${JSON.stringify(gpu)}`,
      );

    const headPixels = async () =>
      canvas.evaluate((node) => {
        const gl = node.getContext('webgl2') || node.getContext('webgl');
        if (!gl) throw new Error('WebGL context not found');
        gl.finish();
        // Central face/ears region, evaluated after a temporary test-only viewport zoom.
        const area = { left: 0.22, top: 0.14, width: 0.56, height: 0.48 };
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
        let hash = 2166136261;
        let nonTransparent = 0;
        for (let i = 0; i < pixels.length; i++) {
          hash = Math.imul(hash ^ pixels[i], 16777619);
          if ((i & 3) === 3 && pixels[i] > 0) nonTransparent++;
        }
        return { hash: hash >>> 0, nonTransparent };
      });

    // Zoom is temporary test input to make the source-sized facial jewelry visible in a screenshot.
    await page.mouse.move(800, 470);
    await page.mouse.wheel(0, -520);
    await page.waitForTimeout(1200);
    const tintReadyPromise = page
      .waitForResponse(
        (response) =>
          /figleaf-item-tint-sets\.json/.test(response.url()) &&
          response.status() === 200,
        { timeout: 20_000 },
      )
      .catch(() => undefined);
    await metal.nth(0).click();
    const textureReady = await tintReadyPromise;
    if (!textureReady) {
      // The dataset can have been fetched on the first previous appearance change; check the recorded response.
      if (
        !targetResponses.some(
          ({ url, status }) =>
            url.includes('figleaf-item-tint-sets.json') && status === 200,
        )
      ) {
        throw new Error(
          'The verified Figleaf TintSet snapshot was not loaded successfully',
        );
      }
    }
    await page.waitForTimeout(1300);
    const gold = await headPixels();
    const beforePath = path.join(
      os.tmpdir(),
      'gear-preview-ironbreaker-metal-colour-gold.png',
    );
    await canvas.screenshot({ path: beforePath });
    await metal.nth(1).click();
    await page.waitForFunction(
      () => {
        const state = new URLSearchParams(
          location.hash.slice('#gearpreview='.length),
        );
        return (
          state.get('trait_3') === '0' && state.get('creatorColor_7') === '1'
        );
      },
      undefined,
      { timeout: 15_000 },
    );
    await page.waitForTimeout(1300);
    const silver = await headPixels();
    const afterPath = path.join(
      os.tmpdir(),
      'gear-preview-ironbreaker-metal-colour-silver.png',
    );
    await canvas.screenshot({ path: afterPath });
    if (gold.hash === silver.hash)
      throw new Error(
        `Metal colour changed no pixels in the inspected head region (${gold.hash})`,
      );
    if (gold.nonTransparent < 500 || silver.nonTransparent < 500)
      throw new Error(
        'Inspected head ROI did not contain enough rendered pixels',
      );

    const result = {
      worktree: root,
      head: require('node:child_process')
        .execFileSync('git', ['rev-parse', 'HEAD'], {
          cwd: root,
          encoding: 'utf8',
        })
        .trim(),
      mapping: {
        career: looks.career,
        gender: looks.gender,
        artId: looks.artId,
        feature: 'Metal colour',
        creatorColorIndex: 7,
        traitIndex: 3,
        traitValue: 0,
        figurePart: 'dw_base_jewelry_combo_01',
        figurePartId: figurePart.id,
        location: 27,
        colorChoiceA: 3,
        colorChoiceB: -1,
        palette: 7,
        gold: swatches[0].color,
        silver: swatches[1].color,
        maleDecal: {
          mask: 8883,
          diffuse: 8883,
          specular: 8884,
          diffuseTint: 8885,
          specularTint: 8885,
        },
      },
      gpu,
      renderedPixels: { gold, silver },
      urlState: await page.evaluate(() => location.hash),
      screenshots: [beforePath, afterPath],
      targetResponses,
      pageErrors,
      consoleErrors,
      failedRelevantRequests,
      badRelevantResponses,
    };
    const badTargetResponses = badRelevantResponses.filter(({ url }) =>
      /figleaf-item-tint-sets\.json|dw_base_jewelry_combo_01|dwm_base_jewelry_01/i.test(
        url,
      ),
    );
    if (
      pageErrors.length ||
      failedRelevantRequests.some(({ url }) =>
        /figleaf-item-tint-sets\.json|dw_base_jewelry_combo_01|dwm_base_jewelry_01/i.test(
          url,
        ),
      ) ||
      badTargetResponses.length
    ) {
      throw new Error(
        `Target browser errors: ${JSON.stringify({ pageErrors, badTargetResponses, failedRelevantRequests })}`,
      );
    }
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await page.close().catch(() => {});
  }
});
