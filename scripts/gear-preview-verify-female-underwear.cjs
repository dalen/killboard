const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4205';
const characterId = process.env.GEAR_PREVIEW_CHARACTER_ID ?? '645193';
const runId = new Date().toISOString().replace(/[^\dTZ]/g, '-');
const captures = path.join(
  __dirname,
  '..',
  'verification',
  'current',
  `female-underwear-${runId}`,
);
fs.mkdirSync(captures, { recursive: true });

withGearPreviewBrowser(async (browser) => {
  const context = await browser.newContext({
    viewport: { width: 1600, height: 1000 },
  });
  const page = await context.newPage();
  const pageErrors = [];
  const requests = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('response', (response) => {
    if (
      response.url().includes('cloth_underwear_01') ||
      response.url().includes('/art/figures/')
    )
      requests.push({ url: response.url(), status: response.status() });
  });

  await page.goto(
    `${baseUrl}/character/${characterId}/gear-preview#gearpreview=gender=2&animate=0`,
    { waitUntil: 'domcontentloaded' },
  );
  await page
    .locator(
      '.gear-preview__scene-viewport [data-renderer="wartool"][data-renderer-model]',
    )
    .waitFor();
  const canvas = page.locator('.gear-preview__stage canvas');
  await canvas.waitFor();
  await page.waitForTimeout(1800);

  const labels = () =>
    page
      .locator('.gear-preview__slot-select')
      .evaluateAll((buttons) =>
        buttons.map((button) => button.getAttribute('aria-label') ?? ''),
      );
  const clearEquipment = async () => {
    await page
      .getByRole('button', { name: 'Clear equipment', exact: true })
      .click();
    await page.waitForFunction(() =>
      [...document.querySelectorAll('.gear-preview__slot-select')].every(
        (button) => button.getAttribute('aria-label')?.includes(': Empty.'),
      ),
    );
  };
  const capture = (name) =>
    page
      .locator('.gear-preview__stage')
      .screenshot({ path: path.join(captures, `${name}.png`) });
  const turn = async (direction) => {
    const box = await canvas.boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + direction * Math.round(box.width * 0.46), y, {
      steps: 16,
    });
    await page.mouse.up();
    await page.waitForTimeout(900);
  };

  await page
    .getByRole('radio', { name: 'Female' })
    .check()
    .catch(async () => {
      await page.getByLabel('Female').check();
    });
  await page.waitForFunction(
    () =>
      document
        .querySelector('.gear-preview__looks-panel')
        ?.getAttribute('data-gender') === '2',
  );
  await clearEquipment();
  await page.waitForTimeout(2500);
  const underwearDiffuse = requests.find(({ url }) =>
    url.endsWith('/emf_cloth_underwear_01/diffuse/emf_cloth_underwear_01.png'),
  );
  if (underwearDiffuse?.status !== 200)
    throw new Error(
      `Female Empire underwear diffuse did not load: ${JSON.stringify({
        underwearDiffuse,
        requests: requests.filter(({ url }) => url.includes('underwear')),
      })}`,
    );
  const emptyLabels = await labels();
  await capture('unarmoured-front');
  await turn(-1);
  await capture('unarmoured-back');
  await turn(1);

  const body = page.getByRole('button', { name: /^Body:/ });
  await body.click();
  await page.locator('#gear-item-search').waitFor();
  await page.locator('#gear-item-search').fill('Sovereign Corslet');
  const result = page
    .locator('.gear-preview__result')
    .filter({ hasText: 'Sovereign Corslet of the Savior' })
    .first();
  await result.waitFor();
  await result.click();
  await page
    .getByRole('button', { name: /^Body: Sovereign Corslet of the Savior/ })
    .waitFor();
  await page.waitForTimeout(1400);
  await capture('armoured-front');
  await turn(-1);
  await capture('armoured-back');

  await body.click();
  await page.getByRole('button', { name: 'Hide item', exact: true }).click();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  await capture('body-hidden-back');

  await body.click();
  await page.getByRole('button', { name: 'Show item', exact: true }).click();
  await page.keyboard.press('Escape');
  await body.click();
  await page
    .getByRole('dialog', { name: /Body item actions/ })
    .getByRole('button', { name: 'Change equipped item', exact: true })
    .click();
  const replacementSearch = page.locator('#gear-item-search');
  await replacementSearch.waitFor();
  await replacementSearch.fill('City-Watch Corslet');
  await page
    .locator('.gear-preview__result')
    .filter({ hasText: 'City-Watch Corslet' })
    .first()
    .click();
  await page
    .getByRole('button', { name: /^Body: City-Watch Corslet/ })
    .waitFor();
  await page.waitForTimeout(1000);
  await capture('body-replaced-front');
  await turn(-1);
  await capture('body-replaced-back');
  await turn(1);
  await body.click();
  await page
    .getByRole('dialog', { name: /Body item actions/ })
    .getByRole('button', { name: 'Remove item', exact: true })
    .click();
  await page.waitForFunction(() =>
    document
      .querySelector('button[aria-label^="Body:"]')
      ?.getAttribute('aria-label')
      ?.includes('Body: Empty.'),
  );
  await page.waitForTimeout(800);
  await capture('removed-restored-front');

  await body.click();
  const restoreSearch = page.locator('#gear-item-search');
  await restoreSearch.waitFor();
  await restoreSearch.fill('Sovereign Corslet');
  await page
    .locator('.gear-preview__result')
    .filter({ hasText: 'Sovereign Corslet of the Savior' })
    .first()
    .click();
  await page
    .getByRole('button', { name: /^Body: Sovereign Corslet of the Savior/ })
    .waitFor();
  await page.waitForTimeout(1000);
  await capture('body-armour-restored-front');

  const relevantFailures = requests.filter(({ status }) => status >= 400);
  assert.equal(underwearDiffuse?.status, 200);
  assert.deepEqual(pageErrors, []);
  console.log(
    JSON.stringify(
      {
        route: page.url(),
        character: await page
          .locator('.gear-preview__character-name')
          .textContent()
          .catch(() => ''),
        gender: await page
          .locator('.gear-preview__looks-panel')
          .getAttribute('data-gender'),
        sourcePartResponses: requests.filter(({ url }) =>
          url.includes('cloth_underwear_01'),
        ),
        underwearDiffuse,
        relevantFailures,
        pageErrors,
        emptySlotCount: emptyLabels.filter((label) =>
          label.includes(': Empty.'),
        ).length,
        captures,
      },
      null,
      2,
    ),
  );
  await context.close();
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
