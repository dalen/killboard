const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.resolve(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4180';

// Waremu DevAPI Items record 303157: Archmage ranked-group trophy, model 6481,
// slotId 15, no race restriction, and career mask 524288 (Archmage only).
// It is a positive Trophy 1 item and an exact-slot negative case for Trophy 2.
const expected = {
  id: '303157',
  name: '1st place Archmage, Ranked Group Season 2',
  sourceSlot: 'TROPHY1',
  negativeSlot: 'TROPHY2',
  modelId: 6481,
  sourceSlotId: 15,
  sourceCareerMask: 524288,
  allowedCareer: 'ARCHMAGE',
};

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
  });
  const searches = [];
  const pageErrors = [];
  const consoleErrors = [];
  const requestFailures = [];
  const relevantBadResponses = [];
  const optionalAppearanceFailures = [];

  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('requestfailed', (request) => {
    if (/assets\.warol\.net\/live\/art\/figures\/decals\//i.test(request.url()))
      optionalAppearanceFailures.push({
        url: request.url(),
        error: request.failure()?.errorText,
      });
    else
      requestFailures.push({
        url: request.url(),
        error: request.failure()?.errorText,
      });
  });
  page.on('response', async (response) => {
    if (response.status() >= 400) {
      if (
        /assets\.warol\.net\/live\/art\/figures\/decals\//i.test(response.url())
      )
        optionalAppearanceFailures.push({
          url: response.url(),
          status: response.status(),
        });
      else if (
        /graphql|gear-preview|assets\.warol\.net\/live\/art\/figures\/index\.json/i.test(
          response.url(),
        )
      )
        relevantBadResponses.push({
          url: response.url(),
          status: response.status(),
        });
    }
    if (!response.url().includes('/graphql')) return;
    try {
      const body = response.request().postDataJSON();
      for (const operation of Array.isArray(body) ? body : [body]) {
        if (operation?.operationName !== 'SearchGearPreviewItems') continue;
        const payload = await response.json();
        const data = Array.isArray(payload)
          ? payload.find((entry) => entry?.data?.items || entry?.errors?.length)
          : payload;
        searches.push({
          name: operation.variables?.where?.name?.contains,
          slots:
            operation.variables?.where?.slot?.in ??
            (operation.variables?.where?.slot?.eq
              ? [operation.variables.where.slot.eq]
              : []),
          career: operation.variables?.career,
          nodes: data?.data?.items?.nodes ?? [],
          errors: data?.errors ?? [],
        });
      }
    } catch {
      /* Ignore unrelated and non-JSON requests. */
    }
  });

  try {
    await page.goto(
      `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`,
      { waitUntil: 'domcontentloaded', timeout: 45_000 },
    );
    const canvas = page.locator('.gear-preview__scene-viewport canvas');
    await canvas.waitFor({ state: 'visible', timeout: 60_000 });
    const gpu = await canvas.evaluate((element) => {
      const gl = element.getContext('webgl2') || element.getContext('webgl');
      const extension = gl?.getExtension('WEBGL_debug_renderer_info');
      return {
        renderer: extension
          ? gl.getParameter(extension.UNMASKED_RENDERER_WEBGL)
          : gl?.getParameter(gl.RENDERER),
      };
    });
    assert.ok(
      gpu.renderer && !/swiftshader|software raster/i.test(gpu.renderer),
      `Hardware WebGL is required: ${JSON.stringify(gpu)}`,
    );
    await page.locator('#gear-career').selectOption(expected.allowedCareer);
    await page.waitForFunction(
      (career) =>
        document.querySelector('#gear-career')?.value === career &&
        document.querySelector('.gear-preview__looks-panel')?.dataset.career ===
          career,
      expected.allowedCareer,
      { timeout: 45_000 },
    );
    await page.waitForFunction(
      () => {
        const select = document.querySelector('#gear-armor-set-choice');
        return select instanceof HTMLSelectElement && !select.disabled;
      },
      undefined,
      { timeout: 60_000 },
    );

    const searchSlot = async (slotNumber, slot) => {
      await page
        .locator(
          `.gear-preview__slot-select[aria-label^="Trophy ${slotNumber}:"]`,
        )
        .first()
        .click();
      const change = page.getByRole('button', {
        name: 'Change equipped item',
        exact: true,
      });
      if (await change.count()) await change.click();
      await page.locator('#gear-item-search').fill(expected.name);
      await page.waitForFunction(
        () => {
          const results = document.querySelector('.gear-preview__results');
          return results && !results.textContent?.includes('Searching…');
        },
        undefined,
        { timeout: 45_000 },
      );
      await page.waitForTimeout(350);
      const labels = await page
        .locator('.gear-preview__result')
        .evaluateAll((nodes) =>
          nodes.map((node) => node.textContent?.trim() ?? ''),
        );
      const operation = [...searches]
        .reverse()
        .find(
          (entry) =>
            entry.name === expected.name &&
            entry.career === expected.allowedCareer &&
            entry.slots?.includes(slot),
        );
      return { labels, operation };
    };

    const positive = await searchSlot(1, expected.sourceSlot);
    const positiveNode = positive.operation?.nodes.find(
      (item) => String(item.id) === expected.id,
    );
    assert.deepEqual(positive.operation?.slots, ['TROPHY1']);
    assert.ok(
      positive.labels.some((label) => label.includes(expected.name)),
      'Archmage Trophy 1 must offer the source item',
    );
    assert.deepEqual(
      positiveNode && [
        String(positiveNode.id),
        positiveNode.slot,
        positiveNode.modelId,
      ],
      [expected.id, expected.sourceSlot, expected.modelId],
    );
    assert.deepEqual(positiveNode?.careerRestriction, ['ARCHMAGE']);
    const exactResult = await page
      .locator('.gear-preview__result')
      .evaluateAll(
        (nodes, expectedName) =>
          nodes.findIndex(
            (node) =>
              node.querySelector('strong')?.textContent?.trim() ===
              expectedName,
          ),
        expected.name,
      );
    assert.notEqual(exactResult, -1);
    await page.locator('.gear-preview__result').nth(exactResult).click();
    await page.waitForFunction(
      (itemId) => {
        const slot = document.querySelector(
          '.gear-preview__slot-select[aria-label^="Trophy 1:"]',
        );
        const params = new URLSearchParams(
          location.hash.replace(/^#gearpreview=/, ''),
        );
        return (
          slot?.getAttribute('aria-label')?.includes('1st place Archmage') &&
          params.get('item_TROPHY1') === itemId
        );
      },
      expected.id,
      { timeout: 20_000 },
    );
    const equipped = await page
      .locator('.gear-preview__slot-select[aria-label^="Trophy 1:"]')
      .getAttribute('aria-label');

    const negative = await searchSlot(2, expected.negativeSlot);
    const mismatchNode = negative.operation?.nodes.find(
      (item) => String(item.id) === expected.id,
    );
    assert.deepEqual(
      negative.operation?.slots,
      ['TROPHY2'],
      'Trophy 2 must query only its own slot',
    );
    assert.ok(
      !negative.labels.some((label) => label.includes(expected.name)),
      'Trophy 2 must not offer the Trophy 1-only source item',
    );
    assert.equal(
      mismatchNode,
      undefined,
      'The live exact-slot query must exclude the Trophy 1 item from Trophy 2',
    );

    console.log(
      JSON.stringify(
        {
          worktree: root,
          head: execFileSync('git', ['rev-parse', 'HEAD'], {
            cwd: root,
            encoding: 'utf8',
          }).trim(),
          source: expected,
          positive: {
            career: expected.allowedCareer,
            liveQuery: { slots: positive.operation?.slots, item: positiveNode },
            selectorLabels: positive.labels,
            equipped,
          },
          negative: {
            career: expected.allowedCareer,
            queriedSlot: expected.negativeSlot,
            liveQuery: {
              slots: negative.operation?.slots,
              itemPresent: Boolean(mismatchNode),
            },
            selectorLabels: negative.labels,
          },
          hardwareWebGL: gpu,
          pageErrors,
          consoleErrors,
          requestFailures,
          relevantBadResponses,
          optionalAppearanceFailures,
        },
        null,
        2,
      ),
    );
    assert.equal(pageErrors.length, 0);
    assert.equal(requestFailures.length, 0);
    assert.equal(relevantBadResponses.length, 0);
  } finally {
    await page.close().catch(() => {});
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
