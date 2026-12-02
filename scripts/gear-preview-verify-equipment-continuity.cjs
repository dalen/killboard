const assert = require('node:assert/strict');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4205';
const scene = '.gear-preview__scene-viewport';
const searchInput = '#gear-item-search';
const result = '.gear-preview__result';

withGearPreviewBrowser(async (browser) => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const page = await context.newPage();
  const errors = [];
  const searches = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/graphql', async (route) => {
    const operation = route.request().postDataJSON();
    if (operation?.operationName === 'SearchGearPreviewItems') {
      searches.push(operation.variables.where);
      await new Promise((resolve) => setTimeout(resolve, 350));
    }
    await route.continue();
  });
  await page.goto(
    `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`,
  );
  await page.locator(`${scene} [data-renderer-model]`).waitFor();
  const canvas = page.locator(`${scene} canvas`);
  await canvas.waitFor();
  await page.waitForFunction(() => {
    const sets = document.querySelector('#gear-armor-set-choice');
    return (
      sets instanceof HTMLSelectElement &&
      !sets.disabled &&
      sets.options.length > 2
    );
  });
  const body = page.getByRole('button', { name: /^Body:/ });
  assert.match(
    await body.getAttribute('aria-label'),
    /Visual appearance: Sentinel Corslet/,
  );

  const sampleScene = async () =>
    page.evaluate((scene) => {
      const element = document.querySelector(`${scene} canvas`);
      const model = document.querySelector(`${scene} [data-renderer-model]`);
      const gl = element.getContext('webgl2');
      const width = 64;
      const height = 64;
      const bytes = new Uint8Array(width * height * 4);
      const state = {
        running: true,
        frames: 0,
        minOpaque: Infinity,
        lost: 0,
        interruptions: {},
        hashes: new Map(),
      };
      const sample = () => {
        if (!state.running) return;
        const currentCanvas = document.querySelector(`${scene} canvas`);
        const currentModel = document.querySelector(
          `${scene} [data-renderer-model]`,
        );
        const reason =
          currentCanvas == null
            ? 'canvas missing'
            : currentCanvas !== element
              ? 'canvas replaced'
              : currentModel !== model
                ? 'model replaced'
                : !element.getBoundingClientRect().height
                  ? `canvas collapsed (${element.style.cssText})`
                  : getComputedStyle(element).visibility !== 'visible'
                    ? 'canvas hidden'
                    : null;
        if (reason) {
          state.lost++;
          const key = `${state.action ?? 'starting'}: ${reason}`;
          state.interruptions[key] = (state.interruptions[key] ?? 0) + 1;
          state.firstInterruption ??= {
            state: document.querySelector(scene)?.innerText,
            main: document.querySelector('main')?.innerText?.slice(0, 350),
            progress: document.querySelectorAll('progress').length,
          };
        } else {
          gl.readPixels(
            Math.round((gl.drawingBufferWidth - width) / 2),
            Math.round(gl.drawingBufferHeight * 0.54),
            width,
            height,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            bytes,
          );
          let opaque = 0;
          let hash = 2166136261;
          for (let i = 0; i < bytes.length; i++) {
            if (i % 4 === 3 && bytes[i] >= 16) opaque++;
            hash = Math.imul(hash ^ bytes[i], 16777619);
          }
          state.minOpaque = Math.min(state.minOpaque, opaque);
          state.hashes.set(hash, (state.hashes.get(hash) ?? 0) + 1);
          state.firstHash ??= hash;
          state.lastHash = hash;
        }
        state.frames++;
        requestAnimationFrame(sample);
      };
      window.gearPreviewSceneSample = state;
      sample();
    }, scene);
  const stopSampling = () =>
    page.evaluate(() => {
      const state = window.gearPreviewSceneSample;
      state.running = false;
      return { ...state, hashes: [...state.hashes] };
    });
  const recordAction = (action) =>
    page.evaluate((action) => {
      window.gearPreviewSceneSample.action = action;
    }, action);
  const labels = () =>
    page
      .locator('.gear-preview__slot-select')
      .evaluateAll((elements) =>
        elements.map((element) => element.getAttribute('aria-label')),
      );
  const openReplacementSearch = async (slot, action) => {
    await slot.click();
    await page.getByRole('button', { name: action, exact: true }).click();
    await page.locator(searchInput).waitFor();
  };
  const assertContinuous = (stats, action) => {
    assert.ok(
      stats.frames > 10 && stats.lost === 0 && stats.minOpaque > 100,
      `${action} interrupted the character render: ${JSON.stringify(stats)}`,
    );
  };

  await page.waitForTimeout(1700);
  const slotsBefore = await labels();
  await sampleScene();
  await recordAction('open body');
  await openReplacementSearch(body, 'Change equipped item');
  const input = page.locator(searchInput);
  await recordAction('type in body');
  await input.pressSequentially('sentinel', { delay: 85 });
  await page.locator(result).first().waitFor();
  await input.press('Backspace');
  await input.fill('');
  await input.pressSequentially('sovereign', { delay: 50 });
  await page
    .locator(result)
    .filter({ hasText: /Sovereign/ })
    .first()
    .waitFor();
  await page.keyboard.press('Escape');
  await recordAction('open cloak');
  await openReplacementSearch(
    page.getByRole('button', { name: /^Back:/ }),
    'Change appearance',
  );
  await input.pressSequentially('cloak', { delay: 50 });
  await recordAction('wait for cloak results');
  await page.locator(result).first().waitFor();
  await page.keyboard.press('Escape');
  const search = await stopSampling();
  assertContinuous(search, 'Item search');
  assert.equal(search.hashes.length, 1, 'Item search changed a rendered frame');
  assert.deepEqual(await labels(), slotsBefore, 'Search changed a slot');
  assert.ok(
    searches.some(({ slot }) => slot.in.includes('BODY')) &&
      searches.some(({ slot }) => slot.in.includes('BACK')),
  );

  await body.click();
  await sampleScene();
  await recordAction('reset body');
  await page
    .getByRole('button', { name: 'Reset appearance', exact: true })
    .click();
  await page.waitForFunction(() => {
    const label = document
      .querySelector('button[aria-label^="Body:"]')
      ?.getAttribute('aria-label');
    return (
      label?.includes('Sovereign Corslet of the Savior') &&
      !label.includes('Visual appearance:')
    );
  });
  await page.waitForTimeout(1400);
  const reset = await stopSampling();
  assertContinuous(reset, 'Reset appearance');
  assert.notEqual(
    reset.firstHash,
    reset.lastHash,
    'Reset should change the rendered armour',
  );

  await openReplacementSearch(body, 'Change equipped item');
  await input.fill('Sentinel Corslet');
  await page
    .locator(result)
    .filter({ hasText: /Sentinel Corslet/ })
    .first()
    .click();
  await page.getByRole('button', { name: /^Body: Sentinel Corslet/ }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify(
      { search, reset, requests: searches.length, errors },
      null,
      2,
    ),
  );
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
