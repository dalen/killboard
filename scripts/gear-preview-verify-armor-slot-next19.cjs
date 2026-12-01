const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.resolve(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4180';

// Waremu DevAPI Items/5127: Triumphant Hoeth Medallion, model 787,
// source slotId 33 (JEWELLERY3), Swordmaster career mask 65536, set 7166.
// Check that this exact-slot item cannot leak into the Jewellery 2 selector.
const expected = {
  id: '5127',
  name: 'Triumphant Hoeth Medallion',
  modelId: 787,
  sourceSlot: 'JEWELLERY3',
  sourceSlotId: 33,
  sourceCareerMask: 65536,
  career: 'SWORD_MASTER',
  positiveSlots: ['JEWELLERY1', 'JEWELLERY2', 'JEWELLERY3'],
  negativeSlots: ['JEWELLERY1', 'JEWELLERY2'],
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

    const search = async (label, slot) => {
      await page
        .locator(`.gear-preview__slot-select[aria-label^="${label}:"]`)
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
            entry.career === expected.career &&
            entry.slots?.includes(slot),
        );
      return { labels, operation };
    };

    const positive = await search('Jewellery 3', 'JEWELLERY3');
    const positiveItem = positive.operation?.nodes.find(
      (item) => String(item.id) === expected.id,
    );
    assert.deepEqual(positive.operation?.slots, expected.positiveSlots);
    assert.ok(positive.labels.some((label) => label.includes(expected.name)));
    assert.deepEqual(
      positiveItem && [
        String(positiveItem.id),
        positiveItem.name,
        positiveItem.slot,
        positiveItem.modelId,
      ],
      [expected.id, expected.name, expected.sourceSlot, expected.modelId],
    );
    assert.deepEqual(positiveItem?.careerRestriction, ['SWORD_MASTER']);
    const exactResult = await page
      .locator('.gear-preview__result')
      .evaluateAll(
        (nodes, name) =>
          nodes.findIndex(
            (node) =>
              node.querySelector('strong')?.textContent?.trim() === name,
          ),
        expected.name,
      );
    assert.notEqual(exactResult, -1);
    await page.locator('.gear-preview__result').nth(exactResult).click();
    await page.waitForFunction(
      (itemId) => {
        const button = document.querySelector(
          '.gear-preview__slot-select[aria-label^="Jewellery 3:"]',
        );
        const params = new URLSearchParams(
          location.hash.replace(/^#gearpreview=/, ''),
        );
        return (
          button
            ?.getAttribute('aria-label')
            ?.includes('Triumphant Hoeth Medallion') &&
          params.get('item_JEWELLERY3') === itemId
        );
      },
      expected.id,
      { timeout: 20_000 },
    );

    const negative = await search('Jewellery 2', 'JEWELLERY2');
    const leakedItem = negative.operation?.nodes.find(
      (item) => String(item.id) === expected.id,
    );
    assert.deepEqual(negative.operation?.slots, expected.negativeSlots);
    assert.ok(
      !negative.labels.some((label) => label.includes(expected.name)),
      'A Jewellery3-only item must not appear in Jewellery2 results',
    );
    assert.equal(leakedItem, undefined);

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
            item: positiveItem,
            querySlots: positive.operation?.slots,
            selectedHash: await page.evaluate(() => location.hash),
          },
          negative: {
            itemPresent: Boolean(leakedItem),
            querySlots: negative.operation?.slots,
            labels: negative.labels,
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
