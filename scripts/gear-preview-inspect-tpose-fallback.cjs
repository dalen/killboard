const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl =
  process.env.GEAR_PREVIEW_BASE_URL ??
  'https://killboard.returnofreckoning.com';
const characterId = process.env.GEAR_PREVIEW_CHARACTER_ID ?? '645193';
const captures =
  process.env.GEAR_PREVIEW_CAPTURE_DIR ??
  path.join(os.tmpdir(), 'gear-preview-pose-tpose-emissary');
fs.mkdirSync(captures, { recursive: true });

withGearPreviewBrowser(async (browser) => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  const pageErrors = [];
  const requestFailures = [];
  const motionResponses = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('requestfailed', (request) =>
    requestFailures.push({
      url: request.url(),
      error: request.failure()?.errorText,
    }),
  );
  page.on('response', (response) => {
    const pathname = new URL(response.url()).pathname;
    if (pathname.endsWith('.glb') && pathname.includes('/art/anims/')) {
      motionResponses.push({
        pathname,
        method: response.request().method(),
        status: response.status(),
      });
    }
  });

  const route = `${baseUrl}/character/${characterId}/gear-preview#gearpreview=stance=hws&animation=cor_slow&animate=0`;
  const stage = page.locator('.gear-preview__stage');
  const canvas = stage.locator('canvas');
  const frame = (compare = false) =>
    canvas.evaluate((element, compare) => {
      const gl = element.getContext('webgl2');
      const width = gl.drawingBufferWidth;
      const height = gl.drawingBufferHeight;
      const pixels = new Uint8Array(width * height * 4);
      gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let opaque = 0;
      let different = 0;
      const baseline = compare ? element.poseTestFrame : undefined;
      for (let offset = 3; offset < pixels.length; offset += 4) {
        if (pixels[offset] >= 16) opaque += 1;
        if (baseline && baseline[offset] >= 16 !== pixels[offset] >= 16)
          different += 1;
      }
      if (!compare) element.poseTestFrame = pixels;
      return {
        opaque,
        different,
        compared: baseline?.length === pixels.length,
      };
    }, compare);
  await page.goto(route, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page
    .locator(
      '.gear-preview__scene-viewport [data-renderer="wartool"][data-renderer-model]',
    )
    .waitFor({ state: 'visible', timeout: 90000 });
  await page
    .locator('.gear-preview__stage canvas')
    .waitFor({ state: 'visible', timeout: 30000 });
  await page.waitForFunction(
    () => {
      const pose = document.querySelector('#gear-animation');
      return pose instanceof HTMLSelectElement && pose.value === 'cor_slow';
    },
    undefined,
    { timeout: 90000 },
  );
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('[role="status"]')].some((element) =>
        element.textContent?.includes(
          'is unavailable. Showing cor ready instead.',
        ),
      ),
    undefined,
    { timeout: 30000 },
  );
  const selectedPose = await page.locator('#gear-animation').inputValue();
  const warning = await page.locator('[role="status"]').allTextContents();
  if (
    !motionResponses.some(
      ({ pathname, method, status }) =>
        pathname.endsWith('/emm_hws_cor_ready.glb') &&
        method === 'GET' &&
        status === 200,
    )
  ) {
    await page.waitForResponse(
      (response) =>
        response.status() === 200 &&
        response.request().method() === 'GET' &&
        new URL(response.url()).pathname.endsWith('/emm_hws_cor_ready.glb'),
      { timeout: 30000 },
    );
  }
  await page.waitForTimeout(900);
  const slowFrame = await frame();
  assert.ok(slowFrame.opaque > 1_000, 'Missing pose must render the character');
  await stage.screenshot({
    path: path.join(captures, 'fallback-cor-slow.png'),
  });

  await page
    .locator('summary')
    .filter({ hasText: 'Backdrop and view' })
    .click();
  await page
    .locator('#gear-animation')
    .waitFor({ state: 'visible', timeout: 10000 });
  await page.locator('#gear-animation').selectOption('cor_ready');
  await page.getByText('Showing cor ready instead.', { exact: false }).waitFor({
    state: 'detached',
  });
  await page.waitForTimeout(900);
  const readyFrame = await frame(true);
  await stage.screenshot({
    path: path.join(captures, 'fallback-direct-cor-ready.png'),
  });
  assert.ok(
    readyFrame.compared &&
      readyFrame.different / Math.max(slowFrame.opaque, readyFrame.opaque) <
        0.03,
    `Fallback silhouette must match the selected ready pose: ${JSON.stringify(readyFrame)}`,
  );
  const missingPoseResponse = motionResponses.find(
    ({ pathname, method }) =>
      pathname.endsWith('/emm_hws_cor_slow.glb') && method === 'HEAD',
  );
  assert.equal(
    missingPoseResponse?.status,
    404,
    'The fixture must reach the missing-pose path',
  );
  assert.ok(
    !motionResponses.some(
      ({ pathname, method }) =>
        pathname.endsWith('/emm_hws_cor_slow.glb') && method === 'GET',
    ),
  );

  if (process.env.GEAR_PREVIEW_POSE_MULTIVIEW === '1') {
    const rotate = async (direction) => {
      const bounds = await canvas.boundingBox();
      const x = bounds.x + bounds.width / 2;
      const y = bounds.y + bounds.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(
        x + direction * Math.round(bounds.width * 0.46),
        y,
        { steps: 16 },
      );
      await page.mouse.up();
      await page.waitForTimeout(850);
    };
    await canvas.hover();
    await page.mouse.wheel(0, 100);
    await page.waitForTimeout(850);
    await canvas.screenshot({
      path: path.join(captures, 'pose-armoured-front.png'),
    });
    await rotate(-1);
    await canvas.screenshot({
      path: path.join(captures, 'pose-armoured-back.png'),
    });
    for (const slot of [
      'Helm',
      'Shoulder',
      'Back',
      'Body',
      'Gloves',
      'Belt',
      'Boots',
    ]) {
      const button = page.getByRole('button', {
        name: new RegExp(`^${slot}:`),
      });
      if (
        !(await button.count()) ||
        (await button.getAttribute('aria-label')).includes(': Empty')
      )
        continue;
      await button.click();
      await page
        .getByRole('button', { name: 'Hide item', exact: true })
        .click();
      await page.keyboard.press('Escape');
    }
    await page.waitForTimeout(850);
    assert.ok(
      (await frame()).opaque > 1_000,
      'Unarmoured character must render',
    );
    await canvas.screenshot({
      path: path.join(captures, 'pose-unarmoured-back.png'),
    });
    await rotate(1);
    await canvas.screenshot({
      path: path.join(captures, 'pose-unarmoured-front.png'),
    });
  }

  console.log(
    JSON.stringify(
      {
        route,
        selectedPose,
        missingPoseResponse,
        availablePoseResponse: motionResponses.find(
          ({ pathname, method }) =>
            pathname.endsWith('/emm_hws_cor_ready.glb') && method === 'GET',
        ),
        warning,
        fallbackMatchesReady: true,
        differentSilhouettePixels: readyFrame.different,
        opaquePixels: readyFrame.opaque,
        pageErrors,
        requestFailures,
        captures,
      },
      null,
      2,
    ),
  );
  assertNoErrors(pageErrors, requestFailures);
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

function assertNoErrors(pageErrors, requestFailures) {
  if (pageErrors.length || requestFailures.length) {
    throw new Error(JSON.stringify({ pageErrors, requestFailures }));
  }
}
