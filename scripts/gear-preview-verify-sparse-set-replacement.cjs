const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const career = 'SHADOW_WARRIOR';
const setId = '6017';
const baselineSetId = '3263';
const expectedMemberIds = ['13000017', '13000041', '13000268'];
const cataloguePath = path.join(
  __dirname,
  '..',
  'public',
  'gear-preview',
  'catalogues',
  'v1',
  career + '.json',
);
const catalogue = JSON.parse(fs.readFileSync(cataloguePath, 'utf8'));
const rows = [
  ...catalogue.armor,
  ...catalogue.indexedArmourCandidateRows,
  ...catalogue.indexedArmourRelatedMemberRows,
];
const setRow = rows.find((item) => String(item.itemSet?.id) === setId);
if (!setRow)
  throw new Error(
    'Expected sparse-set record is absent from the authorized Shadow Warrior snapshot',
  );
const memberIds = [
  ...new Set(setRow.itemSet.items.map((item) => String(item.id))),
].sort();
if (JSON.stringify(memberIds) !== JSON.stringify(expectedMemberIds))
  throw new Error(
    'Sparse-set membership differs from the documented source records',
  );
const expectedMembers = expectedMemberIds.map((id) =>
  rows.find((item) => String(item.id) === id),
);
if (expectedMembers.some((item) => !item))
  throw new Error('One or more sparse-set member records are unavailable');
