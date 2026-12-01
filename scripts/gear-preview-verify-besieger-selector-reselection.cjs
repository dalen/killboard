const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.resolve(__dirname, '..');
const baseUrl = 'http://127.0.0.1:4195';
const career = 'KNIGHT_OF_THE_BLAZING_SUN';
const defaultPair = 'besieger-KNIGHT_OF_THE_BLAZING_SUN-22019-22020';
const twoHanded = 'besieger-KNIGHT_OF_THE_BLAZING_SUN-22021';
const catalogue = JSON.parse(
  fs.readFileSync(
    path.join(
      root,
      'public/gear-preview/catalogues/v1/KNIGHT_OF_THE_BLAZING_SUN.json',
    ),
    'utf8',
  ),
);
const heldItemMetadata = JSON.parse(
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
const besiegerItems = catalogue.weapons.filter((item) =>
  ['22019', '22020', '22021'].includes(item.id),
);
const serverOutput = [];
let server;
let serverExit;

assert.ok(catalogue.complete, 'Knight catalogue snapshot must be complete');
assert.deepEqual(
  besiegerItems.map((item) => [item.id, item.name, item.slot, item.modelId]),
  [
    ['22019', 'Longsword of the Besieger', 'MAIN_HAND', 9100],
    ['22020', 'Heater of the Besieger', 'OFF_HAND', 9116],
    ['22021', 'Claymore of the Besieger', 'MAIN_HAND', 9107],
  ],
);
assert.deepEqual(
  besiegerItems.map((item) => item.id).map((id) => heldItemMetadata[id]?.[0]),
  [512, 512, 512],
);
assert.deepEqual(
  besiegerItems.map((item) => heldItemMetadata[item.id]?.[4]),
  [false, false, true],
);
assert.equal(heldModels[9116].shield, true);
assert.equal(heldModels[9116].skeletonHeld, 3);
assert.equal(heldModels[9107].skeletonHeld, 1);

async function startServer() {
  const vitePath = path.join(root, 'node_modules/vite/bin/vite.js');
  assert.ok(fs.existsSync(vitePath), `Vite executable missing: ${vitePath}`);
  server = spawn(
    process.execPath,
    [vitePath, '--host', '127.0.0.1', '--port', '4195', '--strictPort'],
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
    viewport: { width: 1500, height: 960 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const consoleErrors = [];
  const graphQLErrors = [];
  const requestFailures = [];
  const badResponses = [];
  const besiegerSearches = [];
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
      baseModelResponses.push({ id: npc[1], status: response.status(), url });
    if (/\/art\/equipment\/.*\.glb(?:\?|$)/i.test(url))
      equipmentResponses.push({ status: response.status(), url });
    if (!url.includes('/graphql')) return;
    let request;
    try {
      request = response.request().postDataJSON();
    } catch {
      return;
    }
    const operations = Array.isArray(request) ? request : [request];
    for (const operation of operations) {
      if (operation?.operationName !== 'SearchGearPreviewBesiegerWeapons')
        continue;
      try {
        const payload = await response.json();
        const entries = Array.isArray(payload) ? payload : [payload];
        const found = entries.find(
          (entry) => entry?.data?.items || entry?.errors?.length,
        );
        graphQLErrors.push(
          ...(found?.errors ?? []).map((error) => error.message),
        );
        besiegerSearches.push({
          career: operation.variables?.career,
          items: (found?.data?.items?.nodes ?? []).map((item) => ({
            id: String(item.id),
            name: item.name,
            slot: item.slot,
          })),
        });
      } catch (error) {
        graphQLErrors.push(`Besieger response parse failed: ${error.message}`);
      }
    }
  });

  const selectors = async () =>
    page.evaluate(() => {
      const read = (id) => {
        const select = document.querySelector(id);
        return select instanceof HTMLSelectElement
          ? {
              disabled: select.disabled,
              value: select.value,
              values: Array.from(
                select.options,
                (option) => option.value,
              ).filter(Boolean),
              labels: Array.from(
                select.options,
                (option) => option.textContent?.trim() ?? '',
              ).filter(Boolean),
            }
          : null;
      };
      const params = new URLSearchParams(
        location.hash.replace(/^#gearpreview=/, ''),
      );
      return {
        career: document.querySelector('#gear-career')?.value ?? null,
        armor: read('#gear-armor-set-choice'),
        weapon: read('#gear-weapon-set-choice'),
        status:
          document
            .querySelector('.gear-preview__dresser [role="status"]')
            ?.textContent?.trim() ?? '',
        share: Object.fromEntries(params.entries()),
        slotLabels: Array.from(
          document.querySelectorAll('.gear-preview__slot-select'),
          (button) => button.getAttribute('aria-label') ?? '',
        ),
      };
    });

  const waitForReadyPreset = async () =>
    page.waitForFunction(
      ({ careerId, expected }) => {
        const armor = document.querySelector('#gear-armor-set-choice');
        const weapon = document.querySelector('#gear-weapon-set-choice');
        const status =
          document.querySelector('.gear-preview__dresser [role="status"]')
            ?.textContent ?? '';
        return (
          document.querySelector('#gear-career')?.value === careerId &&
          armor instanceof HTMLSelectElement &&
          !armor.disabled &&
          armor.options.length > 1 &&
          weapon instanceof HTMLSelectElement &&
          !weapon.disabled &&
          weapon.value === expected &&
          Array.from(weapon.options).some(
            (option) =>
              option.value === 'besieger-KNIGHT_OF_THE_BLAZING_SUN-22021',
          ) &&
          status.includes('Loaded the compatible') &&
          status.includes('Besieger')
        );
      },
      { careerId: career, expected: defaultPair },
      { timeout: 90_000 },
    );

  try {
    await page.goto(
      `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0&rotate=0`,
      { waitUntil: 'domcontentloaded', timeout: 45_000 },
    );
    const canvas = page.locator('.gear-preview__scene-viewport canvas');
    await canvas.waitFor({ state: 'visible', timeout: 60_000 });
    const careerSelect = page.locator('#gear-career');
    if ((await careerSelect.inputValue()) !== career) {
      await careerSelect.selectOption(career);
    }
    await page.waitForFunction(
      (careerId) => document.querySelector('#gear-career')?.value === careerId,
      career,
      { timeout: 30_000 },
    );
    await page.waitForFunction(
      () => {
        const armor = document.querySelector('#gear-armor-set-choice');
        const weapon = document.querySelector('#gear-weapon-set-choice');
        return (
          armor instanceof HTMLSelectElement &&
          !armor.disabled &&
          armor.options.length > 1 &&
          weapon instanceof HTMLSelectElement &&
          !weapon.disabled &&
          weapon.options.length > 10
        );
      },
      undefined,
      { timeout: 90_000 },
    );

    const genericBaseline = await selectors();
    assert.equal(genericBaseline.career, career);
    assert.ok(
      genericBaseline.armor && genericBaseline.armor.values.length > 0,
      'Initial Knight armour catalogue should be ready',
    );
    assert.ok(
      genericBaseline.weapon && genericBaseline.weapon.values.length > 10,
      'Initial Knight weapon catalogue should be ready',
    );

    // A native select does not emit change when its current value is selected again.
    // Invoke the real bound React onChange callback with the same career to exercise
    // the reported same-career reselection path without adding a test-only UI hook.
    const handlerResult = await careerSelect.evaluate((element, careerId) => {
      const key = Object.keys(element).find((property) =>
        property.startsWith('__reactProps$'),
      );
      const handler = key ? element[key]?.onChange : undefined;
      if (typeof handler !== 'function')
        throw new Error('Could not locate the career select onChange handler');
      handler({
        target: { value: careerId },
        currentTarget: element,
        preventDefault() {},
      });
      return { property: key, value: element.value };
    }, career);
    assert.equal(
      handlerResult.value,
      career,
      'Regression trigger must keep the selected career unchanged',
    );
    await waitForReadyPreset();

    const afterReselect = await selectors();
    assert.equal(
      afterReselect.armor.disabled,
      false,
      'Same-career reselection must preserve a ready armour selector',
    );
    assert.equal(
      afterReselect.weapon.disabled,
      false,
      'Same-career reselection must preserve a ready weapon selector',
    );
    assert.equal(
      afterReselect.weapon.value,
      defaultPair,
      'Same-career reselection must reapply the source default pair',
    );
    for (const value of genericBaseline.armor.values) {
      assert.ok(
        afterReselect.armor.values.includes(value),
        `Same-career reselection lost armour option ${value}`,
      );
    }
    for (const value of genericBaseline.weapon.values) {
      assert.ok(
        afterReselect.weapon.values.includes(value),
        `Same-career reselection lost generic weapon option ${value}`,
      );
    }
    assert.ok(
      afterReselect.weapon.values.includes(defaultPair),
      'Besieger pair preset must remain selectable',
    );
    assert.ok(
      afterReselect.weapon.values.includes(twoHanded),
      'Besieger solo 2H preset must remain selectable',
    );
    assert.equal(afterReselect.share.item_MAIN_HAND, '22019');
    assert.equal(afterReselect.share.item_OFF_HAND, '22020');
    assert.equal(afterReselect.share.stance, 'hws');
    assert.deepEqual(
      afterReselect.armor.values,
      genericBaseline.armor.values,
      'Same-career reselection must preserve the complete armour catalogue',
    );

    const weaponSelect = page.locator('#gear-weapon-set-choice');
    await weaponSelect.selectOption(twoHanded);
    await page.waitForFunction(
      () => {
        const state = new URLSearchParams(
          location.hash.replace(/^#gearpreview=/, ''),
        );
        return (
          state.get('item_MAIN_HAND') === '22021' &&
          ['0', '', null].includes(state.get('item_OFF_HAND'))
        );
      },
      undefined,
      { timeout: 15_000 },
    );
    const twoHandState = await selectors();
    assert.equal(twoHandState.weapon.disabled, false);
    assert.equal(twoHandState.share.item_MAIN_HAND, '22021');
    assert.ok(['0', '', null].includes(twoHandState.share.item_OFF_HAND));

    await weaponSelect.selectOption(defaultPair);
    await page.waitForFunction(
      () => {
        const state = new URLSearchParams(
          location.hash.replace(/^#gearpreview=/, ''),
        );
        return (
          state.get('item_MAIN_HAND') === '22019' &&
          state.get('item_OFF_HAND') === '22020'
        );
      },
      undefined,
      { timeout: 15_000 },
    );
    const restoredState = await selectors();
    assert.equal(restoredState.weapon.disabled, false);
    assert.equal(restoredState.share.item_MAIN_HAND, '22019');
    assert.equal(restoredState.share.item_OFF_HAND, '22020');
    assert.equal(restoredState.share.stance, 'hws');
    assert.deepEqual(
      restoredState.armor.values,
      genericBaseline.armor.values,
      'Preset switching must not change the preserved armour catalogue',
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
      `Hardware WebGL is required: ${JSON.stringify(gpu)}`,
    );
    const bounds = await canvas.boundingBox();
    assert.ok(bounds, 'Knight character canvas is unavailable');
    const screenshots = {};
    const capture = async (facing) => {
      await page.waitForTimeout(800);
      const file = path.join(
        os.tmpdir(),
        `gear-preview-knight-selector-reselection-${facing}.png`,
      );
      const pixels = await canvas.screenshot({ path: file });
      screenshots[facing] = {
        file,
        sha256: crypto.createHash('sha256').update(pixels).digest('hex'),
      };
    };
    const startX = bounds.x + bounds.width / 2;
    const dragY = bounds.y + bounds.height / 2;
    await capture('front');
    await page.mouse.move(startX, dragY);
    await page.mouse.down();
    await page.mouse.move(startX + bounds.height * 0.45, dragY, { steps: 8 });
    await page.mouse.up();
    await page.waitForTimeout(400);
    await capture('rear');
    assert.notEqual(
      screenshots.front.sha256,
      screenshots.rear.sha256,
      'Front and rear captures should differ',
    );

    const uniqueSearchRows = [
      ...new Map(
        besiegerSearches
          .flatMap((search) => search.items)
          .map((item) => [item.id, item]),
      ).values(),
    ];
    assert.ok(
      besiegerSearches.some((search) => search.career === career),
      'The Knight Besieger search must run',
    );
    assert.deepEqual(
      uniqueSearchRows.map((item) => [item.id, item.slot]).sort(),
      besiegerItems.map((item) => [item.id, item.slot]).sort(),
      'Live Besieger query must return source-backed Knight pair and solo 2H rows',
    );
    for (const id of ['9100', '9116', '9107']) {
      const nifName = heldModels[id]?.nifName.toLowerCase();
      assert.ok(
        equipmentResponses.some(
          (response) =>
            response.status === 200 &&
            response.url.toLowerCase().endsWith(`${nifName}.glb`),
        ),
        `Knight Besieger model ${id} (${nifName}) did not return 200`,
      );
    }
    assert.ok(
      baseModelResponses.some((response) => response.status === 200),
      `Knight player model missing: ${JSON.stringify(baseModelResponses)}`,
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
      `Relevant request failures: ${JSON.stringify(relevantFailures)}`,
    );
    assert.equal(
      relevantBad.length,
      0,
      `Relevant HTTP failures: ${JSON.stringify(relevantBad)}`,
    );

    const summarize = (state) => ({
      career: state.career,
      armor: {
        enabled: !state.armor.disabled,
        selected: state.armor.value || null,
        optionCount: state.armor.values.length,
      },
      weapon: {
        enabled: !state.weapon.disabled,
        selected: state.weapon.value,
        optionCount: state.weapon.values.length,
      },
      status: state.status,
      shareItems: {
        main: state.share.item_MAIN_HAND,
        off: state.share.item_OFF_HAND,
        ranged: state.share.item_RANGED_WEAPON,
        stance: state.share.stance,
      },
      visibleSlots: state.slotLabels.filter((label) =>
        /^(Main Hand|Off Hand|Helm|Body|Boots):/.test(label),
      ),
    });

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
          sourceItems: besiegerItems.map((item) => ({
            id: item.id,
            name: item.name,
            slot: item.slot,
            modelId: item.modelId,
            heldMetadata: heldItemMetadata[item.id],
            heldModel: heldModels[item.modelId],
          })),
          initialGenericCatalogues: {
            armorOptionCount: genericBaseline.armor.values.length,
            weaponOptionCount: genericBaseline.weapon.values.length,
          },
          sameCareerReactHandler: handlerResult,
          afterReselect: summarize(afterReselect),
          preservedGenericOptions: {
            armor: genericBaseline.armor.values.filter((value) =>
              afterReselect.armor.values.includes(value),
            ).length,
            weapon: genericBaseline.weapon.values.filter((value) =>
              afterReselect.weapon.values.includes(value),
            ).length,
          },
          twoHandState: summarize(twoHandState),
          restoredState: summarize(restoredState),
          besiegerSearches,
          uniqueSearchRows,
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
