const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.resolve(__dirname, '..');
const baseUrl = 'http://127.0.0.1:4199';
const career = 'CHOSEN';
const catalogue = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/catalogues/v1/CHOSEN.json'),
    'utf8',
  ),
);
const metadata = JSON.parse(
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
const expected = {
  main: catalogue.weapons.find((item) => item.id === '22030'),
  off: catalogue.weapons.find((item) => item.id === '22031'),
  twoHanded: catalogue.weapons.find((item) => item.id === '22032'),
};
const careerBit = 1 << (13 - 1);
const source = [];
let server;
let serverExit;

assert.ok(catalogue.complete, 'Chosen compact catalogue must be complete');
assert.ok(
  expected.main && expected.off && expected.twoHanded,
  'Chosen Besieger records must exist in the compact catalogue',
);
assert.deepEqual(
  [expected.main.name, expected.main.slot, expected.main.modelId],
  ['Direblade of the Besieger', 'EITHER_HAND', 8835],
);
assert.deepEqual(
  [expected.off.name, expected.off.slot, expected.off.modelId],
  ['Herald of the Besieger', 'OFF_HAND', 8712],
);
assert.deepEqual(
  [
    expected.twoHanded.name,
    expected.twoHanded.slot,
    expected.twoHanded.modelId,
  ],
  ['Deathaxe of the Besieger', 'MAIN_HAND', 1926],
);
for (const item of Object.values(expected))
  assert.ok(
    item.careerRestriction.includes(career),
    `${item.name} must be Chosen-restricted`,
  );
assert.ok(
  metadata[expected.main.id]?.[0] & careerBit &&
    metadata[expected.main.id]?.[3] === 13 &&
    metadata[expected.main.id]?.[4] === false,
  'Direblade must have source-compatible Chosen one-handed metadata',
);
assert.ok(
  metadata[expected.off.id]?.[0] & careerBit &&
    metadata[expected.off.id]?.[3] === 11 &&
    metadata[expected.off.id]?.[4] === false,
  'Herald must have source-compatible Chosen one-handed off-hand metadata',
);
assert.ok(
  metadata[expected.twoHanded.id]?.[0] & careerBit &&
    metadata[expected.twoHanded.id]?.[3] === 10 &&
    metadata[expected.twoHanded.id]?.[4] === true,
  'Deathaxe must remain a source-compatible two-handed Main Hand alternative',
);
assert.equal(heldModels[expected.main.modelId]?.nifName, 'CH_Sword_1H_T4_04');
assert.equal(heldModels[expected.off.modelId]?.nifName, 'CH_Shield_T4_05');
assert.equal(heldModels[expected.off.modelId]?.skeletonHeld, 3);
assert.equal(heldModels[expected.twoHanded.modelId]?.skeletonHeld, 2);
assert.equal(heldModels[expected.twoHanded.modelId]?.skeletonStowed, 7);

async function startServer() {
  const vitePath = path.join(root, 'node_modules/vite/bin/vite.js');
  assert.ok(fs.existsSync(vitePath), `Vite executable not found: ${vitePath}`);
  server = spawn(
    process.execPath,
    [vitePath, '--host', '127.0.0.1', '--port', '4199', '--strictPort'],
    {
      cwd: root,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  server.stdout.on('data', (data) => source.push(data.toString()));
  server.stderr.on('data', (data) => source.push(data.toString()));
  serverExit = new Promise((resolve) =>
    server.once('exit', (code, signal) => resolve({ code, signal })),
  );
  for (let i = 0; i < 80; i += 1) {
    if (server.exitCode !== null)
      throw new Error(`Vite exited before startup: ${source.join('')}`);
    try {
      if ((await fetch(`${baseUrl}/`)).ok) return;
    } catch {
      /* server is still starting */
    }
    await delay(250);
  }
  throw new Error(`Vite startup timeout: ${source.join('')}`);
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
  const graphqlErrors = [];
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
    if (url.includes('/npcs/1009.glb'))
      baseModelResponses.push({ url, status: response.status() });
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
      graphqlErrors.push(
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
      graphqlErrors.push('Unable to parse Besieger search response');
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
          document.querySelector('#gear-career')?.value === 'CHOSEN' &&
          select instanceof HTMLSelectElement &&
          !select.disabled &&
          select.value.startsWith('besieger-CHOSEN-') &&
          status.includes('Loaded the compatible Besieger weapon configuration')
        );
      },
      undefined,
      { timeout: 90_000 },
    );
    await page.waitForTimeout(1_200);

    const selectedValue = await weaponSelect.inputValue();
    const selectedLabel = (
      (await weaponSelect.locator('option:checked').textContent()) ?? ''
    ).trim();
    const optionLabels = await weaponSelect
      .locator('option')
      .evaluateAll((nodes) =>
        nodes
          .map((option) => ({
            value: option.value,
            label: option.textContent?.trim() ?? '',
          }))
          .filter((option) => option.value.startsWith('besieger-')),
      );
    const ids =
      /^besieger-CHOSEN-(\d+)-(\d+)$/.exec(selectedValue)?.slice(1) ?? [];
    assert.deepEqual(
      ids,
      [expected.main.id, expected.off.id],
      `Automatic Chosen preset differs from its supported default: ${selectedValue}`,
    );
    assert.ok(
      selectedLabel.startsWith('Besieger · 1h ') &&
        /Direblade/.test(selectedLabel) &&
        /Herald/.test(selectedLabel),
      `Unexpected automatic Chosen label: ${selectedLabel}`,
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
      mainLabel.startsWith(`Main Hand: ${expected.main.name}.`),
      `Wrong Main Hand item: ${mainLabel}`,
    );
    assert.ok(
      offLabel.startsWith(`Off Hand: ${expected.off.name}.`),
      `Wrong Off Hand item: ${offLabel}`,
    );
    assert.ok(
      rangedLabel.includes('Empty'),
      `Unexpected Ranged item: ${rangedLabel}`,
    );
    assert.ok(
      optionLabels.some(
        (option) => option.value === `besieger-CHOSEN-${expected.twoHanded.id}`,
      ),
      'The distinct two-handed Deathaxe must remain available as a solo preset',
    );
    assert.ok(
      !optionLabels.some((option) =>
        option.value.endsWith(`-${expected.twoHanded.id}-${expected.off.id}`),
      ),
      'The source two-handed Deathaxe must not be paired with the shield',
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
    assert.ok(
      stanceOptions.includes('hws'),
      `Chosen source sword+shield stance hws missing: ${JSON.stringify(stanceOptions)}`,
    );
    await stanceSelect.selectOption('hws');
    const stance = await stanceSelect.inputValue();
    const animation = await page.locator('#gear-animation').inputValue();
    const speed = await page.locator('#gear-speed').inputValue();
    assert.equal(stance, 'hws');
    assert.ok(
      animation && Number(speed) === 1,
      `Missing pose/speed selection: ${JSON.stringify({ animation, speed })}`,
    );

    const state = new URLSearchParams(
      await page.evaluate(() => location.hash.replace(/^#gearpreview=/, '')),
    );
    assert.equal(state.get('item_MAIN_HAND'), expected.main.id);
    assert.equal(state.get('item_OFF_HAND'), expected.off.id);
    assert.equal(state.get('stance'), 'hws');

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
    const bounds = await canvas.boundingBox();
    assert.ok(bounds, 'Character canvas must be visible');
    const shots = {};
    const capture = async (facing) => {
      await page.waitForTimeout(900);
      const file = path.join(
        os.tmpdir(),
        `gear-preview-besieger-chosen-${facing}.png`,
      );
      const image = await canvas.screenshot({ path: file });
      shots[facing] = {
        file,
        sha256: require('node:crypto')
          .createHash('sha256')
          .update(image)
          .digest('hex'),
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
      shots.front.sha256,
      shots.rear.sha256,
      'Front and rear captures should differ',
    );

    const uniqueRows = [
      ...new Map(besiegerRows.map((item) => [item.id, item])).values(),
    ];
    assert.ok(
      uniqueRows.some(
        (item) =>
          item.id === expected.main.id && item.slot === expected.main.slot,
      ),
      'Live Besieger search omitted Direblade',
    );
    assert.ok(
      uniqueRows.some(
        (item) =>
          item.id === expected.off.id && item.slot === expected.off.slot,
      ),
      'Live Besieger search omitted Herald',
    );
    assert.ok(
      uniqueRows.some(
        (item) =>
          item.id === expected.twoHanded.id &&
          item.slot === expected.twoHanded.slot,
      ),
      'Live Besieger search omitted Deathaxe',
    );
    assert.ok(
      equipmentResponses.some(
        (entry) =>
          entry.status === 200 &&
          entry.url
            .toLowerCase()
            .endsWith(
              `${heldModels[expected.main.modelId].nifName.toLowerCase()}.glb`,
            ),
      ),
    );
    assert.ok(
      equipmentResponses.some(
        (entry) =>
          entry.status === 200 &&
          entry.url
            .toLowerCase()
            .endsWith(
              `${heldModels[expected.off.modelId].nifName.toLowerCase()}.glb`,
            ),
      ),
    );
    assert.equal(
      pageErrors.length,
      0,
      `Page errors: ${JSON.stringify(pageErrors)}`,
    );
    assert.equal(
      graphqlErrors.length,
      0,
      `GraphQL errors: ${JSON.stringify(graphqlErrors)}`,
    );
    const relevantFailures = requestFailures.filter((entry) =>
      /graphql|gear-preview|assets\.warol\.net\/live\/art\/equipment/i.test(
        entry.url,
      ),
    );
    assert.equal(
      relevantFailures.length,
      0,
      `Relevant failed requests: ${JSON.stringify(relevantFailures)}`,
    );
    const relevantBad = badResponses.filter((entry) =>
      /graphql|gear-preview\/held-item-metadata|assets\.warol\.net\/live\/art\/equipment/i.test(
        entry.url,
      ),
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
          authoritativeSearchRows: uniqueRows,
          autoPreset: {
            value: selectedValue,
            label: selectedLabel,
            ids,
            mainLabel,
            offLabel,
            rangedLabel,
            optionLabels,
          },
          handedness: {
            careerBit,
            main: metadata[expected.main.id],
            off: metadata[expected.off.id],
            twoHanded: metadata[expected.twoHanded.id],
            models: [expected.main, expected.off, expected.twoHanded].map(
              (item) => ({ id: item.id, ...heldModels[item.modelId] }),
            ),
          },
          shareState: state.toString(),
          stance,
          animation,
          speed,
          gpu,
          baseModelResponses,
          equipmentResponses,
          screenshots: shots,
          pageErrors,
          consoleErrors,
          graphqlErrors,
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
