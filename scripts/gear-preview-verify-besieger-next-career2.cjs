const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.resolve(__dirname, '..');
const baseUrl = 'http://127.0.0.1:4200';
const career = 'BLACK_ORC';
const catalogue = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/catalogues/v1/BLACK_ORC.json'),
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
const expected = {
  main: catalogue.weapons.find((item) => item.id === '22010'),
  off: catalogue.weapons.find((item) => item.id === '22011'),
  twoHanded: catalogue.weapons.find((item) => item.id === '22013'),
};
const careerBit = 1 << (5 - 1);
const serverOutput = [];
let server;
let serverExit;

assert.ok(catalogue.complete, 'Black Orc catalogue must be complete');
assert.ok(
  expected.main && expected.off && expected.twoHanded,
  'Black Orc Besieger rows must be in the authorized snapshot',
);
assert.deepEqual(
  [expected.main.name, expected.main.slot, expected.main.modelId],
  ['Cleava of the Besieger', 'EITHER_HAND', 8962],
);
assert.deepEqual(
  [expected.off.name, expected.off.slot, expected.off.modelId],
  ['Blocka of the Besieger', 'OFF_HAND', 8993],
);
assert.deepEqual(
  [
    expected.twoHanded.name,
    expected.twoHanded.slot,
    expected.twoHanded.modelId,
  ],
  ['Big Fumper of the Besieger', 'MAIN_HAND', 8440],
);
for (const item of Object.values(expected)) {
  assert.ok(
    item.careerRestriction.includes(career) &&
      item.raceRestriction.includes('ORC'),
    `${item.name} must be restricted to Orc/Black Orc`,
  );
  assert.ok(
    (metadata[item.id]?.[0] & careerBit) !== 0,
    `${item.name} must match Black Orc source career bit`,
  );
}
assert.equal(metadata[expected.main.id]?.[3], 13);
assert.equal(
  metadata[expected.main.id]?.[4],
  false,
  'Cleava must be one-handed',
);
assert.equal(metadata[expected.off.id]?.[3], 11);
assert.equal(
  metadata[expected.off.id]?.[4],
  false,
  'Blocka must be one-handed',
);
assert.equal(metadata[expected.twoHanded.id]?.[3], 10);
assert.equal(
  metadata[expected.twoHanded.id]?.[4],
  true,
  'Big Fumper must be two-handed',
);
assert.equal(models[expected.main.modelId]?.nifName, 'GS_choppa_1H_T4_05');
assert.equal(models[expected.off.modelId]?.nifName, 'GS_shield_T4_05');
assert.equal(models[expected.off.modelId]?.skeletonHeld, 3);
assert.equal(models[expected.twoHanded.modelId]?.skeletonStowed, 7);

