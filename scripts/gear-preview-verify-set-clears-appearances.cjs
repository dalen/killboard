const assert = require('node:assert/strict');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4202';
const characterId = process.env.GEAR_PREVIEW_CHARACTER_ID ?? '645193';

const alternateAppearances = (page) =>
  page
    .locator('.gear-preview__slots button[aria-label]')
    .evaluateAll((buttons) =>
      buttons
        .map((button) => button.getAttribute('aria-label') ?? '')
        .filter((label) =>
          /^(Helm|Shoulder|Back|Body|Gloves|Belt|Boots):/.test(label),
        )
        .filter((label) => !label.includes('No alternate appearance')),
    );

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto(
    `${baseUrl}/character/${characterId}/gear-preview#gearpreview=animate=0`,
    {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    },
  );
  await page
    .locator(
      '.gear-preview__scene-viewport [data-renderer="wartool"][data-renderer-model]',
    )
    .waitFor({ state: 'visible', timeout: 90000 });
  await page.getByRole('tab', { name: 'Appearance', exact: true }).click();
  await page.waitForTimeout(300);

  const imported = await alternateAppearances(page);
  assert.ok(
    imported.length > 0,
    'Regression character should show imported alternate appearances initially',
  );

  const armor = page.locator('#gear-armor-set-choice');
  await page.waitForFunction(
    () => {
      const select = document.querySelector('#gear-armor-set-choice');
      return (
        select instanceof HTMLSelectElement &&
        !select.disabled &&
        [...select.options].some((option) =>
          option.textContent?.includes("Braggart's"),
        )
      );
    },
    undefined,
    { timeout: 90000 },
  );
  const options = await armor.locator('option').evaluateAll((nodes) =>
    nodes.map((option) => ({
      value: option.value,
      label: option.textContent?.trim() ?? '',
    })),
  );
  const target = options.find((option) => option.label.includes("Braggart's"));
  assert.ok(
    target,
    'Braggart armor set should be available for the regression character',
  );
  const previousStatus = await page
    .locator('.gear-preview__dresser-fields small[role="status"]')
    .last()
    .textContent()
    .catch(() => '');
  await armor.selectOption(target.value);
  await page.waitForFunction(
    (previous) => {
      const statuses = [
        ...document.querySelectorAll(
          '.gear-preview__dresser-fields small[role="status"]',
        ),
      ];
      const status = statuses.at(-1)?.textContent ?? '';
      return status !== previous && status.startsWith('Loaded ');
    },
    previousStatus,
    { timeout: 90000 },
  );
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('.gear-preview__slots button[aria-label]')]
        .filter((button) =>
          /^(Helm|Shoulder|Back|Body|Gloves|Belt|Boots):/.test(
            button.getAttribute('aria-label') ?? '',
          ),
        )
        .every((button) =>
          (button.getAttribute('aria-label') ?? '').includes(
            'No alternate appearance',
          ),
        ),
    undefined,
    { timeout: 15000 },
  );
  const afterSet = await alternateAppearances(page);
  assert.equal(
    afterSet.length,
    0,
    `Changing armor set should clear alternate appearances: ${JSON.stringify(afterSet)}`,
  );

  await page.getByRole('button', { name: 'Reset look', exact: true }).click();
  await page.getByRole('tab', { name: 'Appearance', exact: true }).click();
  await page.waitForFunction(
    (expected) => {
      const labels = [
        ...document.querySelectorAll('.gear-preview__slots button[aria-label]'),
      ]
        .map((button) => button.getAttribute('aria-label') ?? '')
        .filter((label) =>
          /^(Helm|Shoulder|Back|Body|Gloves|Belt|Boots):/.test(label),
        )
        .filter((label) => !label.includes('No alternate appearance'));
      return JSON.stringify(labels) === JSON.stringify(expected);
    },
    imported,
    { timeout: 15000 },
  );
  const afterReset = await alternateAppearances(page);
  assert.deepEqual(
    afterReset,
    imported,
    'Reset Look should restore the imported alternate appearance items',
  );
  assert.deepEqual(
    pageErrors,
    [],
    `Browser page errors: ${pageErrors.join(' | ')}`,
  );

  console.log(
    JSON.stringify(
      {
        characterId,
        selectedSet: target.label,
        importedAlternateAppearances: imported,
        alternateAppearancesAfterSet: afterSet,
        alternateAppearancesAfterReset: afterReset,
        pageErrors,
      },
      null,
      2,
    ),
  );
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
