const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.resolve(__dirname, '..');
const origin = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4192';
const runDir = path.join(
  root,
  'verification/current/figurepart-region-selection-upstream-2026-11-30',
);
fs.mkdirSync(runDir, { recursive: true });

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  const errors = [];
  const failedRequests = [];
  const figureResponses = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('requestfailed', (request) =>
    failedRequests.push({
      url: request.url(),
      error: request.failure()?.errorText,
    }),
  );
  page.on('response', (response) => {
    if (
      /assets\.warol\.net\/live\/art\/figures\/.*\.glb/i.test(response.url())
    ) {
      figureResponses.push({ url: response.url(), status: response.status() });
    }
  });

  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  const hairGroup = () =>
    page
      .locator('.gear-preview__looks-panel .gear-preview__look-group')
      .filter({ has: page.locator('strong', { hasText: /^Hair$/ }) });
  const selectLook = async (groupName, label) => {
    const group = page
      .locator('.gear-preview__looks-panel .gear-preview__look-group')
      .filter({
        has: page.locator('strong', { hasText: new RegExp(`^${groupName}$`) }),
      });
    const option = group.getByRole('button', { name: label, exact: true });
    await option.waitFor({ state: 'visible', timeout: 20_000 });
    if ((await option.getAttribute('aria-pressed')) !== 'true') {
      await option.click();
      await page.waitForTimeout(350);
    }
    return option;
  };
  const capture = async (name) => {
    await page.waitForTimeout(450);
    const file = path.join(runDir, `${name}.png`);
    await canvas.screenshot({ path: file });
    return file;
  };
  const resolveHairStateFromSource = async (helmEquipped) =>
    page.evaluate(async (wornHelm) => {
      const [
        { resolveGearPreviewHairGeometry, resolveGearPreviewHairState },
        sourceResponse,
      ] = await Promise.all([
        import('/src/components/character/wartool/figureStates.ts'),
        fetch('/gear-preview/figleaf-appearance.json'),
      ]);
      if (!sourceResponse.ok)
        throw new Error(
          `Hair FigurePart source data returned ${sourceResponse.status}`,
        );
      const source = await sourceResponse.json();
      const hair = 'base_hair_e_01';
      const hairRecord = source.parts[`${hair}.figpart`];
      const part = wornHelm
        ? [['helm_hvy_01', { body: 'emm', equipSlot: 'HELM' }]]
        : [];
      const state = resolveGearPreviewHairState(part, (name) =>
        name === 'helm_hvy_01' ? 4 : 0,
      );
      const geometry = resolveGearPreviewHairGeometry(
        [hair],
        state,
        'emm',
        { [hair]: ['emm'] },
        {
          [hair]: hairRecord.decals.map((decal) => decal.variants),
        },
      );
      return {
        state,
        geometryParts: geometry.parts,
        suppressHair: geometry.suppressHair,
        sourceFigurePartId: hairRecord.id,
      };
    }, helmEquipped);
  const readRendererInspection = (partName) =>
    page.evaluate((requestedPart) => {
      const all = window.__gearPreviewWartoolMaterials ?? {};
      const values = Object.values(all).filter(
        (entry) => entry && typeof entry === 'object',
      );
      const value = requestedPart
        ? values.find((entry) => entry.wornParts?.includes(requestedPart))
        : values.find((entry) =>
            /base_body_01\/(?:emm|cmm)\.glb/i.test(entry.modelUrl),
          );
      if (!value) return null;
      return {
        figureUses: value.figureUses,
        wornParts: value.wornParts,
        traitParts: value.traitParts,
        traitLocations: value.traitLocations,
        baseHairMeshes: value.baseFigureMeshes?.filter(
          (mesh) => [23, 25].includes(mesh.location) || /hair/i.test(mesh.name),
        ),
        attachedHairMeshes: value.meshes?.filter(
          (mesh) => /hair/i.test(mesh.name) || [23, 25].includes(mesh.location),
        ),
        mountedMeshes: value.meshes?.map((mesh) => ({
          name: mesh.name,
          layer: mesh.layer,
          location: mesh.location,
          visible: mesh.visible,
        })),
      };
    }, partName);
  const readPixelsHash = () =>
    canvas.evaluate((element) => {
      const gl = element.getContext('webgl2') || element.getContext('webgl');
      if (!gl) return 'no-webgl';
      gl.finish();
      const pixels = new Uint8Array(element.width * element.height * 4);
      gl.readPixels(
        0,
        0,
        element.width,
        element.height,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        pixels,
      );
      let hash = 2166136261;
      for (const value of pixels) hash = Math.imul(hash ^ value, 16777619);
      return `${element.width}x${element.height}:${hash >>> 0}`;
    });
  const rotateToRear = async () => {
    const bounds = await canvas.boundingBox();
    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + bounds.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - Math.round(bounds.width * 0.46), y, {
      steps: 16,
    });
    await page.mouse.up();
    await page.waitForTimeout(1100);
    return true;
  };
  const rotateToFront = async () => {
    const bounds = await canvas.boundingBox();
    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + bounds.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + Math.round(bounds.width * 0.46), y, {
      steps: 16,
    });
    await page.mouse.up();
    await page.waitForTimeout(1100);
    return true;
  };
  const waitForCareerCatalog = () =>
    page.waitForFunction(
      () => {
        const select = document.querySelector('#gear-armor-set-choice');
        return (
          select instanceof HTMLSelectElement &&
          !select.disabled &&
          select.options.length > 1
        );
      },
      undefined,
      { timeout: 60_000 },
    );
  const waitForCareerDefaults = () =>
    page
      .getByRole('status')
      .filter({
        hasText:
          /Loaded the compatible Sovereign|Loaded Sovereign armour|No compatible Sovereign armour/,
      })
      .waitFor({ timeout: 60_000 });
  const clearAndWait = async () => {
    await page
      .getByRole('button', { name: 'Clear equipment', exact: true })
      .click();
    try {
      await page.waitForFunction(
        () =>
          [...document.querySelectorAll('.gear-preview__slot-select')].every(
            (button) => button.getAttribute('aria-label')?.includes(': Empty.'),
          ),
        undefined,
        { timeout: 20_000 },
      );
    } catch (error) {
      console.error(
        'Gear slots after clear:',
        await page
          .locator('.gear-preview__slot-select')
          .evaluateAll((buttons) =>
            buttons.map((button) => button.getAttribute('aria-label')),
          ),
      );
      throw error;
    }
  };

  await page.goto(
    `${origin}/character/645193/gear-preview?gpInspectWartoolMaterials=1#gearpreview=animate=0`,
    {
      waitUntil: 'domcontentloaded',
      timeout: 45_000,
    },
  );
  await canvas.waitFor({ state: 'visible', timeout: 60_000 });
  await page.locator('#gear-career').selectOption('SLAYER');
  await page.waitForFunction(
    () => {
      const panel = document.querySelector('.gear-preview__looks-panel');
      return (
        panel?.dataset.career === 'SLAYER' &&
        Number(panel.dataset.artId) === 1128
      );
    },
    undefined,
    { timeout: 45_000 },
  );
  await waitForCareerCatalog();
  await waitForCareerDefaults();
  await clearAndWait();
  const renderer = await page
    .locator('.gear-preview__scene-viewport')
    .getAttribute('data-renderer');
  const mountedModel = await page
    .locator('[data-renderer="wartool"][data-renderer-model]')
    .getAttribute('data-renderer-model');
  assert.equal(renderer, 'wartool');
  assert.match(mountedModel ?? '', /base_body_01\/dwm\.glb$/i);

  const slayerHair = hairGroup();
  const hair1 = slayerHair.getByRole('button', { name: 'Hair 1', exact: true });
  const previousHair1Response = figureResponses.find((entry) =>
    /\/dw_base_hair_sl_c_01\/dwm\.glb(?:[?#].*)?$/i.test(entry.url),
  );
  const hair1Response =
    previousHair1Response == null
      ? page.waitForResponse(
          (response) =>
            /\/dw_base_hair_sl_c_01\/dwm\.glb(?:[?#].*)?$/i.test(
              response.url(),
            ),
          { timeout: 45_000 },
        )
      : null;
  if (await hair1.count()) await hair1.click();
  const missingHair1Response = previousHair1Response ?? (await hair1Response);
  const missingHair1 = {
    status:
      typeof missingHair1Response.status === 'function'
        ? missingHair1Response.status()
        : missingHair1Response.status,
    url:
      typeof missingHair1Response.url === 'function'
        ? missingHair1Response.url()
        : missingHair1Response.url,
  };
  await page
    .getByRole('status')
    .filter({ hasText: 'An unavailable appearance model was skipped' })
    .waitFor({ timeout: 30_000 });
  const hair1Outcome = {
    exactChoice: 'Slayer Hair 1',
    assetStatus: missingHair1.status,
    assetUrl: missingHair1.url,
    unavailableModelNotice: true,
  };
  await capture('slayer-hair1-availability-attempt');

  const slayerHairAssets = [];
  for (const [label, part] of [
    ['Hair 2', 'dw_base_hair_sl_d_01'],
    ['Hair 3', 'dw_base_hair_sl_e_01'],
    ['Hair 4', 'dw_base_hair_sl_f_01'],
  ]) {
    const existing = figureResponses.find(
      (entry) =>
        entry.status === 200 &&
        entry.url.includes(`/art/figures/${part}/dwm.glb`),
    );
    const response =
      existing == null
        ? page.waitForResponse(
            (candidate) =>
              candidate.url().includes(`/art/figures/${part}/dwm.glb`),
            { timeout: 45_000 },
          )
        : null;
    const choice = await selectLook('Hair', label);
    const loaded = existing ?? {
      status: await response.then((candidate) => candidate.status()),
    };
    assert.equal(
      loaded.status,
      200,
      `${label} must load its exact Slayer FigurePart`,
    );
    assert.equal(await choice.getAttribute('aria-pressed'), 'true');
    slayerHairAssets.push({
      label,
      part,
      status: loaded.status,
      pixels: await readPixelsHash(),
    });
    await capture(`slayer-${label.toLowerCase().replace(' ', '')}-front`);
  }
  const tattoo1 = await selectLook('Tattoo', 'Tattoo 1');
  const tattooOn = await readPixelsHash();
  assert.equal(await tattoo1.getAttribute('aria-pressed'), 'true');
  await capture('slayer-hair4-tattoo1-front');
  const tattooNone = await selectLook('Tattoo', 'None');
  const tattooOff = await readPixelsHash();
  assert.equal(await tattooNone.getAttribute('aria-pressed'), 'true');
  assert.notEqual(
    tattooOn,
    tattooOff,
    'Slayer Tattoo 1 must change the rendered result',
  );

  await page
    .locator('#gear-career')
    .selectOption({ label: 'Knight of the Blazing Sun' });
  await page.waitForFunction(
    () => {
      const panel = document.querySelector('.gear-preview__looks-panel');
      return panel?.dataset.career === 'KNIGHT_OF_THE_BLAZING_SUN';
    },
    undefined,
    { timeout: 45_000 },
  );
  await waitForCareerCatalog();
  await waitForCareerDefaults();
  await clearAndWait();
  const previousKotbsHair = figureResponses.find((entry) =>
    entry.url.includes('/art/figures/base_hair_e_01/emm.glb'),
  );
  const kotbsHairResponse =
    previousKotbsHair == null
      ? page.waitForResponse(
          (response) =>
            response.url().includes('/art/figures/base_hair_e_01/emm.glb'),
          { timeout: 45_000 },
        )
      : null;
  const knightHair = await selectLook('Hair', 'Hair 1');
  const hairAssetResponse = previousKotbsHair ?? (await kotbsHairResponse);
  const armorSet = page.locator('#gear-armor-set-choice');
  await capture('knight-hair1-bare-front');
  const bareFrontHash = await readPixelsHash();
  const hairAsset = {
    url:
      typeof hairAssetResponse.url === 'function'
        ? hairAssetResponse.url()
        : hairAssetResponse.url,
    status:
      typeof hairAssetResponse.status === 'function'
        ? hairAssetResponse.status()
        : hairAssetResponse.status,
  };

  await armorSet.selectOption('3259');
  await page
    .getByText(/Loaded Protector.s Guardian.s Kit/i)
    .waitFor({ timeout: 45_000 });
  const equippedHelm = page.getByRole('button', {
    name: /^Helm: Protector.s Casque/,
  });
  const helmLabel = await equippedHelm.getAttribute('aria-label');
  assert.match(
    helmLabel ?? '',
    /Protector.s Casque/i,
    'must equip the reported Protector’s Casque item 182054 from set 3259',
  );
  await page.waitForTimeout(800);
  const helmetHairResolution = await resolveHairStateFromSource(true);
  assert.deepEqual(helmetHairResolution, {
    state: 'helm',
    geometryParts: [],
    suppressHair: true,
    sourceFigurePartId: 41,
  });
  await page.waitForFunction(
    () => {
      const all = window.__gearPreviewWartoolMaterials ?? {};
      return Object.values(all).some(
        (value) =>
          value &&
          typeof value === 'object' &&
          /base_body_01\/emm\.glb/i.test(value.modelUrl),
      );
    },
    undefined,
    { timeout: 15_000 },
  );
  const helmetRendererInspection = await readRendererInspection();
  assert.ok(
    !helmetRendererInspection?.figureUses?.includes(41),
    'missing helm-state geometry must remove the Hair 1 FigurePart decal use too',
  );
  assert.ok(
    !helmetRendererInspection?.traitParts?.some(
      (piece) => piece.part === 'base_hair_e_01',
    ),
  );
  assert.deepEqual(
    helmetRendererInspection?.attachedHairMeshes,
    [],
    'no Hair 1 mesh may remain mounted under Protector’s Casque',
  );
  assert.ok(
    helmetRendererInspection?.mountedMeshes?.some(
      (mesh) => mesh.name === 'emm_helm_hvy_01_19' && mesh.location === 19,
    ),
    'the helmet shell remains mounted at its API-owned region19',
  );
  await capture('knight-hair1-protectors-casque-front');
  const helmetFrontHash = await readPixelsHash();
  const onScreenshotRear = await rotateToRear();
  await capture('knight-hair1-protectors-casque-rear');
  const helmetRearHash = await readPixelsHash();
  const removeHelm = async () => {
    await page
      .getByRole('button', { name: /^Helm: Protector.s Casque/ })
      .click();
    await page.getByRole('button', { name: 'Remove', exact: true }).click();
    await page.waitForFunction(
      () => /item_HELM=0/.test(window.location.hash),
      undefined,
      { timeout: 15_000 },
    );
    await page.waitForTimeout(900);
  };
  await removeHelm();
  await page.waitForTimeout(650);
  const bareHairResolution = await resolveHairStateFromSource(false);
  assert.deepEqual(bareHairResolution, {
    state: 'full',
    geometryParts: ['base_hair_e_01'],
    suppressHair: false,
    sourceFigurePartId: 41,
  });
  const bareRendererInspection = await readRendererInspection();
  assert.ok(
    bareRendererInspection?.figureUses?.includes(41),
    'removing the helm must restore Hair 1 FigurePart texture use',
  );
  assert.ok(
    bareRendererInspection?.traitParts?.some(
      (piece) => piece.part === 'base_hair_e_01',
    ),
  );
  assert.equal(
    await knightHair.getAttribute('aria-pressed'),
    'true',
    'Hair 1 selection must persist on helmet removal',
  );
  await capture('knight-hair1-casque-removed-rear');
  const bareRearHash = await readPixelsHash();
  await page
    .getByRole('button', { name: 'Clear equipment', exact: true })
    .click();
  await page.waitForTimeout(450);
  await armorSet.selectOption('3259');
  await page
    .getByText(/Loaded Protector.s Guardian.s Kit/i)
    .waitFor({ timeout: 45_000 });
  await page.waitForTimeout(650);
  const repeatedHelmetImage = await capture(
    'knight-hair1-protectors-casque-repeated-rear',
  );
  const repeatedHelmetHash = await readPixelsHash();
  await removeHelm();
  await page.waitForTimeout(650);
  const repeatedBareHash = await readPixelsHash();
  await capture('knight-hair1-casque-removed-repeated-rear');
  await rotateToFront();
  await capture('knight-hair1-casque-removed-front');

  const assetStatuses = figureResponses.filter((entry) =>
    /base_hair_e_01\/emm\.glb|em_helm_kn_.*\.glb|Protector/i.test(entry.url),
  );
  const result = {
    worktree: root,
    head: execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: root,
      encoding: 'utf8',
    }).trim(),
    sourceModified:
      execFileSync('git', ['status', '--short'], {
        cwd: root,
        encoding: 'utf8',
      }).trim().length > 0,
    serverOrigin: origin,
    browser: {
      headless: true,
      cacheDisabled: true,
      viewport: '1440x900',
      webgl: 'ANGLE GPU requested',
    },
    runtime: { renderer, mountedModel },
    slayerHair1: hair1Outcome,
    slayerHair2to4: slayerHairAssets,
    slayerTattoo1ChangesRender: tattooOn !== tattooOff,
    knight: {
      selectedHair:
        (await knightHair.getAttribute('aria-pressed')) === 'true'
          ? 'Hair 1'
          : null,
      helmItem: '182054',
      helmLabel: helmLabel?.trim(),
      armorSetId: '3259',
      hairAsset: hairAsset ?? null,
      frontHairChangesWhenCasqueEquipped: bareFrontHash !== helmetFrontHash,
      rearHairChangesWhenCasqueEquipped: bareRearHash !== helmetRearHash,
      missingHelmVariantUsesSourceDeclaredRemoval:
        helmetHairResolution.suppressHair,
      helmetRemovalReconstructsFullHair:
        !bareHairResolution.suppressHair &&
        bareHairResolution.geometryParts.includes('base_hair_e_01'),
      helmetRendererInspection,
      bareRendererInspection,
      repeatedHelmetTransitionCompleted: repeatedHelmetHash !== 'no-webgl',
      repeatedBareTransitionCompleted: repeatedBareHash !== 'no-webgl',
      postRemovalHairRestored:
        (await knightHair.getAttribute('aria-pressed')) === 'true',
      rotatedToRear: onScreenshotRear,
      repeatedHelmetImage,
    },
    figureAssetStatuses: assetStatuses,
    pageErrors: errors,
    expectedMissingSlayerHair1Errors: errors.filter((message) =>
      /dw_base_hair_sl_c_01\/dwm\.glb.*404/i.test(message),
    ),
    unexpectedPageErrors: errors.filter(
      (message) => !/dw_base_hair_sl_c_01\/dwm\.glb.*404/i.test(message),
    ),
    failedRequests: failedRequests.filter(
      (entry) => !/dw_base_hair_sl_c_01\/dwm\.glb/i.test(entry.url),
    ),
    captures: fs.readdirSync(runDir).map((name) => path.join(runDir, name)),
  };
  fs.writeFileSync(
    path.join(runDir, 'manifest.json'),
    `${JSON.stringify(result, null, 2)}\n`,
  );
  console.log(JSON.stringify(result, null, 2));
  assert.equal(
    missingHair1.status,
    404,
    'Hair 1 availability is part of this exact report',
  );
  assert.equal(result.knight.selectedHair, 'Hair 1');
  assert.ok(hairAsset.status === 200, 'exact KotBS Hair 1 GLB must load');
  assert.equal(result.knight.postRemovalHairRestored, true);
  assert.equal(result.knight.missingHelmVariantUsesSourceDeclaredRemoval, true);
  assert.equal(result.knight.helmetRemovalReconstructsFullHair, true);
  assert.equal(result.knight.repeatedHelmetTransitionCompleted, true);
  assert.equal(result.knight.repeatedBareTransitionCompleted, true);

  // Separate source-verified region 23 ownership case: Magus Barbute of Ruin.
  await page.locator('#gear-career').selectOption('MAGUS');
  await page.waitForFunction(
    () =>
      document.querySelector('.gear-preview__looks-panel')?.dataset.career ===
      'MAGUS',
    undefined,
    { timeout: 45_000 },
  );
  await waitForCareerCatalog();
  await waitForCareerDefaults();
  await clearAndWait();
  const magusHair = await selectLook('Hair', 'Hair 1');
  await capture('magus-hair1-region23-bare-front');
  const emptyHelm = page.getByRole('button', { name: /^Helm: Empty/ });
  await emptyHelm.click();
  await page.locator('#gear-item-search').fill('Barbute of Ruin');
  const barbuteResult = page
    .locator('.gear-preview__result')
    .filter({ hasText: 'Barbute of Ruin' });
  await barbuteResult.waitFor({ state: 'visible', timeout: 30_000 });
  await barbuteResult.click();
  await page.waitForFunction(
    () => /item_HELM=434883/.test(window.location.hash),
    undefined,
    { timeout: 30_000 },
  );
  await page.waitForTimeout(800);
  await page.waitForFunction(
    () =>
      Object.values(window.__gearPreviewWartoolMaterials ?? {}).some(
        (entry) =>
          entry &&
          typeof entry === 'object' &&
          entry.wornParts?.includes('cm_helm_ma_03_b'),
      ),
    undefined,
    { timeout: 20_000 },
  );
  const barbuteInspection = await readRendererInspection('cm_helm_ma_03_b');
  assert.ok(
    barbuteInspection?.wornParts?.includes('cm_helm_ma_03_b'),
    'source-verified Barbute FigurePart must be mounted',
  );
  assert.ok(
    barbuteInspection?.mountedMeshes?.some(
      (mesh) => mesh.layer === 2 && mesh.location === 23,
    ),
    `Barbute must mount its own selected region 23 geometry; mounted=${JSON.stringify(barbuteInspection?.mountedMeshes)}`,
  );
  assert.ok(
    figureResponses.some(
      (entry) =>
        entry.status === 200 && /\/cm_helm_ma_03_b\/cmm\.glb/i.test(entry.url),
    ),
    `exact Magus Barbute FigurePart GLB must load; responses=${JSON.stringify(figureResponses.filter((entry) => /cm_helm_ma_03_b/i.test(entry.url)))}`,
  );
  await capture('magus-barbute-ruin-region23-equipped-front');
  await rotateToRear();
  await capture('magus-barbute-ruin-region23-equipped-rear');
  const removeBarbute = async () => {
    await page.getByRole('button', { name: /^Helm: Barbute of Ruin/ }).click();
    await page.getByRole('button', { name: 'Remove', exact: true }).click();
    await page.waitForFunction(
      () => /item_HELM=0/.test(window.location.hash),
      undefined,
      { timeout: 15_000 },
    );
    await page.waitForTimeout(750);
  };
  await removeBarbute();
  const barbuteRemovedInspection = await readRendererInspection();
  assert.ok(
    !barbuteRemovedInspection?.wornParts?.includes('cm_helm_ma_03_b'),
    'removal must unmount the region 23 owning FigurePart',
  );
  assert.equal(
    await magusHair.getAttribute('aria-pressed'),
    'true',
    'removing the Barbute must preserve the selected hairstyle',
  );
  await capture('magus-barbute-ruin-region23-removed-rear');
  await page.getByRole('button', { name: /^Helm: Empty/ }).click();
  await page.locator('#gear-item-search').fill('Barbute of Ruin');
  await page
    .locator('.gear-preview__result')
    .filter({ hasText: 'Barbute of Ruin' })
    .click();
  await page.waitForFunction(
    () => /item_HELM=434883/.test(window.location.hash),
    undefined,
    { timeout: 30_000 },
  );
  await page.waitForTimeout(650);
  assert.match(
    await page
      .getByRole('button', { name: /^Helm: Barbute of Ruin/ })
      .getAttribute('aria-label'),
    /Barbute of Ruin/,
    'repeated selector transition must equip the source-verified helmet',
  );
  await removeBarbute();
  assert.equal(
    await magusHair.getAttribute('aria-pressed'),
    'true',
    'repeated removal must keep the selected hairstyle',
  );
  await capture('magus-barbute-ruin-region23-repeated-removed-front');
  result.magusRegion23Helmet = {
    itemId: '434883',
    figurePartId: '89',
    part: 'cm_helm_ma_03_b',
    sourceRequestedVariants: 0,
    equippedOwnsRegion23: true,
    removalUnmountsHelmet: true,
    repeatedEquipRemovePassed: true,
  };
  fs.writeFileSync(
    path.join(runDir, 'manifest.json'),
    `${JSON.stringify(result, null, 2)}\n`,
  );
  assert.deepEqual(result.unexpectedPageErrors, []);
  assert.deepEqual(result.failedRequests, []);
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
