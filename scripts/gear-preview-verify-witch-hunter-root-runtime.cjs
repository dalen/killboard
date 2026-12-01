const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const rootDir = path.join(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4194';
const career = 'WITCH_HUNTER';
const mainItemId = '1864'; // Rapier of the Subjugator.
const offItemId = '1865'; // Pistol of the Subjugator.
const catalogue = JSON.parse(
  fs.readFileSync(
    path.join(rootDir, `public/gear-preview/catalogues/v1/${career}.json`),
    'utf8',
  ),
);
const heldMetadata = JSON.parse(
  fs.readFileSync(
    path.join(rootDir, 'public/gear-preview/held-item-metadata.v1.json'),
    'utf8',
  ),
).items;
const heldModels = JSON.parse(
  fs.readFileSync(
    path.join(rootDir, 'public/gear-preview/held-models.json'),
    'utf8',
  ),
).models;
const weaponScales = JSON.parse(
  fs.readFileSync(
    path.join(rootDir, 'public/gear-preview/weapon-scales.v1.json'),
    'utf8',
  ),
);

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const consoleErrors = [];
  const graphQLErrors = [];
  const itemRows = [];
  const assets = [];
  const playerModels = [];
  const heldGlbRoots = {};
  const badResponses = [];
  const failedRequests = [];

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
      assets.push({ url, status: response.status() });
      if (response.status() === 200) {
        const bytes = await response.body();
        if (bytes.toString('ascii', 0, 4) === 'glTF') {
          const jsonLength = bytes.readUInt32LE(12);
          const json = JSON.parse(bytes.toString('utf8', 20, 20 + jsonLength));
          const node = json.nodes.find((entry) => entry.name === 'Root');
          heldGlbRoots[
            path
              .basename(url)
              .replace(/\.glb$/i, '')
              .toLowerCase()
          ] = node;
        }
      }
    }
    const playerMatch = url.match(/\/npcs\/(\d+)\.glb(?:\?|$)/i);
    if (playerMatch)
      playerModels.push({ id: playerMatch[1], status: response.status() });
    if (!url.includes('/graphql')) return;
    try {
      const body = await response.json();
      for (const result of Array.isArray(body) ? body : [body]) {
        graphQLErrors.push(
          ...(result.errors ?? []).map((error) => error.message),
        );
        itemRows.push(...(result.data?.items?.nodes ?? []));
      }
    } catch {
      /* Ignore unrelated or non-JSON GraphQL traffic. */
    }
  });

  await page.goto(
    `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`,
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  await canvas.waitFor({ state: 'visible', timeout: 60_000 });
  await page.locator('#gear-career').selectOption(career);
  const weaponSelect = page.locator('#gear-weapon-set-choice');
  await page.waitForFunction(
    () => {
      const careerSelect = document.querySelector('#gear-career');
      const weapons = document.querySelector('#gear-weapon-set-choice');
      const armour = document.querySelector('#gear-armor-set-choice');
      return (
        careerSelect?.value === 'WITCH_HUNTER' &&
        weapons instanceof HTMLSelectElement &&
        !weapons.disabled &&
        weapons.options.length > 2 &&
        armour instanceof HTMLSelectElement &&
        !armour.disabled
      );
    },
    undefined,
    { timeout: 90_000 },
  );

  const options = await weaponSelect.locator('option').evaluateAll((entries) =>
    entries
      .map((option) => ({
        value: option.value,
        label: option.textContent?.trim() ?? '',
      }))
      .filter((option) => option.value),
  );
  const pairOption = options.find(
    ({ value }) =>
      value.startsWith('weapon-config:') &&
      value.split(':')[2] === mainItemId &&
      value.split(':')[3] === offItemId,
  );
  const reversedPairOption = options.find(
    ({ value }) =>
      value.startsWith('weapon-config:') &&
      value.split(':')[2] === offItemId &&
      value.split(':')[3] === mainItemId,
  );
  if (!pairOption || reversedPairOption)
    throw new Error(
      `Witch Hunter does not expose the source-backed Sabre+Matchlock pair; options=${options.length}`,
    );
  const catalogueMain = catalogue.weapons.find(
    (item) => item.id === mainItemId,
  );
  const catalogueOff = catalogue.weapons.find((item) => item.id === offItemId);
  if (!catalogueMain || !catalogueOff)
    throw new Error(
      'The Witch Hunter source snapshot does not contain both selected weapon identities',
    );

  await weaponSelect.selectOption(pairOption.value);
  await page.waitForFunction(
    () =>
      ['Main Hand', 'Off Hand'].every((slot) => {
        const label =
          [...document.querySelectorAll('.gear-preview__slot-select')]
            .find((button) =>
              button.getAttribute('aria-label')?.startsWith(`${slot}:`),
            )
            ?.getAttribute('aria-label') ?? '';
        return label && !label.includes('Empty');
      }),
    undefined,
    { timeout: 30_000 },
  );
  await page.waitForTimeout(1_000);

  const inspectSlots = async () => {
    const labels = await page
      .locator('.gear-preview__slot-select')
      .evaluateAll((buttons) =>
        buttons.map((button) => button.getAttribute('aria-label')),
      );
    return Object.fromEntries(
      ['Main Hand', 'Off Hand'].map((slot) => {
        const label =
          labels.find((entry) => entry?.startsWith(`${slot}:`)) ?? '';
        const name = label.match(new RegExp(`^${slot}: (.*?)\\.`))?.[1];
        const item = itemRows.find((entry) => entry.name === name);
        return [
          slot,
          item && {
            id: item.id,
            name: item.name,
            modelId: item.modelId,
            metadata: heldMetadata[item.id],
            heldModel: heldModels[item.modelId],
          },
        ];
      }),
    );
  };

  const inspectScene = async () =>
    page.evaluate(() => {
      const canvasElement = document.querySelector(
        '.gear-preview__scene-viewport canvas',
      );
      const fiberKey =
        canvasElement &&
        Object.keys(canvasElement).find((key) =>
          key.startsWith('__reactFiber$'),
        );
      let fiber = fiberKey ? canvasElement[fiberKey] : null;
      let state;
      while (fiber && !state) {
        let hook = fiber.memoizedState;
        while (hook && !state) {
          const candidate = hook.memoizedState?.current;
          if (candidate?.scene?.isScene && candidate.gl?.isWebGLRenderer)
            state = candidate;
          hook = hook.next;
        }
        fiber = fiber.return;
      }
      if (!state) return { error: 'React Three Fiber scene not found' };
      state.scene.updateMatrixWorld(true);
      const roots = [];
      state.scene.traverse((object) => {
        if (
          ![0, 1].includes(object.userData?.heldSlot) ||
          !object.userData?.heldBone
        )
          return;
        const parent = object.parent;
        const expected = parent.matrixWorld.clone().multiply(object.matrix);
        const maxWorldError = Math.max(
          ...object.matrixWorld.elements.map((value, i) =>
            Math.abs(value - expected.elements[i]),
          ),
        );
        roots.push({
          name: object.name,
          slot: object.userData.heldSlot,
          parentName: parent?.name,
          heldBone: object.userData.heldBone,
          stowBone: object.userData.stowBone,
          position: object.position.toArray(),
          quaternion: object.quaternion.toArray(),
          scale: object.scale.toArray(),
          worldPosition: object
            .getWorldPosition(object.position.clone())
            .toArray(),
          worldConsistentWithParentTimesLocal: maxWorldError <= 1e-5,
          maxWorldError,
        });
      });
      const gl = state.gl.getContext();
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        renderer: debug
          ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)
          : gl.getParameter(gl.RENDERER),
        roots,
      };
    });

  const captureAngles = async (suffix) => {
    await page.waitForTimeout(800);
    const front = path.join(
      os.tmpdir(),
      `gear-preview-witch-hunter-root-${suffix}-front.png`,
    );
    const rear = path.join(
      os.tmpdir(),
      `gear-preview-witch-hunter-root-${suffix}-rear.png`,
    );
    await canvas.screenshot({ path: front });
    const bounds = await canvas.boundingBox();
    if (!bounds) throw new Error('Witch Hunter canvas bounds unavailable');
    const cx = bounds.x + bounds.width / 2;
    const cy = bounds.y + bounds.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + bounds.height * 0.48, cy, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(500);
    await canvas.screenshot({ path: rear });
    await page.mouse.move(cx + bounds.height * 0.48, cy);
    await page.mouse.down();
    await page.mouse.move(cx, cy, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(250);
    return { front, rear };
  };

  const frontRearScreenshots = await captureAngles('sabre-matchlock');
  const scene = await inspectScene();
  const slotItems = await inspectSlots();
  const stance = await page
    .locator('#gear-stance')
    .inputValue()
    .catch(() => 'missing');
  const itemModels = [catalogueMain.modelId, catalogueOff.modelId].map(
    (id) => heldModels[id],
  );
  const expectedAssets = itemModels.map((model) =>
    model?.nifName?.toLowerCase(),
  );
  const selectedAssets = assets.filter((asset) =>
    expectedAssets.some((name) =>
      asset.url.toLowerCase().endsWith(`/${name}.glb`),
    ),
  );
  const roots = scene.roots ?? [];
  const expectations = [
    {
      slot: 0,
      item: catalogueMain,
      model: heldModels[catalogueMain.modelId],
      held: 'Attach_Mainhand',
      stowed: 'Stow_Mainhand',
    },
    {
      slot: 1,
      item: catalogueOff,
      model: heldModels[catalogueOff.modelId],
      held: 'Attach_Offhand',
      stowed: 'Stow_Mainhand',
    },
  ];
  const rootsPass = expectations.every((expected) => {
    const actual = roots.find((entry) => entry.slot === expected.slot);
    const sourceRoot = heldGlbRoots[expected.model?.nifName?.toLowerCase()];
    return (
      actual?.name === 'Root' &&
      actual.parentName === expected.held &&
      actual.heldBone === expected.held &&
      actual.stowBone === expected.stowed &&
      actual.position?.every((value) => Math.abs(value) < 1e-6) &&
      actual.quaternion?.every(
        (value, i) => Math.abs(value - [0, 0, 0, 1][i]) < 1e-6,
      ) &&
      actual.scale?.every(
        (value) => Math.abs(value - weaponScales.default) < 1e-6,
      ) &&
      actual.worldConsistentWithParentTimesLocal &&
      sourceRoot?.rotation?.some(
        (value, i) => Math.abs(value - [0, 0, 0, 1][i]) > 1e-3,
      )
    );
  });
  const result = {
    career,
    selectedConfiguration: pairOption,
    selectedPose: stance,
    expectedBase: {
      modelId: '1005',
      skeleton: 'emm_skeleton',
      weaponScale:
        weaponScales.weaponScaleByCreatureModel['1005'] ?? weaponScales.default,
    },
    sourceItems: [catalogueMain, catalogueOff].map((item) => ({
      id: item.id,
      name: item.name,
      slot: item.slot,
      modelId: item.modelId,
      careerRestriction: item.careerRestriction,
      raceRestriction: item.raceRestriction,
      heldItemMetadata: heldMetadata[item.id],
      heldModel: heldModels[item.modelId],
    })),
    slots: slotItems,
    baseModelResponses: playerModels,
    selectedAssets,
    sourceGlbRoots: heldGlbRoots,
    runtimeScene: scene,
    rootsPass,
    screenshots: frontRearScreenshots,
    pageErrors,
    consoleErrors,
    graphQLErrors,
    failedRequests,
    badResponses,
  };
  console.log(
    JSON.stringify(
      {
        career,
        selectedConfiguration: pairOption,
        selectedPose: stance,
        base: result.expectedBase,
        slots: slotItems,
        sourceItems: result.sourceItems,
        roots: scene.roots,
        rootsPass,
        playerModels,
        selectedAssets,
        screenshots: frontRearScreenshots,
        pageErrors,
        consoleErrorCount: consoleErrors.length,
        graphQLErrors,
        failedRequests,
        badResponses,
      },
      null,
      2,
    ),
  );
  if (
    slotItems['Main Hand']?.id !== mainItemId ||
    slotItems['Off Hand']?.id !== offItemId ||
    heldMetadata[mainItemId]?.[4] !== false ||
    heldMetadata[mainItemId]?.[3] !== 10 ||
    heldMetadata[offItemId]?.[4] !== false ||
    heldMetadata[offItemId]?.[3] !== 11 ||
    !playerModels.some(
      (model) => model.id === '1005' && model.status === 200,
    ) ||
    result.expectedBase.skeleton !== 'emm_skeleton' ||
    result.expectedBase.weaponScale !== 1 ||
    selectedAssets.length < 2 ||
    selectedAssets.some((asset) => asset.status !== 200) ||
    !rootsPass ||
    !stance ||
    stance === 'un' ||
    pageErrors.length ||
    graphQLErrors.length ||
    failedRequests.length ||
    badResponses.some((entry) =>
      /graphql|\/npcs\/1005\.glb|\/art\/equipment\//i.test(entry.url),
    )
  ) {
    throw new Error(
      'Witch Hunter Empire held Root, item slot, source scale or pose checks failed',
    );
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
