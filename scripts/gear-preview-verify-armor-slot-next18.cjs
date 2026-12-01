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
);

// Waremu DevAPI Items record 1875: Painblade of the Subjugator, model 8768,
// Either Hand slotId 13, Dark Elf race mask 16, careers Black Guard + DoK.
const expected = {
  id: '1875',
  name: 'Painblade of the Subjugator',
  sourceSlot: 'EITHER_HAND',
  modelId: 8768,
  sourceSlotId: 13,
  sourceCareerMask: 5242880,
  sourceRaceMask: 16,
  careerRestrictions: ['BLACK_GUARD', 'DISCIPLE_OF_KHAINE'],
  raceRestriction: ['DARK_ELF'],
  allowedCareer: 'BLACK_GUARD',
  rejectedCareer: 'WITCH_ELF',
};
const heldModel = heldModels.models?.[expected.modelId];
assert.ok(
  heldModel?.nifName,
  'The source Either Hand item must have an authorized local held-item mapping',
);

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
    const searchHand = async (slotLabel, slot, career) => {
      await page
        .locator(`.gear-preview__slot-select[aria-label^="${slotLabel}:"]`)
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
            entry.slots?.includes(slot),
        );
      return { labels, operation };
    };
    const equip = async (slotLabel, slot) => {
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
        `Exact item must be available in ${slotLabel}`,
      );
      await page.locator('.gear-preview__result').nth(exactResult).click();
      await page.waitForFunction(
        ({ itemId, label, hashKey, itemName }) => {
          const slotButton = document.querySelector(
            `.gear-preview__slot-select[aria-label^="${label}:"]`,
          );
          const params = new URLSearchParams(
            location.hash.replace(/^#gearpreview=/, ''),
          );
          return (
            slotButton?.getAttribute('aria-label')?.includes(itemName) &&
            params.get(hashKey) === itemId
          );
        },
        {
          itemId: expected.id,
          label: slotLabel,
          hashKey: `item_${slot}`,
          itemName: expected.name,
        },
        { timeout: 20_000 },
      );
      return page
        .locator(`.gear-preview__slot-select[aria-label^="${slotLabel}:"]`)
        .getAttribute('aria-label');
    };

    await waitCareer(expected.allowedCareer);
    const positiveMain = await searchHand(
      'Main Hand',
      'MAIN_HAND',
      expected.allowedCareer,
    );
    const mainNode = positiveMain.operation?.nodes.find(
      (item) => String(item.id) === expected.id,
    );
    assert.deepEqual(positiveMain.operation?.slots, [
      'MAIN_HAND',
      'EITHER_HAND',
    ]);
    assert.ok(
      positiveMain.labels.some((label) => label.includes(expected.name)),
    );
    assert.deepEqual(
      mainNode && [
        String(mainNode.id),
        mainNode.name,
        mainNode.slot,
        mainNode.modelId,
      ],
      [expected.id, expected.name, expected.sourceSlot, expected.modelId],
    );
    assert.deepEqual(mainNode?.careerRestriction, expected.careerRestrictions);
    assert.deepEqual(mainNode?.raceRestriction, expected.raceRestriction);
    const equippedMain = await equip('Main Hand', 'MAIN_HAND');

    const positiveOff = await searchHand(
      'Off Hand',
      'OFF_HAND',
      expected.allowedCareer,
    );
    const offNode = positiveOff.operation?.nodes.find(
      (item) => String(item.id) === expected.id,
    );
    assert.deepEqual(positiveOff.operation?.slots, ['OFF_HAND', 'EITHER_HAND']);
    assert.ok(
      positiveOff.labels.some((label) => label.includes(expected.name)),
    );
    assert.deepEqual(
      offNode && [
        String(offNode.id),
        offNode.name,
        offNode.slot,
        offNode.modelId,
      ],
      [expected.id, expected.name, expected.sourceSlot, expected.modelId],
    );
    assert.deepEqual(offNode?.careerRestriction, expected.careerRestrictions);
    assert.deepEqual(offNode?.raceRestriction, expected.raceRestriction);
    const equippedOff = await equip('Off Hand', 'OFF_HAND');

    await waitCareer(expected.rejectedCareer);
    const negative = await searchHand(
      'Off Hand',
      'OFF_HAND',
      expected.rejectedCareer,
    );
    const restrictedItem = negative.operation?.nodes.find(
      (item) => String(item.id) === expected.id,
    );
    assert.deepEqual(negative.operation?.slots, ['OFF_HAND', 'EITHER_HAND']);
    assert.ok(
      !negative.labels.some((label) => label.includes(expected.name)),
      'Same-race Witch Elf selector must exclude this Black Guard / Disciple career item',
    );
    assert.equal(restrictedItem, undefined);

    console.log(
      JSON.stringify(
        {
          worktree: root,
          head: execFileSync('git', ['rev-parse', 'HEAD'], {
            cwd: root,
            encoding: 'utf8',
          }).trim(),
          source: expected,
          heldModel,
          positiveMain: {
            career: expected.allowedCareer,
            slots: positiveMain.operation?.slots,
            item: mainNode,
            equipped: equippedMain,
          },
          positiveOff: {
            career: expected.allowedCareer,
            slots: positiveOff.operation?.slots,
            item: offNode,
            equipped: equippedOff,
          },
          negativeOff: {
            career: expected.rejectedCareer,
            slots: negative.operation?.slots,
            restrictedItemPresent: Boolean(restrictedItem),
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
