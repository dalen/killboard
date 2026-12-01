const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.join(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const catalogue = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/catalogues/v1/SWORD_MASTER.json'),
    'utf8',
  ),
);
const heldMetadata = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/held-item-metadata.v1.json'),
    'utf8',
  ),
).items;

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const graphQLErrors = [];
  const apiItems = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('response', async (response) => {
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
  await page.locator('#gear-career').selectOption('SWORD_MASTER');
  const weaponSelect = page.locator('#gear-weapon-set-choice');
  await page.waitForFunction(
    () => {
      const select = document.querySelector('#gear-weapon-set-choice');
      return (
        document.querySelector('#gear-career')?.value === 'SWORD_MASTER' &&
        select instanceof HTMLSelectElement &&
        !select.disabled &&
        select.options.length > 2
      );
    },
    undefined,
    { timeout: 90000 },
  );
  await page.waitForTimeout(1200);
  const options = await weaponSelect.locator('option').evaluateAll((entries) =>
    entries
      .map((option) => ({
        value: option.value,
        label: option.textContent?.trim() ?? '',
      }))
      .filter((option) => option.value),
  );
  const mainId = (option) => option.value.split(':')[2];
  const offId = (option) => option.value.split(':')[3];
  const oneHandPair = options.find(
    (option) => mainId(option) === '1862' && offId(option) === '1861',
  );
  const twoHand = options.find(
    (option) => mainId(option) === '1863' && option.value.endsWith(':none'),
  );
  const invalidTwoHandPairs = options.filter(
    (option) =>
      heldMetadata[mainId(option)]?.[4] === true &&
      !option.value.endsWith(':none'),
  );
  if (!oneHandPair || !twoHand || invalidTwoHandPairs.length)
    throw new Error(
      `Swordmaster source-backed 1H/2H configurations are missing or invalid: ${JSON.stringify({ optionCount: options.length, oneHandPair, twoHand, invalidTwoHandPairs })}`,
    );

  const inspectHands = async () => {
    const labels = await page
      .locator('.gear-preview__slot-select')
      .evaluateAll((buttons) =>
        buttons.map((button) => button.getAttribute('aria-label') ?? ''),
      );
    return Object.fromEntries(
      ['Main Hand', 'Off Hand'].map((slot) => {
        const label =
          labels.find((value) => value.startsWith(`${slot}:`)) ?? '';
        const name = label.match(new RegExp(`^${slot}: (.*?)\\.`))?.[1];
        const item = apiItems.find((entry) => entry.name === name);
        return [
          slot,
          {
            label,
            id: item?.id,
            metadata: item ? heldMetadata[item.id] : undefined,
          },
        ];
      }),
    );
  };
  const equip = async (option, offEmpty) => {
    await weaponSelect.selectOption(option.value);
    await page.waitForFunction(
      (expectedEmpty) => {
        const labels = [
          ...document.querySelectorAll('.gear-preview__slot-select'),
        ].map((button) => button.getAttribute('aria-label') ?? '');
        const main =
          labels.find((label) => label.startsWith('Main Hand:')) ?? '';
        const off = labels.find((label) => label.startsWith('Off Hand:')) ?? '';
        return (
          main &&
          !main.includes('Empty') &&
          (expectedEmpty
            ? off.includes('Empty')
            : off && !off.includes('Empty'))
        );
      },
      offEmpty,
      { timeout: 30000 },
    );
    await page.waitForTimeout(1400);
    const hands = await inspectHands();
    const screenshot = path.join(
      os.tmpdir(),
      `gear-preview-swordmaster-${offEmpty ? 'twohand' : 'sword-shield'}.png`,
    );
    await canvas.screenshot({ path: screenshot });
    return { hands, screenshot };
  };

  const pairResult = await equip(oneHandPair, false);
  const twoHandResult = await equip(twoHand, true);
  const result = {
    career: await page.locator('#gear-career').inputValue(),
    optionCount: options.length,
    oneHandPair: { label: oneHandPair.label, value: oneHandPair.value },
    pair: pairResult,
    twoHand: {
      label: twoHand.label,
      value: twoHand.value,
      rendered: twoHandResult,
    },
    invalidTwoHandPairs: invalidTwoHandPairs.length,
    pageErrors,
    graphQLErrors,
  };
  console.log(JSON.stringify(result, null, 2));
  const pairValid =
    pairResult.hands['Main Hand'].id === '1862' &&
    pairResult.hands['Off Hand'].id === '1861' &&
    pairResult.hands['Main Hand'].metadata?.[4] === false &&
    pairResult.hands['Off Hand'].metadata?.[4] === false;
  const twoHandValid =
    twoHandResult.hands['Main Hand'].id === '1863' &&
    twoHandResult.hands['Main Hand'].metadata?.[4] === true &&
    twoHandResult.hands['Off Hand'].label.includes('Empty');
  if (
    result.career !== 'SWORD_MASTER' ||
    !pairValid ||
    !twoHandValid ||
    invalidTwoHandPairs.length ||
    pageErrors.length ||
    graphQLErrors.length
  )
    throw new Error(
      'Swordmaster weapon configurations failed career, slot, authoritative handedness, or browser/API checks',
    );
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
