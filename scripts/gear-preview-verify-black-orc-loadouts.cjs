const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.join(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const heldMetadata = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/held-item-metadata.v1.json'),
    'utf8',
  ),
).items;
const catalogue = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/catalogues/v1/BLACK_ORC.json'),
    'utf8',
  ),
);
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
  const assetResponses = [];
  const playerModelResponses = [];
  const heldGlbRoots = {};
  const badResponses = [];
  const failedRequests = [];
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
    const url = response.url();
    if (response.status() >= 400)
      badResponses.push({ url, status: response.status() });
    if (url.includes('/art/equipment/') && url.toLowerCase().endsWith('.glb')) {
      assetResponses.push({ url, status: response.status() });
      if (response.status() === 200) {
        const bytes = await response.body();
        if (bytes.toString('ascii', 0, 4) === 'glTF') {
          const jsonLength = bytes.readUInt32LE(12);
          const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
          const rootNode = gltf.nodes.find((node) => node.name === 'Root');
          heldGlbRoots[
            path
              .basename(url)
              .replace(/\.glb$/i, '')
              .toLowerCase()
          ] = rootNode;
        }
      }
    }
    const modelMatch = url.match(/\/npcs\/(\d+)\.glb(?:\?|$)/i);
    if (modelMatch)
      playerModelResponses.push({
        id: modelMatch[1],
        status: response.status(),
      });
    if (!url.includes('/graphql')) return;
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
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 60_000 });
  await page.locator('#gear-career').selectOption('BLACK_ORC');
  const weaponSelect = page.locator('#gear-weapon-set-choice');
  await page.waitForFunction(
    () => {
      const weapons = document.querySelector('#gear-weapon-set-choice');
      return (
        document.querySelector('#gear-career')?.value === 'BLACK_ORC' &&
        weapons instanceof HTMLSelectElement &&
        !weapons.disabled &&
        weapons.options.length > 2
      );
    },
    undefined,
    { timeout: 90_000 },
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
    { timeout: 45_000 },
  );
  await page.waitForTimeout(1_000);

  const options = await weaponSelect.locator('option').evaluateAll((entries) =>
    entries
      .map((option) => ({
        value: option.value,
        label: option.textContent?.trim() ?? '',
      }))
      .filter((option) => option.value),
  );
  const mainId = (option) => option.value.split(':')[2];
  const offId = (option) => option.value.split(':')[3];
  const shieldPair = options.find(
    (option) =>
      option.value.startsWith('weapon-config:') &&
      mainId(option) === '2000106' &&
      offId(option) === '129838764',
  );
  const twoHand = options.find(
    (option) =>
      option.value.startsWith('weapon-config:') &&
      mainId(option) === '129838911' &&
      option.value.endsWith(':none'),
  );
  const invalidTwoHandPairs = options.filter(
    (option) =>
      /^Two-handed ·/.test(option.label) && !option.value.endsWith(':none'),
  );
  const pairItemRows = shieldPair
    ? [
        catalogue.weapons.find((item) => item.id === mainId(shieldPair)),
        catalogue.weapons.find((item) => item.id === offId(shieldPair)),
      ]
    : [];
  const snapshotTwoHanded = catalogue.weapons.filter(
    (item) => heldMetadata[item.id]?.[4] === true,
  ).length;
  if (
    !shieldPair ||
    !twoHand ||
    invalidTwoHandPairs.length ||
    pairItemRows.some((item) => !item)
  ) {
    throw new Error(
      `Black Orc lacks source-compatible shield and 2H options (options=${options.length}, shield=${Boolean(shieldPair)}, 2H=${Boolean(twoHand)}, invalidPairs=${invalidTwoHandPairs.length})`,
    );
  }

  const inspectSlots = async () => {
    const labels = await page
      .locator('.gear-preview__slot-select')
      .evaluateAll((buttons) =>
        buttons.map((button) => button.getAttribute('aria-label')),
      );
    return Object.fromEntries(
      ['Main Hand', 'Off Hand'].map((slot) => {
        const label =
          labels.find((value) => value?.startsWith(`${slot}:`)) ?? '';
        const name = label.match(new RegExp(`^${slot}: (.*?)\\.`))?.[1];
        const item = apiItems.find((entry) => entry.name === name);
        return [
          slot,
          {
            label,
            itemId: item?.id,
            modelId: item?.modelId,
            metadata: item ? heldMetadata[item.id] : undefined,
          },
        ];
      }),
    );
  };
  const waitForHands = (offEmpty) =>
    page.waitForFunction(
      (shouldBeEmpty) => {
        const labels = [
          ...document.querySelectorAll('.gear-preview__slot-select'),
        ].map((button) => button.getAttribute('aria-label') ?? '');
        const main =
          labels.find((label) => label.startsWith('Main Hand:')) ?? '';
        const off = labels.find((label) => label.startsWith('Off Hand:')) ?? '';
        return (
          main &&
          !main.includes('Empty') &&
          (shouldBeEmpty
            ? off.includes('Empty')
            : off && !off.includes('Empty'))
        );
      },
      offEmpty,
      { timeout: 30_000 },
    );

  const inspectHeldRoots = async () =>
    page.evaluate(() => {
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
          error: 'R3F onCreated state not found',
          fiberFound: Boolean(fiberKey),
        };
      state.scene.updateMatrixWorld(true);
      const roots = [];
      state.scene.traverse((object) => {
        if (object.userData?.heldSlot !== 0 && object.userData?.heldSlot !== 1)
          return;
        if (!object.userData?.heldBone) return;
        const parent = object.parent;
        const expectedWorld = parent.matrixWorld
          .clone()
          .multiply(object.matrix);
        const maxWorldMatrixError = Math.max(
          ...object.matrixWorld.elements.map((value, index) =>
            Math.abs(value - expectedWorld.elements[index]),
          ),
        );
        roots.push({
          name: object.name,
          slot: object.userData.heldSlot,
          parentName: parent?.name,
          heldBone: object.userData.heldBone,
          stowBone: object.userData.stowBone,
          localPosition: object.position.toArray(),
          localQuaternion: object.quaternion.toArray(),
          localScale: object.scale.toArray(),
          worldPosition: object
            .getWorldPosition(object.position.clone())
            .toArray(),
          worldQuaternion: object
            .getWorldQuaternion(object.quaternion.clone())
            .toArray(),
          worldScale: object.getWorldScale(object.scale.clone()).toArray(),
          worldMatrix: object.matrixWorld.elements,
          parentWorldMatrix: parent?.matrixWorld.elements,
          worldMatrixConsistentWithParentTimesLocal:
            maxWorldMatrixError <= 1e-5,
          maxWorldMatrixError,
        });
      });
      const context = state.gl.getContext();
      const rendererInfo = context.getExtension('WEBGL_debug_renderer_info');
      return {
        renderer: rendererInfo
          ? context.getParameter(rendererInfo.UNMASKED_RENDERER_WEBGL)
          : context.getParameter(context.RENDERER),
        roots,
      };
    });

  await weaponSelect.selectOption(shieldPair.value);
  await waitForHands(false);
  await page.waitForTimeout(1_200);
  const pairResult = await inspectSlots();
  await page.locator('.gear-preview__scene-viewport canvas').screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-black-orc-axe-shield.png'),
  });
  const pairRoots = await inspectHeldRoots();
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  const canvasBounds = await canvas.boundingBox();
  if (!canvasBounds)
    throw new Error('Black Orc canvas has no measurable viewport');
  const dragX = canvasBounds.height * 0.45;
  const dragY = canvasBounds.y + canvasBounds.height * 0.5;
  await page.mouse.move(canvasBounds.x + canvasBounds.width * 0.5, dragY);
  await page.mouse.down();
  await page.mouse.move(
    canvasBounds.x + canvasBounds.width * 0.5 + dragX,
    dragY,
    { steps: 8 },
  );
  await page.mouse.up();
  await page.waitForTimeout(500);
  await canvas.screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-black-orc-axe-shield-rear.png'),
  });
  await page.mouse.move(
    canvasBounds.x + canvasBounds.width * 0.5 + dragX,
    dragY,
  );
  await page.mouse.down();
  await page.mouse.move(canvasBounds.x + canvasBounds.width * 0.5, dragY, {
    steps: 8,
  });
  await page.mouse.up();
  await page.waitForTimeout(500);

  await weaponSelect.selectOption(twoHand.value);
  await waitForHands(true);
  await page.waitForTimeout(1_200);
  const twoHandResult = await inspectSlots();
  await page.locator('.gear-preview__scene-viewport canvas').screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-black-orc-twohand.png'),
  });
  const twoHandRoots = await inspectHeldRoots();
  await page.mouse.move(canvasBounds.x + canvasBounds.width * 0.5, dragY);
  await page.mouse.down();
  await page.mouse.move(
    canvasBounds.x + canvasBounds.width * 0.5 + dragX,
    dragY,
    { steps: 8 },
  );
  await page.mouse.up();
  await page.waitForTimeout(500);
  await canvas.screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-black-orc-twohand-rear.png'),
  });

  const selectedModelIds = [
    ...new Set(
      [
        pairResult['Main Hand'],
        pairResult['Off Hand'],
        twoHandResult['Main Hand'],
      ]
        .map((slot) => slot.modelId)
        .filter(Boolean)
        .map(String),
    ),
  ];
  const expectedAssetNames = selectedModelIds
    .map((id) => heldModels[id]?.nifName?.toLowerCase())
    .filter(Boolean);
  const selectedAssets = assetResponses.filter((asset) =>
    expectedAssetNames.some((name) =>
      asset.url.toLowerCase().endsWith(`/${name}.glb`),
    ),
  );
  const baseModelIds = [
    ...new Set(
      playerModelResponses
        .filter((model) => model.status === 200)
        .map((model) => model.id),
    ),
  ];
  const selectedBaseModelId = baseModelIds.includes('1003')
    ? '1003'
    : undefined;
  const blackOrcWeaponScale = selectedBaseModelId
    ? (weaponScales.weaponScaleByCreatureModel[selectedBaseModelId] ??
      weaponScales.default)
    : undefined;
  const rootsValid = (roots, expected) =>
    expected.every(({ slot, parentName, stowBone, modelId }) => {
      const root = roots.roots?.find((entry) => entry.slot === slot);
      const sourceName = heldModels[modelId]?.nifName?.toLowerCase();
      const source = sourceName ? heldGlbRoots[sourceName] : undefined;
      return (
        root?.name === 'Root' &&
        root.parentName === parentName &&
        root.heldBone === parentName &&
        root.stowBone === stowBone &&
        root.localPosition?.every((value) => Math.abs(value) < 1e-6) &&
        root.localQuaternion?.every(
          (value, index) => Math.abs(value - [0, 0, 0, 1][index]) < 1e-6,
        ) &&
        root.localScale?.every(
          (value) => Math.abs(value - blackOrcWeaponScale) < 1e-6,
        ) &&
        root.worldMatrixConsistentWithParentTimesLocal &&
        source?.rotation?.some(
          (value, index) => Math.abs(value - [0, 0, 0, 1][index]) > 1e-3,
        )
      );
    });
  const pairRootExpectations = [
    {
      slot: 0,
      modelId: '7286',
      parentName: 'Attach_Mainhand',
      stowBone: 'Stow_Mainhand',
    },
    {
      slot: 1,
      modelId: '4868',
      parentName: 'Attach_Shield',
      stowBone: 'Stow_Shield',
    },
  ];
  const twoHandRootExpectations = [
    {
      slot: 0,
      modelId: '10884',
      parentName: 'Attach_Offhand',
      stowBone: 'Stow_BackL',
    },
  ];
  const sourceTwoHand = catalogue.weapons.find(
    (item) => item.id === '129838911',
  );
  const result = {
    options: options.length,
    snapshotTwoHanded,
    sourceBaseModelId: selectedBaseModelId,
    weaponScale: blackOrcWeaponScale,
    baseModelResponses: playerModelResponses,
    shieldPair,
    pairItemRows: pairItemRows.map(({ id, name, type, slot }) => ({
      id,
      name,
      type,
      slot,
      modelId: catalogue.weapons.find((item) => item.id === id)?.modelId,
      metadata: heldMetadata[id],
      held: heldModels[
        catalogue.weapons.find((item) => item.id === id)?.modelId
      ],
    })),
    pairResult,
    pairRoots,
    twoHand,
    twoHandItem: {
      ...sourceTwoHand,
      metadata: sourceTwoHand ? heldMetadata[sourceTwoHand.id] : undefined,
      held: sourceTwoHand ? heldModels[sourceTwoHand.modelId] : undefined,
    },
    twoHandResult,
    twoHandRoots,
    selectedAssets,
    heldGlbRoots,
    invalidTwoHandPairs: invalidTwoHandPairs.length,
    pageErrors,
    consoleErrors,
    graphQLErrors,
    failedRequests,
    badResponses,
  };
  console.log(JSON.stringify(result, null, 2));
  const blackOrcCareerBit = 1 << (6 - 1);
  const careerCompatible = (metadata) =>
    metadata?.[0] === 0 || ((metadata?.[0] ?? 0) & blackOrcCareerBit) !== 0;
  if (
    (pairItemRows[0].type !== 'AXE' &&
      pairItemRows[0].type !== 'HAMMER' &&
      pairItemRows[0].type !== 'SWORD') ||
    (pairItemRows[1].type !== 'BASIC_SHIELD' &&
      pairItemRows[1].type !== 'SHIELD' &&
      pairItemRows[1].type !== 'EXPERT_SHIELD') ||
    !careerCompatible(pairResult['Main Hand'].metadata) ||
    !careerCompatible(pairResult['Off Hand'].metadata) ||
    pairResult['Main Hand'].metadata?.[4] !== false ||
    pairResult['Main Hand'].metadata?.[3] !==
      (pairItemRows[0].slot === 'EITHER_HAND' ? 13 : 10) ||
    pairResult['Off Hand'].metadata?.[4] !== false ||
    pairResult['Off Hand'].metadata?.[3] !== 11 ||
    !careerCompatible(twoHandResult['Main Hand'].metadata) ||
    twoHandResult['Main Hand'].metadata?.[4] !== true ||
    !twoHandResult['Main Hand'].itemId ||
    !twoHandResult['Off Hand'].label.includes('Empty') ||
    invalidTwoHandPairs.length ||
    !snapshotTwoHanded ||
    selectedBaseModelId !== '1003' ||
    blackOrcWeaponScale !== 1.4 ||
    selectedAssets.length < 3 ||
    selectedAssets.some((asset) => asset.status !== 200) ||
    !rootsValid(pairRoots, pairRootExpectations) ||
    !rootsValid(twoHandRoots, twoHandRootExpectations) ||
    pageErrors.length ||
    consoleErrors.length ||
    graphQLErrors.length ||
    failedRequests.length ||
    badResponses.length
  ) {
    throw new Error(
      'Black Orc shield/2H loadouts failed catalogue, slot, handedness, or browser/API validation',
    );
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
