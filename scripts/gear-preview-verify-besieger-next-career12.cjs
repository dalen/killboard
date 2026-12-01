const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.resolve(__dirname, '..');
const baseUrl = 'http://127.0.0.1:4188';
const career = 'SLAYER';
const catalogue = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/catalogues/v1/SLAYER.json'),
    'utf8',
  ),
);
const metadata = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/held-item-metadata.v1.json'),
    'utf8',
  ),
).items;
const models = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/held-models.json'),
    'utf8',
  ),
).models;
const sourceItems = catalogue.weapons.filter((item) =>
  ['22003', '22005'].includes(item.id),
);
const candidates = sourceItems.filter((item) => item.id === '22005');
const careerBit = 1 << (2 - 1);
const serverOutput = [];
let server;
let serverExit;

assert.ok(catalogue.complete, 'Slayer compact catalogue must be complete');
assert.deepEqual(
  sourceItems.map((item) => [item.id, item.name, item.slot, item.modelId]),
  [
    ['22003', 'Axe of the Besieger', 'EITHER_HAND', 9128],
    ['22005', 'Waraxe of the Besieger', 'MAIN_HAND', 4867],
  ],
);
assert.deepEqual(
  candidates.map((item) => [item.id, item.name, item.slot, item.modelId]),
  [['22005', 'Waraxe of the Besieger', 'MAIN_HAND', 4867]],
);
assert.ok(
  sourceItems[0].careerRestriction.includes(career) &&
    sourceItems[0].raceRestriction.includes('DWARF'),
);
assert.ok(
  (metadata[sourceItems[0].id]?.[0] & careerBit) !== 0 &&
    metadata[sourceItems[0].id]?.[4] === false,
  'Axe is a source-compatible one-handed EITHER_HAND candidate',
);
for (const item of candidates) {
  assert.ok(
    item.careerRestriction.includes(career) &&
      item.raceRestriction.includes('DWARF'),
    `${item.name} must be career/race compatible`,
  );
  assert.ok(
    (metadata[item.id]?.[0] & careerBit) !== 0 &&
      metadata[item.id]?.[3] === 10 &&
      metadata[item.id]?.[4] === true,
    `${item.name} must be a source-compatible two-handed Main Hand item`,
  );
  assert.equal(models[item.modelId]?.animMatrixId, 4);
  assert.equal(models[item.modelId]?.skeletonHeld, 2);
  assert.equal(models[item.modelId]?.skeletonStowed, 7);
}
assert.equal(models[9128].nifName, 'DW_axe_1H_T4_05');
assert.equal(models[4867].nifName, 'DW_Axe_2H_T4_03');

