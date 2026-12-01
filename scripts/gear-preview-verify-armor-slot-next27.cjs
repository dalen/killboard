const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.resolve(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4180';
const expected = {
  id: '15764',
  name: 'Bloody Light Armor of Power',
  modelId: 8165,
  sourceSlot: 'BODY',
  sourceSlotId: 20,
  sourceCareerMask: 0,
  sourceRaceMask: 0,
  careerChecks: [
    { id: 'ARCHMAGE', careerId: '20', figurePart: 'he_armor_am_01_body' },
    { id: 'SWORD_MASTER', careerId: '17', figurePart: 'he_armor_sm_01_body' },
  ],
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
    const figureIndexPromise = page.waitForResponse(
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
    const figureIndex = await (await figureIndexPromise).json();
    const model = figureIndex.items?.[expected.modelId];
    assert.equal(
      model?.part,
      'cm_armor_ma_01_body',
      'The generic default part is not an elf body model',
    );
    for (const check of expected.careerChecks) {
      assert.equal(model?.careers?.[check.careerId], check.figurePart);
      assert.ok(figureIndex.parts?.[check.figurePart]?.includes('hem'));
    }
    assert.ok(!figureIndex.parts[model.part]?.includes('hem'));

    const selectCareer = async (career) => {
      await page.locator('#gear-career').selectOption(career);
      await page.waitForFunction(
        (value) =>
          document.querySelector('#gear-career')?.value === value &&
          document.querySelector('.gear-preview__looks-panel')?.dataset
            .career === value,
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
    const searchBody = async (career) => {
      await page
        .locator('.gear-preview__slot-select[aria-label^="Body:"]')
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
            entry.career === career &&
            entry.slots?.includes(expected.sourceSlot),
        );
      const item = operation?.nodes.find(
        (candidate) => String(candidate.id) === expected.id,
      );
      assert.deepEqual(operation?.slots, ['BODY']);
      if (!labels.some((label) => label.includes(expected.name)))
        console.log(
          'FILTER_DIAGNOSTIC',
          JSON.stringify({
            career,
            datasetCareer: await page
              .locator('.gear-preview__looks-panel')
              .getAttribute('data-career'),
            datasetGender: await page
              .locator('.gear-preview__looks-panel')
              .getAttribute('data-gender'),
            item,
            labels,
            figurePart:
              model.careers[
                expected.careerChecks.find((check) => check.id === career)
                  .careerId
              ],
          }),
        );
      assert.ok(labels.some((label) => label.includes(expected.name)));
      assert.deepEqual(
        item && [String(item.id), item.name, item.slot, item.modelId],
        [expected.id, expected.name, expected.sourceSlot, expected.modelId],
      );
      assert.deepEqual(item?.careerRestriction, []);
      assert.deepEqual(item?.raceRestriction, []);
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
            '.gear-preview__slot-select[aria-label^="Body:"]',
          );
          const params = new URLSearchParams(
            location.hash.replace(/^#gearpreview=/, ''),
          );
          return (
            slot
              ?.getAttribute('aria-label')
              ?.includes('Bloody Light Armor of Power') &&
            params.get('item_BODY') === itemId
          );
        },
        expected.id,
        { timeout: 20_000 },
      );
      return {
        operationSlots: operation.slots,
        item,
        selectedHash: await page.evaluate(() => location.hash),
      };
    };

    const results = [];
    for (const check of expected.careerChecks) {
      await selectCareer(check.id);
      results.push({
        career: check.id,
        figurePart: check.figurePart,
        ...(await searchBody(check.id)),
      });
    }

    console.log(
      JSON.stringify(
        {
          worktree: root,
          head: execFileSync('git', ['rev-parse', 'HEAD'], {
            cwd: root,
            encoding: 'utf8',
          }).trim(),
          source: expected,
          modelIndex: {
            genericPart: model.part,
            archmagePart: model.careers['20'],
            swordmasterPart: model.careers['17'],
          },
          careerResults: results,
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
