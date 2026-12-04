const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.join(__dirname, '..');
const origin = process.env.GEAR_PREVIEW_ORIGIN ?? 'http://127.0.0.1:4176';
const renderer = 'wartool';
const scaleIndex = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/weapon-scales.v1.json'),
    'utf8',
  ),
);
const heldModelIndex = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/held-models.json'),
    'utf8',
  ),
);
const modelToAttachment = (model, slot) => {
  const nodes = {
    2: 'Attach_Offhand',
    3: 'Attach_Shield',
    4: 'Stow_Mainhand',
    5: 'Stow_Offhand',
    6: 'Stow_Shield',
    7: 'Stow_BackL',
    8: 'Stow_BackR',
  };
  const skeleton = model.skeletonHeld;
  if (nodes[skeleton]) return nodes[skeleton];
  return slot === 'OFF_HAND'
    ? model.shield
      ? 'Attach_Shield'
      : 'Attach_Offhand'
    : 'Attach_Mainhand';
};

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const assetResponses = [];
  const details = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('response', async (response) => {
    const url = response.url();
    if (url.includes('/art/equipment/') && url.endsWith('.glb'))
      assetResponses.push({ url, status: response.status() });
    if (!url.includes('/graphql')) return;
    try {
      const body = response.request().postDataJSON();
      const operations = Array.isArray(body) ? body : [body];
      const payload = await response.json();
      for (const operationResult of Array.isArray(payload)
        ? payload
        : [payload])
        details.push(...(operationResult.data?.items?.nodes ?? []));
    } catch {
      /* Ignore unrelated or non-JSON responses. */
    }
  });
  await page.goto(
    `${origin}/character/645193/gear-preview#gearpreview=animate=0`,
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 60_000 });
  await page.locator('#gear-career').selectOption('IRON_BREAKER');
  const weaponSelect = page.locator('#gear-weapon-set-choice');
  await page.waitForFunction(
    () =>
      document.querySelector('#gear-career')?.value === 'IRON_BREAKER' &&
      document.querySelector('#gear-weapon-set-choice') instanceof
        HTMLSelectElement &&
      !document.querySelector('#gear-weapon-set-choice').disabled &&
      [...document.querySelector('#gear-weapon-set-choice').options].some(
        (option) =>
          /^One-handed ·/.test(option.textContent ?? '') &&
          !option.value.endsWith(':none'),
      ),
    undefined,
    { timeout: 90_000 },
  );
  const pairOption = await weaponSelect
    .locator('option')
    .evaluateAll(
      (options) =>
        options.find(
          (option) =>
            /^One-handed ·/.test(option.textContent ?? '') &&
            !option.value.endsWith(':none'),
        )?.value,
    );
  await weaponSelect.selectOption(pairOption);
  await page.waitForFunction(
    () =>
      ['Main Hand', 'Off Hand'].every((slot) => {
        const label =
          [...document.querySelectorAll('.gear-preview__slot-select')]
            .find((button) =>
              button.getAttribute('aria-label')?.startsWith(slot + ':'),
            )
            ?.getAttribute('aria-label') ?? '';
        return label && !label.includes('Empty');
      }),
    undefined,
    { timeout: 30_000 },
  );
  await page.waitForTimeout(1000);
  const sourceData = await page.evaluate(async () => {
    const base = 'https://assets.warol.net/live/';
    const [npcs, figures] = await Promise.all(
      ['npcs/index.json', 'art/figures/index.json'].map(async (file) => {
        const response = await fetch(base + file);
        if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
        return response.json();
      }),
    );
    const bodies = Object.entries(figures.bodies).filter(
      ([, entry]) => entry.race === 1 && entry.gender === 1,
    );
    const body = bodies.find(([, entry]) => entry.skeleton === 'dwm_skeleton');
    return {
      bodies: bodies.map(([key, entry]) => ({ key, ...entry })),
      selectedDwarfBody: body ? { key: body[0], ...body[1] } : null,
      baseModel: npcs['1001'],
    };
  });
  const slotEntries = await Promise.all(
    ['Main Hand', 'Off Hand'].map(async (slot) => {
      const button = page.getByRole('button', {
        name: new RegExp('^' + slot + ':'),
      });
      const label = await button.getAttribute('aria-label');
      const name = label.match(new RegExp('^' + slot + ': (.*?)\\.'))?.[1];
      const item = details.find((entry) => entry.name === name);
      const model =
        item?.modelId == null ? undefined : heldModelIndex.models[item.modelId];
      return {
        slot,
        label,
        item: item && { id: item.id, name: item.name, modelId: item.modelId },
        attachmentNode:
          model &&
          modelToAttachment(
            model,
            slot === 'Off Hand' ? 'OFF_HAND' : 'MAIN_HAND',
          ),
        model: model && {
          nifName: model.nifName,
          skeletonHeld: model.skeletonHeld,
          skeletonStowed: model.skeletonStowed,
          shield: model.shield,
        },
      };
    }),
  );
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  const captureViews = async (name) => {
    // A successful GLB response can precede GLTFLoader decode and React attachment.
    // Settle the actual selected model before recording a renderer comparison.
    await page.waitForTimeout(2500);
    const front = path.join(
      os.tmpdir(),
      `gear-preview-ironbreaker-${renderer}-${name}-front.png`,
    );
    const rear = path.join(
      os.tmpdir(),
      `gear-preview-ironbreaker-${renderer}-${name}-rear.png`,
    );
    await canvas.screenshot({ path: front });
    const bounds = await canvas.boundingBox();
    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + bounds.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + bounds.height / 2, y, { steps: 24 });
    await page.mouse.up();
    await page.waitForTimeout(1200);
    await canvas.screenshot({ path: rear });
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - bounds.height / 2, y, { steps: 24 });
    await page.mouse.up();
    await page.waitForTimeout(900);
    return { front, rear };
  };
  const oneHandCaptures = await captureViews('axe-shield');
  const twoHandValue = await weaponSelect
    .locator('option')
    .evaluateAll(
      (options) =>
        options.find(
          (option) =>
            /^Two-handed ·/.test(option.textContent ?? '') &&
            option.value.endsWith(':none'),
        )?.value,
    );
  if (!twoHandValue)
    throw new Error('Ironbreaker has no standalone two-handed configuration');
  await weaponSelect.selectOption(twoHandValue);
  await page.waitForFunction(
    () => {
      const labels = [
        ...document.querySelectorAll('.gear-preview__slot-select'),
      ].map((button) => button.getAttribute('aria-label') ?? '');
      return (
        labels.some(
          (label) => label.startsWith('Main Hand:') && !label.includes('Empty'),
        ) &&
        labels.some(
          (label) => label.startsWith('Off Hand:') && label.includes('Empty'),
        )
      );
    },
    undefined,
    { timeout: 30_000 },
  );
  const twoHandMainLabel = await page
    .getByRole('button', { name: /^Main Hand:/ })
    .getAttribute('aria-label');
  const twoHandName = twoHandMainLabel.match(/^Main Hand: (.*?)\. /)?.[1];
  const twoHandItem = details.find((entry) => entry.name === twoHandName);
  const twoHandModel =
    twoHandItem?.modelId == null
      ? undefined
      : heldModelIndex.models[twoHandItem.modelId];
  const twoHandCaptures = await captureViews('twohand');
  const canvasScene = await page.locator('canvas').evaluate((canvas) => {
    const internal = canvas.__r3f;
    const state = internal?.root?.getState?.();
    if (!state?.scene)
      return {
        available: false,
        canvasKeys: Object.keys(canvas).filter((key) =>
          key.toLowerCase().includes('r3f'),
        ),
      };
    const boneNames = [
      'Attach_Mainhand',
      'Attach_Offhand',
      'Attach_Shield',
      'Stow_Mainhand',
      'Stow_Shield',
      'Stow_BackL',
      'Stow_BackR',
    ];
    return {
      available: true,
      bones: boneNames.map((name) => {
        const bone = state.scene.getObjectByName(name);
        return {
          name,
          found: Boolean(bone),
          children:
            bone?.children.map((child) => ({
              name: child.name,
              type: child.type,
              scale: child.scale.toArray(),
            })) ?? [],
        };
      }),
    };
  });
  const result = {
    renderer,
    route: page.url(),
    career: await page.locator('#gear-career').inputValue(),
    weaponChoice: (
      await weaponSelect.locator('option:checked').textContent()
    )?.trim(),
    sourceData,
    expectedPlayerWeaponScale:
      scaleIndex.weaponScaleByCreatureModel['1001'] ?? scaleIndex.default,
    slotEntries,
    twoHandConfiguration: {
      label: (
        await weaponSelect.locator('option:checked').textContent()
      )?.trim(),
      mainHandLabel: twoHandMainLabel,
      mainHandItem: twoHandItem && {
        id: twoHandItem.id,
        modelId: twoHandItem.modelId,
      },
      mainHandNif: twoHandModel?.nifName,
      offHandCleared: (
        await page
          .getByRole('button', { name: /^Off Hand:/ })
          .getAttribute('aria-label')
      )?.includes('Empty'),
    },
    glbResponses: assetResponses,
    canvasScene,
    screenshots: { oneHand: oneHandCaptures, twoHand: twoHandCaptures },
    pageErrors,
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    slotEntries.length !== 2 ||
    slotEntries.some(
      (entry) =>
        !entry.item ||
        !entry.model ||
        !assetResponses.some(
          (response) =>
            response.status === 200 &&
            response.url
              .toLowerCase()
              .endsWith('/' + entry.model.nifName.toLowerCase() + '.glb'),
        ),
    ) ||
    !twoHandItem ||
    !twoHandModel ||
    !result.twoHandConfiguration.offHandCleared ||
    !assetResponses.some(
      (response) =>
        response.status === 200 &&
        response.url
          .toLowerCase()
          .endsWith('/' + twoHandModel.nifName.toLowerCase() + '.glb'),
    ) ||
    !sourceData.selectedDwarfBody ||
    sourceData.baseModel?.skeleton !== 'dwm_skeleton' ||
    result.expectedPlayerWeaponScale !== 1.1 ||
    pageErrors.length
  ) {
    throw new Error(
      'Dwarf axe/shield attachment or source-backed player weapon scale verification failed',
    );
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