async function startServer() {
  const vitePath = path.join(root, 'node_modules/vite/bin/vite.js');
  assert.ok(fs.existsSync(vitePath), `Vite executable missing: ${vitePath}`);
  server = spawn(
    process.execPath,
    [vitePath, '--host', '127.0.0.1', '--port', '4188', '--strictPort'],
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
  for (let i = 0; i < 80; i += 1) {
    if (server.exitCode !== null)
      throw new Error(`Vite exited before startup: ${serverOutput.join('')}`);
    try {
      if ((await fetch(`${baseUrl}/`)).ok) return;
    } catch {
      /* Wait for Vite startup. */
    }
    await delay(250);
  }
  throw new Error(`Vite startup timeout: ${serverOutput.join('')}`);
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

async function verify(browser) {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const consoleErrors = [];
  const graphQLErrors = [];
  const requestFailures = [];
  const badResponses = [];
  const besiegerRows = [];
  const equipmentResponses = [];
  const baseModelResponses = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('requestfailed', (request) =>
    requestFailures.push({
      url: request.url(),
      error: request.failure()?.errorText,
    }),
  );
  page.on('response', async (response) => {
    const url = response.url();
    if (response.status() >= 400)
      badResponses.push({ url, status: response.status() });
    const npc = url.match(/\/npcs\/(\d+)\.glb(?:\?|$)/i);
    if (npc)
      baseModelResponses.push({ id: npc[1], url, status: response.status() });
    if (/\/art\/equipment\/.*\.glb(?:\?|$)/i.test(url))
      equipmentResponses.push({ url, status: response.status() });
    if (!url.includes('/graphql')) return;
    let operations;
    try {
      const body = response.request().postDataJSON();
      operations = Array.isArray(body) ? body : [body];
    } catch {
      return;
    }
    if (
      !operations.some(
        (entry) =>
          entry?.operationName === 'SearchGearPreviewBesiegerWeapons' &&
          entry.variables?.career === career,
      )
    )
      return;
    try {
      const body = await response.json();
      const payloads = Array.isArray(body) ? body : [body];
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
      graphQLErrors.push('Besieger search response could not be parsed');
    }
  });

  try {
    await page.goto(
      `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0&rotate=0`,
      { waitUntil: 'domcontentloaded', timeout: 45_000 },
    );
    const canvas = page.locator('.gear-preview__scene-viewport canvas');
    await canvas.waitFor({ state: 'visible', timeout: 60_000 });
    await page.locator('#gear-career').selectOption(career);
    const weaponSelect = page.locator('#gear-weapon-set-choice');
    await page.waitForFunction(
      () => {
        const select = document.querySelector('#gear-weapon-set-choice');
        const status =
          document.querySelector('.gear-preview__dresser [role="status"]')
            ?.textContent ?? '';
        return (
          document.querySelector('#gear-career')?.value === 'SLAYER' &&
          select instanceof HTMLSelectElement &&
          !select.disabled &&
          select.value === 'besieger-SLAYER-22005' &&
          status.includes('Loaded the compatible Besieger weapon configuration')
        );
      },
      undefined,
      { timeout: 90_000 },
    );
    await page.waitForTimeout(1_100);

    const uniqueRows = [
      ...new Map(besiegerRows.map((item) => [item.id, item])).values(),
    ];
    assert.deepEqual(
      uniqueRows.map((item) => [item.id, item.slot]).sort(),
      sourceItems.map((item) => [item.id, item.slot]).sort(),
      'Live Besieger query must agree with both source-backed Slayer weapon rows',
    );
    const sourceTwoHandedRows = uniqueRows.filter((row) => {
      const item = catalogue.weapons.find((entry) => entry.id === row.id);
      return (
        item &&
        (metadata[item.id]?.[0] & careerBit) !== 0 &&
        metadata[item.id]?.[4] === true &&
        ['MAIN_HAND', 'EITHER_HAND'].includes(item.slot)
      );
    });
    assert.deepEqual(
      [...sourceTwoHandedRows.map((item) => item.id)].sort(),
      [...candidates.map((item) => item.id)].sort(),
      'Live Besieger search should expose the source-backed Slayer 2H item',
    );
    const expectedDefaultId = sourceTwoHandedRows[0]?.id;
    assert.ok(
      expectedDefaultId,
      'No source-compatible two-handed Besieger candidate exists for Slayer',
    );
    const selectedValue = await weaponSelect.inputValue();
    const selectedLabel = (
      (await weaponSelect.locator('option:checked').textContent()) ?? ''
    ).trim();
    assert.equal(
      selectedValue,
      `besieger-SLAYER-${expectedDefaultId}`,
      `Automatic no-pair fallback should select the first source-compatible 2H candidate: ${selectedValue}`,
    );
    const selectedItem = catalogue.weapons.find(
      (item) => item.id === expectedDefaultId,
    );
    assert.ok(
      selectedLabel.startsWith('Besieger · 2h ') &&
        selectedLabel.includes(selectedItem.name),
      `Unexpected Slayer preset label: ${selectedLabel}`,
    );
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
    assert.deepEqual(
      presetOptions.map((option) => option.value).sort(),
      candidates.map((item) => `besieger-SLAYER-${item.id}`).sort(),
      'Slayer should expose the 2H item without fabricating a pair from a single 1H EITHER_HAND item',
    );

    const labels = await page
      .locator('.gear-preview__slot-select')
      .evaluateAll((buttons) =>
        buttons.map((button) => button.getAttribute('aria-label') ?? ''),
      );
    const mainLabel =
      labels.find((label) => label.startsWith('Main Hand:')) ?? '';
    const offLabel =
      labels.find((label) => label.startsWith('Off Hand:')) ?? '';
    const rangedLabel =
      labels.find((label) => label.startsWith('Ranged:')) ?? '';
    assert.ok(
      mainLabel.startsWith(`Main Hand: ${selectedItem.name}.`),
      `Wrong Main Hand slot: ${mainLabel}`,
    );
    assert.ok(
      offLabel.includes('Empty'),
      `Two-handed axe should leave Off Hand empty: ${offLabel}`,
    );
    assert.ok(
      rangedLabel.includes('Empty'),
      `Unexpected ranged item: ${rangedLabel}`,
    );

    const stanceSelect = page.locator('#gear-stance');
    if (!(await stanceSelect.isVisible())) {
      await page
        .locator('details.gear-preview__dresser-section')
        .filter({ hasText: 'Backdrop and view' })
        .locator('summary')
        .click();
    }
    await page.waitForFunction(
      () => {
        const select = document.querySelector('#gear-stance');
        return select instanceof HTMLSelectElement && !select.disabled;
      },
      undefined,
      { timeout: 30_000 },
    );
    const stanceOptions = await stanceSelect
      .locator('option')
      .evaluateAll((nodes) => nodes.map((option) => option.value));
    const stance = await stanceSelect.inputValue();
    assert.ok(
      stance && stance !== 'un' && stanceOptions.includes(stance),
      `Expected a source-available 2H axe stance for the selected Slayer item: ${JSON.stringify({ stance, stanceOptions })}`,
    );
    const animation = await page.locator('#gear-animation').inputValue();
    const speed = await page.locator('#gear-speed').inputValue();
    assert.ok(
      animation && Number(speed) === 1,
      `Pose/speed missing: ${JSON.stringify({ animation, speed })}`,
    );
    const shareState = new URLSearchParams(
      await page.evaluate(() => location.hash.replace(/^#gearpreview=/, '')),
    );
    assert.equal(shareState.get('item_MAIN_HAND'), expectedDefaultId);
    assert.ok(['0', '', null].includes(shareState.get('item_OFF_HAND')));
    assert.ok(['0', '', null].includes(shareState.get('item_RANGED_WEAPON')));
    assert.equal(shareState.get('stance'), stance);

    const gpu = await canvas.evaluate((element) => {
      const gl = element.getContext('webgl2') || element.getContext('webgl');
      const extension = gl?.getExtension('WEBGL_debug_renderer_info');
      return {
        version: gl?.getParameter(gl.VERSION),
        renderer: extension
          ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL)
          : gl?.getParameter(gl.RENDERER),
      };
    });
    assert.ok(
      gpu.renderer && !/swiftshader|software raster/i.test(gpu.renderer),
      `Hardware WebGL required: ${JSON.stringify(gpu)}`,
    );
    const bounds = await canvas.boundingBox();
    assert.ok(bounds, 'Slayer character canvas is unavailable');
    const screenshots = {};
    const capture = async (facing) => {
      await page.waitForTimeout(900);
      const file = path.join(
        os.tmpdir(),
        `gear-preview-besieger-slayer-${facing}.png`,
      );
      const pixels = await canvas.screenshot({ path: file });
      screenshots[facing] = {
        file,
        sha256: crypto.createHash('sha256').update(pixels).digest('hex'),
      };
    };
    const dragX = bounds.height * 0.45;
    const dragY = bounds.y + bounds.height / 2;
    const startX = bounds.x + bounds.width / 2;
    await capture('front');
    await page.mouse.move(startX, dragY);
    await page.mouse.down();
    await page.mouse.move(startX + dragX, dragY, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(400);
    await capture('rear');
    assert.notEqual(
      screenshots.front.sha256,
      screenshots.rear.sha256,
      'Front and rear captures must differ',
    );

    assert.ok(
      equipmentResponses.some(
        (response) =>
          response.status === 200 &&
          response.url
            .toLowerCase()
            .endsWith(
              `${models[selectedItem.modelId].nifName.toLowerCase()}.glb`,
            ),
      ),
      'Selected Slayer 2H weapon model did not return 200',
    );
    assert.ok(
      baseModelResponses.some((response) => response.status === 200),
      `No player base model loaded: ${JSON.stringify(baseModelResponses)}`,
    );
    const knownMissingSlayerHairErrors = pageErrors.filter(
      (error) =>
        error.includes('/dw_base_hair_sl_c_01/dwm.glb') &&
        error.includes('404'),
    );
    const unexpectedPageErrors = pageErrors.filter(
      (error) => !knownMissingSlayerHairErrors.includes(error),
    );
    assert.equal(
      knownMissingSlayerHairErrors.length,
      1,
      `Expected the previously documented missing Slayer hair asset to be the only page error: ${JSON.stringify(pageErrors)}`,
    );
    assert.equal(
      unexpectedPageErrors.length,
      0,
      `Unexpected page errors: ${JSON.stringify(unexpectedPageErrors)}`,
    );
    assert.equal(
      graphQLErrors.length,
      0,
      `GraphQL errors: ${JSON.stringify(graphQLErrors)}`,
    );
    const relevantFailures = requestFailures.filter((entry) =>
      /graphql|gear-preview|assets\.warol\.net\/live\/art\/equipment/i.test(
        entry.url,
      ),
    );
    const relevantBad = badResponses.filter((entry) =>
      /graphql|gear-preview\/held-item-metadata|assets\.warol\.net\/live\/art\/equipment/i.test(
        entry.url,
      ),
    );
    assert.equal(
      relevantFailures.length,
      0,
      `Relevant failed requests: ${JSON.stringify(relevantFailures)}`,
    );
    assert.equal(
      relevantBad.length,
      0,
      `Relevant HTTP failures: ${JSON.stringify(relevantBad)}`,
    );

    console.log(
      JSON.stringify(
        {
          head: require('node:child_process')
            .execFileSync('git', ['rev-parse', 'HEAD'], {
              cwd: root,
              encoding: 'utf8',
            })
            .trim(),
          career,
          sourceCatalogue: {
            complete: catalogue.complete,
            sourceRevision: catalogue.sourceRevision,
            generatedAt: catalogue.generatedAt,
          },
          authoritativeRows: uniqueRows,
          automaticPreset: {
            value: selectedValue,
            label: selectedLabel,
            expectedDefaultId,
            mainLabel,
            offLabel,
            rangedLabel,
            options: presetOptions,
          },
          sourceHandedness: {
            careerLineId: 2,
            careerBit,
            allSourceRows: sourceItems.map((item) => ({
              id: item.id,
              slot: item.slot,
              metadata: metadata[item.id],
              model: models[item.modelId],
            })),
          },
          shareState: shareState.toString(),
          stance,
          stanceOptions,
          animation,
          speed,
          gpu,
          baseModelResponses,
          equipmentResponses,
          screenshots,
          pageErrors,
          knownMissingSlayerHairErrors,
          unexpectedPageErrors,
          consoleErrors,
          graphQLErrors,
          requestFailures,
          badResponses,
        },
        null,
        2,
      ),
    );
    if (consoleErrors.length)
      console.log(
        `Browser console errors (inspect): ${JSON.stringify(consoleErrors)}`,
      );
  } finally {
    await page.close().catch(() => {});
  }
}

(async () => {
  await startServer();
  await withGearPreviewBrowser(verify);
})()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await stopServer();
  });
