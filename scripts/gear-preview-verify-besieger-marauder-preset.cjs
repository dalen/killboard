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
const catalogue = json('catalogues/v1/MARAUDER.json');
const metadata = json('held-item-metadata.v1.json').items;
const models = json('held-models.json').models;
const expected = {
  main: catalogue.weapons.find((item) => item.id === '22033'),
  off: catalogue.weapons.find((item) => item.id === '22034'),
};
const careerBit = 1 << (14 - 1);
const dualWieldMatrixRow =
  'Hand Weapon,1,2,13,2,2,2,10,2,2,2,2,26,11,29,4,7,15,21,31,5,33,31,19,1,1,38,35,36,37,39,40,34,17,26,_talk_beg,,,X'.split(
    ',',
  );
const expectedPairStance = 'dw'; // anim_matrix.csv: Hand Weapon matrix 1 + off-kind 1 => wield ID 13; GearPreview maps 13 to dw.
assert.ok(
  catalogue.complete,
  'Marauder compact career catalogue must be complete',
);
assert.ok(
  expected.main && expected.off,
  'Marauder Besieger weapons must exist in the source-backed catalogue',
);
assert.deepEqual(
  [expected.main.name, expected.main.slot, expected.main.modelId],
  ['Chaosaxe of the Besieger', 'EITHER_HAND', 8960],
);
assert.deepEqual(
  [expected.off.name, expected.off.slot, expected.off.modelId],
  ['Crusher of the Besieger', 'EITHER_HAND', 8860],
);
assert.ok(
  expected.main.careerRestriction.includes('MARAUDER') &&
    expected.off.careerRestriction.includes('MARAUDER'),
);
const mainMetadata = metadata[expected.main.id];
const offMetadata = metadata[expected.off.id];
assert.ok(
  mainMetadata &&
    (mainMetadata[0] & careerBit) !== 0 &&
    mainMetadata[3] === 13 &&
    mainMetadata[4] === false,
  'Chaosaxe must be career-compatible, one-handed Either Hand',
);
assert.ok(
  offMetadata &&
    (offMetadata[0] & careerBit) !== 0 &&
    offMetadata[3] === 13 &&
    offMetadata[4] === false,
  'Crusher must be career-compatible, one-handed Either Hand',
);
assert.equal(models[expected.main.modelId]?.nifName, 'CH_Axe_1H_T4_05');
assert.equal(models[expected.main.modelId]?.skeletonHeld, 0);
assert.equal(models[expected.off.modelId]?.nifName, 'CH_Mace_1H_T4_02');
assert.equal(models[expected.off.modelId]?.skeletonHeld, 0);
assert.equal(models[expected.off.modelId]?.skeletonStowed, 0);
assert.equal(
  Number(dualWieldMatrixRow[1]),
  models[expected.main.modelId].animMatrixId,
);
assert.equal(
  models[expected.main.modelId].animMatrixId,
  models[expected.off.modelId].animMatrixId,
  'The source matrix must treat the identical axe/mace weapon kinds as a dual-wield pair',
);
assert.equal(
  dualWieldMatrixRow[3],
  '13',
  'Hand Weapon matrix for off-kind 1 must resolve wield ID 13 (Dual Wield)',
);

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
    await page.locator('#gear-career').selectOption('MARAUDER');
    const weaponSelect = page.locator('#gear-weapon-set-choice');
    await page.waitForFunction(
      () => {
        const select = document.querySelector('#gear-weapon-set-choice');
        const status =
          document.querySelector('.gear-preview__dresser [role="status"]')
            ?.textContent ?? '';
        return (
          document.querySelector('#gear-career')?.value === 'MARAUDER' &&
          select instanceof HTMLSelectElement &&
          !select.disabled &&
          select.value.startsWith('besieger-MARAUDER-') &&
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
      /^besieger-MARAUDER-(\d+)-(\d+)$/.exec(selectedValue)?.slice(1) ?? [];
    assert.ok(
      selectedLabel.startsWith('Besieger · 1h ') &&
        selectedLabel.includes('Chaosaxe') &&
        selectedLabel.includes('Crusher'),
      `Unexpected Marauder default: ${selectedLabel}`,
    );
    assert.deepEqual(
      defaultIds,
      [expected.main.id, expected.off.id],
      'Automatic default must select the Chaosaxe + Crusher one-handed pair',
    );
    assert.ok(
      mainLabel.startsWith(`Main Hand: ${expected.main.name}.`),
      `Main Hand must show Chaosaxe: ${mainLabel}`,
    );
    assert.ok(
      offLabel.startsWith(`Off Hand: ${expected.off.name}.`),
      `Off Hand must show Crusher: ${offLabel}`,
    );
    assert.ok(
      rangedLabel.includes('Empty'),
      `Marauder default must not fill Ranged: ${rangedLabel}`,
    );
    assert.equal(stateParams.get('item_MAIN_HAND'), expected.main.id);
    assert.equal(stateParams.get('item_OFF_HAND'), expected.off.id);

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
    const capture = async (facing) => {
      await page.waitForTimeout(1_200);
      const filename = path.join(
        os.tmpdir(),
        `gear-preview-besieger-marauder-${facing}.png`,
      );
      const image = await canvas.screenshot({ path: filename });
      const labels = await page
        .locator('.gear-preview__slot-select')
        .evaluateAll((buttons) =>
          buttons.map((button) => button.getAttribute('aria-label') ?? ''),
        );
      return {
        filename,
        sha256: crypto.createHash('sha256').update(image).digest('hex'),
        slotLabels: labels,
      };
    };
    const dragX = canvasBounds.height * 0.45;
    const dragY = canvasBounds.y + canvasBounds.height * 0.5;
    const startX = canvasBounds.x + canvasBounds.width * 0.5;
    const rotate = async (direction) => {
      await page.mouse.move(startX, dragY);
      await page.mouse.down();
      await page.mouse.move(startX + direction * dragX, dragY, { steps: 8 });
      await page.mouse.up();
      await page.waitForTimeout(500);
    };
    const stanceSelect = page.locator('#gear-stance');
    if (!(await stanceSelect.isVisible()))
      await page
        .locator('details.gear-preview__dresser-section')
        .filter({ hasText: 'Backdrop and view' })
        .locator('summary')
        .click();
    await page.waitForFunction(
      () =>
        document.querySelector('#gear-stance') instanceof HTMLSelectElement &&
        !document.querySelector('#gear-stance').disabled,
      undefined,
      { timeout: 30_000 },
    );
    const stanceValues = await stanceSelect
      .locator('option')
      .evaluateAll((nodes) => nodes.map((option) => option.value));
    assert.ok(
      stanceValues.includes(expectedPairStance),
      `Marauder must expose the source-defined dual-wield stance ${expectedPairStance}: ${stanceValues.join(',')}`,
    );
    await stanceSelect.selectOption(expectedPairStance);
    await page.waitForFunction(
      (expected) =>
        new URLSearchParams(location.hash.replace(/^#gearpreview=/, '')).get(
          'stance',
        ) === expected,
      expectedPairStance,
      { timeout: 15_000 },
    );
    const stance = await stanceSelect.inputValue();
    const front = await capture('front');
    await rotate(1);
    const rear = await capture('rear');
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
        careerBit,
        chaosaxe: mainMetadata,
        crusher: offMetadata,
        chaosaxeHeldModel: models[expected.main.modelId],
        crusherHeldModel: models[expected.off.modelId],
        sourceDualWieldMatrixRow: dualWieldMatrixRow.join(','),
        sourceOffKindCell: dualWieldMatrixRow[3],
        expectedPairStance,
      },
      shareState: stateParams.toString(),
      stance,
      gpu,
      screenshots: { front, rear },
      metadataResponses,
      equipmentResponses,
      pageErrors,
      consoleErrors,
      allBadResponses,
      graphQLErrors,
      relevantFailures,
      relevantBadResponses,
    };
    console.log(JSON.stringify(result, null, 2));
    assert.ok(
      actualRows.some(
        (item) => item.id === expected.main.id && item.slot === 'EITHER_HAND',
      ),
    );
    assert.ok(
      actualRows.some(
        (item) => item.id === expected.off.id && item.slot === 'EITHER_HAND',
      ),
    );
    assert.ok(metadataResponses.includes(200));
    for (const model of [
      models[expected.main.modelId],
      models[expected.off.modelId],
    ]) {
      assert.ok(
        equipmentResponses.some(
          ({ url, status }) =>
            url.toLowerCase().endsWith(`${model.nifName.toLowerCase()}.glb`) &&
            status === 200,
        ),
        `${model.nifName} must return 200`,
      );
    }
    assert.notEqual(
      front.sha256,
      rear.sha256,
      'Front and rear renders must differ',
    );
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
