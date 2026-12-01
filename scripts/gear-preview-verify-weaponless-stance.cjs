const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.join(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const catalogue = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/catalogues/v1/IRON_BREAKER.json'),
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

withGearPreviewBrowser(async (browser) => {
  const context = await browser.newContext({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  try {
    const page = await context.newPage();
    const pageErrors = [];
    const consoleErrors = [];
    const requestFailures = [];
    const graphQLErrors = [];
    const apiItems = [];
    const equipmentGlbs = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('console', (message) => {
      if (message.type() !== 'error') return;
      const text = message.text();
      if (
        text.includes('Accessing element.ref was removed in React 19') ||
        text.includes('Each child in a list should have a unique')
      )
        return;
      if (
        text.includes(
          'Failed to load resource: the server responded with a status of 404',
        )
      )
        return;
      consoleErrors.push(text);
    });
    page.on('requestfailed', (request) =>
      requestFailures.push({
        url: request.url(),
        error: request.failure()?.errorText,
      }),
    );
    page.on('response', async (response) => {
      const url = response.url();
      if (url.includes('/art/equipment/') && url.toLowerCase().endsWith('.glb'))
        equipmentGlbs.push({ url, status: response.status() });
      if (!url.includes('/graphql')) return;
      try {
        const payload = await response.json();
        for (const result of Array.isArray(payload) ? payload : [payload]) {
          graphQLErrors.push(
            ...(result.errors ?? []).map((error) => error.message),
          );
          apiItems.push(...(result.data?.items?.nodes ?? []));
        }
      } catch {
        /* Non-JSON GraphQL responses are irrelevant to this check. */
      }
    });

    await page.goto(
      `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`,
      { waitUntil: 'domcontentloaded', timeout: 45_000 },
    );
    const canvas = page.locator('.gear-preview__scene-viewport canvas');
    await canvas.waitFor({ state: 'visible', timeout: 60_000 });
    await page.locator('#gear-career').selectOption('IRON_BREAKER');
    const weaponSelect = page.locator('#gear-weapon-set-choice');
    await page.waitForFunction(
      () => {
        const select = document.querySelector('#gear-weapon-set-choice');
        return (
          document.querySelector('#gear-career')?.value === 'IRON_BREAKER' &&
          select instanceof HTMLSelectElement &&
          !select.disabled &&
          select.options.length > 2
        );
      },
      undefined,
      { timeout: 90_000 },
    );

    const options = await weaponSelect.locator('option').evaluateAll((nodes) =>
      nodes
        .map((node) => ({
          value: node.value,
          label: node.textContent?.trim() ?? '',
        }))
        .filter((option) => option.value),
    );
    const byId = new Map(
      catalogue.weapons.map((item) => [String(item.id), item]),
    );
    const mainId = (value) => value.split(':')[2];
    const offId = (value) => value.split(':')[3];
    const pair = options.find(
      (option) =>
        option.value.startsWith('weapon-config:') &&
        /\+\s*shield/i.test(option.label) &&
        heldMetadata[mainId(option.value)]?.[4] === false &&
        heldMetadata[offId(option.value)]?.[4] === false &&
        byId.has(mainId(option.value)) &&
        byId.has(offId(option.value)),
    );
    assert.ok(
      pair,
      `No source-backed Ironbreaker one-hand/shield choice was available: ${JSON.stringify(options.slice(0, 8))}`,
    );
    const expectedIds = [mainId(pair.value), offId(pair.value)];

    const openViewControls = async () => {
      const section = page
        .locator('details')
        .filter({ has: page.getByText('Backdrop and view', { exact: true }) });
      if (!(await section.evaluate((element) => element.open)))
        await section.locator('summary').click();
    };
    await weaponSelect.selectOption(pair.value);
    await page.waitForFunction(
      (expected) => {
        const buttons = [
          ...document.querySelectorAll('.gear-preview__slot-select'),
        ];
        const main =
          buttons
            .find((button) =>
              button.getAttribute('aria-label')?.startsWith('Main Hand:'),
            )
            ?.getAttribute('aria-label') ?? '';
        const off =
          buttons
            .find((button) =>
              button.getAttribute('aria-label')?.startsWith('Off Hand:'),
            )
            ?.getAttribute('aria-label') ?? '';
        const stance = document.querySelector('#gear-stance');
        const weapons = document.querySelector('#gear-weapon-set-choice');
        return (
          !main.includes('Empty') &&
          !off.includes('Empty') &&
          stance instanceof HTMLSelectElement &&
          !stance.disabled &&
          weapons instanceof HTMLSelectElement &&
          weapons.value === expected
        );
      },
      pair.value,
      { timeout: 45_000 },
    );
    await openViewControls();
    const armedStance = await page.locator('#gear-stance').inputValue();
    assert.equal(
      armedStance,
      'hws',
      `Ironbreaker shield config must resolve to Hand Weapon + Shield, got ${armedStance}`,
    );
    const equippedLabels = await page
      .locator('.gear-preview__slot-select')
      .evaluateAll((buttons) =>
        buttons.map((button) => button.getAttribute('aria-label') ?? ''),
      );
    const inspectHands = async () => {
      const labels = await page
        .locator('.gear-preview__slot-select')
        .evaluateAll((buttons) =>
          buttons.map((button) => button.getAttribute('aria-label') ?? ''),
        );
      return Object.fromEntries(
        ['Main Hand', 'Off Hand'].map((slot) => {
          const label =
            labels.find((value) => value.startsWith(`${slot}:`)) ?? '';
          const name = label.match(new RegExp(`^${slot}: (.*?)\\.`))?.[1];
          const item = apiItems.find((entry) => entry.name === name);
          return [slot, { label, id: item?.id, modelId: item?.modelId, name }];
        }),
      );
    };
    const armedHands = await inspectHands();
    const screenshotHash = async (name) => {
      await page.waitForTimeout(750);
      const filename = path.join(
        os.tmpdir(),
        `gear-preview-weaponless-stance-${name}.png`,
      );
      const image = await canvas.screenshot({ path: filename });
      return {
        path: filename,
        sha256: crypto.createHash('sha256').update(image).digest('hex'),
      };
    };
    const armedFrame = await screenshotHash('armed');
    const removeSlot = async (slot) => {
      await page
        .locator(`.gear-preview__slot-select[aria-label^="${slot}:"]`)
        .click();
      await page.getByRole('button', { name: 'Remove', exact: true }).click();
    };
    await removeSlot('Main Hand');
    await page.waitForFunction(() =>
      [...document.querySelectorAll('.gear-preview__slot-select')].some(
        (button) =>
          button.getAttribute('aria-label')?.startsWith('Main Hand: Empty'),
      ),
    );
    await removeSlot('Off Hand');
    await page.waitForFunction(
      () => {
        const buttons = [
          ...document.querySelectorAll('.gear-preview__slot-select'),
        ];
        const main =
          buttons
            .find((button) =>
              button.getAttribute('aria-label')?.startsWith('Main Hand:'),
            )
            ?.getAttribute('aria-label') ?? '';
        const off =
          buttons
            .find((button) =>
              button.getAttribute('aria-label')?.startsWith('Off Hand:'),
            )
            ?.getAttribute('aria-label') ?? '';
        const stance = document.querySelector('#gear-stance');
        return (
          main.startsWith('Main Hand: Empty') &&
          off.startsWith('Off Hand: Empty') &&
          stance instanceof HTMLSelectElement &&
          stance.disabled &&
          stance.value === 'un'
        );
      },
      undefined,
      { timeout: 30_000 },
    );
    await page.waitForFunction(
      () =>
        !new URLSearchParams(location.hash.slice('#gearpreview='.length)).has(
          'stance',
        ),
    );
    const unarmedFrame = await screenshotHash('unarmed');
    assert.notEqual(
      unarmedFrame.sha256,
      armedFrame.sha256,
      'clearing both hands did not visibly change the rendered character',
    );

    await weaponSelect.selectOption(pair.value);
    await page.waitForFunction(
      (expected) => {
        const buttons = [
          ...document.querySelectorAll('.gear-preview__slot-select'),
        ];
        const main =
          buttons
            .find((button) =>
              button.getAttribute('aria-label')?.startsWith('Main Hand:'),
            )
            ?.getAttribute('aria-label') ?? '';
        const off =
          buttons
            .find((button) =>
              button.getAttribute('aria-label')?.startsWith('Off Hand:'),
            )
            ?.getAttribute('aria-label') ?? '';
        const stance = document.querySelector('#gear-stance');
        const weapons = document.querySelector('#gear-weapon-set-choice');
        return (
          !main.includes('Empty') &&
          !off.includes('Empty') &&
          stance instanceof HTMLSelectElement &&
          !stance.disabled &&
          stance.value === 'hws' &&
          weapons instanceof HTMLSelectElement &&
          weapons.value === expected
        );
      },
      pair.value,
      { timeout: 45_000 },
    );
    const restoredHands = await inspectHands();
    const restoredFrame = await screenshotHash('restored');
    const requestedWeaponNames = expectedIds.map((id) => byId.get(id)?.name);
    const weaponResponses = equipmentGlbs.filter((asset) =>
      expectedIds.some((id) => {
        const nifName =
          byId.get(id)?.modelId == null
            ? ''
            : heldModels[byId.get(id).modelId]?.nifName?.toLowerCase();
        return nifName && asset.url.toLowerCase().includes(`/${nifName}.glb`);
      }),
    );
    const gpu = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      const info = gl?.getExtension('WEBGL_debug_renderer_info');
      return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : null;
    });
    const result = {
      career: 'IRON_BREAKER',
      selectedConfig: pair,
      expectedWeaponIds: expectedIds,
      requestedWeaponNames,
      armedStance,
      clearedStance: 'un',
      restoredStance: await page.locator('#gear-stance').inputValue(),
      equippedLabels,
      armedHands,
      restoredHands,
      armedFrame,
      unarmedFrame,
      restoredFrame,
      weaponResponses,
      gpu,
      pageErrors,
      consoleErrors,
      requestFailures,
      graphQLErrors,
    };
    console.log(JSON.stringify(result, null, 2));
    assert.deepEqual(requestedWeaponNames.map(Boolean), [true, true]);
    assert.deepEqual(
      [armedHands['Main Hand'].id, armedHands['Off Hand'].id],
      expectedIds,
      'equipped item identity did not match selected source-backed configuration',
    );
    assert.deepEqual(
      [restoredHands['Main Hand'].id, restoredHands['Off Hand'].id],
      expectedIds,
      'restored item identity did not match selected source-backed configuration',
    );
    assert.equal(result.restoredStance, 'hws');
    assert.ok(
      weaponResponses.length >= 2 &&
        weaponResponses.every((response) => response.status === 200),
      'one-hand/shield GLBs did not all load',
    );
    assert.ok(
      gpu && !/swiftshader/i.test(gpu),
      `Hardware WebGL was not active: ${gpu}`,
    );
    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);
    assert.deepEqual(requestFailures, []);
    assert.deepEqual(graphQLErrors, []);
  } finally {
    await context.close();
  }
}).catch((error) => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
