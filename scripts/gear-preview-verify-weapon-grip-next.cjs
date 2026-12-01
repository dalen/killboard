const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.join(__dirname, '..');
const baseUrl = 'http://127.0.0.1:4197';
const career = 'WHITE_LION';
const itemId = '2414'; // Death-Dealer's Chraceaxe; two-handed High Elf axe.
const playerModelId = '1010'; // Male High Elf player rig, hem_skeleton.
const catalogue = JSON.parse(
  fs.readFileSync(
    path.join(root, `public/gear-preview/catalogues/v1/${career}.json`),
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
const item = catalogue.weapons.find((entry) => entry.id === itemId);
const metadata = heldMetadata[itemId];
const model = item && heldModels[item.modelId];
const serverOutput = [];
let server;
let serverExit;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function startServer() {
  const vitePath = path.join(root, 'node_modules/vite/bin/vite.js');
  assert(fs.existsSync(vitePath), `Vite executable missing: ${vitePath}`);
  server = spawn(
    process.execPath,
    [vitePath, '--host', '127.0.0.1', '--port', '4197', '--strictPort'],
    {
      cwd: root,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  server.stdout.on('data', (chunk) => serverOutput.push(chunk.toString()));
  server.stderr.on('data', (chunk) => serverOutput.push(chunk.toString()));
  serverExit = new Promise((resolve) =>
    server.once('exit', (code, signal) => resolve({ code, signal })),
  );
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (server.exitCode !== null)
      throw new Error(`Vite exited before startup: ${serverOutput.join('')}`);
    try {
      const response = await fetch(`${baseUrl}/`);
      if (response.ok) return;
    } catch {
      /* The isolated server is still starting. */
    }
    await delay(250);
  }
  throw new Error(`Vite did not become ready: ${serverOutput.join('')}`);
}

async function stopServer() {
  if (!server || server.exitCode !== null) return;
  server.kill();
  await Promise.race([serverExit, delay(5000)]);
  if (server.exitCode === null) {
    server.kill('SIGKILL');
    await Promise.race([serverExit, delay(2000)]);
  }
}

async function runBrowser(browser) {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const consoleErrors = [];
  const failedRequests = [];
  const badResponses = [];
  const npcResponses = [];
  const selectedItemResponses = [];
  let sourceRoot = null;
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
    const npcMatch = url.match(
      new RegExp(`/npcs/${playerModelId}\\.glb(?:\\?|$)`, 'i'),
    );
    if (npcMatch) npcResponses.push({ url, status: response.status() });
    if (
      model?.nifName &&
      url
        .toLowerCase()
        .endsWith(`/art/equipment/${model.nifName.toLowerCase()}.glb`)
    ) {
      selectedItemResponses.push({ url, status: response.status() });
      if (response.status() === 200) {
        const bytes = await response.body();
        if (bytes.toString('ascii', 0, 4) === 'glTF') {
          const length = bytes.readUInt32LE(12);
          const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + length));
          sourceRoot = gltf.nodes.find((entry) => entry.name === 'Root');
        }
      }
    }
  });

  await page.goto(
    `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`,
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  await canvas.waitFor({ state: 'visible', timeout: 60_000 });
  await page.locator('#gear-career').selectOption(career);
  await page.waitForFunction(
    () => {
      const select = document.querySelector('#gear-weapon-set-choice');
      return (
        document.querySelector('#gear-career')?.value === 'WHITE_LION' &&
        select instanceof HTMLSelectElement &&
        !select.disabled &&
        select.options.length > 2
      );
    },
    undefined,
    { timeout: 60_000 },
  );
  await page
    .getByRole('button', { name: 'Clear equipment', exact: true })
    .click();
  const weaponSelect = page.locator('#gear-weapon-set-choice');
  const option = await weaponSelect.locator('option').evaluateAll((options) =>
    options
      .map((entry) => ({
        value: entry.value,
        label: entry.textContent?.trim() ?? '',
      }))
      .find((entry) => entry.value.split(':')[2] === '2414'),
  );
  assert(
    option,
    `Source-backed White Lion configuration for item ${itemId} is unavailable`,
  );
  assert(
    item?.slot === 'MAIN_HAND' && item.careerRestriction.includes(career),
    `Catalogue mapping mismatch: ${JSON.stringify(item)}`,
  );
  assert(
    metadata?.[4] === true &&
      model?.skeletonHeld === 2 &&
      model?.skeletonStowed === 7,
    `Wartool held mapping mismatch: ${JSON.stringify({ metadata, model })}`,
  );
  assert(
    model?.nifName === 'HE_Axe_2H_T4_02',
    `Unexpected held asset for source item ${itemId}: ${JSON.stringify(model)}`,
  );
  await weaponSelect.selectOption(option.value);
  await page.waitForFunction(
    (expectedName) => {
      const label = [...document.querySelectorAll('.gear-preview__slot-select')]
        .map((button) => button.getAttribute('aria-label') ?? '')
        .find((value) => value.startsWith('Main Hand:'));
      const off = [...document.querySelectorAll('.gear-preview__slot-select')]
        .map((button) => button.getAttribute('aria-label') ?? '')
        .find((value) => value.startsWith('Off Hand:'));
      return label?.includes(expectedName) && off?.includes('Empty');
    },
    item.name,
    { timeout: 45_000 },
  );
  await page.waitForTimeout(900);

  const runtimeScene = async () =>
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
      if (!state) return { error: 'R3F scene not found' };
      state.scene.updateMatrixWorld(true);
      const roots = [];
      state.scene.traverse((object) => {
        if (object.userData?.heldSlot !== 0 || !object.userData?.heldBone)
          return;
        const parent = object.parent;
        const expectedWorld = parent.matrixWorld
          .clone()
          .multiply(object.matrix);
        const maxWorldError = Math.max(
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
          position: object.position.toArray(),
          quaternion: object.quaternion.toArray(),
          scale: object.scale.toArray(),
          worldPosition: object
            .getWorldPosition(object.position.clone())
            .toArray(),
          visible: object.visible && object.parent?.visible,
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
  const capture = async (suffix) => {
    await page.waitForTimeout(500);
    const shot = path.join(
      os.tmpdir(),
      `gear-preview-weapon-grip-white-lion-${suffix}.png`,
    );
    await canvas.screenshot({ path: shot });
    return shot;
  };
  const front = await capture('front');
  const bounds = await canvas.boundingBox();
  assert(bounds, 'Character canvas has no bounding box');
  const cx = bounds.x + bounds.width / 2;
  const cy = bounds.y + bounds.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + bounds.width * 0.22, cy, { steps: 12 });
  await page.mouse.up();
  const side = await capture('side');
  await page.mouse.move(cx + bounds.width * 0.22, cy);
  await page.mouse.down();
  await page.mouse.move(cx + bounds.width * 0.5, cy, { steps: 12 });
  await page.mouse.up();
  const rear = await capture('rear');

  const scene = await runtimeScene();
  const selectedConfiguration = await weaponSelect.inputValue();
  const selectedStance = await page.locator('#gear-stance').inputValue();
  const selectedAnimation = await page.locator('#gear-animation').inputValue();
  const animationSpeed = await page.locator('#gear-speed').inputValue();
  const mainLabel = await page
    .locator('.gear-preview__slot-select')
    .evaluateAll((buttons) =>
      buttons
        .map((button) => button.getAttribute('aria-label') ?? '')
        .find((label) => label.startsWith('Main Hand:')),
    );
  const result = {
    career,
    selectedConfiguration,
    selectedStance,
    selectedAnimation,
    animationSpeed,
    selectedItem: {
      id: item.id,
      name: item.name,
      modelId: item.modelId,
      nifName: model.nifName,
    },
    slotLabel: mainLabel,
    source: {
      catalogueCareer: item.careerRestriction,
      raceRestriction: item.raceRestriction,
      playerBaseModel: { id: playerModelId, skeleton: 'hem_skeleton' },
      heldItemMetadata: metadata,
      heldModel: model,
      rootZUpRotation: sourceRoot?.rotation,
    },
    runtimeScene: scene,
    baseModelResponses: npcResponses,
    selectedItemResponses,
    screenshots: { front, side, rear },
    pageErrors,
    consoleErrors,
    failedRequests,
    badResponses,
  };
  console.log(JSON.stringify(result, null, 2));

  assert(
    selectedConfiguration === option.value &&
      selectedConfiguration.split(':')[2] === itemId,
    `Wrong item id selected: ${selectedConfiguration}`,
  );
  assert(
    mainLabel?.startsWith(`Main Hand: ${item.name}.`),
    `Unexpected rendered Main Hand label: ${mainLabel}`,
  );
  assert(
    selectedStance && selectedAnimation && Number(animationSpeed) === 1,
    `Expected an explicit supported stance/pose at normal speed, got ${JSON.stringify({ selectedStance, selectedAnimation, animationSpeed })}`,
  );
  assert(
    scene.roots?.length === 1,
    `Expected one held Root, got ${JSON.stringify(scene.roots)}`,
  );
  const [heldRoot] = scene.roots;
  const expectedScale =
    weaponScales.weaponScaleByCreatureModel[playerModelId] ??
    weaponScales.default;
  assert(
    scene.renderer && !/swiftshader|llvmpipe|software/i.test(scene.renderer),
    `Hardware WebGL unavailable: ${scene.renderer}`,
  );
  assert(
    heldRoot.name === 'Root' &&
      heldRoot.parentName === 'Attach_Offhand' &&
      heldRoot.heldBone === 'Attach_Offhand' &&
      heldRoot.stowBone === 'Stow_BackL' &&
      heldRoot.visible,
    `Runtime Root attachment doesn't match Wartool mapping: ${JSON.stringify(heldRoot)}`,
  );
  assert(
    heldRoot.position?.every((value) => Math.abs(value) < 1e-6) &&
      heldRoot.quaternion?.every(
        (value, index) => Math.abs(value - [0, 0, 0, 1][index]) < 1e-6,
      ) &&
      heldRoot.scale?.every(
        (value) => Math.abs(value - expectedScale) < 1e-6,
      ) &&
      heldRoot.worldConsistentWithParentTimesLocal,
    `Runtime Root transform does not match Wartool: ${JSON.stringify({ heldRoot, expectedScale })}`,
  );
  assert(
    sourceRoot?.rotation?.some(
      (value, index) => Math.abs(value - [0, 0, 0, 1][index]) > 1e-3,
    ),
    `Source GLB Root did not contain the source Z-up rotation: ${JSON.stringify(sourceRoot)}`,
  );
  assert(
    npcResponses.some((entry) => entry.status === 200),
    `Player model ${playerModelId} was not successfully loaded`,
  );
  assert(
    selectedItemResponses.some((entry) => entry.status === 200),
    `Selected weapon GLB was not successfully loaded`,
  );
  const relevantFailures = badResponses.filter(
    (entry) =>
      entry.url.includes('/npcs/1010.glb') ||
      entry.url
        .toLowerCase()
        .endsWith(`/art/equipment/${model.nifName.toLowerCase()}.glb`),
  );
  assert(
    pageErrors.length === 0 && relevantFailures.length === 0,
    `Page or relevant model error: ${JSON.stringify({ pageErrors, relevantFailures })}`,
  );
  assert(
    failedRequests.length === 0,
    `Request failures: ${JSON.stringify(failedRequests)}`,
  );
  assert(
    !consoleErrors.some((message) =>
      /webgl|context lost|uncaught|failed to load/i.test(message),
    ),
    `Unexpected browser console error: ${JSON.stringify(consoleErrors)}`,
  );
  if (badResponses.length)
    console.log(
      `Other HTTP responses >=400 (inspect as optional assets): ${JSON.stringify(badResponses)}`,
    );
  if (consoleErrors.length)
    console.log(
      `Non-renderer console errors (inspect): ${JSON.stringify(consoleErrors)}`,
    );
  await runBlackGuardCase(browser);
}

async function runBlackGuardCase(browser) {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const career = 'BLACK_GUARD';
  const mainId = '17947';
  const offId = '129838764';
  const playerModelId = '1012';
  const catalogue = JSON.parse(
    fs.readFileSync(
      path.join(root, `public/gear-preview/catalogues/v1/${career}.json`),
      'utf8',
    ),
  );
  const mainItem = catalogue.weapons.find((entry) => entry.id === mainId);
  const offItem = catalogue.weapons.find((entry) => entry.id === offId);
  const mainModel = mainItem && heldModels[mainItem.modelId];
  const offModel = offItem && heldModels[offItem.modelId];
  const pageErrors = [];
  const consoleErrors = [];
  const failedRequests = [];
  const badResponses = [];
  const npcResponses = [];
  const weaponResponses = [];
  const sourceRoots = {};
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
    if (url.includes(`/npcs/${playerModelId}.glb`))
      npcResponses.push({ url, status: response.status() });
    for (const model of [mainModel, offModel]) {
      if (
        !model?.nifName ||
        !url
          .toLowerCase()
          .endsWith(`/art/equipment/${model.nifName.toLowerCase()}.glb`)
      )
        continue;
      weaponResponses.push({ url, status: response.status() });
      if (response.status() !== 200) continue;
      const bytes = await response.body();
      if (bytes.toString('ascii', 0, 4) !== 'glTF') continue;
      const length = bytes.readUInt32LE(12);
      const gltf = JSON.parse(bytes.toString('utf8', 20, 20 + length));
      sourceRoots[model.nifName] = gltf.nodes.find(
        (entry) => entry.name === 'Root',
      );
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
      const select = document.querySelector('#gear-weapon-set-choice');
      return (
        document.querySelector('#gear-career')?.value === 'BLACK_GUARD' &&
        select instanceof HTMLSelectElement &&
        !select.disabled &&
        select.options.length > 2
      );
    },
    undefined,
    { timeout: 60_000 },
  );
  await page
    .getByRole('button', { name: 'Clear equipment', exact: true })
    .click();
  const option = await weaponSelect.locator('option').evaluateAll((options) =>
    options
      .map((entry) => ({
        value: entry.value,
        label: entry.textContent?.trim() ?? '',
      }))
      .find(
        (entry) =>
          entry.value.split(':')[2] === '17947' &&
          entry.value.split(':')[3] === '129838764',
      ),
  );
  assert(
    option && mainItem && offItem && mainModel && offModel,
    'Black Guard source pair not present in the career catalogue',
  );
  assert(
    mainItem.slot === 'EITHER_HAND' &&
      offItem.slot === 'OFF_HAND' &&
      mainItem.raceRestriction.includes('DARK_ELF') &&
      !heldMetadata[mainId][4] &&
      !heldMetadata[offId][4],
    `Black Guard pair metadata mismatch: ${JSON.stringify({ mainItem, offItem })}`,
  );
  assert(
    mainModel.skeletonHeld === 0 &&
      mainModel.skeletonStowed === 0 &&
      offModel.skeletonHeld === 3 &&
      offModel.skeletonStowed === 0 &&
      offModel.shield,
    `Black Guard Wartool node mapping mismatch: ${JSON.stringify({ mainModel, offModel })}`,
  );
  await weaponSelect.selectOption(option.value);
  await page.waitForFunction(
    ({ main, off }) => {
      const labels = [
        ...document.querySelectorAll('.gear-preview__slot-select'),
      ].map((button) => button.getAttribute('aria-label') ?? '');
      return (
        labels.some((label) => label.startsWith(`Main Hand: ${main}.`)) &&
        labels.some((label) => label.startsWith(`Off Hand: ${off}.`))
      );
    },
    { main: mainItem.name, off: offItem.name },
    { timeout: 45_000 },
  );
  await page.waitForTimeout(850);

  const scene = await page.evaluate(() => {
    const canvasElement = document.querySelector(
      '.gear-preview__scene-viewport canvas',
    );
    const fiberKey =
      canvasElement &&
      Object.keys(canvasElement).find((key) => key.startsWith('__reactFiber$'));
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
    if (!state) return { error: 'R3F scene not found' };
    state.scene.updateMatrixWorld(true);
    const roots = [];
    const attachmentObjects = [];
    state.scene.traverse((object) => {
      if (
        object.name === 'Root' ||
        object.userData?.heldBone ||
        object.userData?.heldSlot !== undefined
      ) {
        attachmentObjects.push({
          name: object.name,
          parent: object.parent?.name,
          heldSlot: object.userData?.heldSlot,
          heldBone: object.userData?.heldBone,
          stowBone: object.userData?.stowBone,
          visible: object.visible,
        });
      }
      if (
        ![0, 1].includes(object.userData?.heldSlot) ||
        !object.userData?.heldBone
      )
        return;
      const parent = object.parent;
      const expected = parent.matrixWorld.clone().multiply(object.matrix);
      const maxWorldError = Math.max(
        ...object.matrixWorld.elements.map((value, index) =>
          Math.abs(value - expected.elements[index]),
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
        visible: object.visible && parent?.visible,
        worldPosition: object
          .getWorldPosition(object.position.clone())
          .toArray(),
        localMatrix: object.matrix.elements,
        parentWorldMatrix: parent.matrixWorld.elements,
        worldMatrix: object.matrixWorld.elements,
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
      attachmentObjects,
    };
  });
  const capture = async (suffix) => {
    await page.waitForTimeout(450);
    const file = path.join(
      os.tmpdir(),
      `gear-preview-weapon-grip-black-guard-${suffix}.png`,
    );
    await canvas.screenshot({ path: file });
    return file;
  };
  const front = await capture('front');
  const bounds = await canvas.boundingBox();
  assert(bounds, 'Black Guard canvas has no bounds');
  const cx = bounds.x + bounds.width / 2;
  const cy = bounds.y + bounds.height / 2;
  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(cx + bounds.width * 0.22, cy, { steps: 12 });
  await page.mouse.up();
  const side = await capture('side');
  await page.mouse.move(cx + bounds.width * 0.22, cy);
  await page.mouse.down();
  await page.mouse.move(cx + bounds.width * 0.5, cy, { steps: 12 });
  await page.mouse.up();
  const rear = await capture('rear');
  const selectedConfiguration = await weaponSelect.inputValue();
  const selectedStance = await page.locator('#gear-stance').inputValue();
  const selectedAnimation = await page.locator('#gear-animation').inputValue();
  const animationSpeed = await page.locator('#gear-speed').inputValue();
  const labels = await page
    .locator('.gear-preview__slot-select')
    .evaluateAll((buttons) =>
      buttons
        .map((button) => button.getAttribute('aria-label') ?? '')
        .filter(
          (label) =>
            label.startsWith('Main Hand:') || label.startsWith('Off Hand:'),
        ),
    );
  const expectedScale =
    weaponScales.weaponScaleByCreatureModel[playerModelId] ??
    weaponScales.default;
  const rootsPass = [
    {
      slot: 0,
      model: mainModel,
      held: 'Attach_Mainhand',
      stowed: 'Stow_Mainhand',
    },
    { slot: 1, model: offModel, held: 'Attach_Shield', stowed: 'Stow_Shield' },
  ].every((expected) => {
    const root = scene.roots?.find((entry) => entry.slot === expected.slot);
    const sourceRoot = sourceRoots[expected.model.nifName];
    return (
      root?.name === 'Root' &&
      root.parentName === expected.held &&
      root.heldBone === expected.held &&
      root.stowBone === expected.stowed &&
      root.visible &&
      root.position?.every((value) => Math.abs(value) < 1e-6) &&
      root.quaternion?.every(
        (value, index) => Math.abs(value - [0, 0, 0, 1][index]) < 1e-6,
      ) &&
      root.scale?.every((value) => Math.abs(value - expectedScale) < 1e-6) &&
      root.worldConsistentWithParentTimesLocal &&
      sourceRoot?.rotation?.some(
        (value, index) => Math.abs(value - [0, 0, 0, 1][index]) > 1e-3,
      )
    );
  });
  const result = {
    career,
    selectedConfiguration,
    selectedStance,
    selectedAnimation,
    animationSpeed,
    selectedItems: [mainItem, offItem].map((entry) => ({
      id: entry.id,
      name: entry.name,
      modelId: entry.modelId,
      nifName: heldModels[entry.modelId].nifName,
    })),
    slotLabels: labels,
    source: {
      playerBaseModel: {
        id: playerModelId,
        skeleton: 'dem_skeleton',
        weaponScale: expectedScale,
      },
      heldMetadata: {
        [mainId]: heldMetadata[mainId],
        [offId]: heldMetadata[offId],
      },
      heldModels: {
        [mainItem.modelId]: mainModel,
        [offItem.modelId]: offModel,
      },
      sourceRootRotations: Object.fromEntries(
        [mainModel, offModel].map((entry) => [
          entry.nifName,
          sourceRoots[entry.nifName]?.rotation,
        ]),
      ),
    },
    runtimeScene: scene,
    rootsPass,
    baseModelResponses: npcResponses,
    weaponResponses,
    screenshots: { front, side, rear },
    pageErrors,
    consoleErrors,
    failedRequests,
    badResponses,
  };
  console.log(JSON.stringify(result, null, 2));
  assert(
    selectedConfiguration === option.value &&
      selectedConfiguration.split(':')[2] === mainId &&
      selectedConfiguration.split(':')[3] === offId,
    `Incorrect Black Guard item ids: ${selectedConfiguration}`,
  );
  assert(
    labels.some((label) => label.startsWith(`Main Hand: ${mainItem.name}.`)) &&
      labels.some((label) => label.startsWith(`Off Hand: ${offItem.name}.`)),
    `Incorrect Black Guard slots: ${JSON.stringify(labels)}`,
  );
  assert(
    selectedStance && selectedAnimation && Number(animationSpeed) === 1,
    `Black Guard stance/pose missing: ${JSON.stringify({ selectedStance, selectedAnimation, animationSpeed })}`,
  );
  assert(
    scene.renderer && !/swiftshader|llvmpipe|software/i.test(scene.renderer),
    `Black Guard hardware WebGL missing: ${scene.renderer}`,
  );
  assert(
    scene.roots?.length === 2 && rootsPass,
    `Black Guard runtime Root transforms mismatch: ${JSON.stringify(scene.roots)}`,
  );
  assert(
    npcResponses.some((entry) => entry.status === 200) &&
      weaponResponses.length === 2 &&
      weaponResponses.every((entry) => entry.status === 200),
    `Black Guard model response failure: ${JSON.stringify({ npcResponses, weaponResponses })}`,
  );
  assert(
    pageErrors.length === 0 && failedRequests.length === 0,
    `Black Guard page/request failure: ${JSON.stringify({ pageErrors, failedRequests })}`,
  );
  if (badResponses.length)
    console.log(
      `Other Black Guard HTTP responses >=400 (inspect as optional assets): ${JSON.stringify(badResponses)}`,
    );
  if (consoleErrors.length)
    console.log(
      `Black Guard console errors (inspect): ${JSON.stringify(consoleErrors)}`,
    );
}

(async () => {
  assert(
    item && model && metadata,
    `Authoritative local source records unavailable for item ${itemId}`,
  );
  await startServer();
  await withGearPreviewBrowser(runBrowser);
})()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await stopServer();
  });
