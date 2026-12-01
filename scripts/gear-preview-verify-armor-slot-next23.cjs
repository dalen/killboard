const assert = require('node:assert/strict');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.resolve(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4180';
const heldModels = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/held-models.json'),
    'utf8',
  ),
).models;
const expected = {
  slot: 'MAIN_HAND',
  querySlots: ['MAIN_HAND', 'EITHER_HAND'],
  career: 'ENGINEER',
  race: 'DWARF',
  visible: {
    id: '322',
    name: "Me Ancestor's Ol' Spanner",
    modelId: 4957,
    nifName: 'DW_Spanner_1H_T3_01',
    careerMask: 8,
    raceMask: 1,
  },
  unavailable: {
    id: '700063',
    name: 'Spanner of Reprisal',
    modelId: 1190,
    careerMask: 8,
    raceMask: 1,
  },
};
assert.equal(
  heldModels[expected.visible.modelId]?.nifName,
  expected.visible.nifName,
);
assert.equal(heldModels[expected.unavailable.modelId], undefined);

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
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      return {
        renderer: ext
          ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
          : gl?.getParameter(gl.RENDERER),
      };
    });
    assert.ok(
      gpu.renderer && !/swiftshader|software raster/i.test(gpu.renderer),
      `Hardware WebGL required: ${JSON.stringify(gpu)}`,
    );
    await page.locator('#gear-career').selectOption(expected.career);
    await page.waitForFunction(
      (career) =>
        document.querySelector('#gear-career')?.value === career &&
        document.querySelector('.gear-preview__looks-panel')?.dataset.career ===
          career,
      expected.career,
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

    const search = async (name) => {
      await page
        .locator('.gear-preview__slot-select[aria-label^="Main Hand:"]')
        .first()
        .click();
      const change = page.getByRole('button', {
        name: 'Change equipped item',
        exact: true,
      });
      if (await change.count()) await change.click();
      await page.locator('#gear-item-search').fill(name);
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
            entry.name === name &&
            entry.career === expected.career &&
            entry.slots?.includes(expected.slot),
        );
      return { labels, operation };
    };

    const positive = await search(expected.visible.name);
    const positiveItem = positive.operation?.nodes.find(
      (item) => String(item.id) === expected.visible.id,
    );
    assert.deepEqual(positive.operation?.slots, expected.querySlots);
    assert.ok(
      positive.labels.some((label) => label.includes(expected.visible.name)),
    );
    assert.deepEqual(
      positiveItem && [
        String(positiveItem.id),
        positiveItem.name,
        positiveItem.slot,
        positiveItem.modelId,
      ],
      [
        expected.visible.id,
        expected.visible.name,
        expected.slot,
        expected.visible.modelId,
      ],
    );
    assert.deepEqual(positiveItem?.careerRestriction, ['ENGINEER']);
    assert.deepEqual(positiveItem?.raceRestriction, ['DWARF']);
    const positiveResultIndex = await page
      .locator('.gear-preview__result')
      .evaluateAll(
        (nodes, name) =>
          nodes.findIndex(
            (node) =>
              node.querySelector('strong')?.textContent?.trim() === name,
          ),
        expected.visible.name,
      );
    assert.notEqual(positiveResultIndex, -1);
    await page
      .locator('.gear-preview__result')
      .nth(positiveResultIndex)
      .click();
    await page.waitForFunction(
      ({ id, name }) => {
        const slot = document.querySelector(
          '.gear-preview__slot-select[aria-label^="Main Hand:"]',
        );
        const params = new URLSearchParams(
          location.hash.replace(/^#gearpreview=/, ''),
        );
        return (
          slot?.getAttribute('aria-label')?.includes(name) &&
          params.get('item_MAIN_HAND') === id
        );
      },
      { id: expected.visible.id, name: expected.visible.name },
      { timeout: 20_000 },
    );

    const negative = await search(expected.unavailable.name);
    const unavailableItem = negative.operation?.nodes.find(
      (item) => String(item.id) === expected.unavailable.id,
    );
    assert.deepEqual(negative.operation?.slots, expected.querySlots);
    assert.ok(
      unavailableItem,
      'The source/API candidate is present before the local held-model compatibility guard',
    );
    assert.ok(
      !negative.labels.some((label) =>
        label.includes(expected.unavailable.name),
      ),
      'A held item without a local model mapping must not appear as an equipable selector result',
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
          localHeldModels: {
            mapped: heldModels[expected.visible.modelId],
            unmappedId: expected.unavailable.modelId,
            unmappedPresent: Boolean(heldModels[expected.unavailable.modelId]),
          },
          positive: {
            querySlots: positive.operation?.slots,
            item: positiveItem,
            selectedHash: await page.evaluate(() => location.hash),
          },
          negative: {
            querySlots: negative.operation?.slots,
            apiCandidatePresent: Boolean(unavailableItem),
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
