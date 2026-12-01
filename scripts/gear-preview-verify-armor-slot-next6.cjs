const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.resolve(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4180';

// Waremu DevAPI Items record 207008: Broken Axe, model 1151, slotId 25
// (POCKET1), unrestricted career mask, race mask 86. The mask's set bits in
// the documented Dwarf/Orc/Goblin/HighElf/DarkElf/Empire/Chaos order allow
// Orc, Goblin, Dark Elf and Chaos; Witch Elf (Dark Elf) is the positive case,
// Swordmaster (High Elf) the negative case.
const expected = {
  id: '207008',
  name: 'Broken Axe',
  slot: 'POCKET1',
  modelId: 1151,
  sourceSlotId: 25,
  sourceCareerMask: 0,
  sourceRaceMask: 86,
  allowedRaces: ['ORC', 'GOBLIN', 'DARK_ELF', 'CHAOS'],
  allowedCareer: 'WITCH_ELF',
  rejectedCareer: 'SWORD_MASTER',
  allowedRace: 'DARK_ELF',
  rejectedRace: 'HIGH_ELF',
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
    const searchPocket1 = async (career) => {
      const pocket = page
        .locator('.gear-preview__slot-select[aria-label^="Pocket:"]')
        .first();
      await pocket.click();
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
            entry.slots?.includes('POCKET1'),
        );
      return { labels, operation };
    };

    await waitCareer(expected.allowedCareer);
    const positive = await searchPocket1(expected.allowedCareer);
    const positiveNode = positive.operation?.nodes.find(
      (item) => String(item.id) === expected.id,
    );
    assert.deepEqual(
      positive.operation?.slots,
      ['POCKET1'],
      'Pocket 1 must query only its exact equipment slot',
    );
    assert.ok(
      positive.labels.some((label) => label.includes(expected.name)),
      'Dark Elf Witch Elf Pocket 1 selector must offer the race-compatible item',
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
      [],
      'The source item must have no career restriction',
    );
    assert.ok(
      positiveNode?.raceRestriction.includes(expected.allowedRace),
      'Live result must preserve Dark Elf race eligibility',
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
        const slot = document.querySelector(
          '.gear-preview__slot-select[aria-label^="Pocket:"]',
        );
        const params = new URLSearchParams(
          location.hash.replace(/^#gearpreview=/, ''),
        );
        return (
          slot?.getAttribute('aria-label')?.includes('Broken Axe') &&
          params.get('item_POCKET1') === itemId
        );
      },
      expected.id,
      { timeout: 20_000 },
    );
    const equipped = await page
      .locator('.gear-preview__slot-select[aria-label^="Pocket:"]')
      .first()
      .getAttribute('aria-label');

    await waitCareer(expected.rejectedCareer);
    const negative = await searchPocket1(expected.rejectedCareer);
    const negativeNode = negative.operation?.nodes.find(
      (item) => String(item.id) === expected.id,
    );
    assert.deepEqual(negative.operation?.slots, ['POCKET1']);
    assert.ok(
      !negative.labels.some((label) => label.includes(expected.name)),
      'High Elf Swordmaster Pocket 1 selector must exclude the Orc/Goblin/Dark Elf/Chaos-only item',
    );
    assert.equal(
      negativeNode,
      undefined,
      'Live search must not expose the race-restricted item to High Elf Swordmaster',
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
            race: expected.allowedRace,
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
            race: expected.rejectedRace,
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
