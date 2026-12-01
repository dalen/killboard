const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.resolve(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4180';

// Waremu DevAPI Items record 5127: Triumphant Hoeth Medallion, model 787,
// slotId 33 (JEWELLERY3), career bitmask 65536 (Swordmaster), itemSetId 7166.
// The player-facing selector is the runtime acceptance target; the item is
// intentionally outside the compact armour catalogue's seven armour slots.
const expected = {
  id: '5127',
  name: 'Triumphant Hoeth Medallion',
  slot: 'JEWELLERY3',
  modelId: 787,
  sourceSlotId: 33,
  sourceCareerMask: 65536,
  allowedCareer: 'SWORD_MASTER',
  rejectedCareer: 'IRON_BREAKER',
  itemSetId: 7166,
};

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
  });
  const searchResponses = [];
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
    if (
      /assets\.warol\.net\/live\/art\/figures\/decals\//i.test(request.url())
    ) {
      optionalAppearanceFailures.push({
        url: request.url(),
        error: request.failure()?.errorText,
      });
    } else {
      requestFailures.push({
        url: request.url(),
        error: request.failure()?.errorText,
      });
    }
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
        searchResponses.push({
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
    const searchJewellery3 = async (career) => {
      const slot = page
        .locator('.gear-preview__slot-select[aria-label^="Jewellery 3:"]')
        .first();
      await slot.click();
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
      const operation = [...searchResponses]
        .reverse()
        .find(
          (entry) =>
            entry.name === expected.name &&
            entry.career === career &&
            entry.slots?.includes('JEWELLERY3'),
        );
      return { labels, operation };
    };

    await waitCareer(expected.allowedCareer);
    const positive = await searchJewellery3(expected.allowedCareer);
    const positiveNode = positive.operation?.nodes.find(
      (item) => String(item.id) === expected.id,
    );
    assert.deepEqual(
      positive.operation?.slots,
      ['JEWELLERY1', 'JEWELLERY2', 'JEWELLERY3'],
      'Jewellery 3 must query its defined compatible jewellery slots',
    );
    assert.ok(
      positive.labels.some((label) => label.includes(expected.name)),
      'Swordmaster Jewellery 3 selector must offer the restricted medallion',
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
    assert.deepEqual(
      positiveNode?.careerRestriction,
      ['SWORD_MASTER'],
      'The live item must retain its source Swordmaster restriction',
    );
    const exactResultIndex = await page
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
      exactResultIndex,
      -1,
      'The exact source item, not a similarly named Aged replica, must be selectable',
    );
    await page.locator('.gear-preview__result').nth(exactResultIndex).click();
    await page.waitForTimeout(1000);
    const equipped = await page
      .locator('.gear-preview__slot-select[aria-label^="Jewellery 3:"]')
      .getAttribute('aria-label');
    const selectedState = await page.evaluate(() => ({
      hash: location.hash,
      slotLabels: [...document.querySelectorAll('.gear-preview__slot-select')]
        .map((slot) => slot.getAttribute('aria-label'))
        .filter((label) => label?.startsWith('Jewellery')),
    }));
    assert.ok(
      equipped?.includes(expected.name),
      `Choosing the result must equip it in Jewellery 3. Observed ${JSON.stringify(selectedState)}`,
    );
    assert.ok(
      selectedState.hash.includes(`item_JEWELLERY3=${expected.id}`),
      `The shared look must retain the Jewellery 3 item identity. Observed ${selectedState.hash}`,
    );

    await waitCareer(expected.rejectedCareer);
    const negative = await searchJewellery3(expected.rejectedCareer);
    const negativeNode = negative.operation?.nodes.find(
      (item) => String(item.id) === expected.id,
    );
    assert.deepEqual(negative.operation?.slots, [
      'JEWELLERY1',
      'JEWELLERY2',
      'JEWELLERY3',
    ]);
    assert.ok(
      !negative.labels.some((label) => label.includes(expected.name)),
      'Ironbreaker Jewellery 3 selector must exclude the Swordmaster-only medallion',
    );
    assert.equal(
      negativeNode,
      undefined,
      'Live item search must not expose the Swordmaster-only medallion to Ironbreaker',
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
            equipped,
          },
          negative: {
            career: expected.rejectedCareer,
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
