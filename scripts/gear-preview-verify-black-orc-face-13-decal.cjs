const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.resolve(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const creator = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/character-features.v1.json'),
    'utf8',
  ),
);
const looks = JSON.parse(
  fs.readFileSync(path.join(root, 'public/gear-preview/looks.json'), 'utf8'),
);
const appearance = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/figleaf-appearance.json'),
    'utf8',
  ),
);
const itemStrings = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/figleaf-item-source-strings.json'),
    'utf8',
  ),
).strings;
const partLocations = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/figure-part-locations.v1.json'),
    'utf8',
  ),
).parts;

const career = 'BLACK_ORC';
const gender = 1;
const sourceLabel = 'Face 13 (CE)';
const faceFeature = creator.careers[career]?.genders[String(gender)]?.find(
  (feature) => feature.label === 'Face',
);
assert.ok(
  faceFeature,
  'The original creator feature table must provide Black Orc male Face',
);
const optionValue = faceFeature.optionNames.indexOf(sourceLabel);
assert.ok(
  optionValue >= 0,
  `Creator source must map ${sourceLabel} to an original trait option`,
);
const art = looks.arts.find(
  (candidate) =>
    candidate.career === career &&
    candidate.gender === 0 &&
    candidate.body === 'orm',
);
assert.ok(
  art,
  'The source CharacterArt mapping for Black Orc body orm must exist',
);
const faceGroup = art.groups.find((group) => group.index === faceFeature.index);
assert.ok(
  faceGroup,
  `CharacterArt must map Face to source trait index ${faceFeature.index}`,
);
const faceOption = faceGroup.options.find(
  (option) => option.value === optionValue,
);
assert.ok(
  faceOption,
  `${sourceLabel} must map to a CharacterArt option at the original trait index`,
);
const facePart = 'or_base_head_ce_01';
assert.ok(
  faceOption.parts.includes(facePart),
  `${sourceLabel} must resolve to ${facePart}`,
);
const hostHead = 'base_head_a_01';
const hostHeadLocations = Object.values(partLocations).find(
  (entry) => entry.name === `${hostHead}.figpart`,
)?.locations;
assert.ok(
  hostHeadLocations?.length,
  `Original FigurePart locations for ${hostHead} are required to verify the host head`,
);

