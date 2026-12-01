const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const renderer = 'wartool';
const expectedOptionalAsset404s = new Set([
  '/live/art/figures/decal-sizes.json',
  '/live/art/figures/decals/emm_base_hacc_02/tint/emm_base_hacc_02_tint_01.png',
  '/live/art/figures/decals/emm_base_hacc_eyepatch_01/tint/emm_base_hacc_eyepatch_01_tint_01.png',
  '/live/art/figures/decals/emm_base_hacc_eyepatch_01/specular/emm_base_hacc_eyepatch_01_spec_01.png',
  '/live/art/figures/decals/emm_base_beard_b/specular/emm_base_beard_b_spec_01.png',
]);

withGearPreviewBrowser(async (browser) => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
  });
  try {
    const page = await context.newPage();
    const pageErrors = [];
    const consoleErrors = [];
    const requestFailures = [];
    const animationResponses = [];
    const asset404s = [];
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
    page.on('response', (response) => {
      const url = new URL(response.url());
      if (/\/art\/anims\/.*\.glb$/i.test(url.pathname))
        animationResponses.push({
          url: response.url(),
          status: response.status(),
        });
      if (response.status() === 404 && url.hostname === 'assets.warol.net')
        asset404s.push(url.pathname);
    });

    await page.goto(
      `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`,
      { waitUntil: 'domcontentloaded', timeout: 45_000 },
    );
    await page
      .locator('.gear-preview__scene-viewport canvas')
      .waitFor({ state: 'visible', timeout: 60_000 });
    await page.waitForFunction(
      () => document.querySelectorAll('.gear-preview__slot-select').length > 0,
      undefined,
      { timeout: 60_000 },
    );
    await page
      .locator('summary')
      .filter({ hasText: 'Backdrop and view' })
      .click();
    await page.waitForFunction(
      () => document.querySelectorAll('#gear-animation option').length > 2,
      undefined,
      { timeout: 60_000 },
    );

    const initialAnimation = await page.locator('#gear-animation').inputValue();
    assert.equal(initialAnimation, 'cor_ready');
    assert.ok(
      await page.locator('#gear-animation option[value="cor_walk"]').count(),
      'source-backed cor_walk pose option is missing',
    );
    const canvasBounds = await page
      .locator('.gear-preview__scene-viewport canvas')
      .boundingBox();
    assert.ok(
      canvasBounds && canvasBounds.width > 0 && canvasBounds.height > 0,
      'character canvas has no visible area',
    );
    const capture = async (label) => {
      await page.waitForTimeout(900);
      const bytes = await page.screenshot({
        path: path.join(
          os.tmpdir(),
          `gear-preview-pose-${renderer}-${label}.png`,
        ),
        clip: canvasBounds,
      });
      return crypto.createHash('sha256').update(bytes).digest('hex');
    };
    const readyFrame = await capture('ready');

    const walkResponse = page.waitForResponse(
      (response) =>
        response.status() === 200 &&
        new URL(response.url()).pathname.endsWith('/emm_hws_cor_walk.glb'),
      { timeout: 30_000 },
    );
    await page.locator('#gear-animation').selectOption('cor_walk');
    await walkResponse;
    await page.waitForFunction(
      () => location.hash.includes('animation=cor_walk'),
      undefined,
      { timeout: 10_000 },
    );
    const walkFrame = await capture('walk');
    assert.notEqual(
      walkFrame,
      readyFrame,
      'selecting cor_walk did not change the rendered character frame',
    );

    await page.locator('#gear-speed').selectOption('0.5');
    await page
      .locator('.gear-preview__view-controls input[type="checkbox"]')
      .nth(1)
      .check();
    await page.waitForFunction(
      () => {
        const query = new URLSearchParams(
          location.hash.slice('#gearpreview='.length),
        );
        return (
          query.get('animation') === 'cor_walk' &&
          query.get('speed') === '0.5' &&
          !query.has('animate')
        );
      },
      undefined,
      { timeout: 10_000 },
    );
    const movingFrames = {
      first: await capture('walk-moving-first'),
      second: await capture('walk-moving-second'),
    };
    assert.notEqual(
      movingFrames.first,
      movingFrames.second,
      'Animate did not advance the rendered cor_walk pose at 50% speed',
    );
    const beforeRefresh = {
      animation: await page.locator('#gear-animation').inputValue(),
      speed: await page.locator('#gear-speed').inputValue(),
      animate: await page
        .locator('.gear-preview__view-controls input[type="checkbox"]')
        .nth(1)
        .isChecked(),
      body: await page
        .locator('.gear-preview__slot-select')
        .filter({ hasText: 'Body' })
        .first()
        .getAttribute('aria-label'),
      hash: page.url().split('#')[1],
    };

    await page.reload({ waitUntil: 'domcontentloaded', timeout: 45_000 });
    await page
      .locator('.gear-preview__scene-viewport canvas')
      .waitFor({ state: 'visible', timeout: 60_000 });
    await page.waitForFunction(
      () => document.querySelectorAll('.gear-preview__slot-select').length > 0,
      undefined,
      { timeout: 60_000 },
    );
    await page
      .locator('summary')
      .filter({ hasText: 'Backdrop and view' })
      .click();
    await page.waitForFunction(
      () =>
        document.querySelector('#gear-animation')?.value === 'cor_walk' &&
        document.querySelector('#gear-speed')?.value === '0.5',
      undefined,
      { timeout: 30_000 },
    );
    const afterRefresh = {
      animation: await page.locator('#gear-animation').inputValue(),
      speed: await page.locator('#gear-speed').inputValue(),
      animate: await page
        .locator('.gear-preview__view-controls input[type="checkbox"]')
        .nth(1)
        .isChecked(),
      body: await page
        .locator('.gear-preview__slot-select')
        .filter({ hasText: 'Body' })
        .first()
        .getAttribute('aria-label'),
      hash: page.url().split('#')[1],
    };
    const walkReloadFrame = await capture('walk-refresh');
    const gpu = await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      const extension = gl?.getExtension('WEBGL_debug_renderer_info');
      return extension
        ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL)
        : null;
    });

    const unexpectedAsset404s = [...new Set(asset404s)].filter(
      (asset) => !expectedOptionalAsset404s.has(asset),
    );
    const output = {
      renderer,
      initialAnimation,
      selectedAnimation: 'cor_walk',
      readyFrame,
      walkFrame,
      movingFrames,
      walkReloadFrame,
      animationResponses,
      expectedOptionalAsset404s: [...new Set(asset404s)],
      unexpectedAsset404s,
      beforeRefresh,
      afterRefresh,
      gpu,
      pageErrors,
      consoleErrors,
      requestFailures,
    };
    console.log(JSON.stringify(output, null, 2));
    assert.equal(beforeRefresh.animation, 'cor_walk');
    assert.equal(beforeRefresh.speed, '0.5');
    assert.equal(beforeRefresh.animate, true);
    assert.equal(afterRefresh.animation, 'cor_walk');
    assert.equal(afterRefresh.speed, '0.5');
    assert.equal(afterRefresh.animate, true);
    assert.equal(
      afterRefresh.body,
      beforeRefresh.body,
      'pose reload changed equipment identity',
    );
    assert.ok(
      animationResponses.some(
        (response) =>
          response.url.endsWith('/emm_hws_cor_walk.glb') &&
          response.status === 200,
      ),
      'selected pose GLB did not load',
    );
    assert.deepEqual(
      unexpectedAsset404s,
      [],
      'unexpected game asset 404s occurred',
    );
    assert.deepEqual(pageErrors, []);
    assert.deepEqual(consoleErrors, []);
    assert.deepEqual(requestFailures, []);
  } finally {
    await context.close();
  }
}).catch((error) => {
  console.error(error.stack || error);
  process.exitCode = 1;
});
