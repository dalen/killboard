const assert = require('node:assert/strict');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4203';
const characterId = process.env.GEAR_PREVIEW_CHARACTER_ID ?? '645193';
const scenarios = [
  { name: 'held-models-late', delayedPath: '/gear-preview/held-models.json' },
  { name: 'figures-index-late', delayedPath: '/art/figures/index.json' },
];

withGearPreviewBrowser(async (browser) => {
  const results = [];
  for (const scenario of scenarios) {
    const page = await browser.newPage({
      viewport: { width: 1920, height: 1080 },
      deviceScaleFactor: 1,
    });
    const pageErrors = [];
    const failedRequests = [];
    const responses = [];
    const startedAt = Date.now();
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('requestfailed', (request) =>
      failedRequests.push({
        url: request.url(),
        error: request.failure()?.errorText,
      }),
    );
    page.on('response', (response) => {
      if (response.url().includes(scenario.delayedPath)) {
        responses.push({
          url: response.url(),
          status: response.status(),
          elapsedMs: Date.now() - startedAt,
        });
      }
    });
    await page.route(`**${scenario.delayedPath}`, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1400));
      await route.continue();
    });

    await page.goto(
      `${baseUrl}/character/${characterId}/gear-preview#gearpreview=animate=0`,
      { waitUntil: 'domcontentloaded', timeout: 60000 },
    );
    await page
      .locator(
        '.gear-preview__scene-viewport [data-renderer="wartool"][data-renderer-model]',
      )
      .waitFor({ state: 'visible', timeout: 90000 });
    await page
      .locator('.gear-preview__stage canvas')
      .waitFor({ state: 'visible', timeout: 30000 });
    await page
      .locator(
        '.gear-preview__slots--left button[aria-label^="Body: Sovereign Corslet of the Savior"]',
      )
      .waitFor({ state: 'visible', timeout: 30000 });

    assert.ok(
      responses.length >= 1,
      `${scenario.name}: delayed resource should respond`,
    );
    assert.ok(
      responses.every(
        ({ status, elapsedMs }) => status === 200 && elapsedMs >= 1200,
      ),
      `${scenario.name}: all delayed resource responses should succeed after the delay: ${JSON.stringify(responses)}`,
    );
    assert.deepEqual(
      pageErrors,
      [],
      `${scenario.name}: ${pageErrors.join(' | ')}`,
    );
    assert.deepEqual(
      failedRequests,
      [],
      `${scenario.name}: ${JSON.stringify(failedRequests)}`,
    );
    results.push({
      scenario: scenario.name,
      delayedResponses: responses,
      bodySlotLoaded: true,
      rendererMounted: true,
      pageErrors,
      failedRequests,
    });
    await page.close();
  }
  console.log(JSON.stringify(results, null, 2));
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
