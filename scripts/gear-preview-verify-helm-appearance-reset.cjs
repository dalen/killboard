const assert = require('node:assert/strict');
const path = require('node:path');
const os = require('node:os');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4205';
const capturePath = path.join(
  os.tmpdir(),
  'gear-preview-helm-after-reset-remove-replace.png',
);

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
  });
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await page.goto(
    `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`,
    { waitUntil: 'domcontentloaded' },
  );
  await page
    .locator(
      '.gear-preview__scene-viewport [data-renderer="wartool"][data-renderer-model]',
    )
    .waitFor();
  await page.locator('.gear-preview__stage canvas').waitFor();
  await page.waitForFunction(() => {
    const sets = document.querySelector('#gear-armor-set-choice');
    return (
      sets instanceof HTMLSelectElement &&
      !sets.disabled &&
      sets.options.length > 20
    );
  });

  const helm = () => page.getByRole('button', { name: /^Helm:/ });
  const initialLabel = await helm().getAttribute('aria-label');
  assert.match(
    initialLabel ?? '',
    /Visual appearance:/,
    'The imported helm fixture must include its alternate appearance',
  );

  await helm().click();
  await page
    .getByRole('dialog', { name: /Helm item actions/ })
    .getByRole('button', { name: 'Reset appearance', exact: true })
    .click();
  await page.waitForFunction(
    () =>
      !document
        .querySelector('button[aria-label^="Helm:"]')
        ?.querySelector('.gear-preview__appearance-mark'),
  );

  await helm().click();
  await page
    .getByRole('dialog', { name: /Helm item actions/ })
    .getByRole('button', { name: 'Change appearance', exact: true })
    .click();
  const appearanceSearch = page.locator('#gear-item-search');
  await appearanceSearch.waitFor();
  await appearanceSearch.fill('Warlord Casque');
  const oldAppearance = page
    .locator('.gear-preview__result')
    .filter({ hasText: 'Warlord Casque' })
    .first();
  await oldAppearance.waitFor();
  await oldAppearance.click();
  await page.waitForFunction(() =>
    document
      .querySelector('button[aria-label^="Helm:"]')
      ?.getAttribute('aria-label')
      ?.includes('Visual appearance: Warlord Casque'),
  );

  await helm().click();
  await page
    .getByRole('dialog', { name: /Helm item actions/ })
    .getByRole('button', { name: 'Remove item', exact: true })
    .click();
  await page.waitForFunction(() =>
    document
      .querySelector('button[aria-label^="Helm:"]')
      ?.getAttribute('aria-label')
      ?.startsWith('Helm: Empty'),
  );

  await helm().click();
  const search = page.locator('#gear-item-search');
  await search.waitFor();
  await search.fill('City-Watch Casque');
  const result = page
    .locator('.gear-preview__result')
    .filter({ hasText: 'City-Watch Casque' })
    .first();
  await result.waitFor();
  await result.click();
  await page.waitForFunction(() =>
    document
      .querySelector('button[aria-label^="Helm:"]')
      ?.getAttribute('aria-label')
      ?.includes('City-Watch Casque'),
  );

  const finalLabel = await helm().getAttribute('aria-label');
  assert.ok(!finalLabel?.includes('Visual appearance:'), finalLabel);
  assert.equal(
    await helm().locator('.gear-preview__appearance-mark').count(),
    0,
  );
  assert.ok(
    await page.locator('.gear-preview__scene-viewport canvas').isVisible(),
  );
  await page.locator('.gear-preview__stage').screenshot({ path: capturePath });
  assert.deepEqual(pageErrors, []);

  console.log(
    JSON.stringify(
      {
        initialLabel,
        finalLabel,
        staleAppearanceReapplied: false,
        canvasVisible: true,
        pageErrors,
        capturePath,
      },
      null,
      2,
    ),
  );
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
