const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.join(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4214';
const characterId = process.env.GEAR_PREVIEW_CHARACTER_ID ?? '645193';
const evidenceDir = path.join(
  root,
  'verification/current/appearance-reset-2026-12-02',
);
const features = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/character-features.v1.json'),
    'utf8',
  ),
);

fs.mkdirSync(evidenceDir, { recursive: true });

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });

  const pageErrors = [];
  const localModules = new Set();
  const relevantAssets = [];
  const loadedProfiles = new Map();
  let importedProfile;
  let resolveImportedProfile;
  const importedProfileReady = new Promise((resolve) => {
    resolveImportedProfile = resolve;
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('request', (request) => {
    const url = request.url();
    if (url.includes('/src/components/character/GearPreview.tsx'))
      localModules.add(url);
  });
  page.on('response', async (response) => {
    const request = response.request();
    if (request.url().includes('/graphql')) {
      try {
        const body = request.postDataJSON();
        const result = await response.json();
        if (body?.operationName === 'GetCharacterGearPreview') {
          const character = result.data?.character;
          if (character?.id) loadedProfiles.set(character.id, character);
          if (character?.id === String(characterId)) {
            importedProfile = character;
            resolveImportedProfile(importedProfile);
          }
        }
      } catch {
        // GraphQL slot searches share this endpoint but do not contain the profile.
      }
    }
    const url = response.url();
    if (
      url.includes('assets.warol.net/live/art/figures/base_body_01/') ||
      url.includes('assets.warol.net/live/art/figures/decals/emf_') ||
      url.includes('assets.warol.net/live/art/figures/decals/emm_')
    )
      relevantAssets.push({ status: response.status(), url });
  });

  const screenshots = [];
  const waitForModel = async (part) => {
    await page.waitForFunction(
      (expected) =>
        document
          .querySelector(
            '.gear-preview__scene-viewport [data-renderer="wartool"][data-renderer-model]',
          )
          ?.getAttribute('data-renderer-model')
          ?.endsWith(`/base_body_01/${expected}.glb`),
      part,
      { timeout: 60_000 },
    );
    await page.waitForFunction(() => {
      const canvas = document.querySelector('.gear-preview__stage canvas');
      return canvas instanceof HTMLCanvasElement && canvas.width > 0;
    });
    await page.waitForTimeout(900);
  };
  const visiblePixels = async () =>
    page.locator('.gear-preview__stage canvas').evaluate((canvas) => {
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (!gl) return 0;
      gl.finish();
      const pixels = new Uint8Array(canvas.width * canvas.height * 4);
      gl.readPixels(
        0,
        0,
        canvas.width,
        canvas.height,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        pixels,
      );
      let visible = 0;
      for (let index = 3; index < pixels.length; index += 4)
        if (pixels[index] > 16) visible++;
      return visible;
    });
  const rotateHalfTurn = async (reverse = false) => {
    const canvas = page.locator('.gear-preview__stage canvas');
    const box = await canvas.boundingBox();
    assert.ok(box, 'The character canvas is visible for front/rear captures');
    const start = reverse ? 0.82 : 0.5;
    const end = reverse ? 0.5 : 0.82;
    await page.mouse.move(box.x + box.width * start, box.y + box.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * end, box.y + box.height * 0.5, {
      steps: 18,
    });
    await page.mouse.up();
    await page.waitForTimeout(500);
  };
  const capture = async (name) => {
    const file = path.join(evidenceDir, `${name}.png`);
    const bytes = await page.screenshot({ path: file });
    screenshots.push({
      file,
      sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
    });
    return screenshots.at(-1).sha256;
  };
  const capturePair = async (name) => {
    const front = await capture(`${name}-front`);
    await rotateHalfTurn();
    const rear = await capture(`${name}-rear`);
    assert.notEqual(front, rear, `${name} front and rear views must differ`);
    await rotateHalfTurn(true);
  };
  const readState = async () =>
    page.evaluate(() => {
      const identity = document.querySelector('.gear-preview__identity');
      const scene = document.querySelector('.gear-preview__scene-viewport');
      const model = scene?.querySelector('[data-renderer-model]');
      const selectedGender = [
        ...document.querySelectorAll('input[name="gear-body"]'),
      ].findIndex((input) => input.checked);
      const features = Object.fromEntries(
        [...document.querySelectorAll('.gear-preview__look-group')].map(
          (group) => [
            group.querySelector('strong')?.innerText.trim().toLowerCase() ?? '',
            group.querySelector('select')?.value ?? '',
          ],
        ),
      );
      const selectors = [
        ...document.querySelectorAll('.gear-preview__look-group select'),
      ].map((select) => ({
        label: select.getAttribute('aria-label'),
        value: select.value,
        first: select.options[0]?.value ?? '',
      }));
      const colorSelections = [
        ...document.querySelectorAll('.gear-preview__look-group'),
      ]
        .filter((group) =>
          /colou?r/i.test(group.querySelector('strong')?.innerText ?? ''),
        )
        .map((group) => ({
          label: group.querySelector('strong')?.innerText.trim() ?? '',
          selected: [...group.querySelectorAll('button')].findIndex(
            (button) => button.getAttribute('aria-pressed') === 'true',
          ),
        }));
      const labels = [...document.querySelectorAll('button[aria-label]')]
        .map((button) => button.getAttribute('aria-label'))
        .filter((label) =>
          /^(?:Helm|Shoulder|Back|Body|Gloves|Belt|Boots):/.test(label),
        );
      const hash = new URLSearchParams(
        location.hash.replace(/^#gearpreview=?/, ''),
      );
      const gl = document
        .querySelector('.gear-preview__stage canvas')
        ?.getContext('webgl2');
      const debug = gl?.getExtension('WEBGL_debug_renderer_info');
      return {
        url: location.href,
        career: document.querySelector('#gear-career')?.value ?? '',
        gender: selectedGender + 1,
        artId:
          document
            .querySelector('[data-art-id]')
            ?.getAttribute('data-art-id') ?? '',
        renderer: scene?.getAttribute('data-renderer') ?? '',
        model: model?.getAttribute('data-renderer-model') ?? '',
        header: identity?.querySelector('h2')?.innerText.trim() ?? '',
        metadata: identity?.querySelector('p')?.innerText.trim() ?? '',
        identityText: identity?.innerText ?? '',
        features,
        selectors,
        colorSelections,
        gearLabels: labels,
        hash: Object.fromEntries(hash.entries()),
        gpu: debug
          ? {
              vendor: gl.getParameter(debug.UNMASKED_VENDOR_WEBGL),
              renderer: gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
            }
          : null,
      };
    });

  await page.goto(
    `${baseUrl}/character/${characterId}/gear-preview#gearpreview=animate=0`,
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  await page.locator('#gear-career').waitFor({ timeout: 60_000 });
  await page
    .locator(
      '.gear-preview__scene-viewport [data-renderer="wartool"][data-renderer-model]',
    )
    .waitFor({ timeout: 60_000 });
  await page
    .getByLabel('Animate')
    .uncheck()
    .catch(() => {});
  const profile = await Promise.race([
    importedProfileReady,
    page.waitForTimeout(10_000).then(() => importedProfile),
  ]);
  assert.ok(profile, `Imported profile ${characterId} loaded from GraphQL`);
  await waitForModel('emm');
  const initial = await readState();
  assert.equal(initial.renderer, 'wartool');
  assert.equal(initial.artId, '174');
  assert.equal(initial.career, profile.career);
  assert.equal(initial.gender, 1);
  assert.equal(initial.header, profile.name);
  assert.match(initial.metadata, /Rank .*Renown/);
  assert.ok(initial.hash.head && initial.hash.hair && initial.hash.beard);
  assert.ok(initial.hash.trait_0 && initial.hash.trait_1);
  assert.ok(initial.model.endsWith('/base_body_01/emm.glb'));
  assert.ok((await visiblePixels()) > 5_000);
  await capturePair('imported-male-armored');

  const initialDyeState = async () =>
    page
      .locator('button[data-primary="true"]')
      .evaluateAll((buttons) =>
        buttons.map((button) => button.getAttribute('aria-label')).sort(),
      );
  await page
    .locator('button[role="tab"]')
    .filter({ hasText: /^Dyes$/i })
    .click();
  const dyeSlot = page.locator('select[aria-label="Armour slot to dye"]');
  await dyeSlot.selectOption('BODY');
  const originalBodyDye = await initialDyeState();
  const dyeChoices = await page
    .locator('button[aria-label*="left-click for primary dye"]')
    .evaluateAll((buttons) =>
      buttons.map((button, index) => ({
        index,
        primary: button.getAttribute('data-primary') === 'true',
      })),
    );
  const alternateDye = dyeChoices.find((choice) => !choice.primary);
  assert.ok(alternateDye, 'An alternate primary equipment dye is available');
  await page
    .locator('button[aria-label*="left-click for primary dye"]')
    .nth(alternateDye.index)
    .click();
  await page.waitForTimeout(300);
  assert.equal((await readState()).header, profile.name);
  const changedBodyDye = await initialDyeState();
  assert.notDeepEqual(changedBodyDye, originalBodyDye);

  const selectRightPanelTab = (name) =>
    page
      .locator('button[role="tab"]')
      .filter({ hasText: new RegExp(`^${name}$`, 'i') })
      .click();
  await selectRightPanelTab('Looks');
  await page
    .getByRole('button', { name: 'Clear equipment', exact: true })
    .click();
  await page.waitForTimeout(500);
  const cleared = await readState();
  assert.equal(
    cleared.header,
    profile.name,
    'Equipment changes preserve imported identity',
  );
  assert.ok(cleared.gearLabels.every((label) => /: Empty\./.test(label)));
  await waitForModel('emm');
  assert.ok(
    (await visiblePixels()) > 5_000,
    'Removing armour leaves the male body rendered',
  );
  await capturePair('imported-male-unarmored');

  const restore = () =>
    page.getByRole('button', { name: /Restore original character/i }).click();
  await restore();
  await waitForModel('emm');
  await page.waitForFunction(
    (name) =>
      document
        .querySelector('.gear-preview__identity h2')
        ?.textContent?.trim() === name,
    profile.name,
    { timeout: 30_000 },
  );
  const restoredAfterEquipment = await readState();
  assert.deepEqual(restoredAfterEquipment.gearLabels, initial.gearLabels);
  assert.deepEqual(await initialDyeState(), originalBodyDye);
  await selectRightPanelTab('Looks');

  await page.locator('input[name="gear-body"]').nth(1).click();
  await page.waitForFunction(
    () => document.querySelector('[data-art-id="170"]') !== null,
    { timeout: 30_000 },
  );
  await waitForModel('emf');
  const female = await readState();
  assert.equal(female.career, profile.career);
  assert.equal(female.gender, 2);
  assert.equal(female.artId, '170');
  assert.ok(female.model.endsWith('/base_body_01/emf.glb'));
  assert.equal(
    female.features.beard,
    undefined,
    'Male facial hair is absent on the female model',
  );
  assert.ok(
    female.selectors.every((selection) => selection.value === selection.first),
    'Every physical appearance selector starts at its first valid source option',
  );
  assert.ok(
    female.colorSelections.every((selection) => selection.selected === 0),
    'Every physical appearance color starts at its first valid swatch',
  );
  assert.equal(female.header, 'Custom Character');
  assert.doesNotMatch(female.metadata, /Rank|Renown|Guild/);
  assert.match(female.metadata, /Knight of the Blazing Sun/);
  assert.equal(female.hash.identity, 'custom');
  assert.ok((await visiblePixels()) > 5_000);
  await capturePair('custom-female-armored');

  const face = page.getByLabel('Face');
  const faceOptions = await face
    .locator('option')
    .evaluateAll((options) => options.map((option) => option.value));
  assert.ok(
    faceOptions.length > 1,
    'The selected female CharacterArt has face choices',
  );
  await face.selectOption({ index: 1 });
  await page.waitForFunction(
    (value) =>
      document.querySelector('select[aria-label="Face"]')?.value === value,
    faceOptions[1],
    { timeout: 30_000 },
  );
  await page.waitForFunction(
    () =>
      document
        .querySelector('.gear-preview__identity h2')
        ?.textContent?.trim() === 'Custom Character',
  );
  const customFace = await readState();
  assert.notEqual(customFace.features.face, faceOptions[0]);
  assert.equal(customFace.hash.identity, 'custom');
  await capture('custom-female-appearance-change-front');

  const customUrl = page.url();
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 45_000 });
  await page
    .locator(
      '.gear-preview__scene-viewport [data-renderer="wartool"][data-renderer-model]',
    )
    .waitFor({ timeout: 60_000 });
  await waitForModel('emf');
  const sharedCustom = await readState();
  assert.equal(sharedCustom.header, 'Custom Character');
  assert.equal(sharedCustom.hash.identity, 'custom');
  assert.equal(sharedCustom.features.face, customFace.features.face);
  assert.ok(customUrl.includes('identity=custom'));

  await page
    .getByRole('button', { name: 'Clear equipment', exact: true })
    .click();
  await waitForModel('emf');
  assert.ok(
    (await visiblePixels()) > 5_000,
    'Removing armour leaves the female body rendered',
  );
  await capturePair('custom-female-unarmored');

  await restore();
  await waitForModel('emm');
  await page.waitForFunction(
    () => document.querySelector('[data-art-id="174"]') !== null,
    { timeout: 30_000 },
  );
  const restoredProfile = await readState();
  assert.equal(restoredProfile.header, profile.name);
  assert.match(restoredProfile.metadata, /Rank .*Renown/);
  assert.equal(restoredProfile.career, profile.career);
  assert.equal(restoredProfile.gender, 1);
  assert.ok(!restoredProfile.hash.identity);
  const maleFeatures = features.careers[profile.career].genders['1'];
  for (const feature of maleFeatures.filter(
    (item) => !/colou?r/i.test(item.label),
  )) {
    const actual = restoredProfile.features[feature.label.toLowerCase()];
    if (actual != null)
      assert.equal(
        Number(actual),
        profile.appearanceTraits[feature.index],
        `Restore Original Character restores profile ${feature.label}; state=${JSON.stringify({ features: restoredProfile.features, hash: restoredProfile.hash })}`,
      );
  }
  assert.deepEqual(restoredProfile.gearLabels, initial.gearLabels);
  assert.deepEqual(await initialDyeState(), originalBodyDye);
  assert.ok((await visiblePixels()) > 5_000);
  await capture('restored-imported-character-front');

  await page.locator('#gear-career').selectOption('WITCH_HUNTER');
  await page.waitForFunction(
    () => document.querySelector('[data-art-id="176"]') !== null,
    { timeout: 45_000 },
  );
  await waitForModel('emm');
  const careerChange = await readState();
  assert.equal(careerChange.career, 'WITCH_HUNTER');
  assert.equal(careerChange.gender, 1);
  assert.equal(careerChange.artId, '176');
  assert.equal(careerChange.header, 'Custom Character');
  assert.ok(
    careerChange.selectors.every(
      (selection) => selection.value === selection.first,
    ),
    'Career change starts every physical appearance selector at its first valid source option',
  );
  assert.ok(
    careerChange.colorSelections.every((selection) => selection.selected === 0),
    'Career changes reset physical appearance colors to their first valid swatch',
  );
  await capturePair('custom-witchhunter-armored');
  await page
    .getByRole('button', { name: 'Clear equipment', exact: true })
    .click();
  await waitForModel('emm');
  assert.ok(
    (await visiblePixels()) > 5_000,
    'Removing career equipment leaves a complete body',
  );
  await capturePair('custom-witchhunter-unarmored');
  await restore();
  await waitForModel('emm');
  await page.waitForFunction(
    (name) =>
      document
        .querySelector('.gear-preview__identity h2')
        ?.textContent?.trim() === name,
    profile.name,
    { timeout: 30_000 },
  );
  const restoredAfterCareer = await readState();
  assert.equal(restoredAfterCareer.career, profile.career);
  assert.equal(restoredAfterCareer.gender, 1);
  assert.equal(restoredAfterCareer.header, profile.name);
  assert.deepEqual(restoredAfterCareer.gearLabels, initial.gearLabels);

  const identityProbeQuery = `query GearPreviewIdentityProbe($id: ID!) {
    character(id: $id) { id name career race gender }
  }`;
  let secondProfile;
  for (const candidateId of [645192, 645194, 645191, 645195, 645190, 645196]) {
    const response = await fetch('https://production-api.waremu.com/graphql', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        query: identityProbeQuery,
        variables: { id: String(candidateId) },
      }),
    });
    if (!response.ok) continue;
    const payload = await response.json();
    if (payload.data?.character?.id) {
      secondProfile = payload.data.character;
      break;
    }
  }
  assert.ok(
    secondProfile,
    'A second public character profile is available to test import identity',
  );
  await page.locator('#gear-import-character').fill(secondProfile.name);
  await page.getByRole('button', { name: 'Load', exact: true }).click();
  await page.waitForURL(
    (url) => url.pathname === `/character/${secondProfile.id}/gear-preview`,
    { timeout: 45_000 },
  );
  await page.waitForFunction(
    (expected) =>
      document
        .querySelector('.gear-preview__identity h2')
        ?.textContent?.trim() === expected,
    secondProfile.name,
    { timeout: 60_000 },
  );
  const importedAnotherCharacter = await readState();
  assert.equal(importedAnotherCharacter.header, secondProfile.name);
  assert.equal(importedAnotherCharacter.career, secondProfile.career);
  assert.ok(!importedAnotherCharacter.hash.identity);
  assert.match(importedAnotherCharacter.metadata, /Rank .*Renown/);

  const webgl = await page
    .locator('.gear-preview__stage canvas')
    .evaluate((canvas) => {
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      const debug = gl?.getExtension('WEBGL_debug_renderer_info');
      return debug
        ? {
            vendor: gl.getParameter(debug.UNMASKED_VENDOR_WEBGL),
            renderer: gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
          }
        : null;
    });
  const requiredBodyAssets = ['emm', 'emf'].map((body) => ({
    body,
    model200: relevantAssets.some(
      (asset) =>
        asset.status === 200 &&
        asset.url.endsWith(`/art/figures/base_body_01/${body}.glb`),
    ),
    diffuse200: relevantAssets.some(
      (asset) =>
        asset.status === 200 &&
        asset.url.includes(`/art/figures/decals/${body}_`) &&
        asset.url.includes('/diffuse/'),
    ),
  }));
  assert.ok(
    requiredBodyAssets.every((body) => body.model200 && body.diffuse200),
  );
  assert.deepEqual(pageErrors, []);
  assert.ok(
    localModules.size > 0,
    'Current GearPreview.tsx loaded from the isolated Vite worktree',
  );

  const manifest = {
    verifiedAt: new Date().toISOString(),
    worktree: root,
    head: process.env.GEAR_PREVIEW_HEAD ?? 'unspecified',
    branch: process.env.GEAR_PREVIEW_BRANCH ?? 'unspecified',
    sourceModified: true,
    devServer: {
      pid: process.env.GEAR_PREVIEW_SERVER_PID ?? 'unspecified',
      command: 'npm run dev -- --host 127.0.0.1 --port 4214',
      origin: baseUrl,
    },
    cacheDisabled: true,
    route: `/character/${characterId}/gear-preview`,
    profile: {
      id: profile.id,
      name: profile.name,
      career: profile.career,
      race: profile.race,
      gender: profile.gender,
      appearanceTraits: profile.appearanceTraits,
    },
    importedAnotherCharacter: {
      id: secondProfile.id,
      name: secondProfile.name,
      career: secondProfile.career,
      header: importedAnotherCharacter.header,
      identity: 'imported',
    },
    renderer: 'NpcModelView / inner WarTool renderer',
    rendererMarker: initial.renderer,
    localModules: [...localModules],
    gpu: webgl,
    requiredBodyAssets,
    pageErrors,
    screenshots,
    checks: {
      sharedLinkAppearanceLoaded: true,
      equipmentAndDyeChangesPreserveImportedIdentity: true,
      maleToFemaleUsesFemaleCharacterArtAndBody: true,
      genderAndCareerResetToFirstValidAppearanceOptions: true,
      physicalChangeUsesCustomCharacterIdentity: true,
      customIdentityAndAppearanceSurviveSharedLinkReload: true,
      armorRemovalKeepsCompleteMaleFemaleAndCareerBodies: true,
      restoreOriginalIdentityAppearanceEquipmentAndDyes: true,
      importingAnotherCharacterRestoresThatImportedIdentity: true,
    },
  };
  fs.writeFileSync(
    path.join(evidenceDir, 'manifest.json'),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  console.log(JSON.stringify(manifest, null, 2));
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
