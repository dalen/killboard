const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.resolve(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4180';

// DevAPI Items/5035: Wrap of Khorne, Archmage career mask 524288, Back slot,
// model 6359. The delivered figure index maps its FigurePart to hem only.
const expected = {
  id: '5035',
  name: 'Wrap of Khorne',
  modelId: 6359,
  slot: 'BACK',
  slotId: 27,
  careerMask: 524288,
  career: 'ARCHMAGE',
  figurePart: 'npc_he_cloak_imrik_01',
  maleBody: 'hem',
  femaleBody: 'hef',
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
  let figureIndex;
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
    if (
      /assets\.warol\.net\/live\/art\/figures\/index\.json/i.test(
        response.url(),
      ) &&
      response.ok()
    ) {
      try {
        figureIndex = await response.json();
      } catch {
        /* Reported by the assertion below. */
      }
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
    const figureIndexResponse = page.waitForResponse(
      (response) =>
        /assets\.warol\.net\/live\/art\/figures\/index\.json/i.test(
          response.url(),
        ) && response.ok(),
      { timeout: 15_000 },
    );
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
    // The app's actual figure index is captured from its existing public asset request.
    figureIndex = await (await figureIndexResponse).json();
    assert.ok(figureIndex, 'The page must load its source figure index');
    const mappedPart =
      figureIndex.items?.[expected.modelId]?.careers?.ARCHMAGE ??
      figureIndex.items?.[expected.modelId]?.part;
    assert.equal(mappedPart, expected.figurePart);
    assert.ok(figureIndex.parts?.[mappedPart]?.includes(expected.maleBody));
    assert.ok(!figureIndex.parts?.[mappedPart]?.includes(expected.femaleBody));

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

    const searchBack = async () => {
      await page
        .locator('.gear-preview__slot-select[aria-label^="Back:"]')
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
            entry.slots?.includes(expected.slot),
        );
      return { labels, operation };
    };

    const positive = await searchBack();
    const positiveItem = positive.operation?.nodes.find(
      (item) => String(item.id) === expected.id,
    );
    assert.deepEqual(positive.operation?.slots, [expected.slot]);
    assert.ok(positive.labels.some((label) => label.includes(expected.name)));
    assert.deepEqual(
      positiveItem && [
        String(positiveItem.id),
        positiveItem.name,
        positiveItem.slot,
        positiveItem.modelId,
      ],
      [expected.id, expected.name, expected.slot, expected.modelId],
    );
    assert.deepEqual(positiveItem?.careerRestriction, [expected.career]);
    const resultIndex = await page
      .locator('.gear-preview__result')
      .evaluateAll(
        (nodes, name) =>
          nodes.findIndex(
            (node) =>
              node.querySelector('strong')?.textContent?.trim() === name,
          ),
        expected.name,
      );
    assert.notEqual(resultIndex, -1);
    await page.locator('.gear-preview__result').nth(resultIndex).click();
    await page.waitForFunction(
      (itemId) => {
        const slot = document.querySelector(
          '.gear-preview__slot-select[aria-label^="Back:"]',
        );
        const params = new URLSearchParams(
          location.hash.replace(/^#gearpreview=/, ''),
        );
        return (
          slot?.getAttribute('aria-label')?.includes('Wrap of Khorne') &&
          params.get('item_BACK') === itemId
        );
      },
      expected.id,
      { timeout: 20_000 },
    );

    await page.locator('input[name="gear-body"]').nth(1).check();
    await page.waitForFunction(
      () =>
        document.querySelectorAll('input[name="gear-body"]')[1]?.checked ===
        true,
      undefined,
      { timeout: 20_000 },
    );
    const negative = await searchBack();
    const bodyMismatch = negative.operation?.nodes.find(
      (item) => String(item.id) === expected.id,
    );
    assert.deepEqual(negative.operation?.slots, [expected.slot]);
    assert.ok(
      !negative.labels.some((label) => label.includes(expected.name)),
      'The male-only Back FigurePart must be omitted for the female body',
    );
    assert.ok(
      bodyMismatch,
      'The broad career-scoped API query may return it; the client FigurePart/body guard must suppress it from the female selector',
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
          figurePartBodies: figureIndex.parts[mappedPart],
          positive: {
            body: expected.maleBody,
            item: positiveItem,
            selectedHash: await page.evaluate(() => location.hash),
          },
          negative: {
            body: expected.femaleBody,
            itemPresent: Boolean(bodyMismatch),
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
