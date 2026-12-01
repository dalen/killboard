const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.resolve(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4180';

// Waremu DevAPI Items record 2045: Beastlord Hunting Guide, model 6706,
// slotId 26 (Pocket 2), no race restriction, career mask 1 (Ironbreaker).
const expected = {
  id: '2045',
  name: 'Beastlord Hunting Guide',
  slot: 'POCKET2',
  modelId: 6706,
  sourceSlotId: 26,
  sourceCareerMask: 1,
  sourceRaceMask: 0,
  allowedCareer: 'IRON_BREAKER',
  rejectedCareer: 'SWORD_MASTER',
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
    const searchPocket2 = async (career) => {
      // Both pocket buttons are labeled “Pocket”; the second follows Pocket 1
      // in the established paper-doll slot order and serializes as POCKET2.
      await page
        .locator('.gear-preview__slot-select[aria-label^="Pocket:"]')
        .nth(1)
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
            entry.career === career &&
            entry.slots?.includes(expected.slot),
        );
      return { labels, operation };
    };

    await waitCareer(expected.allowedCareer);
    const positive = await searchPocket2(expected.allowedCareer);
    const positiveNode = positive.operation?.nodes.find(
      (item) => String(item.id) === expected.id,
    );
    assert.deepEqual(
      positive.operation?.slots,
      [expected.slot],
      'Pocket 2 must query only POCKET2',
    );
    assert.ok(
      positive.labels.some((label) => label.includes(expected.name)),
      'Ironbreaker Pocket 2 selector must offer its career-restricted guide',
    );
    assert.deepEqual(
      positiveNode && [
        String(positiveNode.id),
        positiveNode.name,
        positiveNode.slot,
        positiveNode.modelId,
      ],
      [expected.id, expected.name, expected.slot, expected.modelId],
    );
    assert.deepEqual(positiveNode?.careerRestriction, ['IRON_BREAKER']);
    assert.deepEqual(
      positiveNode?.raceRestriction,
      [],
      'The source record has no race restriction',
    );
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
    assert.notEqual(
      exactResult,
      -1,
      'Exact source item result must be available',
    );
    await page.locator('.gear-preview__result').nth(exactResult).click();
    await page.waitForFunction(
      (itemId) => {
        const slot = document.querySelectorAll(
          '.gear-preview__slot-select[aria-label^="Pocket:"]',
        )[1];
        const params = new URLSearchParams(
          location.hash.replace(/^#gearpreview=/, ''),
        );
        return (
          slot
            ?.getAttribute('aria-label')
            ?.includes('Beastlord Hunting Guide') &&
          params.get('item_POCKET2') === itemId
        );
      },
      expected.id,
      { timeout: 20_000 },
    );
    const pockets = await page
      .locator('.gear-preview__slot-select[aria-label^="Pocket:"]')
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute('aria-label')),
      );

    await waitCareer(expected.rejectedCareer);
    const negative = await searchPocket2(expected.rejectedCareer);
    const negativeNode = negative.operation?.nodes.find(
      (item) => String(item.id) === expected.id,
    );
    const sameNameNegativeNodes =
      negative.operation?.nodes.filter((item) => item.name === expected.name) ??
      [];
    assert.deepEqual(negative.operation?.slots, [expected.slot]);
    assert.equal(
      negativeNode,
      undefined,
      'Live search must not expose the Ironbreaker-only guide to Slayer',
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
            liveQuery: {
              career: positive.operation?.career,
              slots: positive.operation?.slots,
              item: positiveNode,
            },
            selectorLabels: positive.labels,
            pocketState: pockets,
          },
          negative: {
            career: expected.rejectedCareer,
            liveQuery: {
              career: negative.operation?.career,
              slots: negative.operation?.slots,
              restrictedSourceItemPresent: Boolean(negativeNode),
              sameNameItems: sameNameNegativeNodes,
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
