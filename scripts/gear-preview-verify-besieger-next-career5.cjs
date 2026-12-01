const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.resolve(__dirname, '..');
const baseUrl = 'http://127.0.0.1:4203';
const career = 'WARRIOR_PRIEST';
const catalogue = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/catalogues/v1/WARRIOR_PRIEST.json'),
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
const besieger = catalogue.weapons.filter((item) =>
  ['22026', '22027', '22028', '22029', '22058'].includes(item.id),
);
const byId = Object.fromEntries(besieger.map((item) => [item.id, item]));
const careerBit = 1 << (12 - 1);
const serverOutput = [];
let server;
let serverExit;

assert.ok(
  catalogue.complete,
  'Warrior Priest compact catalogue must be complete',
);
assert.deepEqual(
  besieger.map((item) => [item.id, item.name, item.slot, item.modelId]),
  [
    ['22026', 'Battlehammer of the Besieger', 'MAIN_HAND', 9071],
    ['22027', 'Tome of the Besieger', 'OFF_HAND', 9125],
    ['22028', 'Buckler of the Besieger', 'OFF_HAND', 10075],
    ['22029', 'Sledge of the Besieger', 'MAIN_HAND', 9079],
    ['22058', 'Smiter of the Besieger', 'MAIN_HAND', 9072],
  ],
);
for (const item of besieger) {
  assert.ok(
    item.careerRestriction.includes(career) &&
      item.raceRestriction.includes('EMPIRE'),
    `${item.name} must match Warrior Priest/Empire source rules`,
  );
  assert.ok(
    (metadata[item.id]?.[0] & careerBit) !== 0,
    `${item.name} does not match the source career bit`,
  );
  assert.equal(
    metadata[item.id]?.[4],
    item.id === '22029',
    `${item.name} handedness metadata mismatch`,
  );
  assert.ok(
    models[item.modelId]?.nifName,
    `No held model mapping for ${item.name}`,
  );
}
assert.deepEqual(
  [metadata['22026'][3], metadata['22058'][3], metadata['22029'][3]],
  [10, 10, 10],
);
assert.equal(metadata['22027'][3], 11);
assert.equal(metadata['22028'][3], 11);
assert.equal(
  models[10075].skeletonHeld,
  3,
  'Buckler must use the source shield held node',
);
assert.equal(
  models[9079].skeletonStowed,
  7,
  'Sledge must use its source back stow node',
);

async function startServer() {
  const vitePath = path.join(root, 'node_modules/vite/bin/vite.js');
  assert.ok(fs.existsSync(vitePath), `Vite executable missing: ${vitePath}`);
  server = spawn(
    process.execPath,
    [vitePath, '--host', '127.0.0.1', '--port', '4203', '--strictPort'],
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
      /* Wait for local Vite. */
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
          document.querySelector('#gear-career')?.value === 'WARRIOR_PRIEST' &&
          select instanceof HTMLSelectElement &&
          !select.disabled &&
          select.value.startsWith('besieger-WARRIOR_PRIEST-') &&
          status.includes('Loaded the compatible Besieger weapon configuration')
        );
      },
      undefined,
      { timeout: 90_000 },
    );
    await page.waitForTimeout(1_100);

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
    const firstPair = presetOptions.find((option) =>
      /^besieger-WARRIOR_PRIEST-\d+-\d+$/.test(option.value),
    );
    assert.ok(
      firstPair,
      'No source-compatible Warrior Priest Besieger pair is offered',
    );
    assert.equal(
      selectedValue,
      firstPair.value,
      `Automatic default should select first compatible source pair: ${selectedValue}`,
    );
    const selectedIds =
      /^besieger-WARRIOR_PRIEST-(\d+)-(\d+)$/.exec(selectedValue)?.slice(1) ??
      [];
    assert.equal(selectedIds.length, 2);
    const mainItem = byId[selectedIds[0]];
    const offItem = byId[selectedIds[1]];
    assert.ok(
      mainItem && offItem,
      `Default IDs do not map to the Warrior Priest source catalogue: ${selectedIds}`,
    );
    assert.ok(
      ['MAIN_HAND', 'EITHER_HAND'].includes(mainItem.slot) &&
        ['OFF_HAND', 'EITHER_HAND'].includes(offItem.slot),
      `Default item slots are not a valid main/off pair: ${JSON.stringify({ mainItem, offItem })}`,
    );
    for (const item of [mainItem, offItem]) {
      assert.ok(
        (metadata[item.id]?.[0] & careerBit) !== 0 &&
          metadata[item.id]?.[4] === false,
        `${item.name} is not source-compatible as a one-handed Warrior Priest item`,
      );
    }
    assert.ok(
      selectedLabel.startsWith('Besieger · 1h '),
      `Automatic default is not a paired one-handed configuration: ${selectedLabel}`,
    );
    assert.ok(
      presetOptions.some(
        (option) => option.value === 'besieger-WARRIOR_PRIEST-22029',
      ),
      'Two-handed Sledge should remain available as a separate solo preset',
    );
    assert.ok(
      !presetOptions.some((option) => option.value.includes('22029-')),
      'Two-handed Sledge must never be paired with an off-hand item',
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
      `Main Hand identity mismatch: ${mainLabel}`,
    );
    assert.ok(
      offLabel.startsWith(`Off Hand: ${offItem.name}.`),
      `Off Hand identity mismatch: ${offLabel}`,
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
      `Selected pair has no supported stance: ${JSON.stringify({ stance, stanceOptions })}`,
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
    assert.ok(bounds, 'Warrior Priest character canvas unavailable');
    const screenshots = {};
    const capture = async (facing) => {
      await page.waitForTimeout(900);
      const file = path.join(
        os.tmpdir(),
        `gear-preview-besieger-warrior-priest-${facing}.png`,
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
    for (const item of besieger) {
      assert.ok(
        uniqueRows.some((row) => row.id === item.id && row.slot === item.slot),
        `Live query omitted ${item.name}`,
      );
    }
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
          ['1005', '1006'].includes(response.id) && response.status === 200,
      ),
      `No Empire player base model loaded: ${JSON.stringify(baseModelResponses)}`,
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
            twoHandedAlternative: metadata['22029'],
            models: [mainItem, offItem, byId['22029']].map((item) => ({
              id: item.id,
              ...models[item.modelId],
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