async function startServer() {
  const vitePath = path.join(root, 'node_modules/vite/bin/vite.js');
  assert.ok(fs.existsSync(vitePath), `Vite executable missing: ${vitePath}`);
  server = spawn(
    process.execPath,
    [vitePath, '--host', '127.0.0.1', '--port', '4200', '--strictPort'],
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
      throw new Error(`Vite exited before start: ${serverOutput.join('')}`);
    try {
      if ((await fetch(`${baseUrl}/`)).ok) return;
    } catch {
      /* Wait for Vite. */
    }
    await delay(250);
  }
  throw new Error(`Vite failed to start: ${serverOutput.join('')}`);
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
    if (url.includes('/npcs/1003.glb'))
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
      graphqlErrors.push('Besieger response could not be parsed');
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
          document.querySelector('#gear-career')?.value === 'BLACK_ORC' &&
          select instanceof HTMLSelectElement &&
          !select.disabled &&
          select.value.startsWith('besieger-BLACK_ORC-') &&
          status.includes('Loaded the compatible Besieger weapon configuration')
        );
      },
      undefined,
      { timeout: 90_000 },
    );
    await page.waitForTimeout(1000);

    const selectedValue = await weaponSelect.inputValue();
    const selectedLabel = (
      (await weaponSelect.locator('option:checked').textContent()) ?? ''
    ).trim();
    const selectedIds =
      /^besieger-BLACK_ORC-(\d+)-(\d+)$/.exec(selectedValue)?.slice(1) ?? [];
    assert.deepEqual(
      selectedIds,
      [expected.main.id, expected.off.id],
      `Automatic default differs from source-backed pair: ${selectedValue}`,
    );
    assert.ok(
      selectedLabel.startsWith('Besieger · 1h ') &&
        /Cleava/.test(selectedLabel) &&
        /Blocka/.test(selectedLabel),
      `Unexpected automatic preset: ${selectedLabel}`,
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
      mainLabel.startsWith(`Main Hand: ${expected.main.name}.`),
      `Wrong Main Hand item: ${mainLabel}`,
    );
    assert.ok(
      offLabel.startsWith(`Off Hand: ${expected.off.name}.`),
      `Wrong Off Hand item: ${offLabel}`,
    );
    assert.ok(
      rangedLabel.includes('Empty'),
      `Unexpected ranged item: ${rangedLabel}`,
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
    assert.ok(
      presetOptions.some(
        (option) =>
          option.value === `besieger-BLACK_ORC-${expected.twoHanded.id}`,
      ),
      'Two-handed Big Fumper should remain a solo alternative',
    );
    assert.ok(
      !presetOptions.some((option) =>
        option.value.endsWith(`-${expected.twoHanded.id}-${expected.off.id}`),
      ),
      'The source two-handed Big Fumper must not be paired with Blocka',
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
      `Source one-hand + shield stance hws is unavailable: ${JSON.stringify(stanceOptions)}`,
    );
    await stanceSelect.selectOption('hws');
    const stance = await stanceSelect.inputValue();
    const animation = await page.locator('#gear-animation').inputValue();
    const speed = await page.locator('#gear-speed').inputValue();
    assert.equal(stance, 'hws');
    assert.ok(
      animation && Number(speed) === 1,
      `Missing selected pose/speed: ${JSON.stringify({ animation, speed })}`,
    );
    const shareState = new URLSearchParams(
      await page.evaluate(() => location.hash.replace(/^#gearpreview=/, '')),
    );
    assert.equal(shareState.get('item_MAIN_HAND'), expected.main.id);
    assert.equal(shareState.get('item_OFF_HAND'), expected.off.id);
    assert.equal(shareState.get('stance'), 'hws');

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
    assert.ok(bounds, 'Character canvas is not visible');
    const screenshots = {};
    const capture = async (facing) => {
      await page.waitForTimeout(900);
      const file = path.join(
        os.tmpdir(),
        `gear-preview-besieger-black-orc-${facing}.png`,
      );
      const image = await canvas.screenshot({ path: file });
      screenshots[facing] = {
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
      screenshots.front.sha256,
      screenshots.rear.sha256,
      'Front/rear captures should differ',
    );

    const uniqueRows = [
      ...new Map(besiegerRows.map((item) => [item.id, item])).values(),
    ];
    for (const expectedItem of Object.values(expected)) {
      assert.ok(
        uniqueRows.some(
          (row) => row.id === expectedItem.id && row.slot === expectedItem.slot,
        ),
        `Live Besieger query omitted ${expectedItem.name}`,
      );
    }
    for (const selected of [expected.main, expected.off]) {
      const expectedAsset = models[selected.modelId].nifName.toLowerCase();
      assert.ok(
        equipmentResponses.some(
          (entry) =>
            entry.status === 200 &&
            entry.url.toLowerCase().endsWith(`${expectedAsset}.glb`),
        ),
        `Selected model ${expectedAsset} did not return 200`,
      );
    }
    assert.ok(
      baseModelResponses.some((entry) => entry.status === 200),
      'Orc player model 1003 failed to load',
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
    const relevantFailed = requestFailures.filter((entry) =>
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
      relevantFailed.length,
      0,
      `Relevant failed requests: ${JSON.stringify(relevantFailed)}`,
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
            itemIds: selectedIds,
            mainLabel,
            offLabel,
            rangedLabel,
            options: presetOptions,
          },
          sourceHandedness: {
            careerBit,
            main: metadata[expected.main.id],
            off: metadata[expected.off.id],
            twoHanded: metadata[expected.twoHanded.id],
            models: [expected.main, expected.off, expected.twoHanded].map(
              (item) => ({ id: item.id, ...models[item.modelId] }),
            ),
          },
          shareState: shareState.toString(),
          stance,
          animation,
          speed,
          gpu,
          baseModelResponses,
          equipmentResponses,
          screenshots,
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
