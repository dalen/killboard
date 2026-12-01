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
const catalogue = json('catalogues/v1/BLACK_GUARD.json');
const featureCatalog = json('character-features.v1.json');
const expected = catalogue.armor.find((item) => item.id === '129837613');
assert.ok(
  catalogue.complete,
  'Black Guard compact career catalogue must be complete',
);
assert.ok(
  expected,
  "Male Corsair's Boots must exist in the source-backed Black Guard catalogue",
);
assert.deepEqual(
  [expected.id, expected.name, expected.slot, expected.modelId],
  ['129837613', "Male Corsair's Boots", 'BOOTS', 7336],
);
assert.deepEqual(
  expected.careerRestriction,
  [],
  'The selected source case must not add a career restriction',
);
assert.deepEqual(
  expected.raceRestriction,
  ['DARK_ELF'],
  'The selected source case must be restricted to Dark Elves',
);
assert.ok(
  featureCatalog.careers.BLACK_GUARD?.genders?.[1] &&
    featureCatalog.careers.BLACK_GUARD?.genders?.[2],
  'Character creation data must support both Black Guard genders',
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
      /* Non-JSON operations are irrelevant to this focused selector case. */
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

    const waitBlackGuard = async () => {
      await page.locator('#gear-career').selectOption('BLACK_GUARD');
      await page.waitForFunction(
        () =>
          document.querySelector('#gear-career')?.value === 'BLACK_GUARD' &&
          document.querySelector('.gear-preview__looks-panel')?.dataset
            .career === 'BLACK_GUARD',
        undefined,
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
    const searchBoots = async (needle) => {
      const target = page
        .locator('.gear-preview__slot-select[aria-label^="Boots:"]')
        .first();
      await target.click();
      const change = page.getByRole('button', {
        name: 'Change equipped item',
        exact: true,
      });
      if (await change.count()) await change.click();
      await page.locator('#gear-item-search').fill(needle);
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
            entry.name === needle &&
            entry.career === 'BLACK_GUARD' &&
            entry.slots?.includes('BOOTS'),
        );
      return { labels, operation };
    };

    await waitBlackGuard();
    const sexRadios = page.locator('input[name="gear-body"]');
    assert.equal(
      await sexRadios.count(),
      2,
      'Black Guard must expose male and female body selectors',
    );
    assert.equal(
      await sexRadios.nth(1).isDisabled(),
      false,
      'Female Black Guard must be a supported source career/body combination',
    );
    const sourceFigure = figureIndex.items[String(expected.modelId)];
    const figurePart = sourceFigure?.careers?.['21'] ?? sourceFigure?.part;
    const figureBodies = figurePart
      ? (figureIndex.parts[figurePart] ?? [])
      : [];
    assert.equal(
      figurePart,
      'npc_de_armor_corsair_02_boots',
      `Unexpected source FigurePart for model ${expected.modelId}`,
    );
    assert.deepEqual(
      figureBodies,
      ['dem'],
      'Male Corsair boots geometry must be male Dark Elf only',
    );

    const positive = await searchBoots("Male Corsair's Boots");
    const positiveNode = positive.operation?.nodes.find(
      (item) => String(item.id) === expected.id,
    );
    assert.ok(
      positive.labels.some((label) => label.includes(expected.name)),
      "Male Black Guard Boots selector must offer Male Corsair's Boots",
    );
    assert.deepEqual(
      positive.operation?.slots,
      ['BOOTS'],
      'The live selector must query only the Boots slot',
    );
    assert.deepEqual(
      positiveNode && [
        String(positiveNode.id),
        positiveNode.slot,
        positiveNode.modelId,
      ],
      [expected.id, 'BOOTS', expected.modelId],
    );
    assert.deepEqual(positiveNode?.careerRestriction, []);
    assert.deepEqual(positiveNode?.raceRestriction, ['DARK_ELF']);
    await page
      .locator('.gear-preview__result')
      .filter({ hasText: expected.name })
      .first()
      .click();
    await page.waitForFunction(
      (itemId) => {
        const slot = document.querySelector(
          '.gear-preview__slot-select[aria-label^="Boots:"]',
        );
        const params = new URLSearchParams(
          location.hash.replace(/^#gearpreview=/, ''),
        );
        return (
          slot
            ?.getAttribute('aria-label')
            ?.startsWith("Boots: Male Corsair's Boots.") &&
          params.get('item_BOOTS') === itemId
        );
      },
      expected.id,
      { timeout: 20_000 },
    );
    const equippedBoot = await page
      .locator('.gear-preview__slot-select[aria-label^="Boots:"]')
      .getAttribute('aria-label');

    await sexRadios.nth(1).check();
    await page.waitForFunction(
      () => {
        const panel = document.querySelector('.gear-preview__looks-panel');
        const female = document.querySelector(
          'input[name="gear-body"]:checked',
        );
        return (
          panel?.dataset.career === 'BLACK_GUARD' &&
          panel?.dataset.gender === '2' &&
          female instanceof HTMLInputElement
        );
      },
      undefined,
      { timeout: 30_000 },
    );
    const negative = await searchBoots("Corsair's Boots");
    const negativeNode = negative.operation?.nodes.find(
      (item) => String(item.id) === expected.id,
    );
    assert.deepEqual(negative.operation?.slots, ['BOOTS']);
    assert.deepEqual(negative.operation?.career, 'BLACK_GUARD');
    assert.ok(
      negativeNode,
      'Career-filtered API should still return this race-compatible, career-unrestricted item for female Black Guard',
    );
    assert.deepEqual(negativeNode.raceRestriction, ['DARK_ELF']);
    assert.ok(
      !negative.labels.some((label) => label.includes(expected.name)),
      'Female Black Guard Boots selector must exclude the male-only FigurePart even when the item remains in the API response',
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
            sourceFigurePart: figurePart,
            figureBodies,
            blackGuardGenderOptions: Object.keys(
              featureCatalog.careers.BLACK_GUARD.genders,
            ),
          },
          positive: {
            career: 'BLACK_GUARD',
            gender: 1,
            liveQuery: {
              career: positive.operation?.career,
              slots: positive.operation?.slots,
              item: positiveNode,
            },
            selectorLabels: positive.labels,
            equippedBoot,
          },
          negative: {
            career: 'BLACK_GUARD',
            gender: 2,
            liveQuery: {
              career: negative.operation?.career,
              slots: negative.operation?.slots,
              itemStillReturned: Boolean(negativeNode),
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
