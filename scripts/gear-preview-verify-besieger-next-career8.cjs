const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.resolve(__dirname, '..');
const baseUrl = 'http://127.0.0.1:4207';
const career = 'DISCIPLE_OF_KHAINE';
const catalogue = JSON.parse(
  fs.readFileSync(
    path.join(
      root,
      'public/gear-preview/catalogues/v1/DISCIPLE_OF_KHAINE.json',
    ),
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
const sourceIds = ['22048', '22051', '22052', '22053'];
const sourceItems = catalogue.weapons.filter((item) =>
  sourceIds.includes(item.id),
);
const byId = Object.fromEntries(sourceItems.map((item) => [item.id, item]));
const careerBit = 1 << (23 - 1);
const validPairs = new Set([
  '22048-22051',
  '22048-22052',
  '22048-22053',
  '22051-22048',
  '22051-22052',
  '22051-22053',
]);
const serverOutput = [];
let server;
let serverExit;

assert.ok(
  catalogue.complete,
  'Disciple of Khaine compact catalogue must be complete',
);
assert.deepEqual(
  sourceItems.map((item) => [item.id, item.name, item.slot, item.modelId]),
  [
    ['22048', 'Xiphos of the Besieger', 'EITHER_HAND', 8764],
    ['22051', 'Painblade of the Besieger', 'EITHER_HAND', 8764],
    ['22052', 'Chalice of the Besieger', 'OFF_HAND', 8727],
    ['22053', 'Blood Ward of the Besieger', 'OFF_HAND', 10049],
  ],
);
for (const item of sourceItems) {
  assert.ok(
    item.careerRestriction.includes(career) &&
      item.raceRestriction.includes('DARK_ELF'),
    `${item.name} source career/race restrictions mismatch`,
  );
  assert.ok(
    (metadata[item.id]?.[0] & careerBit) !== 0,
    `${item.name} does not carry the source DOK career bit`,
  );
  assert.equal(
    metadata[item.id]?.[4],
    false,
    `${item.name} must be one-handed`,
  );
}
assert.deepEqual(
  [
    metadata['22048'][3],
    metadata['22051'][3],
    metadata['22052'][3],
    metadata['22053'][3],
  ],
  [13, 13, 11, 11],
);
assert.equal(
  models[8727].skeletonHeld,
  2,
  'Chalice must use its source-held node',
);
assert.equal(
  models[8727].skeletonStowed,
  5,
  'Chalice must use its source-stowed node',
);
assert.equal(
  models[10049].skeletonHeld,
  3,
  'Blood Ward must use the source shield held node',
);

async function startServer() {
  const vitePath = path.join(root, 'node_modules/vite/bin/vite.js');
  assert.ok(fs.existsSync(vitePath), `Vite executable missing: ${vitePath}`);
  server = spawn(
    process.execPath,
    [vitePath, '--host', '127.0.0.1', '--port', '4207', '--strictPort'],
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
          document.querySelector('#gear-career')?.value ===
            'DISCIPLE_OF_KHAINE' &&
          select instanceof HTMLSelectElement &&
          !select.disabled &&
          select.value.startsWith('besieger-DISCIPLE_OF_KHAINE-') &&
          status.includes('Loaded the compatible Besieger weapon configuration')
        );
      },
      undefined,
      { timeout: 90_000 },
    );
    await page.waitForTimeout(900);

    const selectedValue = await weaponSelect.inputValue();
    const selectedLabel = (
      (await weaponSelect.locator('option:checked').textContent()) ?? ''
    ).trim();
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
    const pairOptions = presetOptions.filter((option) =>
      /^besieger-DISCIPLE_OF_KHAINE-\d+-\d+$/.test(option.value),
    );
    assert.equal(
      pairOptions.length,
      6,
      `Expected six source-compatible 1h pairs (two main weapons × three distinct off-hand options): ${JSON.stringify(presetOptions)}`,
    );
    for (const option of pairOptions) {
      const match = /^besieger-DISCIPLE_OF_KHAINE-(\d+)-(\d+)$/.exec(
        option.value,
      );
      assert.ok(
        match && validPairs.has(`${match[1]}-${match[2]}`),
        `Unsupported source pair offered: ${option.value}`,
      );
    }
    assert.equal(
      presetOptions.length,
      6,
      `No solo two-handed preset should be invented for DOK: ${JSON.stringify(presetOptions)}`,
    );

    const selectedIds =
      /^besieger-DISCIPLE_OF_KHAINE-(\d+)-(\d+)$/
        .exec(selectedValue)
        ?.slice(1) ?? [];
    assert.equal(
      selectedIds.length,
      2,
      `Automatic preset must select a valid 1h pair: ${selectedValue}`,
    );
    assert.ok(
      validPairs.has(selectedIds.join('-')),
      `Automatic pair is not source-backed: ${selectedIds}`,
    );
    const mainItem = byId[selectedIds[0]];
    const offItem = byId[selectedIds[1]];
    assert.ok(
      mainItem && offItem,
      `Selected IDs absent from source catalogue: ${selectedIds}`,
    );
    assert.equal(mainItem.slot, 'EITHER_HAND');
    assert.equal(offItem.slot, 'OFF_HAND');
    for (const item of [mainItem, offItem]) {
      assert.ok(
        (metadata[item.id]?.[0] & careerBit) !== 0 &&
          metadata[item.id]?.[4] === false,
        `${item.name} is not a source-compatible one-handed Disciple of Khaine item`,
      );
    }
    assert.ok(
      selectedLabel.startsWith('Besieger · 1h '),
      `Unexpected automatic default label: ${selectedLabel}`,
    );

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
    assert.ok(
      mainLabel.startsWith(`Main Hand: ${mainItem.name}.`),
      `Main Hand item mismatch: ${mainLabel}`,
    );
    assert.ok(
      offLabel.startsWith(`Off Hand: ${offItem.name}.`),
      `Off Hand item mismatch: ${offLabel}`,
    );
    assert.ok(
      rangedLabel.includes('Empty'),
      `Unexpected Ranged item: ${rangedLabel}`,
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
      `Unsupported stance for automatic pair: ${JSON.stringify({ stance, stanceOptions })}`,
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
    assert.equal(shareState.get('item_MAIN_HAND'), mainItem.id);
    assert.equal(shareState.get('item_OFF_HAND'), offItem.id);
    assert.equal(shareState.get('stance'), stance);

    const alternative = pairOptions.find(
      (option) => option.value !== selectedValue,
    );
    assert.ok(
      alternative,
      'A second source-backed one-handed pair should be selectable',
    );
    await weaponSelect.selectOption(alternative.value);
    const alternativeIds =
      /^besieger-DISCIPLE_OF_KHAINE-(\d+)-(\d+)$/
        .exec(alternative.value)
        ?.slice(1) ?? [];
    await page.waitForFunction(
      ({ main, off }) => {
        const state = new URLSearchParams(
          location.hash.replace(/^#gearpreview=/, ''),
        );
        return (
          state.get('item_MAIN_HAND') === main &&
          state.get('item_OFF_HAND') === off
        );
      },
      { main: alternativeIds[0], off: alternativeIds[1] },
      { timeout: 15_000 },
    );
    const alternativeStance = new URLSearchParams(
      await page.evaluate(() => location.hash.replace(/^#gearpreview=/, '')),
    ).get('stance');
    assert.ok(
      alternativeStance,
      'Changing the preset should preserve a defined stance',
    );
    await weaponSelect.selectOption(selectedValue);
    await page.waitForFunction(
      ({ main, off }) => {
        const state = new URLSearchParams(
          location.hash.replace(/^#gearpreview=/, ''),
        );
        return (
          state.get('item_MAIN_HAND') === main &&
          state.get('item_OFF_HAND') === off
        );
      },
      { main: mainItem.id, off: offItem.id },
      { timeout: 15_000 },
    );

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
    assert.ok(bounds, 'DOK character canvas unavailable');
    const screenshots = {};
    const capture = async (facing) => {
      await page.waitForTimeout(900);
      const file = path.join(
        os.tmpdir(),
        `gear-preview-besieger-disciple-of-khaine-${facing}.png`,
      );
      const image = await canvas.screenshot({ path: file });
      screenshots[facing] = {
        file,
        sha256: crypto.createHash('sha256').update(image).digest('hex'),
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
      'Front/rear screenshots should differ',
    );

    const uniqueRows = [
      ...new Map(besiegerRows.map((item) => [item.id, item])).values(),
    ];
    assert.deepEqual(
      uniqueRows.map((item) => [item.id, item.slot]).sort(),
      sourceItems.map((item) => [item.id, item.slot]).sort(),
      'Live Besieger query must match all four complete catalogue records',
    );
    for (const item of [mainItem, offItem]) {
      const nifName = models[item.modelId].nifName.toLowerCase();
      assert.ok(
        equipmentResponses.some(
          (response) =>
            response.status === 200 &&
            response.url.toLowerCase().endsWith(`${nifName}.glb`),
        ),
        `Selected item GLB ${nifName} failed`,
      );
    }
    assert.ok(
      baseModelResponses.some(
        (response) =>
          response.url.includes('/npcs/') && response.status === 200,
      ),
      `No player base model loaded: ${JSON.stringify(baseModelResponses)}`,
    );
    assert.equal(
      pageErrors.length,
      0,
      `Page errors: ${JSON.stringify(pageErrors)}`,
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
            ids: selectedIds,
            mainItem,
            offItem,
            mainLabel,
            offLabel,
            rangedLabel,
            options: presetOptions,
          },
          sourceHandedness: {
            careerBit,
            main: metadata[mainItem.id],
            off: metadata[offItem.id],
            models: [mainItem, offItem].map((item) => ({
              id: item.id,
              ...models[item.modelId],
            })),
          },
          shareState: shareState.toString(),
          stance,
          alternative: {
            value: alternative.value,
            ids: alternativeIds,
            stance: alternativeStance,
          },
          animation,
          speed,
          gpu,
          baseModelResponses,
          equipmentResponses,
          screenshots,
          pageErrors,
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
