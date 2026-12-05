const assert = require('node:assert/strict');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4256';
const characterId = process.env.GEAR_PREVIEW_CHARACTER_ID ?? '645193';
const career = process.env.GEAR_PREVIEW_ARMOR_CAREER ?? 'SHADOW_WARRIOR';
const families = [
  'Ruin',
  'Annihilator',
  'Conqueror',
  'Vanquisher',
  'Invader',
  'Warlord',
  'Sovereign',
];

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const failedFigureRequests = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('response', (response) => {
    if (
      response.status() >= 400 &&
      /\/art\/(?:figures|equipment)\//i.test(response.url())
    )
      failedFigureRequests.push({
        status: response.status(),
        url: response.url(),
      });
  });

  await page.goto(
    `${baseUrl}/character/${characterId}/gear-preview#gearpreview=career=${career}&animate=0&rotate=0`,
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  await page
    .locator(
      '.gear-preview__scene-viewport [data-renderer="wartool"][data-renderer-model]',
    )
    .waitFor({ state: 'visible', timeout: 60_000 });
  await page.locator('#gear-dresser-equipment-tab').click();

  const armorSelect = page.locator('#gear-armor-set-choice');
  await page.waitForFunction(
    () => {
      const select = document.querySelector('#gear-armor-set-choice');
      return (
        select instanceof HTMLSelectElement &&
        !select.disabled &&
        select.options.length > 2
      );
    },
    undefined,
    { timeout: 90_000 },
  );
  const options = await armorSelect.locator('option').evaluateAll((entries) =>
    entries
      .filter((option) => option.value)
      .map((option) => ({
        value: option.value,
        label: option.textContent?.trim() ?? '',
      })),
  );
  const results = [];

  for (const family of families) {
    const option = options.find(({ label }) =>
      label.toLowerCase().includes(family.toLowerCase()),
    );
    assert(option, `${career} armor selector omitted ${family}.`);
    const previousStatus = await page
      .locator('.gear-preview__dresser-fields small[role="status"]')
      .last()
      .textContent()
      .catch(() => '');
    await armorSelect.selectOption(option.value);
    await page.waitForFunction(
      ({ value, previous }) => {
        const select = document.querySelector('#gear-armor-set-choice');
        const status = [
          ...document.querySelectorAll(
            '.gear-preview__dresser-fields small[role="status"]',
          ),
        ].at(-1);
        return (
          select instanceof HTMLSelectElement &&
          select.value === value &&
          status?.textContent !== previous &&
          status?.textContent?.startsWith('Loaded ')
        );
      },
      { value: option.value, previous: previousStatus },
      { timeout: 60_000 },
    );
    await page.waitForTimeout(2500);
    const status = await page
      .locator('.gear-preview__dresser-fields small[role="status"]')
      .last()
      .textContent();
    const compatiblePieces = Number(
      /\((\d+) compatible pieces;/.exec(status ?? '')?.[1],
    );
    assert(
      Number.isInteger(compatiblePieces) && compatiblePieces >= 5,
      `${family} failed complete armor hydration: ${status}`,
    );
    const nonEmptyArmorSlots = await page
      .locator('.gear-preview__slot-select')
      .evaluateAll(
        (buttons) =>
          buttons.filter((button) => {
            const label = button.getAttribute('aria-label') ?? '';
            return (
              /^(?:Helm|Shoulder|Back|Body|Gloves|Belt|Boots): /.test(label) &&
              !label.includes('Empty.')
            );
          }).length,
      );
    assert(
      nonEmptyArmorSlots >= 5,
      `${family} hydrated ${nonEmptyArmorSlots} visible armor slots.`,
    );
    const canvasFingerprint = await page
      .locator('.gear-preview__scene-viewport canvas')
      .evaluate((canvas) => {
        const data = canvas.toDataURL();
        let hash = 2166136261;
        for (let index = 0; index < data.length; index += 137)
          hash = Math.imul(hash ^ data.charCodeAt(index), 16777619);
        return `${data.length}:${hash >>> 0}`;
      });
    assert.match(canvasFingerprint, /^\d+:/);
    const screenshot = `C:/Users/Trevor/AppData/Local/Temp/gear-preview-family-${career.toLowerCase()}-${family.toLowerCase()}.png`;
    await page.locator('.gear-preview__stage').screenshot({ path: screenshot });
    results.push({
      family,
      optionLabel: option.label,
      setId: option.value,
      compatiblePieces,
      nonEmptyArmorSlots,
      canvasFingerprint,
      screenshot,
    });
  }

  const armorBeforeFailedHydration = await page
    .locator('.gear-preview__slot-select')
    .evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute('aria-label')),
    );
  let omitSetDetails = true;
  await page.route('**/graphql', async (route) => {
    const body = route.request().postData() ?? '';
    if (omitSetDetails && body.includes('GetGearPreviewItems')) {
      omitSetDetails = false;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ data: { items: { nodes: [] } } }),
      });
      return;
    }
    await route.continue();
  });
  const failedHydrationOption = options.find(({ label }) =>
    label.toLowerCase().includes('ruin'),
  );
  assert(failedHydrationOption);
  await armorSelect.selectOption(failedHydrationOption.value);
  await page
    .getByText(/Could not load .*current equipment was kept/i)
    .waitFor({ timeout: 45_000 });
  const armorAfterFailedHydration = await page
    .locator('.gear-preview__slot-select')
    .evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute('aria-label')),
    );
  assert.deepEqual(
    armorAfterFailedHydration,
    armorBeforeFailedHydration,
    'A failed set hydration must leave the visible armor untouched.',
  );

  assert.deepEqual(pageErrors, []);
  assert.deepEqual(failedFigureRequests, []);
  console.log(
    JSON.stringify({
      career,
      results,
      failedHydrationRetainedEquipment: true,
      pageErrors,
    }),
  );
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