const expectedBySlot = new Map(
  expectedMembers.map((item) => [item.slot, item.name]),
);
const slotLabels = {
  HELM: 'Helm',
  SHOULDER: 'Shoulder',
  BACK: 'Back',
  BODY: 'Body',
  GLOVES: 'Gloves',
  BELT: 'Belt',
  BOOTS: 'Boots',
};

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const detailResponses = [];
  const relevantFailures = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('requestfailed', (request) => {
    if (request.url().includes('/graphql'))
      relevantFailures.push({
        url: request.url(),
        error: request.failure()?.errorText,
      });
  });
  page.on('response', async (response) => {
    if (!response.url().includes('/graphql')) return;
    try {
      const request = response.request().postDataJSON();
      const operations = Array.isArray(request) ? request : [request];
      if (
        !operations.some(
          (operation) => operation?.operationName === 'GetGearPreviewItems',
        )
      )
        return;
      const payload = await response.json();
      detailResponses.push({
        status: response.status(),
        requestedIds: operations.flatMap(
          (operation) => operation?.variables?.ids ?? [],
        ),
        returnedIds: (payload.data?.items?.nodes ?? []).map((item) =>
          String(item.id),
        ),
        errors: payload.errors?.map((error) => error.message) ?? [],
      });
    } catch {
      /* Ignore unrelated or non-JSON responses. */
    }
  });

  await page.goto(
    'http://127.0.0.1:4176/character/645193/gear-preview#gearpreview=animate=0',
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 60_000 });
  await page.locator('#gear-career').selectOption(career);
  await page.waitForFunction(
    (targetSetId) => {
      const careerSelect = document.querySelector('#gear-career');
      const setSelect = document.querySelector('#gear-armor-set-choice');
      return (
        careerSelect instanceof HTMLSelectElement &&
        careerSelect.value === 'SHADOW_WARRIOR' &&
        setSelect instanceof HTMLSelectElement &&
        !setSelect.disabled &&
        setSelect.options.length > 1
      );
    },
    setId,
    { timeout: 90_000 },
  );

  const setSelect = page.locator('#gear-armor-set-choice');
  const availableOptions = await setSelect
    .locator('option')
    .evaluateAll((options) =>
      options.map((option) => ({
        value: option.value,
        label: option.textContent?.trim(),
      })),
    );
  if (!availableOptions.some((option) => option.value === setId)) {
    console.log(
      JSON.stringify(
        {
          career,
          expectedSetId: setId,
          availableOptions,
          pageErrors,
          relevantFailures,
        },
        null,
        2,
      ),
    );
    throw new Error(
      'The documented sparse set is not offered in the Shadow Warrior selector',
    );
  }
  const optionLabel = await setSelect
    .locator('option[value="' + setId + '"]')
    .textContent();
  await setSelect.selectOption(baselineSetId);
  // The snapshot's source name includes the possessive in "Courser's Kit";
  // tolerate the API's older spelling as well while asserting the replacement result.
  await page
    .getByText(
      /Loaded Protector's Forest Courser(?:'s)? Kit \(3 compatible pieces; other armour slots cleared\)/i,
    )
    .waitFor({ timeout: 45_000 });
  const baseline = Object.fromEntries(
    await Promise.all(
      Object.values(slotLabels).map(async (slot) => [
        slot,
        await page
          .getByRole('button', { name: new RegExp('^' + slot + ':') })
          .getAttribute('aria-label'),
      ]),
    ),
  );
  const baselineCompositionMatches =
    baseline.Helm?.startsWith("Helm: Protector's Maskhelm.") &&
    baseline.Body?.startsWith("Body: Protector's Tunic.") &&
    baseline.Boots?.startsWith("Boots: Protector's Softsoles.");
  const before = await Promise.all(
    Object.values(slotLabels).map(async (slot) => [
      slot,
      await page
        .getByRole('button', { name: new RegExp('^' + slot + ':') })
        .getAttribute('aria-label'),
    ]),
  );
  await setSelect.selectOption(setId);
  await page
    .getByText(
      /Loaded Braggart's Forest Courser Kit \(3 compatible pieces; other armour slots cleared\)/i,
    )
    .waitFor({ timeout: 45_000 });
  const after = Object.fromEntries(
    await Promise.all(
      Object.values(slotLabels).map(async (slot) => [
        slot,
        await page
          .getByRole('button', { name: new RegExp('^' + slot + ':') })
          .getAttribute('aria-label'),
      ]),
    ),
  );

  const expectedSlots = Object.fromEntries(
    Object.entries(slotLabels).map(([slot, label]) => [
      label,
      expectedBySlot.has(slot) ? expectedBySlot.get(slot) : 'Empty',
    ]),
  );
  const compositionMatches = Object.entries(expectedSlots).every(
    ([slot, itemName]) => after[slot]?.startsWith(slot + ': ' + itemName + '.'),
  );
  const detailResponse = detailResponses.find(
    (entry) =>
      entry.requestedIds.includes(expectedMemberIds[0]) ||
      entry.requestedIds.includes(expectedMemberIds[1]),
  );
  const detailsMatch =
    detailResponse?.status === 200 &&
    expectedMemberIds.every(
      (id) =>
        detailResponse.requestedIds.includes(id) &&
        detailResponse.returnedIds.includes(id),
    ) &&
    detailResponse.errors.length === 0;
  const result = {
    career,
    setId,
    setLabel: optionLabel?.trim(),
    sourceMembership: expectedMembers.map((item) => ({
      id: item.id,
      name: item.name,
      slot: item.slot,
      modelId: item.modelId,
    })),
    detailResponse,
    baseline,
    baselineCompositionMatches,
    before,
    after,
    expectedSlots,
    compositionMatches,
    detailsMatch,
    pageErrors,
    relevantFailures,
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    !optionLabel?.includes('Braggart') ||
    !baselineCompositionMatches ||
    !before.find(
      ([slot, label]) =>
        slot === 'Helm' && label?.includes("Protector's Maskhelm"),
    ) ||
    !compositionMatches ||
    !detailsMatch ||
    pageErrors.length ||
    relevantFailures.length
  ) {
    throw new Error(
      'Shadow Warrior sparse-set replacement failed its source membership, hydration, cleared-slot or browser checks',
    );
  }
  await page.screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-shadow-warrior-sparse-set.png'),
  });
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
