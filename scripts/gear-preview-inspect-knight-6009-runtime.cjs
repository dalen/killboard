const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4192';
const output =
  process.env.GEAR_PREVIEW_CAPTURE_DIR ??
  path.join(os.tmpdir(), 'gear-preview-wartool-6009-regression');
const wait = (milliseconds) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));
fs.mkdirSync(output, { recursive: true });

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  const pageErrors = [];
  const failedRequests = [];
  const equipmentModels = [];
  const localSourceResponses = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('requestfailed', (request) =>
    failedRequests.push(`${request.url()} ${request.failure()?.errorText}`),
  );
  page.on('response', (response) => {
    if (response.url().startsWith(`${baseUrl}/src/`)) {
      localSourceResponses.push({
        status: response.status(),
        url: response.url(),
      });
    }
    if (
      /\/art\/equipment\/em_armor_kn_01_(?:body|boots)\/emm\.glb/i.test(
        response.url(),
      )
    ) {
      equipmentModels.push({ status: response.status(), url: response.url() });
    }
  });

  await page.goto(
    `${baseUrl}/character/645193/gear-preview?gpInspectWartoolMaterials=1#gearpreview=animate=0`,
    {
      waitUntil: 'domcontentloaded',
      timeout: 45_000,
    },
  );
  await page
    .locator(
      '.gear-preview__scene-viewport [data-renderer="wartool"][data-renderer-model]',
    )
    .waitFor({ state: 'visible', timeout: 60000 });
  const canvas = page.locator('.gear-preview__scene-viewport canvas').last();
  await canvas.waitFor({ state: 'visible', timeout: 60_000 });

  const activeRenderer = await page.evaluate(() => {
    const canvas = document.querySelector(
      '.gear-preview__scene-viewport canvas',
    );
    const key =
      canvas &&
      Object.keys(canvas).find((name) => name.startsWith('__reactFiber$'));
    let fiber = key ? canvas[key] : null;
    const names = [];
    for (let step = 0; fiber && step < 100; step++, fiber = fiber.return) {
      const type = fiber.elementType || fiber.type;
      const name =
        typeof type === 'function'
          ? type.displayName || type.name
          : typeof type === 'string'
            ? type
            : '';
      if (name) names.push(name);
    }
    const models = Object.values(window.__gearPreviewWartoolMaterials ?? {});
    return {
      renderer: document
        .querySelector('.gear-preview__scene-viewport [data-renderer-model]')
        ?.getAttribute('data-renderer'),
      rendererModel: document
        .querySelector('.gear-preview__scene-viewport [data-renderer-model]')
        ?.getAttribute('data-renderer-model'),
      components: names,
      baseModel:
        models.find((model) =>
          model.modelUrl?.includes('/base_body_01/emm.glb'),
        )?.modelUrl ?? null,
    };
  });
  assert.equal(activeRenderer.renderer, 'wartool');
  assert(
    activeRenderer.rendererModel,
    'The active renderer model marker is missing',
  );
  assert(
    activeRenderer.components.includes('NpcModelView'),
    `Extracted Wartool is not mounted: ${JSON.stringify(activeRenderer)}`,
  );
  assert.match(activeRenderer.baseModel ?? '', /base_body_01\/emm\.glb$/);
  assert(
    localSourceResponses.some((response) => response.status === 200),
    `The current local Vite source was not served: ${JSON.stringify(localSourceResponses)}`,
  );

  if (
    (await page.locator('#gear-career').inputValue()) !==
    'KNIGHT_OF_THE_BLAZING_SUN'
  ) {
    await page
      .locator('#gear-career')
      .selectOption('KNIGHT_OF_THE_BLAZING_SUN');
  }
  await page.waitForFunction(
    () =>
      document.querySelector('#gear-career')?.value ===
        'KNIGHT_OF_THE_BLAZING_SUN' &&
      document.querySelector('.gear-preview__looks-panel')?.dataset.artId ===
        '174' &&
      document.querySelector('.gear-preview__looks-panel')?.dataset.gender ===
        '1',
    undefined,
    { timeout: 45_000 },
  );

  const slots = page.locator('.gear-preview__slot-select');
  const clearEquipment = async () => {
    await page
      .getByRole('button', { name: 'Clear equipment', exact: true })
      .click();
    await page
      .getByRole('status')
      .filter({ hasText: 'Cleared all equipment slots.' })
      .waitFor({ timeout: 20_000 });
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll('.gear-preview__slot-select')].every(
          (button) => button.getAttribute('aria-label')?.includes(': Empty.'),
        ),
      { timeout: 20_000 },
    );
    await wait(900);
  };
  const capturePair = async (label) => {
    const front = path.join(output, `${label}-front.png`);
    const rear = path.join(output, `${label}-rear.png`);
    await wait(500);
    await page.locator('.gear-preview__stage').screenshot({ path: front });
    const bounds = await canvas.boundingBox();
    assert(bounds, 'Canvas bounds unavailable');
    const x = bounds.x + bounds.width / 2,
      y = bounds.y + bounds.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + bounds.height * 0.45, y, { steps: 14 });
    await page.mouse.up();
    await wait(500);
    await page.locator('.gear-preview__stage').screenshot({ path: rear });
    await page.mouse.move(x + bounds.height * 0.45, y);
    await page.mouse.down();
    await page.mouse.move(x, y, { steps: 14 });
    await page.mouse.up();
    await wait(400);
    return { front, rear };
  };
  const runtime = async () =>
    page.evaluate(() => {
      const models = Object.values(window.__gearPreviewWartoolMaterials ?? {});
      return (
        models.find((model) =>
          model.modelUrl?.includes('/base_body_01/emm.glb'),
        ) ?? null
      );
    });
  const verifyEmptyMapGuard = async () => {
    await page.waitForFunction(
      () => {
        const model = Object.values(
          window.__gearPreviewWartoolMaterials ?? {},
        ).find((entry) => entry.modelUrl?.includes('/base_body_01/emm.glb'));
        return (
          model?.wornFigureUses?.includes('em_armor_kn_01_belt') === true &&
          model?.wornTextureMap?.size === 0
        );
      },
      undefined,
      { timeout: 30_000 },
    );
    const model = await runtime();
    assert.equal(
      model.painted,
      false,
      'An empty worn FigurePart map must not paint over armor maps',
    );
    const armorMaps = model.meshes.filter(
      (mesh) => mesh.layer === 2 && mesh.name.includes('emm_armor_kn_01'),
    );
    assert(
      armorMaps.length > 0,
      'Expected Braggart armor meshes were not mounted',
    );
    assert(
      armorMaps.every((mesh) =>
        mesh.materials.every(
          (material) => material.sharesComposedSkinSource === false,
        ),
      ),
      'Braggart armor meshes inherited the composed player-skin map',
    );
    return {
      painted: model.painted,
      wornTextureMap: model.wornTextureMap,
      armorMapCount: armorMaps.length,
    };
  };
  const verifyBareState = async () => {
    await page.waitForFunction(
      () => {
        const model = Object.values(
          window.__gearPreviewWartoolMaterials ?? {},
        ).find((entry) => entry.modelUrl?.includes('/base_body_01/emm.glb'));
        return (
          model?.wornFigureUses?.length === 0 && model?.wornParts?.length === 0
        );
      },
      undefined,
      { timeout: 20_000 },
    );
    const model = await runtime();
    assert.equal(model.painted, false);
    assert.equal(model.wornFigureUses.length, 0);
    assert.equal(model.wornParts.length, 0);
    assert(
      model.baseSkinMaterials.length > 0,
      'The clean base-body skin meshes should remain mounted',
    );
    return {
      painted: model.painted,
      wornParts: model.wornParts,
      wornFigureUses: model.wornFigureUses,
      baseSkinMeshCount: model.baseSkinMaterials.length,
    };
  };

  await clearEquipment();
  const bareBefore = await verifyBareState();
  const bareBeforeCaptures = await capturePair('knight-6009-bare-before');

  const armorSet = page.locator('#gear-armor-set-choice');
  await page.waitForFunction(
    () => {
      const select = document.querySelector('#gear-armor-set-choice');
      return (
        select instanceof HTMLSelectElement &&
        !select.disabled &&
        [...select.options].some((option) => option.value === '6009')
      );
    },
    undefined,
    { timeout: 60_000 },
  );
  await armorSet.selectOption('6009');
  await page.waitForFunction(
    () =>
      document.querySelector('#gear-armor-set-choice')?.value === '6009' &&
      [...document.querySelectorAll('.gear-preview__slot-select')].some(
        (button) =>
          button
            .getAttribute('aria-label')
            ?.startsWith('Body: Corslet of the Braggart.'),
      ) &&
      [...document.querySelectorAll('.gear-preview__slot-select')].some(
        (button) =>
          button
            .getAttribute('aria-label')
            ?.startsWith('Belt: Faulds of the Braggart.'),
      ) &&
      [...document.querySelectorAll('.gear-preview__slot-select')].some(
        (button) =>
          button
            .getAttribute('aria-label')
            ?.startsWith('Boots: Sabatons of the Braggart.'),
      ),
    undefined,
    { timeout: 60_000 },
  );
  await wait(1_200);
  const directRuntime = await verifyEmptyMapGuard();
  const directCaptures = await capturePair('knight-6009-direct-equipped');
  await clearEquipment();
  const bareAfterDirect = await verifyBareState();
  const bareAfterDirectCaptures = await capturePair(
    'knight-6009-after-direct-clear',
  );

  await armorSet.selectOption('4104');
  await page.waitForFunction(
    () => document.querySelector('#gear-armor-set-choice')?.value === '4104',
    undefined,
    { timeout: 60_000 },
  );
  await wait(1_000);
  await page.locator('#gear-armor-set-next').click();
  await page.waitForFunction(
    () => document.querySelector('#gear-armor-set-choice')?.value === '6009',
    undefined,
    { timeout: 60_000 },
  );
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('.gear-preview__slot-select')].some(
        (button) =>
          button
            .getAttribute('aria-label')
            ?.startsWith('Belt: Faulds of the Braggart.'),
      ),
    undefined,
    { timeout: 60_000 },
  );
  await wait(1_200);
  const cycledRuntime = await verifyEmptyMapGuard();
  const cycledCaptures = await capturePair('knight-6009-after-cycle-equipped');
  await clearEquipment();
  const bareAfterCycle = await verifyBareState();
  const bareAfterCycleCaptures = await capturePair(
    'knight-6009-after-cycle-clear',
  );

  assert.equal(
    pageErrors.length,
    0,
    `Page errors: ${JSON.stringify(pageErrors)}`,
  );
  assert.equal(
    failedRequests.length,
    0,
    `Failed requests: ${JSON.stringify(failedRequests)}`,
  );
  assert(
    equipmentModels.some(
      (entry) => entry.status === 200 && entry.url.includes('/body/emm.glb'),
    ),
    `Braggart Corslet GLB did not load: ${JSON.stringify(equipmentModels)}`,
  );
  assert(
    equipmentModels.some(
      (entry) => entry.status === 200 && entry.url.includes('/boots/emm.glb'),
    ),
    `Braggart Sabatons GLB did not load: ${JSON.stringify(equipmentModels)}`,
  );
  console.log(
    JSON.stringify(
      {
        renderer:
          'extracted Wartool; runtime React tree includes NpcModelView; no legacy fallback',
        worktree: process.cwd(),
        sourceHead: require('node:child_process')
          .execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' })
          .trim(),
        cacheDisabled: true,
        localSourceResponses,
        character: {
          id: 645193,
          career: 'KNIGHT_OF_THE_BLAZING_SUN',
          gender: 'male',
          artId: 174,
          appearance: [
            'Face 1',
            'Hair 1',
            'Beard 1',
            'Eye Patch 1',
            'Graveyard Earth',
            'Dark Pale',
            'Walnut',
          ],
        },
        activeRendererEvidence: activeRenderer,
        bareBefore,
        bareBeforeCaptures,
        directSet6009: { ...directRuntime, ...directCaptures },
        bareAfterDirect,
        bareAfterDirectCaptures,
        cycled4104To6009: { ...cycledRuntime, ...cycledCaptures },
        bareAfterCycle,
        bareAfterCycleCaptures,
        equipmentModels,
        pageErrors,
        failedRequests,
      },
      null,
      2,
    ),
  );
}).catch((error) => {
  console.error(error.stack ?? error);
  process.exitCode = 1;
});
