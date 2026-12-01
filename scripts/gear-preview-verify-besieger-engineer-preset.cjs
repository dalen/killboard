const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.resolve(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4180';
const json = (name) =>
  JSON.parse(
    fs.readFileSync(path.join(root, 'public/gear-preview', name), 'utf8'),
  );
const catalogue = json('catalogues/v1/ENGINEER.json');
const metadata = json('held-item-metadata.v1.json').items;
const models = json('held-models.json').models;
const expected = {
  rifle: catalogue.weapons.find((item) => item.id === '22008'),
  spanner: catalogue.weapons.find((item) => item.id === '22009'),
};
const careerBit = 1 << (4 - 1);
assert.ok(
  catalogue.complete,
  'Engineer compact career catalogue must be complete',
);
assert.ok(
  expected.rifle && expected.spanner,
  'Engineer Besieger weapon source records must exist',
);
assert.deepEqual(
  [expected.spanner.name, expected.spanner.slot, expected.spanner.modelId],
  ['Spanner of the Besieger', 'MAIN_HAND', 4882],
);
assert.deepEqual(
  [expected.rifle.name, expected.rifle.slot, expected.rifle.modelId],
  ['Rifle of the Besieger', 'RANGED_WEAPON', 9188],
);
assert.ok(
  expected.spanner.careerRestriction.includes('ENGINEER') &&
    expected.rifle.careerRestriction.includes('ENGINEER'),
);
const spannerMetadata = metadata[expected.spanner.id];
const rifleMetadata = metadata[expected.rifle.id];
assert.ok(
  spannerMetadata &&
    (spannerMetadata[0] & careerBit) !== 0 &&
    spannerMetadata[3] === 10 &&
    spannerMetadata[4] === false,
  'Spanner must be career-compatible, one-handed and Main Hand',
);
assert.ok(
  rifleMetadata &&
    (rifleMetadata[0] & careerBit) !== 0 &&
    rifleMetadata[3] === 12 &&
    rifleMetadata[4] === false,
  'Rifle must be career-compatible, non-two-handed and Ranged Weapon',
);
assert.equal(models[expected.spanner.modelId]?.nifName, 'DW_Spanner_2H_T4_01');
assert.equal(models[expected.spanner.modelId]?.skeletonHeld, 2);
assert.equal(models[expected.spanner.modelId]?.skeletonStowed, 7);
assert.equal(models[expected.rifle.modelId]?.nifName, 'DW_Rifle_T4_05');
assert.equal(models[expected.rifle.modelId]?.skeletonHeld, 1);
assert.equal(models[expected.rifle.modelId]?.skeletonStowed, 8);
const rifleMatrix =
  'Rifle,14,7,7,7,7,7,7,7,7,7,7,7,7,7,7,7,24,21,23,2,32,31,19,1,1,38,35,36,37,39,40,34,17,26,_rest_lie,,,X,,';
const rifleMatrixRow = rifleMatrix.split(',');
const spannerMatrixRow =
  'Great Axe,4,8,8,3,8,8,10,1,1,2,25,26,11,29,4,7,24,21,1,1,32,31,19,1,1,38,35,36,37,39,40,34,17,26,_talk_no,X,X,X'.split(
    ',',
  );
assert.equal(
  Number(rifleMatrixRow[1]),
  models[expected.rifle.modelId].animMatrixId,
  'The source Rifle matrix row must match the Besieger Rifle animMatrixId',
);
assert.equal(
  rifleMatrixRow[2],
  '7',
  'Ranged slot column (off-kind 0) in Rifle matrix row must resolve wield ID 7',
);
assert.equal(
  Number(spannerMatrixRow[1]),
  models[expected.spanner.modelId].animMatrixId,
  'The source Great Axe matrix row must match the Besieger Spanner animMatrixId',
);
assert.equal(
  spannerMatrixRow[2],
  '8',
  'Main Hand/off-kind 0 in Great Axe matrix row must resolve wield ID 8',
);
const sourceRifleStance = 'ri';
const sourceMeleeStance = 'ga'; // Spanner model 4882 has animMatrixId 4; the Great Axe row column 2 is wield ID 8.

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const consoleErrors = [];
  const allBadResponses = [];
  const graphQLErrors = [];
  const besiegerRows = [];
  const metadataResponses = [];
  const equipmentResponses = [];
  const relevantFailures = [];
  const relevantBadResponses = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error')
      consoleErrors.push({ text: message.text(), url: message.location().url });
  });
  page.on('requestfailed', (request) => {
    if (
      /graphql|gear-preview|assets\.warol\.net\/live\/art\/equipment/i.test(
        request.url(),
      )
    )
      relevantFailures.push({
        url: request.url(),
        error: request.failure()?.errorText,
      });
  });
  page.on('response', async (response) => {
    const url = response.url();
    if (response.status() >= 400)
      allBadResponses.push({ url, status: response.status() });
    if (url.includes('/gear-preview/held-item-metadata.v1.json'))
      metadataResponses.push(response.status());
    if (
      response.status() >= 400 &&
      /graphql|gear-preview|assets\.warol\.net\/live\/art\/equipment/i.test(url)
    )
      relevantBadResponses.push({ url, status: response.status() });
    if (
      /assets\.warol\.net\/live\/art\/equipment\//i.test(url) &&
      url.toLowerCase().endsWith('.glb')
    )
      equipmentResponses.push({ url, status: response.status() });
    if (!url.includes('/graphql')) return;
    let operations = [];
    try {
      const body = response.request().postDataJSON();
      operations = Array.isArray(body) ? body : [body];
    } catch {
      return;
    }
    const operation = operations.find(
      (entry) => entry?.operationName === 'SearchGearPreviewBesiegerWeapons',
    );
    if (!operation) return;
    try {
      const value = await response.json();
      const payloads = Array.isArray(value) ? value : [value];
      const payload = payloads.find(
        (entry) => entry?.data?.items || entry?.errors?.length,
      );
      graphQLErrors.push(
        ...(payload?.errors ?? []).map((error) => error.message),
      );
      besiegerRows.push(
        ...(payload?.data?.items?.nodes ?? []).map((item) => ({
          id: String(item.id),
          name: item.name,
          slot: item.slot,
        })),
      );
    } catch {
      graphQLErrors.push('Besieger GraphQL response could not be parsed');
    }
  });

  try {
    await page.goto(
      `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0&rotate=0`,
      { waitUntil: 'domcontentloaded', timeout: 45_000 },
    );
    const canvas = page.locator('.gear-preview__scene-viewport canvas');
    await canvas.waitFor({ state: 'visible', timeout: 60_000 });
    await page.locator('#gear-career').selectOption('ENGINEER');
    const weaponSelect = page.locator('#gear-weapon-set-choice');
    await page.waitForFunction(
      () => {
        const select = document.querySelector('#gear-weapon-set-choice');
        const status =
          document.querySelector('.gear-preview__dresser [role="status"]')
            ?.textContent ?? '';
        return (
          document.querySelector('#gear-career')?.value === 'ENGINEER' &&
          select instanceof HTMLSelectElement &&
          !select.disabled &&
          select.value.startsWith('besieger-ENGINEER-') &&
          status.includes('Loaded the compatible Besieger weapon configuration')
        );
      },
      undefined,
      { timeout: 90_000 },
    );
    await page.waitForTimeout(1_500);

    const selectedValue = await weaponSelect.inputValue();
    const selectedLabel = (
      (await weaponSelect.locator('option:checked').textContent()) ?? ''
    ).trim();
    const slotLabels = await page
      .locator('.gear-preview__slot-select')
      .evaluateAll((buttons) =>
        buttons.map((button) => button.getAttribute('aria-label') ?? ''),
      );
    const mainLabel =
      slotLabels.find((label) => label.startsWith('Main Hand:')) ?? '';
    const offLabel =
      slotLabels.find((label) => label.startsWith('Off Hand:')) ?? '';
    const rangedLabel =
      slotLabels.find((label) => label.startsWith('Ranged:')) ?? '';
    const state = await page.evaluate(() =>
      new URLSearchParams(
        location.hash.replace(/^#gearpreview=/, ''),
      ).toString(),
    );
    const stateParams = new URLSearchParams(state);
    const presetOptions = await weaponSelect
      .locator('option')
      .evaluateAll((nodes) =>
        nodes
          .map((option) => ({
            value: option.value,
            label: option.textContent?.trim() ?? '',
          }))
          .filter((option) => option.value.startsWith('besieger-')),
      );
    const defaultIds =
      /^besieger-ENGINEER-(\d+)$/.exec(selectedValue)?.slice(1) ?? [];
    assert.ok(
      selectedLabel.startsWith('Besieger · ') &&
        selectedLabel.includes('Spanner'),
      `Unexpected Engineer default: ${selectedLabel}`,
    );
    assert.deepEqual(
      defaultIds,
      [expected.spanner.id],
      'The generic fallback default must identify the Spanner as its Main Hand item',
    );
    assert.ok(
      mainLabel.startsWith(`Main Hand: ${expected.spanner.name}.`),
      `Main Hand must show the Spanner: ${mainLabel}`,
    );
    assert.ok(
      rangedLabel.startsWith(`Ranged: ${expected.rifle.name}.`),
      `Ranged slot must show the Rifle: ${rangedLabel}`,
    );
    assert.ok(
      offLabel.includes('Empty'),
      `Engineer Besieger default must not occupy Off Hand: ${offLabel}`,
    );
    assert.equal(stateParams.get('item_MAIN_HAND'), expected.spanner.id);
    assert.equal(stateParams.get('item_RANGED_WEAPON'), expected.rifle.id);
    assert.equal(stateParams.get('item_OFF_HAND'), '0');

    const gpu = await canvas.evaluate((element) => {
      const gl = element.getContext('webgl2') || element.getContext('webgl');
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      return {
        version: gl?.getParameter(gl.VERSION),
        renderer: ext
          ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
          : gl?.getParameter(gl.RENDERER),
      };
    });
    assert.ok(
      gpu.renderer && !/swiftshader|software raster/i.test(gpu.renderer),
      `Hardware WebGL required: ${JSON.stringify(gpu)}`,
    );
    const canvasBounds = await canvas.boundingBox();
    assert.ok(canvasBounds, 'Character canvas must have visible bounds');
    const shots = {};
    const capture = async (name) => {
      await page.waitForTimeout(1_200);
      const filename = path.join(
        os.tmpdir(),
        `gear-preview-besieger-engineer-${name}.png`,
      );
      const image = await canvas.screenshot({ path: filename });
      const labels = await page
        .locator('.gear-preview__slot-select')
        .evaluateAll((buttons) =>
          buttons.map((button) => button.getAttribute('aria-label') ?? ''),
        );
      const resolvedStance = await stanceSelect.inputValue();
      const rangedDrawn =
        resolvedStance === sourceRifleStance &&
        resolvedStance !== sourceMeleeStance;
      const scene = await canvas.evaluate((element) => {
        const fiberKey = Object.keys(element).find((key) =>
          key.startsWith('__reactFiber$'),
        );
        const react = [];
        let canvasFiber;
        for (
          let current = fiberKey ? element[fiberKey] : null;
          current && react.length < 30;
          current = current.return
        ) {
          const type = current.type;
          if (type?.name === 'CanvasImpl') canvasFiber = current;
          react.push({
            name:
              type?.displayName ||
              type?.name ||
              (typeof type === 'string' ? type : typeof type),
            stateNodeType: current.stateNode?.constructor?.name,
            stateNodeKeys: current.stateNode
              ? Object.keys(current.stateNode).slice(0, 15)
              : [],
            propsKeys: current.memoizedProps
              ? Object.keys(current.memoizedProps).slice(0, 20)
              : [],
          });
        }
        const candidates = [...document.querySelectorAll('*')]
          .filter((candidate) =>
            Object.keys(candidate).some((key) => key.startsWith('__r3f')),
          )
          .map((candidate) => ({
            tag: candidate.tagName,
            className: candidate.className,
            keys: Object.keys(candidate).filter((key) =>
              key.startsWith('__r3f'),
            ),
          }));
        const hooks = [];
        let world;
        for (let hook = canvasFiber?.memoizedState; hook; hook = hook.next) {
          const value = hook.memoizedState;
          const refValue = value?.current;
          hooks.push({
            valueType: value?.constructor?.name,
            keys:
              value && typeof value === 'object'
                ? Object.keys(value).slice(0, 10)
                : [],
            refType: refValue?.constructor?.name,
            refKeys:
              refValue && typeof refValue === 'object'
                ? Object.keys(refValue).slice(0, 14)
                : [],
          });
          world ??=
            value?.getState?.().scene ??
            value?.get?.()?.scene ??
            value?.scene ??
            refValue?.getState?.().scene ??
            refValue?.get?.()?.scene ??
            refValue?.scene;
        }
        if (!world)
          return {
            available: false,
            canvasKeys: Object.keys(element),
            r3fCandidates: candidates,
            hooks,
          };
        world.updateMatrixWorld(true);
        const roots = [];
        world.traverse((node) => {
          if (node.name !== 'Root') return;
          const path = [];
          for (let current = node; current; current = current.parent)
            path.unshift(current.name || current.type);
          roots.push({
            parent: node.parent?.name || node.parent?.type || null,
            path,
            worldPosition: [
              node.matrixWorld.elements[12],
              node.matrixWorld.elements[13],
              node.matrixWorld.elements[14],
            ],
          });
        });
        return { available: true, roots };
      });
      shots[name] = {
        filename,
        sha256: crypto.createHash('sha256').update(image).digest('hex'),
        resolvedStance,
        rangedDrawn,
        slotLabels: labels,
        scene,
      };
    };
    const stanceSelect = page.locator('#gear-stance');
    if (!(await stanceSelect.isVisible()))
      await page
        .locator('details.gear-preview__dresser-section')
        .filter({ hasText: 'Backdrop and view' })
        .locator('summary')
        .click();
    await page.waitForFunction(
      () => {
        const select = document.querySelector('#gear-stance');
        return select instanceof HTMLSelectElement && !select.disabled;
      },
      undefined,
      { timeout: 30_000 },
    );
    const stanceValues = await stanceSelect
      .locator('option')
      .evaluateAll((nodes) => nodes.map((option) => option.value));
    assert.ok(
      stanceValues.includes('ar') &&
        stanceValues.includes('hw') &&
        stanceValues.includes(sourceRifleStance),
      `Engineer must expose archery/melee/Rifle stances: ${stanceValues.join(',')}`,
    );
    const dragX = canvasBounds.height * 0.45;
    const dragY = canvasBounds.y + canvasBounds.height * 0.5;
    const startX = canvasBounds.x + canvasBounds.width * 0.5;
    const rotateToRear = async () => {
      await page.mouse.move(startX, dragY);
      await page.mouse.down();
      await page.mouse.move(startX + dragX, dragY, { steps: 8 });
      await page.mouse.up();
      await page.waitForTimeout(500);
    };
    await stanceSelect.selectOption(sourceRifleStance);
    await page.waitForFunction(
      (stance) =>
        new URLSearchParams(location.hash.replace(/^#gearpreview=/, '')).get(
          'stance',
        ) === stance,
      sourceRifleStance,
    );
    await capture('rifle-front');
    await rotateToRear();
    await capture('rifle-rear');
    await page.mouse.move(startX + dragX, dragY);
    await page.mouse.down();
    await page.mouse.move(startX, dragY, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(500);
    await stanceSelect.selectOption('hw');
    await page.waitForFunction(
      () =>
        new URLSearchParams(location.hash.replace(/^#gearpreview=/, '')).get(
          'stance',
        ) === 'hw',
    );
    await capture('melee-front');
    await rotateToRear();
    await capture('melee-rear');
    await page.mouse.move(startX + dragX, dragY);
    await page.mouse.down();
    await page.mouse.move(startX, dragY, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(500);
    await stanceSelect.selectOption('ar');
    await page.waitForFunction(
      () =>
        new URLSearchParams(location.hash.replace(/^#gearpreview=/, '')).get(
          'stance',
        ) === 'ar',
    );
    await capture('archery-front');

    const rangedState = (stance) => ({
      resolvedStance: stance,
      stanceOptions: stanceValues,
      mainHandStance: sourceMeleeStance,
      rangedItemStance: sourceRifleStance,
      rangedDrawn: stance === sourceRifleStance && stance !== sourceMeleeStance,
      expectedRifleParent:
        stance === sourceRifleStance ? 'Attach_Mainhand' : 'Stow_BackR',
    });

    const actualRows = [
      ...new Map(besiegerRows.map((item) => [item.id, item])).values(),
    ];
    const result = {
      worktree: root,
      head: execFileSync('git', ['rev-parse', 'HEAD'], {
        cwd: root,
        encoding: 'utf8',
      }).trim(),
      career: await page.locator('#gear-career').inputValue(),
      sourceCatalogue: {
        complete: catalogue.complete,
        sourceRevision: catalogue.sourceRevision,
        generatedAt: catalogue.generatedAt,
      },
      authoritativeSearchRows: actualRows,
      autoPreset: {
        value: selectedValue,
        label: selectedLabel,
        itemIds: defaultIds,
        mainLabel,
        offLabel,
        rangedLabel,
        presetOptions,
      },
      handedness: {
        engineerCareerBit: careerBit,
        spanner: spannerMetadata,
        rifle: rifleMetadata,
        spannerHeldModel: models[expected.spanner.modelId],
        rifleHeldModel: models[expected.rifle.modelId],
        sourceMatrixRow: rifleMatrix,
        sourceMatrixRangedCell: rifleMatrixRow[2],
        resolvedStances: {
          ri: rangedState('ri'),
          hw: rangedState('hw'),
          ar: rangedState('ar'),
        },
      },
      shareState: stateParams.toString(),
      finalStance: await stanceSelect.inputValue(),
      gpu,
      screenshots: shots,
      metadataResponses,
      equipmentResponses,
      pageErrors,
      consoleErrors,
      allBadResponses,
      graphQLErrors,
      relevantFailures,
      relevantBadResponses,
    };
    console.log(
      JSON.stringify(
        {
          worktree: result.worktree,
          head: result.head,
          career: result.career,
          sourceCatalogue: result.sourceCatalogue,
          authoritativeSearchRows: actualRows,
          autoPreset: result.autoPreset,
          shareState: result.shareState,
          handedness: {
            engineerCareerBit: result.handedness.engineerCareerBit,
            spanner: result.handedness.spanner,
            rifle: result.handedness.rifle,
            spannerHeldModel: result.handedness.spannerHeldModel,
            rifleHeldModel: result.handedness.rifleHeldModel,
            sourceMatrixRow: result.handedness.sourceMatrixRow,
            sourceMatrixRangedCell: result.handedness.sourceMatrixRangedCell,
            stanceOptions: stanceValues,
            resolvedStances: Object.fromEntries(
              Object.entries(result.handedness.resolvedStances).map(
                ([stance, data]) => [
                  stance,
                  {
                    resolvedStance: data.resolvedStance,
                    mainHandStance: data.mainHandStance,
                    rangedItemStance: data.rangedItemStance,
                    rangedDrawn: data.rangedDrawn,
                    expectedRifleParent: data.expectedRifleParent,
                  },
                ],
              ),
            ),
          },
          gpu: result.gpu,
          screenshots: Object.fromEntries(
            Object.entries(shots).map(([name, shot]) => [
              name,
              {
                filename: shot.filename,
                sha256: shot.sha256,
                resolvedStance: shot.resolvedStance,
                rangedDrawn: shot.rangedDrawn,
                scene: {
                  available: shot.scene.available,
                  roots: shot.scene.roots?.map((node) => ({
                    parent: node.parent,
                    tail: node.path.slice(-4),
                    worldPosition: node.worldPosition,
                  })),
                },
              },
            ]),
          ),
          metadataResponses,
          equipmentResponses,
          pageErrors,
          consoleErrors,
          allBadResponses,
          graphQLErrors,
          relevantFailures,
          relevantBadResponses,
        },
        null,
        2,
      ),
    );

    assert.ok(
      actualRows.some(
        (item) => item.id === expected.spanner.id && item.slot === 'MAIN_HAND',
      ),
    );
    assert.ok(
      actualRows.some(
        (item) =>
          item.id === expected.rifle.id && item.slot === 'RANGED_WEAPON',
      ),
    );
    assert.ok(
      metadataResponses.includes(200),
      'Held item metadata must load successfully',
    );
    assert.ok(
      equipmentResponses.some(
        ({ url, status }) =>
          url
            .toLowerCase()
            .endsWith(
              `${models[expected.spanner.modelId].nifName.toLowerCase()}.glb`,
            ) && status === 200,
      ),
      'Spanner model must return 200',
    );
    assert.ok(
      equipmentResponses.some(
        ({ url, status }) =>
          url
            .toLowerCase()
            .endsWith(
              `${models[expected.rifle.modelId].nifName.toLowerCase()}.glb`,
            ) && status === 200,
      ),
      'Rifle model must return 200',
    );
    assert.notEqual(
      shots['rifle-front'].sha256,
      shots['rifle-rear'].sha256,
      'Rifle front and rear renders must differ',
    );
    assert.notEqual(
      shots['melee-front'].sha256,
      shots['melee-rear'].sha256,
      'Melee front and rear renders must differ',
    );
    assert.notEqual(
      shots['rifle-front'].sha256,
      shots['melee-front'].sha256,
      'Rifle drawn and melee stowed renders must differ',
    );
    for (const key of ['rifle-front', 'rifle-rear']) {
      assert.ok(
        shots[key].scene.available,
        `Three.js scene must be inspectable for ${key}`,
      );
      assert.ok(
        shots[key].scene.roots.some(
          (node) => node.parent === 'Attach_Mainhand',
        ),
        `Drawn Rifle Root must parent to Attach_Mainhand in ${key}: ${JSON.stringify(shots[key].scene.roots)}`,
      );
    }
    for (const key of ['melee-front', 'melee-rear', 'archery-front']) {
      assert.ok(
        shots[key].scene.available,
        `Three.js scene must be inspectable for ${key}`,
      );
      assert.ok(
        shots[key].scene.roots.some((node) => node.parent === 'Stow_BackR'),
        `Stowed Rifle Root must parent to Stow_BackR in ${key}: ${JSON.stringify(shots[key].scene.roots)}`,
      );
    }
    assert.equal(pageErrors.length, 0);
    assert.equal(graphQLErrors.length, 0);
    assert.equal(relevantFailures.length, 0);
    assert.equal(relevantBadResponses.length, 0);
  } finally {
    await page.close().catch(() => {});
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