const facePartData = appearance.parts[`${facePart}.figpart`];
assert.ok(
  facePartData,
  `Local Figleaf appearance data must include ${facePart}.figpart`,
);
const decal = facePartData.decals.find((entry) => entry.textureAtlasId === 1);
assert.ok(decal, `${sourceLabel} must resolve its head-atlas decal`);
const withoutExtension = (id) => {
  const value = itemStrings[String(id)];
  return typeof value === 'string' ? value.replace(/\.png$/i, '') : '';
};
const maskName = withoutExtension(decal.maskMale);
const diffuseName = withoutExtension(decal.diffuseMale);
const specularName = withoutExtension(decal.specularMale);
const tintName = withoutExtension(decal.diffuseTintMale);
assert.ok(
  maskName && diffuseName && specularName && tintName,
  'Source strings must resolve diffuse, specular and tint assets',
);
const expectedAssetSuffixes = [
  `/art/figures/decals/${maskName}/diffuse/${diffuseName}.png`,
  `/art/figures/decals/${maskName}/specular/${specularName}.png`,
  `/art/figures/decals/${maskName}/tint/${tintName}.png`,
].map((suffix) => suffix.toLowerCase());

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const responses = [];
  const relevantRequestFailures = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('response', (response) => {
    if (/assets\.warol\.net\/live\/art\/figures\//i.test(response.url())) {
      responses.push({ url: response.url(), status: response.status() });
    }
  });
  page.on('requestfailed', (request) => {
    if (
      /gear-preview\/(?:character-features|looks|figleaf|figure-part)|assets\.warol\.net\/live\/art\/figures\//i.test(
        request.url(),
      )
    ) {
      relevantRequestFailures.push(request.url());
    }
  });

  await page.goto(
    `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`,
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  await canvas.waitFor({ state: 'visible', timeout: 60_000 });
  await page
    .locator('.gear-preview__looks-panel')
    .waitFor({ state: 'visible', timeout: 30_000 });
  await page.locator('#gear-career').selectOption(career);
  await page.waitForFunction(
    ({ expectedCareer, expectedGender, expectedArt }) => {
      const panel = document.querySelector('.gear-preview__looks-panel');
      return (
        panel?.dataset.career === expectedCareer &&
        Number(panel.dataset.gender) === expectedGender &&
        Number(panel.dataset.artId) === expectedArt
      );
    },
    { expectedCareer: career, expectedGender: gender, expectedArt: art.artId },
    { timeout: 45_000 },
  );
  await page.waitForFunction(
    () => {
      const selector = document.querySelector('#gear-armor-set-choice');
      const body =
        [...document.querySelectorAll('.gear-preview__slot-select')]
          .find((button) =>
            button.getAttribute('aria-label')?.startsWith('Body:'),
          )
          ?.getAttribute('aria-label') ?? '';
      return (
        selector instanceof HTMLSelectElement &&
        !selector.disabled &&
        Boolean(selector.value) &&
        body.startsWith('Body:') &&
        !body.includes('Empty')
      );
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
    .waitFor({ state: 'visible', timeout: 20_000 });

  const faceButton = page.getByRole('button', {
    name: sourceLabel,
    exact: true,
  });
  await faceButton.waitFor({ state: 'visible', timeout: 20_000 });
  const baselineHead = await canvas.evaluate((element) => {
    const gl = element.getContext('webgl2') || element.getContext('webgl');
    if (!gl) return { pixelHash: 'no-webgl' };
    gl.finish();
    const width = Math.max(1, Math.floor(element.width * 0.32));
    const height = Math.max(1, Math.floor(element.height * 0.24));
    const x = Math.floor(element.width * 0.34);
    const top = Math.floor(element.height * 0.06);
    const y = element.height - top - height;
    const pixels = new Uint8Array(width * height * 4);
    gl.readPixels(x, y, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    let hash = 2166136261;
    for (const pixel of pixels) hash = Math.imul(hash ^ pixel, 16777619);
    return { pixelHash: `${width}x${height}:${hash >>> 0}` };
  });
  const beforeScreenshot = path.join(
    os.tmpdir(),
    'gear-preview-black-orc-face-13-before.png',
  );
  await canvas.screenshot({ path: beforeScreenshot });

  const decalAssetPromises = expectedAssetSuffixes.map((suffix) =>
    page.waitForResponse(
      (response) => response.url().toLowerCase().endsWith(suffix),
      { timeout: 30_000 },
    ),
  );
  await faceButton.click();
  await page.waitForFunction(
    ({ expectedPart }) => {
      const button = [...document.querySelectorAll('.gear-preview__look-group')]
        .find(
          (group) =>
            group.querySelector(':scope > strong')?.textContent?.trim() ===
            'Face',
        )
        ?.querySelector('button[aria-pressed="true"]');
      const state = new URLSearchParams(
        location.hash.replace(/^#gearpreview=/, ''),
      );
      return (
        button?.textContent?.trim() === 'Face 13 (CE)' &&
        state.get('head') === expectedPart
      );
    },
    { expectedPart: facePart },
    { timeout: 20_000 },
  );
  await Promise.all(decalAssetPromises);
  await page.waitForTimeout(1_800);

  const afterHead = await canvas.evaluate((element) => {
    const gl = element.getContext('webgl2') || element.getContext('webgl');
    if (!gl) return { pixelHash: 'no-webgl' };
    gl.finish();
    const width = Math.max(1, Math.floor(element.width * 0.32));
    const height = Math.max(1, Math.floor(element.height * 0.24));
    const x = Math.floor(element.width * 0.34);
    const top = Math.floor(element.height * 0.06);
    const y = element.height - top - height;
    const pixels = new Uint8Array(width * height * 4);
    gl.readPixels(x, y, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    let hash = 2166136261;
    for (const pixel of pixels) hash = Math.imul(hash ^ pixel, 16777619);
    return { pixelHash: `${width}x${height}:${hash >>> 0}` };
  });
  const afterScreenshot = path.join(
    os.tmpdir(),
    'gear-preview-black-orc-face-13-after.png',
  );
  await canvas.screenshot({ path: afterScreenshot });

  const successfulAssets = expectedAssetSuffixes.map((suffix) =>
    responses.find((response) => response.url.toLowerCase().endsWith(suffix)),
  );
  const optionalGeometryResponses = responses.filter((response) =>
    /\/art\/figures\/or_base_head_ce_01\//i.test(response.url),
  );
  const result = {
    source: {
      career,
      gender,
      artId: art.artId,
      traitIndex: faceFeature.index,
      optionValue,
      label: sourceLabel,
      availableAtCreation: faceOption.availableAtCreation,
      parts: faceOption.parts,
      hostHead,
      hostHeadLocations,
    },
    selectedPartHash: await page.evaluate(() =>
      new URLSearchParams(location.hash.replace(/^#gearpreview=/, '')).get(
        'head',
      ),
    ),
    selectedButton: await faceButton.getAttribute('aria-pressed'),
    headRegionChanged: baselineHead.pixelHash !== afterHead.pixelHash,
    headRegionHashes: [baselineHead.pixelHash, afterHead.pixelHash],
    requiredDecalAssets: expectedAssetSuffixes.map((suffix, index) => ({
      suffix,
      response: successfulAssets[index] ?? null,
    })),
    optionalGeometryResponses,
    screenshots: { before: beforeScreenshot, after: afterScreenshot },
    pageErrors,
    relevantRequestFailures,
  };
  console.log(JSON.stringify(result, null, 2));

  assert.equal(
    result.source.traitIndex,
    0,
    'Black Orc Face must retain source trait byte index 0',
  );
  assert.equal(
    result.source.optionValue,
    12,
    'Face 13 (CE) must retain source option value 12',
  );
  assert.equal(
    result.source.availableAtCreation,
    false,
    'Face 13 (CE) is a source-defined restricted option',
  );
  assert.equal(
    result.selectedPartHash,
    facePart,
    'The chosen UI control must serialize its source FigurePart',
  );
  assert.equal(
    result.selectedButton,
    'true',
    'Face 13 (CE) must remain selected after composition settles',
  );
  assert.notEqual(
    result.headRegionHashes[0],
    'no-webgl',
    'The focused appearance render requires WebGL',
  );
  assert.notEqual(
    result.headRegionHashes[0],
    'no-r3f-scene',
    'WebGL pixels remain directly measurable without renderer internals',
  );
  assert.ok(
    result.headRegionChanged,
    'Face 13 (CE) must alter the rendered head region',
  );
  assert.ok(
    result.requiredDecalAssets.every(
      ({ response }) => response?.status === 200,
    ),
    'Face 13 diffuse, specular and tint assets must all load successfully',
  );
  assert.equal(pageErrors.length, 0, 'The preview must not raise page errors');
  assert.equal(
    relevantRequestFailures.length,
    0,
    'The preview must not fail relevant data or image requests',
  );
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
