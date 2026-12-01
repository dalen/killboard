const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.join(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const heldMetadata = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/held-item-metadata.v1.json'),
    'utf8',
  ),
).items;
const catalogue = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/catalogues/v1/ZEALOT.json'),
    'utf8',
  ),
);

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
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 60_000 });
  await page.locator('#gear-career').selectOption('ZEALOT');
  const weaponSelect = page.locator('#gear-weapon-set-choice');
  await page.waitForFunction(
    () => {
      const weapons = document.querySelector('#gear-weapon-set-choice');
      return (
        document.querySelector('#gear-career')?.value === 'ZEALOT' &&
        weapons instanceof HTMLSelectElement &&
        !weapons.disabled &&
        weapons.options.length > 2
      );
    },
    undefined,
    { timeout: 90_000 },
  );
  await page.waitForTimeout(1_000);

  const options = await weaponSelect.locator('option').evaluateAll((entries) =>
    entries
      .map((option) => ({
        value: option.value,
        label: option.textContent?.trim() ?? '',
      }))
      .filter((option) => option.value),
  );
  const mainItemId = (option) => option.value.split(':')[2];
  const itemById = new Map(catalogue.weapons.map((item) => [item.id, item]));
  const pairedOptions = options.filter(
    (option) =>
      option.value.startsWith('weapon-config:') &&
      !option.value.endsWith(':none'),
  );
  const daggerCharm = pairedOptions.find((option) => {
    const [, , mainId, offId] = option.value.split(':');
    return (
      itemById.get(mainId)?.type === 'DAGGER' &&
      itemById.get(offId)?.type === 'CHARM'
    );
  });
  const oneHandSolo = options.find(
    (option) =>
      heldMetadata[mainItemId(option)]?.[4] === false &&
      option.value.endsWith(':none'),
  );
  const invalidTwoHandPairs = pairedOptions.filter(
    (option) => heldMetadata[mainItemId(option)]?.[4] === true,
  );
  const catalogueWeaponsWithMetadata = catalogue.weapons.filter(
    (item) => heldMetadata[item.id],
  );
  if (
    !daggerCharm ||
    !oneHandSolo ||
    invalidTwoHandPairs.length ||
    catalogueWeaponsWithMetadata.length < 10
  ) {
    throw new Error(
      `Zealot source-compatible dagger/charm configuration missing/invalid (options=${options.length}, paired=${pairedOptions.length}, 1Hsolo=${Boolean(oneHandSolo)}, bad2H=${invalidTwoHandPairs.length}, pairedExamples=${JSON.stringify(pairedOptions.slice(0, 5))})`,
    );
  }

  const inspectEquipped = async () => {
    const labels = await page
      .locator('.gear-preview__slot-select')
      .evaluateAll((buttons) =>
        buttons.map((button) => button.getAttribute('aria-label')),
      );
    return Object.fromEntries(
      ['Main Hand', 'Off Hand'].map((slot) => {
        const label =
          labels.find((value) => value?.startsWith(`${slot}:`)) ?? '';
        const name = label.match(new RegExp(`^${slot}: (.*?)\\.`))?.[1];
        const item = apiItems.find((entry) => entry.name === name);
        return [
          slot,
          {
            label,
            itemId: item?.id,
            modelId: item?.modelId,
            metadata: item ? heldMetadata[item.id] : undefined,
          },
        ];
      }),
    );
  };
  const waitMainHand = () =>
    page.waitForFunction(
      () => {
        const label =
          [...document.querySelectorAll('.gear-preview__slot-select')]
            .find((button) =>
              button.getAttribute('aria-label')?.startsWith('Main Hand:'),
            )
            ?.getAttribute('aria-label') ?? '';
        return label && !label.includes('Empty');
      },
      undefined,
      { timeout: 30_000 },
    );

  await weaponSelect.selectOption(daggerCharm.value);
  await waitMainHand();
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('.gear-preview__slot-select')].some(
        (button) =>
          button.getAttribute('aria-label')?.startsWith('Off Hand:') &&
          !button.getAttribute('aria-label')?.includes('Empty'),
      ),
    undefined,
    { timeout: 30_000 },
  );
  await page.waitForTimeout(1_200);
  const pairResult = await inspectEquipped();
  await page.locator('.gear-preview__scene-viewport canvas').screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-zealot-dagger-charm-front.png'),
  });
  const canvasBounds = await page
    .locator('.gear-preview__scene-viewport canvas')
    .boundingBox();
  const rotate = async (direction) => {
    await page.mouse.move(
      canvasBounds.x + canvasBounds.width * 0.55,
      canvasBounds.y + canvasBounds.height * 0.5,
    );
    await page.mouse.down();
    await page.mouse.move(
      canvasBounds.x + canvasBounds.width * (0.55 + direction * 0.3),
      canvasBounds.y + canvasBounds.height * 0.5,
      { steps: 12 },
    );
    await page.mouse.up();
    await page.waitForTimeout(900);
  };
  await rotate(1);
  await page.locator('.gear-preview__scene-viewport canvas').screenshot({
    path: path.join(
      os.tmpdir(),
      'gear-preview-zealot-dagger-charm-rotated.png',
    ),
  });
  await rotate(-1);

  await weaponSelect.selectOption(oneHandSolo.value);
  await waitMainHand();
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('.gear-preview__slot-select')].some(
        (button) =>
          button.getAttribute('aria-label')?.startsWith('Off Hand:') &&
          button.getAttribute('aria-label')?.includes('Empty'),
      ),
    undefined,
    { timeout: 30_000 },
  );
  await page.waitForTimeout(1_200);
  const soloResult = await inspectEquipped();
  await page.locator('.gear-preview__scene-viewport canvas').screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-zealot-dagger-solo.png'),
  });

  const result = {
    options: options.length,
    pairedOptions: pairedOptions.length,
    daggerCharm,
    oneHandSolo,
    invalidTwoHandPairs: invalidTwoHandPairs.length,
    pairResult,
    soloResult,
    pageErrors,
    graphQLErrors,
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    pairResult['Main Hand'].metadata?.[4] !== false ||
    pairResult['Main Hand'].metadata?.[2] !== 12 ||
    pairResult['Main Hand'].metadata?.[3] !== 10 ||
    pairResult['Off Hand'].metadata?.[4] !== false ||
    pairResult['Off Hand'].metadata?.[2] !== 25 ||
    pairResult['Off Hand'].metadata?.[3] !== 11 ||
    soloResult['Main Hand'].metadata?.[4] !== false ||
    soloResult['Main Hand'].metadata?.[2] !== 12 ||
    soloResult['Main Hand'].metadata?.[3] !== 13 ||
    soloResult['Off Hand'].label.indexOf('Empty') < 0 ||
    pageErrors.length ||
    graphQLErrors.length
  ) {
    throw new Error(
      'Zealot dagger/charm loadouts did not match authoritative held-item slot/handedness metadata',
    );
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
