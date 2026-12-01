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
const catalogue = json('catalogues/v1/SWORD_MASTER.json');
const expected = catalogue.armor.find((item) => item.id === '1298378621');
assert.ok(
  catalogue.complete,
  'Swordmaster compact career catalogue must be complete',
);
assert.ok(
  expected,
  'Flowingmane Shoulders must exist in the source-backed Swordmaster catalogue',
);
assert.deepEqual(
  [expected.id, expected.name, expected.slot, expected.modelId],
  ['1298378621', 'Flowingmane Shoulders^UA HE', 'SHOULDER', 3086],
);
assert.deepEqual(
  expected.careerRestriction,
  [],
  'The case must isolate race restriction from career restriction',
);
assert.deepEqual(
  expected.raceRestriction,
  ['HIGH_ELF'],
  'Flowingmane Shoulders must be High Elf restricted',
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
      /* Non-JSON and unrelated operations are outside this selector case. */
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
        (expectedCareer) =>
          document.querySelector('#gear-career')?.value === expectedCareer &&
          document.querySelector('.gear-preview__looks-panel')?.dataset
            .career === expectedCareer,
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
    const searchShoulder = async (career) => {
      const target = page
        .locator('.gear-preview__slot-select[aria-label^="Shoulder:"]')
        .first();
      await target.click();
      const change = page.getByRole('button', {
        name: 'Change equipped item',
        exact: true,
      });
      if (await change.count()) await change.click();
      await page
        .locator('#gear-item-search')
        .fill('Flowingmane Shoulders^UA HE');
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
            entry.name === 'Flowingmane Shoulders^UA HE' &&
            entry.career === career &&
            entry.slots?.includes('SHOULDER'),
        );
      return { labels, operation };
    };

    await waitCareer('SWORD_MASTER');
    const sourceFigure = figureIndex.items[String(expected.modelId)];
    const figurePart = sourceFigure?.careers?.['17'] ?? sourceFigure?.part;
    const figureBodies = figurePart
      ? (figureIndex.parts[figurePart] ?? [])
      : [];
    assert.ok(
      figurePart,
      `Client FigurePart index must map shoulder model ${expected.modelId}`,
    );
    assert.ok(
      figureBodies.includes('hem'),
      'Flowingmane shoulder FigurePart must support the High Elf Swordmaster body',
    );

    const positive = await searchShoulder('SWORD_MASTER');
    const positiveNode = positive.operation?.nodes.find(
      (item) => String(item.id) === expected.id,
    );
    assert.ok(
      positive.labels.some((label) => label.includes(expected.name)),
      'High Elf Swordmaster Shoulder selector must offer Flowingmane Shoulders',
    );
    assert.deepEqual(positive.operation?.slots, ['SHOULDER']);
    assert.deepEqual(
      positiveNode && [
        String(positiveNode.id),
        positiveNode.slot,
        positiveNode.modelId,
      ],
      [expected.id, 'SHOULDER', expected.modelId],
    );
    assert.deepEqual(positiveNode?.careerRestriction, []);
    assert.deepEqual(positiveNode?.raceRestriction, ['HIGH_ELF']);
    await page
      .locator('.gear-preview__result')
      .filter({ hasText: expected.name })
      .first()
      .click();
    await page.waitForFunction(
      (itemId) => {
        const slot = document.querySelector(
          '.gear-preview__slot-select[aria-label^="Shoulder:"]',
        );
        const params = new URLSearchParams(
          location.hash.replace(/^#gearpreview=/, ''),
        );
        return (
          slot
            ?.getAttribute('aria-label')
            ?.startsWith('Shoulder: Flowingmane Shoulders^UA HE.') &&
          params.get('item_SHOULDER') === itemId
        );
      },
      expected.id,
      { timeout: 20_000 },
    );
    const equippedShoulder = await page
      .locator('.gear-preview__slot-select[aria-label^="Shoulder:"]')
      .getAttribute('aria-label');

    await waitCareer('IRON_BREAKER');
    const negative = await searchShoulder('IRON_BREAKER');
    const negativeNode = negative.operation?.nodes.find(
      (item) => String(item.id) === expected.id,
    );
    assert.deepEqual(negative.operation?.slots, ['SHOULDER']);
    assert.ok(
      !negative.labels.some((label) => label.includes(expected.name)),
      'Dwarf Ironbreaker Shoulder selector must exclude the High Elf-only item',
    );
    assert.equal(
      negativeNode,
      undefined,
      'Live item search must not expose the High Elf-only Shoulder to Ironbreaker',
    );

    console.log(
      JSON.stringify(
        {
          worktree: root,
          head: execFileSync('git', ['rev-parse', 'HEAD'], {
            cwd: root,
            encoding: 'utf8',
          }).trim(),
          source: {
            item: expected,
            figurePart,
            figureBodies,
            allowedRace: 'HIGH_ELF',
            rejectedCareerRace: 'IRON_BREAKER/DWARF',
          },
          positive: {
            career: 'SWORD_MASTER',
            liveQuery: {
              career: positive.operation?.career,
              slots: positive.operation?.slots,
              item: positiveNode,
            },
            selectorLabels: positive.labels,
            equippedShoulder,
          },
          negative: {
            career: 'IRON_BREAKER',
            liveQuery: {
              career: negative.operation?.career,
              slots: negative.operation?.slots,
              itemPresent: Boolean(negativeNode),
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
