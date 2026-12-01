const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.resolve(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4180';
const json = (name) =>
  JSON.parse(
    fs.readFileSync(path.join(root, 'public/gear-preview', name), 'utf8'),
  );
const catalogue = json('catalogues/v1/ARCHMAGE.json');
const expected = catalogue.armor.find((item) => item.id === '1203');
assert.ok(
  catalogue.complete,
  'Archmage compact career catalogue must be complete',
);
assert.ok(
  expected,
  'Grey Lady Braces must exist in the source-backed Archmage catalogue',
);
assert.deepEqual(
  [expected.id, expected.name, expected.slot, expected.modelId],
  ['1203', 'Grey Lady Braces', 'GLOVES', 6898],
);
assert.deepEqual(
  expected.careerRestriction,
  ['ARCHMAGE'],
  'Grey Lady Braces must be career-restricted to Archmage',
);

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
  });
  const searchResponses = [];
  const pageErrors = [];
  const consoleErrors = [];
  const optionalAppearanceFailures = [];
  const relevantFailures = [];
  const relevantBadResponses = [];
  let figureIndex;
  let resolveFigureIndex;
  const figureIndexReady = new Promise((resolve) => {
    resolveFigureIndex = resolve;
  });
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
    else if (
      /graphql|gear-preview|assets\.warol\.net\/live\/art\/figures\/index\.json/i.test(
        request.url(),
      )
    )
      relevantFailures.push({
        url: request.url(),
        error: request.failure()?.errorText,
      });
  });
  page.on('response', async (response) => {
    const url = response.url();
    if (
      response.status() >= 400 &&
      /assets\.warol\.net\/live\/art\/figures\/decals\//i.test(url)
    )
      optionalAppearanceFailures.push({ url, status: response.status() });
    else if (
      response.status() >= 400 &&
      /graphql|gear-preview|assets\.warol\.net\/live\/art\/figures\/index\.json/i.test(
        url,
      )
    )
      relevantBadResponses.push({ url, status: response.status() });
    if (
      /assets\.warol\.net\/live\/art\/figures\/index\.json(?:[?#].*)?$/i.test(
        url,
      )
    ) {
      try {
        figureIndex = await response.json();
        resolveFigureIndex(figureIndex);
      } catch {
        resolveFigureIndex(null);
      }
    }
    if (!url.includes('/graphql')) return;
    try {
      const body = response.request().postDataJSON();
      for (const operation of Array.isArray(body) ? body : [body]) {
        if (operation?.operationName !== 'SearchGearPreviewItems') continue;
        const data = await response.json();
        const result = Array.isArray(data)
          ? data.find((entry) => entry?.data?.items || entry?.errors?.length)
          : data;
        searchResponses.push({
          name: operation.variables?.where?.name?.contains,
          slots:
            operation.variables?.where?.slot?.in ??
            (operation.variables?.where?.slot?.eq
              ? [operation.variables.where.slot.eq]
              : []),
          career: operation.variables?.career,
          nodes: result?.data?.items?.nodes ?? [],
          errors: result?.errors ?? [],
        });
      }
    } catch {
      /* Non-JSON and unrelated operations are recorded by request/error handlers. */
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
      `Hardware WebGL is required: ${JSON.stringify(gpu)}`,
    );
    figureIndex ??= await Promise.race([
      figureIndexReady,
      new Promise((resolve) => setTimeout(() => resolve(null), 20_000)),
    ]);
    assert.ok(
      figureIndex?.items && figureIndex?.parts,
      'Original client FigurePart index must be loaded',
    );

    const waitCareer = async (career) => {
      await page.locator('#gear-career').selectOption(career);
      await page.waitForFunction(
        (expectedCareer) => {
          const select = document.querySelector('#gear-career');
          const panel = document.querySelector('.gear-preview__looks-panel');
          return (
            select?.value === expectedCareer &&
            panel?.dataset.career === expectedCareer
          );
        },
        career,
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
    };
    const search = async (career) => {
      const slot = page
        .locator('.gear-preview__slot-select[aria-label^="Gloves:"]')
        .first();
      await slot.click();
      const change = page.getByRole('button', {
        name: 'Change equipped item',
        exact: true,
      });
      if (await change.count()) await change.click();
      const input = page.locator('#gear-item-search');
      await input.fill('Grey Lady Braces');
      await page.waitForFunction(
        () => {
          const results = document.querySelector('.gear-preview__results');
          return results && !results.textContent?.includes('Searching…');
        },
        undefined,
        { timeout: 45_000 },
      );
      await page.waitForTimeout(300);
      const labels = await page
        .locator('.gear-preview__result')
        .evaluateAll((nodes) =>
          nodes.map((node) => node.textContent?.trim() ?? ''),
        );
      const operation = [...searchResponses]
        .reverse()
        .find(
          (entry) =>
            entry.name === 'Grey Lady Braces' &&
            entry.career === career &&
            entry.slots?.includes('GLOVES'),
        );
      return { labels, operation };
    };

    await waitCareer('ARCHMAGE');
    const figureItem = figureIndex.items[String(expected.modelId)];
    const figurePart = figureItem?.careers?.['20'] ?? figureItem?.part;
    const figureBodies = figurePart
      ? (figureIndex.parts[figurePart] ?? [])
      : [];
    assert.equal(
      figurePart,
      'armor_cast_01_b_gloves',
      `Unexpected source FigurePart for model ${expected.modelId}`,
    );
    assert.ok(
      figureBodies.includes('hem'),
      'The Archmage High Elf body must be supported by this gloves FigurePart',
    );

    const positive = await search('ARCHMAGE');
    const positiveNode = positive.operation?.nodes.find(
      (item) => String(item.id) === expected.id,
    );
    assert.ok(
      positive.labels.some((label) => label.includes(expected.name)),
      'Archmage Gloves selector must offer Grey Lady Braces',
    );
    assert.deepEqual(
      positive.operation?.slots,
      ['GLOVES'],
      'The live selector must query only the Gloves slot',
    );
    assert.deepEqual(
      positiveNode && [
        String(positiveNode.id),
        positiveNode.slot,
        positiveNode.modelId,
      ],
      [expected.id, 'GLOVES', expected.modelId],
    );
    assert.deepEqual(positiveNode?.careerRestriction, ['ARCHMAGE']);
    await page
      .locator('.gear-preview__result')
      .filter({ hasText: expected.name })
      .first()
      .click();
    await page.waitForFunction(
      (itemId) => {
        const slot = document.querySelector(
          '.gear-preview__slot-select[aria-label^="Gloves:"]',
        );
        const params = new URLSearchParams(
          location.hash.replace(/^#gearpreview=/, ''),
        );
        return (
          slot
            ?.getAttribute('aria-label')
            ?.startsWith('Gloves: Grey Lady Braces.') &&
          params.get('item_GLOVES') === itemId
        );
      },
      expected.id,
      { timeout: 20_000 },
    );
    const positiveEquippedSlot = await page
      .locator('.gear-preview__slot-select[aria-label^="Gloves:"]')
      .getAttribute('aria-label');

    await waitCareer('IRON_BREAKER');
    const negative = await search('IRON_BREAKER');
    const wrongCareerNode = negative.operation?.nodes.find(
      (item) => String(item.id) === expected.id,
    );
    assert.equal(negative.operation?.career, 'IRON_BREAKER');
    assert.deepEqual(negative.operation?.slots, ['GLOVES']);
    assert.ok(
      !negative.labels.some((label) => label.includes(expected.name)),
      'Ironbreaker Gloves selector must exclude Archmage-only Grey Lady Braces',
    );
    assert.equal(
      wrongCareerNode,
      undefined,
      'Live API must not return the Archmage-only item for Ironbreaker',
    );

    console.log(
      JSON.stringify(
        {
          worktree: root,
          head: execFileSync('git', ['rev-parse', 'HEAD'], {
            cwd: root,
            encoding: 'utf8',
          }).trim(),
          positive: {
            career: 'ARCHMAGE',
            sourceItem: expected,
            liveQuery: {
              career: positive.operation?.career,
              slots: positive.operation?.slots,
              item: positiveNode,
            },
            figurePart,
            figureBodies,
            selectorLabels: positive.labels,
            equippedSlot: positiveEquippedSlot,
          },
          negative: {
            career: 'IRON_BREAKER',
            sourceRestriction: expected.careerRestriction,
            liveQuery: {
              career: negative.operation?.career,
              slots: negative.operation?.slots,
              itemPresent: Boolean(wrongCareerNode),
            },
            selectorLabels: negative.labels,
          },
          hardwareWebGL: gpu,
          pageErrors,
          consoleErrors,
          optionalAppearanceFailures,
          relevantFailures,
          relevantBadResponses,
        },
        null,
        2,
      ),
    );
    assert.equal(pageErrors.length, 0);
    assert.equal(relevantFailures.length, 0);
    assert.equal(relevantBadResponses.length, 0);
  } finally {
    await page.close().catch(() => {});
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
