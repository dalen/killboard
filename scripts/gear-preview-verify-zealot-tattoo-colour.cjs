const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.join(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const readJson = (relativePath) => JSON.parse(fs.readFileSync(path.join(root, relativePath), 'utf8'));

const looks = readJson('public/gear-preview/looks.json').arts.find((art) => art.artId === 16);
const features = readJson('public/gear-preview/character-features.v1.json').careers.ZEALOT.genders['2'];
const paletteArt = readJson('public/gear-preview/appearance-palettes.json').arts['16'];
const palette = paletteArt?.palettes.find((entry) => entry.index === 6);
const sourceArt = readJson('public/gear-preview/figleaf-character-art-colors-source.json').arts.find((art) => art.id === 16);
const figurePart = readJson('public/gear-preview/figleaf-appearance.json').parts['cm_base_bacc_06.figpart'];

if (!looks || looks.career !== 'ZEALOT' || looks.body !== 'cmf' || looks.race !== 3 || looks.gender !== 2) {
  throw new Error('Expected source-backed female Chaos Zealot art 16 was not found');
}
if (looks.groups[1]?.options.find((option) => option.value === 0)?.parts.includes('cm_base_bacc_06') !== true) {
  throw new Error('Zealot Tattoo 1 no longer selects cm_base_bacc_06');
}
if (features.find((feature) => feature.index === 1)?.label !== 'Tattoo'
  || features.find((feature) => feature.index === 6)?.label !== 'Tattoo colour') {
  throw new Error('Zealot female creator trait indices no longer identify Tattoo / Tattoo colour');
}
const colorChoice = sourceArt?.figureParts.find((part) => part.figurePartIndex === figurePart?.id);
if (!palette || !colorChoice || colorChoice.choiceGroup !== 1 || colorChoice.choiceOption !== 0
  || colorChoice.colorChoiceA !== 3 || colorChoice.colorChoiceB !== -1
  || sourceArt.partChoices.length !== 3 || palette?.colorChoiceIndex !== 3
  || paletteArt.partPalettes.cm_base_bacc_06?.primary !== 6
  || paletteArt.partPalettes.cm_base_bacc_06?.secondary != null) {
  throw new Error('Zealot Tattoo 1 FigurePart palette binding no longer matches the source trait byte');
}
const swatches = [0, 1].map((value) => palette.options.find((option) => option.value === value));
if (swatches[0]?.color?.toLowerCase() !== '#062423' || swatches[1]?.color?.toLowerCase() !== '#2c1f59') {
  throw new Error('Zealot tattoo-colour endpoint swatches changed from the expected source entries');
}
const decal = figurePart.decals.find((entry) => entry.textureAtlasId === 0);
if (!decal || decal.maskFemale !== 533114 || decal.diffuseFemale !== 533114) {
  throw new Error('Zealot female tattoo decal mask/diffuse source changed unexpectedly');
}

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
  const pageErrors = [];
  const failedRelevantRequests = [];
  const badRelevantResponses = [];
  const isRelevant = (url) => /figleaf|decal|gear-preview|assets\.warol/i.test(url);
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('requestfailed', (request) => {
    if (isRelevant(request.url())) failedRelevantRequests.push({ url: request.url(), error: request.failure()?.errorText ?? 'request failed' });
  });
  page.on('response', (response) => {
    if (response.status() >= 400 && isRelevant(response.url())) badRelevantResponses.push({ url: response.url(), status: response.status() });
  });

  await page.goto(`${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  await canvas.waitFor({ state: 'visible', timeout: 60_000 });
  const careerSelect = page.locator('#gear-career');
  await careerSelect.selectOption('ZEALOT');
  await page.locator('input[name="gear-body"]').nth(1).check();
  await page.waitForFunction(() => {
    const panel = document.querySelector('.gear-preview__looks-panel');
    return panel?.dataset.career === 'ZEALOT' && panel.dataset.gender === '2' && panel.dataset.artId === '16';
  }, undefined, { timeout: 60_000 });

  await page.getByRole('button', { name: 'Clear equipment', exact: true }).waitFor({ state: 'visible', timeout: 30_000 });
  await page.waitForFunction(() => {
    const body = [...document.querySelectorAll('.gear-preview__slot-select')].find((button) => button.getAttribute('aria-label')?.startsWith('Body:'));
    return /Sovereign/.test(body?.getAttribute('aria-label') ?? '');
  }, undefined, { timeout: 60_000 });
  await page.getByRole('button', { name: 'Clear equipment', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'Cleared all equipment slots.' }).waitFor({ state: 'visible', timeout: 15_000 });
  await page.waitForFunction(() => [...document.querySelectorAll('.gear-preview__slot-select')]
    .every((button) => button.getAttribute('aria-label')?.includes(': Empty.')), undefined, { timeout: 20_000 });

  const tattooChoice = page.getByRole('button', { name: 'Tattoo 1', exact: true });
  await tattooChoice.waitFor({ state: 'visible', timeout: 30_000 });
  await tattooChoice.click();
  await page.waitForFunction(() => {
    const group = [...document.querySelectorAll('.gear-preview__look-group')]
      .find((entry) => entry.querySelector('strong')?.textContent?.trim() === 'Tattoo');
    return group?.querySelector('button[aria-pressed="true"]')?.textContent?.trim() === 'Tattoo 1';
  }, undefined, { timeout: 15_000 });

  const group = (name) => page.locator('.gear-preview__look-group')
    .filter({ has: page.locator('strong', { hasText: new RegExp(`^${name}$`) }) });
  const tattooColorGroup = group('Tattoo colour');
  const colorSwatches = tattooColorGroup.locator('button');
  if (await colorSwatches.count() !== palette.options.length) {
    throw new Error(`Tattoo colour swatch count differs from art 16 source palette: ${await colorSwatches.count()} vs ${palette.options.length}`);
  }

  const readTorsoRegionHash = () => canvas.evaluate((node) => {
    const context = node.getContext('webgl2') || node.getContext('webgl');
    if (!context) return 'no-webgl';
    context.finish();
    const region = { left: 0.30, top: 0.30, width: 0.40, height: 0.24 };
    const left = Math.floor(node.width * region.left);
    const width = Math.floor(node.width * region.width);
    const top = Math.floor(node.height * region.top);
    const height = Math.floor(node.height * region.height);
    const pixels = new Uint8Array(width * height * 4);
    context.readPixels(left, node.height - top - height, width, height, context.RGBA, context.UNSIGNED_BYTE, pixels);
    let hash = 2166136261;
    for (const pixel of pixels) hash = Math.imul(hash ^ pixel, 16777619);
    return `${width}x${height}:${hash >>> 0}`;
  });

  await colorSwatches.nth(0).click();
  await page.waitForTimeout(1_500);
  const before = await readTorsoRegionHash();
  await canvas.screenshot({ path: path.join(os.tmpdir(), 'gear-preview-zealot-tattoo-colour-before.png') });
  await colorSwatches.nth(1).click();
  let after = before;
  for (let attempt = 0; attempt < 20 && after === before; attempt++) {
    await page.waitForTimeout(500);
    after = await readTorsoRegionHash();
  }
  await page.waitForFunction(() => {
    const prefix = '#gearpreview=';
    if (!window.location.hash.startsWith(prefix)) return false;
    const state = new URLSearchParams(window.location.hash.slice(prefix.length));
    return state.get('trait_1') === '0' && state.get('creatorColor_6') === '1';
  }, undefined, { timeout: 15_000 });
  const encodedSourceSelection = await page.evaluate(() => {
    const state = new URLSearchParams(window.location.hash.slice('#gearpreview='.length));
    return { tattooTraitIndex1: state.get('trait_1'), tattooColourFeatureIndex6: state.get('creatorColor_6') };
  });
  await canvas.screenshot({ path: path.join(os.tmpdir(), 'gear-preview-zealot-tattoo-colour-after.png') });

  const result = {
    source: {
      career: looks.career,
      body: looks.body,
      race: looks.race,
      gender: looks.gender,
      artId: looks.artId,
      traitBytes: { tattoo: 1, tattooColour: 6 },
      selectedTattoo: 'cm_base_bacc_06',
      figurePartId: figurePart.id,
      figurePartTuple: {
        figurePartIndex: colorChoice.figurePartIndex,
        choiceGroup: colorChoice.choiceGroup,
        choiceOption: colorChoice.choiceOption,
        colorChoiceA: colorChoice.colorChoiceA,
        colorChoiceB: colorChoice.colorChoiceB,
      },
      paletteIndex: 6,
      paletteColorChoiceIndex: palette.colorChoiceIndex,
      swatches: swatches.map(({ value, color }) => ({ value, color })),
      femaleDecal: { atlas: decal.textureAtlasId, mask: decal.maskFemale, diffuse: decal.diffuseFemale, tint: decal.diffuseTintFemale },
    },
    runtime: {
      career: await careerSelect.inputValue(),
      gender: await page.locator('input[name="gear-body"]').nth(1).isChecked(),
      artId: await page.locator('.gear-preview__looks-panel').getAttribute('data-art-id'),
      tattooSelected: await tattooChoice.getAttribute('aria-pressed'),
      tattooColourSelected: await colorSwatches.nth(1).getAttribute('aria-pressed'),
      encodedSourceSelection,
      torsoPixelsChanged: before !== after,
      torsoBefore: before,
      torsoAfter: after,
      pageErrors,
      failedRelevantRequests,
      badRelevantResponses,
    },
  };
  console.log(JSON.stringify(result, null, 2));
  if (result.runtime.career !== 'ZEALOT' || !result.runtime.gender || result.runtime.artId !== '16'
    || result.runtime.tattooSelected !== 'true' || result.runtime.tattooColourSelected !== 'true'
    || result.runtime.encodedSourceSelection.tattooTraitIndex1 !== '0'
    || result.runtime.encodedSourceSelection.tattooColourFeatureIndex6 !== '1'
    || !result.runtime.torsoPixelsChanged || pageErrors.length || failedRelevantRequests.length || badRelevantResponses.length) {
    throw new Error('Female Zealot Tattoo colour swatches did not change the frozen torso render cleanly');
  }
}).catch((error) => { console.error(error); process.exitCode = 1; });
