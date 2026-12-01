const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.join(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const catalogue = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/catalogues/v1/ARCHMAGE.json'),
    'utf8',
  ),
);
const heldMetadata = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/held-item-metadata.v1.json'),
    'utf8',
  ),
).items;
const heldModels = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/held-models.json'),
    'utf8',
  ),
).models;

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const graphQLErrors = [];
  const apiItems = [];
  const glbResponses = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('response', async (response) => {
    if (/\/art\/equipment\/.*\.glb$/i.test(response.url()))
      glbResponses.push({ url: response.url(), status: response.status() });
    if (!response.url().includes('/graphql')) return;
    try {
      const payload = await response.json();
      for (const result of Array.isArray(payload) ? payload : [payload]) {
        graphQLErrors.push(
          ...(result.errors ?? []).map((error) => error.message),
        );
        apiItems.push(...(result.data?.items?.nodes ?? []));
      }
    } catch {
      /* Ignore non-JSON GraphQL traffic. */
    }
  });
  await page.goto(
    `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`,
    { waitUntil: 'domcontentloaded', timeout: 45000 },
  );
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  await canvas.waitFor({ state: 'visible', timeout: 60000 });
  await page.locator('#gear-career').selectOption('ARCHMAGE');
  const select = page.locator('#gear-weapon-set-choice');
  await page.waitForFunction(
    () => {
      const weapons = document.querySelector('#gear-weapon-set-choice');
      return (
        document.querySelector('#gear-career')?.value === 'ARCHMAGE' &&
        weapons instanceof HTMLSelectElement &&
        !weapons.disabled &&
        weapons.options.length > 2
      );
    },
    undefined,
    { timeout: 90000 },
  );
  await page.waitForFunction(
    () => {
      const armour = document.querySelector('#gear-armor-set-choice');
      const body =
        [...document.querySelectorAll('.gear-preview__slot-select')]
          .find((button) =>
            button.getAttribute('aria-label')?.startsWith('Body:'),
          )
          ?.getAttribute('aria-label') ?? '';
      return (
        armour instanceof HTMLSelectElement &&
        !!armour.value &&
        body.startsWith('Body:') &&
        !body.includes('Empty')
      );
    },
    undefined,
    { timeout: 45000 },
  );
  await page.waitForTimeout(900);

  const options = await select.locator('option').evaluateAll((entries) =>
    entries
      .map((option) => ({
        value: option.value,
        label: option.textContent?.trim() ?? '',
      }))
      .filter((option) => option.value),
  );
  const item = catalogue.weapons.find((entry) => entry.id === '1860');
  const metadata = heldMetadata[item?.id];
  const held = heldModels[item?.modelId];
  const candidate = options.find(
    (option) =>
      option.value.startsWith('weapon-config:') &&
      option.value.split(':')[2] === '1860',
  );
  const invalidTwoHandPairs = options.filter(
    (option) =>
      heldMetadata[option.value.split(':')[2]]?.[4] === true &&
      !option.value.endsWith(':none'),
  );
  if (
    !item ||
    item.type !== 'STAFF' ||
    !item.careerRestriction.includes('ARCHMAGE') ||
    !candidate ||
    metadata?.[0] !== 524288 ||
    metadata?.[1] !== 1024 ||
    metadata?.[2] !== 11 ||
    metadata?.[3] !== 10 ||
    metadata?.[4] !== true ||
    !held?.nifName ||
    invalidTwoHandPairs.length
  ) {
    throw new Error(
      `Archmage source-compatible staff configuration missing/invalid: ${JSON.stringify({ options: options.length, item, metadata, candidate, invalidTwoHandPairs: invalidTwoHandPairs.length })}`,
    );
  }
  await select.selectOption(candidate.value);
  await page.waitForFunction(
    (name) => {
      const labels = [
        ...document.querySelectorAll('.gear-preview__slot-select'),
      ].map((button) => button.getAttribute('aria-label') ?? '');
      return (
        labels.some((label) => label.startsWith(`Main Hand: ${name}.`)) &&
        labels.some(
          (label) => label.startsWith('Off Hand:') && label.includes('Empty'),
        )
      );
    },
    item.name,
    { timeout: 45000 },
  );
  await page.waitForTimeout(1400);
  const labels = await page
    .locator('.gear-preview__slot-select')
    .evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute('aria-label') ?? ''),
    );
  const apiItem = apiItems.find((row) => String(row.id) === item.id);
  const screenshot = path.join(os.tmpdir(), 'gear-preview-archmage-staff.png');
  await canvas.screenshot({ path: screenshot });
  const asset = glbResponses.find(
    (response) =>
      response.status === 200 &&
      response.url.toLowerCase().includes('he_staff_2h_t5_03.glb'),
  );
  const result = {
    career: await page.locator('#gear-career').inputValue(),
    options: options.length,
    item: {
      id: item.id,
      name: item.name,
      modelId: item.modelId,
      nifName: held.nifName,
      metadata,
      mainHand: labels.find((label) => label.startsWith('Main Hand:')),
      offHand: labels.find((label) => label.startsWith('Off Hand:')),
      apiItemId: apiItem?.id,
    },
    invalidTwoHandPairs: invalidTwoHandPairs.length,
    successfulAsset: asset,
    screenshot,
    pageErrors,
    graphQLErrors,
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    result.career !== 'ARCHMAGE' ||
    String(apiItem?.id) !== item.id ||
    !result.item.offHand.includes('Empty') ||
    !asset ||
    pageErrors.length ||
    graphQLErrors.length
  ) {
    throw new Error(
      'Archmage staff career, held-item, slot, asset, or browser/API verification failed',
    );
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
