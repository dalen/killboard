const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.join(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const catalogue = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/catalogues/v1/SHAMAN.json'),
    'utf8',
  ),
);
const heldMetadata = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/held-item-metadata.v1.json'),
    'utf8',
  ),
).items;
const heldModels = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/held-models.json'),
    'utf8',
  ),
).models;
const weaponScales = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/weapon-scales.v1.json'),
    'utf8',
  ),
);

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const graphQLErrors = [];
  const apiItems = [];
  const glbResponses = [];
  const npcResponses = [];
  let staffGlbRoot;
  const failedRequests = [];
  const badResponses = [];
  const consoleErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('requestfailed', (request) =>
    failedRequests.push({
      url: request.url(),
      error: request.failure()?.errorText,
    }),
  );
  page.on('response', async (response) => {
    if (response.status() >= 400)
      badResponses.push({ url: response.url(), status: response.status() });
    if (/\/art\/equipment\/.*\.glb$/i.test(response.url())) {
      glbResponses.push({ url: response.url(), status: response.status() });
      if (
        /\/gs_staff_2h_t1_01\.glb(?:\?|$)/i.test(response.url()) &&
        response.status() === 200
      ) {
        const bytes = await response.body();
        if (bytes.toString('ascii', 0, 4) === 'glTF') {
          const jsonLength = bytes.readUInt32LE(12);
          const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
          staffGlbRoot = gltf.nodes.find((node) => node.name === 'Root');
        }
      }
    }
    if (/\/npcs\/\d+\.glb(?:\?|$)/i.test(response.url()))
      npcResponses.push({ url: response.url(), status: response.status() });
    if (!response.url().includes('/graphql')) return;
    try {
      const payload = await response.json();
      for (const result of Array.isArray(payload) ? payload : [payload]) {
        graphQLErrors.push(
          ...(result.errors ?? []).map((error) => error.message),
        );
        apiItems.push(...(result.data?.items?.nodes ?? []));
      }
    } catch {
      /* Ignore non-JSON GraphQL traffic. */
    }
  });
  await page.goto(
    `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`,
    { waitUntil: 'domcontentloaded', timeout: 45000 },
  );
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  await canvas.waitFor({ state: 'visible', timeout: 60000 });
  await page.locator('#gear-career').selectOption('SHAMAN');
  const select = page.locator('#gear-weapon-set-choice');
  await page.waitForFunction(
    () => {
      const weapons = document.querySelector('#gear-weapon-set-choice');
      return (
        document.querySelector('#gear-career')?.value === 'SHAMAN' &&
        weapons instanceof HTMLSelectElement &&
        !weapons.disabled &&
        weapons.options.length > 2
      );
    },
    undefined,
    { timeout: 90000 },
  );
  await page.waitForFunction(
    () => {
      const armour = document.querySelector('#gear-armor-set-choice');
      const body =
        [...document.querySelectorAll('.gear-preview__slot-select')]
          .find((button) =>
            button.getAttribute('aria-label')?.startsWith('Body:'),
          )
          ?.getAttribute('aria-label') ?? '';
      return (
        armour instanceof HTMLSelectElement &&
        !!armour.value &&
        body.startsWith('Body:') &&
        !body.includes('Empty')
      );
    },
    undefined,
    { timeout: 45000 },
  );
  await page.waitForTimeout(900);

  const options = await select.locator('option').evaluateAll((entries) =>
    entries
      .map((option) => ({
        value: option.value,
        label: option.textContent?.trim() ?? '',
      }))
      .filter((option) => option.value),
  );
  const item = catalogue.weapons.find((entry) => entry.id === '307');
  const metadata = heldMetadata[item?.id];
  const held = heldModels[item?.modelId];
  const candidate = options.find(
    (option) =>
      option.value.startsWith('weapon-config:') &&
      option.value.split(':')[2] === '307',
  );
  const invalidTwoHandPairs = options.filter(
    (option) =>
      heldMetadata[option.value.split(':')[2]]?.[4] === true &&
      !option.value.endsWith(':none'),
  );
  if (
    !item ||
    item.type !== 'STAFF' ||
    !item.careerRestriction.includes('SHAMAN') ||
    !candidate ||
    metadata?.[0] !== 64 ||
    metadata?.[1] !== 1024 ||
    metadata?.[2] !== 11 ||
    metadata?.[3] !== 10 ||
    metadata?.[4] !== true ||
    !held?.nifName ||
    invalidTwoHandPairs.length
  ) {
    throw new Error(
      `Shaman source-compatible staff configuration missing/invalid: ${JSON.stringify({ options: options.length, item, metadata, candidate, invalidTwoHandPairs: invalidTwoHandPairs.length })}`,
    );
  }
  await select.selectOption(candidate.value);
  await page.waitForFunction(
    (name) => {
      const labels = [
        ...document.querySelectorAll('.gear-preview__slot-select'),
      ].map((button) => button.getAttribute('aria-label') ?? '');
      return (
        labels.some((label) => label.startsWith(`Main Hand: ${name}.`)) &&
        labels.some(
          (label) => label.startsWith('Off Hand:') && label.includes('Empty'),
        )
      );
    },
    item.name,
    { timeout: 45000 },
  );
  await page.waitForTimeout(1400);
  const labels = await page
    .locator('.gear-preview__slot-select')
    .evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute('aria-label') ?? ''),
    );
  const apiItem = apiItems.find((row) => String(row.id) === item.id);
  const frontScreenshot = path.join(
    os.tmpdir(),
    'gear-preview-shaman-staff-root-front.png',
  );
  await canvas.screenshot({ path: frontScreenshot });
  const runtimeTransform = await page.evaluate(() => {
    const canvas = document.querySelector(
      '.gear-preview__scene-viewport canvas',
    );
    const fiberKey =
      canvas &&
      Object.keys(canvas).find((key) => key.startsWith('__reactFiber$'));
    let fiber = fiberKey ? canvas[fiberKey] : null;
    const rendererStates = [];
    while (fiber) {
      let hook = fiber.memoizedState;
      while (hook) {
        const candidate = hook.memoizedState?.current;
        if (candidate?.scene?.isScene && candidate.gl?.isWebGLRenderer)
          rendererStates.push(candidate);
        hook = hook.next;
      }
      fiber = fiber.return;
    }
    const state = rendererStates[0];
    if (!state)
      return {
        error: 'R3F onCreated state not found in Canvas React hooks',
        fiberFound: Boolean(fiberKey),
        rendererStateCount: rendererStates.length,
      };
    state.scene.updateMatrixWorld(true);
    const heldRoots = [];
    state.scene.traverse((object) => {
      if (object.userData?.heldSlot === 0 && object.userData?.heldBone)
        heldRoots.push(object);
    });
    const root =
      heldRoots.find((object) => object.name === 'Root') ?? heldRoots[0];
    if (!root)
      return {
        error: 'Main-hand held Root not found in live scene',
        rendererStateCount: rendererStates.length,
        sceneChildren: state.scene.children.length,
      };
    const parent = root.parent;
    const expectedWorld = parent.matrixWorld.clone().multiply(root.matrix);
    const maxWorldMatrixError = Math.max(
      ...root.matrixWorld.elements.map((value, index) =>
        Math.abs(value - expectedWorld.elements[index]),
      ),
    );
    return {
      renderer: state.gl
        .getContext()
        .getParameter(
          state.gl.getContext().getExtension('WEBGL_debug_renderer_info')
            ?.UNMASKED_RENDERER_WEBGL ?? state.gl.getContext().RENDERER,
        ),
      rootName: root.name,
      rootParentName: parent?.name,
      heldBone: root.userData.heldBone,
      stowBone: root.userData.stowBone,
      localPosition: root.position.toArray(),
      localQuaternion: root.quaternion.toArray(),
      localScale: root.scale.toArray(),
      worldPosition: root.getWorldPosition(root.position.clone()).toArray(),
      worldQuaternion: root
        .getWorldQuaternion(root.quaternion.clone())
        .toArray(),
      worldScale: root.getWorldScale(root.scale.clone()).toArray(),
      worldMatrix: root.matrixWorld.elements,
      parentWorldMatrix: parent?.matrixWorld.elements,
      worldMatrixConsistentWithParentTimesLocal: maxWorldMatrixError <= 1e-5,
      maxWorldMatrixError,
    };
  });
  const rearBox = await canvas.boundingBox();
  await page.mouse.move(
    rearBox.x + rearBox.width * 0.52,
    rearBox.y + rearBox.height * 0.5,
  );
  await page.mouse.down();
  await page.mouse.move(
    rearBox.x + rearBox.width * 0.02,
    rearBox.y + rearBox.height * 0.5,
    { steps: 16 },
  );
  await page.mouse.up();
  await page.waitForTimeout(1000);
  const rearScreenshot = path.join(
    os.tmpdir(),
    'gear-preview-shaman-staff-root-rear.png',
  );
  await canvas.screenshot({ path: rearScreenshot });
  const asset = glbResponses.find(
    (response) =>
      response.status === 200 &&
      response.url.toLowerCase().includes('gs_staff_2h_t1_01.glb'),
  );
  const baseModel = npcResponses.find(
    (response) =>
      response.status === 200 && response.url.includes('/npcs/1004.glb'),
  );
  const expectedMissingAppearanceAssets = [
    'gom_base_hacc_06_tint_01.png',
    'gom_base_ears_07_spec_01.png',
    'gom_base_teef_c_spec_01.png',
  ];
  const knownUnavailableResponses = badResponses.filter((response) =>
    expectedMissingAppearanceAssets.some((assetName) =>
      response.url.endsWith(assetName),
    ),
  );
  const unexpectedBadResponses = badResponses.filter(
    (response) =>
      !expectedMissingAppearanceAssets.some((assetName) =>
        response.url.endsWith(assetName),
      ),
  );
  const sourceQuaternion = staffGlbRoot?.rotation;
  const sourceRotationMatchesWarZUp =
    sourceQuaternion?.length === 4 &&
    Math.abs(sourceQuaternion[0] + Math.SQRT1_2) < 1e-5 &&
    Math.abs(sourceQuaternion[1]) < 1e-5 &&
    Math.abs(sourceQuaternion[2]) < 1e-5 &&
    Math.abs(sourceQuaternion[3] - Math.SQRT1_2) < 1e-5;
  const result = {
    career: await page.locator('#gear-career').inputValue(),
    options: options.length,
    item: {
      id: item.id,
      name: item.name,
      modelId: item.modelId,
      nifName: held.nifName,
      metadata,
      mainHand: labels.find((label) => label.startsWith('Main Hand:')),
      offHand: labels.find((label) => label.startsWith('Off Hand:')),
      apiItemId: apiItem?.id,
    },
    playerBaseModelId: 1004,
    weaponScale:
      weaponScales.weaponScaleByCreatureModel['1004'] ?? weaponScales.default,
    expectedHeldNode: 'Attach_Offhand',
    expectedStowNode: 'Stow_BackL',
    sourceGlbRoot: staffGlbRoot,
    sourceRotationMatchesWarZUp,
    runtimeTransform,
    invalidTwoHandPairs: invalidTwoHandPairs.length,
    successfulBaseModelAsset: baseModel,
    successfulHeldAsset: asset,
    screenshots: { front: frontScreenshot, rear: rearScreenshot },
    pageErrors,
    consoleErrors,
    graphQLErrors,
    failedRequests,
    expectedMissingAppearanceAssets: knownUnavailableResponses,
    unexpectedBadResponses,
  };
  console.log(JSON.stringify(result, null, 2));
  const transformValid =
    runtimeTransform.rootParentName === 'Attach_Offhand' &&
    runtimeTransform.heldBone === 'Attach_Offhand' &&
    runtimeTransform.stowBone === 'Stow_BackL' &&
    runtimeTransform.localQuaternion?.every(
      (value, index) => Math.abs(value - [0, 0, 0, 1][index]) < 1e-6,
    ) &&
    runtimeTransform.localScale?.every(
      (value) => Math.abs(value - 0.9) < 1e-6,
    ) &&
    runtimeTransform.worldMatrixConsistentWithParentTimesLocal;
  if (
    result.career !== 'SHAMAN' ||
    String(apiItem?.id) !== item.id ||
    !result.item.offHand.includes('Empty') ||
    !baseModel ||
    !asset ||
    !sourceRotationMatchesWarZUp ||
    !transformValid ||
    pageErrors.length ||
    graphQLErrors.length ||
    failedRequests.length ||
    unexpectedBadResponses.length ||
    knownUnavailableResponses.length !==
      expectedMissingAppearanceAssets.length ||
    consoleErrors.length !== knownUnavailableResponses.length
  ) {
    throw new Error(
      'Shaman staff career, held-item, slot, asset, or browser/API verification failed',
    );
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
