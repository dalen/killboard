const fs = require('node:fs');
const os = require('node:os');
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
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const career = 'SLAYER';
const gender = 1;
const artId = 1128;
const missingPart = 'dw_base_hair_sl_c_01';
const missingHairLabel = creator.careers[career]?.genders[String(gender)]
  ?.find((feature) => feature.label === 'Hair')
  ?.optionNames.find((label) => label === 'Hair 1');
const availableHairLabel = creator.careers[career]?.genders[String(gender)]
  ?.find((feature) => feature.label === 'Hair')
  ?.optionNames.find((label) => label === 'Hair 2');
const slayerArt = looks.arts.find(
  (art) =>
    art.artId === artId && art.career === career && art.gender === gender,
);
const hairGroup = slayerArt?.groups.find((group) => group.index === 2);
if (
  !missingHairLabel ||
  !availableHairLabel ||
  !hairGroup?.options.some((option) => option.parts.includes(missingPart)) ||
  !hairGroup.options.some(
    (option) =>
      option.value === 1 && option.parts.includes('dw_base_hair_sl_d_01'),
  )
) {
  throw new Error(
    'The documented Slayer hair asset and its source-indexed fallback option no longer match creator data.',
  );
}

const missingAssetPattern =
  /\/art\/figures\/dw_base_hair_sl_c_01\/dwm\.glb(?:[?#].*)?$/i;

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const figureResponses = [];
  const playerModelResponses = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('response', (response) => {
    const url = response.url();
    if (
      /assets\.warol\.net\/live\/art\/figures\/.*\.glb(?:[?#].*)?$/i.test(url)
    ) {
      figureResponses.push({ url, status: response.status() });
    }
    const playerModel = url.match(
      /assets\.warol\.net\/live\/npcs\/(\d+)\.glb(?:[?#].*)?$/i,
    );
    if (playerModel)
      playerModelResponses.push({
        id: playerModel[1],
        status: response.status(),
      });
  });

  const missingAssetResponse = page.waitForResponse(
    (response) =>
      missingAssetPattern.test(response.url()) && response.status() === 404,
    { timeout: 60_000 },
  );
  await page.goto(
    `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`,
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  await canvas.waitFor({ state: 'visible', timeout: 60_000 });
  await page
    .getByLabel('Animate')
    .uncheck()
    .catch(() => {});
  const panel = page.locator('.gear-preview__looks-panel');
  await page.locator('#gear-career').selectOption(career);
  await page.waitForFunction(
    ({
      career: expectedCareer,
      gender: expectedGender,
      artId: expectedArt,
    }) => {
      const looksPanel = document.querySelector('.gear-preview__looks-panel');
      return (
        looksPanel?.dataset.career === expectedCareer &&
        Number(looksPanel.dataset.gender) === expectedGender &&
        Number(looksPanel.dataset.artId) === expectedArt
      );
    },
    { career, gender, artId },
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

  const hair = panel
    .locator('.gear-preview__look-group')
    .filter({ has: page.locator('strong', { hasText: /^Hair$/ }) });
  const missingChoice = hair.getByRole('button', {
    name: missingHairLabel,
    exact: true,
  });
  if (await missingChoice.count()) {
    await missingChoice.click();
  }
  const missingResponse = await missingAssetResponse;
  await page
    .getByRole('status')
    .filter({ hasText: 'An unavailable appearance model was skipped' })
    .waitFor({ state: 'visible', timeout: 30_000 });

  await page.waitForFunction(
    ({ expectedCareer, expectedGender, expectedArt, missingLabel }) => {
      const looksPanel = document.querySelector('.gear-preview__looks-panel');
      const hairGroupElement = [
        ...(looksPanel?.querySelectorAll('.gear-preview__look-group') ?? []),
      ].find(
        (group) =>
          group.querySelector(':scope > strong')?.textContent?.trim() ===
          'Hair',
      );
      const buttons = [
        ...(hairGroupElement?.querySelectorAll(
          '.gear-preview__look-options button',
        ) ?? []),
      ];
      const selected = buttons.filter(
        (button) => button.getAttribute('aria-pressed') === 'true',
      );
      return (
        looksPanel?.dataset.career === expectedCareer &&
        Number(looksPanel.dataset.gender) === expectedGender &&
        Number(looksPanel.dataset.artId) === expectedArt &&
        !buttons.some(
          (button) => button.textContent?.trim() === missingLabel,
        ) &&
        selected.length === 1 &&
        selected[0]?.textContent?.trim() !== missingLabel
      );
    },
    {
      expectedCareer: career,
      expectedGender: gender,
      expectedArt: artId,
      missingLabel: missingHairLabel,
    },
    { timeout: 30_000 },
  );

  const selectionAfterFailure = await hair
    .locator('.gear-preview__look-options button[aria-pressed="true"]')
    .textContent();
  const fallbackChoice = hair.getByRole('button', {
    name: availableHairLabel,
    exact: true,
  });
  await fallbackChoice.waitFor({ state: 'visible', timeout: 15_000 });
  await fallbackChoice.click();
  await page.waitForFunction(
    (label) => {
      const group = [
        ...document.querySelectorAll(
          '.gear-preview__looks-panel .gear-preview__look-group',
        ),
      ].find(
        (candidate) =>
          candidate.querySelector(':scope > strong')?.textContent?.trim() ===
          'Hair',
      );
      return [
        ...(group?.querySelectorAll('.gear-preview__look-options button') ??
          []),
      ].some(
        (button) =>
          button.textContent?.trim() === label &&
          button.getAttribute('aria-pressed') === 'true',
      );
    },
    availableHairLabel,
    { timeout: 15_000 },
  );
  await page.waitForTimeout(700);

  const mountedCharacter = await canvas.evaluate((element) => {
    const gl = element.getContext('webgl2') || element.getContext('webgl');
    if (!gl)
      return {
        available: false,
        visibleCharacterPixels: 0,
        roiHash: 'no-webgl',
      };
    gl.finish();
    const width = Math.max(1, Math.floor(element.width * 0.4));
    const height = Math.max(1, Math.floor(element.height * 0.72));
    const x = Math.floor(element.width * 0.3);
    const top = Math.floor(element.height * 0.12);
    const y = element.height - top - height;
    const pixels = new Uint8Array(width * height * 4);
    gl.readPixels(x, y, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    let visibleCharacterPixels = 0;
    let hash = 2166136261;
    for (let index = 0; index < pixels.length; index += 4) {
      if (pixels[index + 3] > 0) visibleCharacterPixels += 1;
      for (let channel = 0; channel < 4; channel += 1)
        hash = Math.imul(hash ^ pixels[index + channel], 16777619);
    }
    return {
      available: true,
      visibleCharacterPixels,
      roiHash: `${width}x${height}:${hash >>> 0}`,
    };
  });
  const screenshot = path.join(
    os.tmpdir(),
    'gear-preview-slayer-hair-fallback.png',
  );
  await canvas.screenshot({ path: screenshot });
  const loadedPlayerModels = playerModelResponses.filter(
    (entry) => entry.status === 200,
  );
  const loadedRemainingFigureParts = figureResponses.filter(
    (entry) => entry.status === 200,
  );
  const loadedPlayerBaseBodies = loadedRemainingFigureParts.filter((entry) =>
    /\/art\/figures\/base_body_01\/dwm\.glb(?:\?|$)/i.test(entry.url),
  );
  const renderer = await page
    .locator('.gear-preview__scene-viewport')
    .getAttribute('data-renderer');
  const unexpectedFigureFailures = figureResponses.filter(
    (entry) => entry.status >= 400 && !missingAssetPattern.test(entry.url),
  );
  const missingChoiceCountAfterFailure = await missingChoice.count();
  const result = {
    career: await page.locator('#gear-career').inputValue(),
    gender: Number(await panel.getAttribute('data-gender')),
    artId: Number(await panel.getAttribute('data-art-id')),
    knownMissingPart: missingPart,
    missingResponse: {
      status: missingResponse.status(),
      url: missingResponse.url(),
    },
    selectionAfterFailure: selectionAfterFailure?.trim(),
    selectionRecoverableAs: availableHairLabel,
    renderer,
    loadedPlayerModels,
    loadedPlayerBaseBodies,
    loadedRemainingFigureParts,
    mountedCharacter,
    unexpectedFigureFailures,
    pageErrors,
    expectedMissingPartErrors: pageErrors.filter(
      (message) =>
        message.includes(missingResponse.url()) && /404/.test(message),
    ),
    unexpectedPageErrors: pageErrors.filter(
      (message) =>
        !(message.includes(missingResponse.url()) && /404/.test(message)),
    ),
    screenshot,
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    result.career !== career ||
    result.gender !== gender ||
    result.artId !== artId ||
    missingResponse.status() !== 404 ||
    missingChoiceCountAfterFailure !== 0 ||
    selectionAfterFailure?.trim() === missingHairLabel ||
    !((await fallbackChoice.getAttribute('aria-pressed')) === 'true') ||
    renderer !== 'wartool' ||
    (loadedPlayerModels.length === 0 && loadedPlayerBaseBodies.length === 0) ||
    loadedRemainingFigureParts.length === 0 ||
    !mountedCharacter.available ||
    mountedCharacter.visibleCharacterPixels === 0 ||
    unexpectedFigureFailures.length ||
    result.unexpectedPageErrors.length
  ) {
    throw new Error(
      'Slayer missing-hair fallback failed or destabilized the remaining character render.',
    );
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
