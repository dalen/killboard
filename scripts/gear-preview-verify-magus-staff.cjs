const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.join(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const catalogue = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/catalogues/v1/MAGUS.json'),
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
    if (
      response.url().includes('/art/equipment/') &&
      response.url().toLowerCase().endsWith('.glb')
    )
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
  await page.locator('#gear-career').selectOption('MAGUS');
  const weaponSelect = page.locator('#gear-weapon-set-choice');
  await page.waitForFunction(
    () => {
      const s = document.querySelector('#gear-weapon-set-choice');
      return (
        document.querySelector('#gear-career')?.value === 'MAGUS' &&
        s instanceof HTMLSelectElement &&
        !s.disabled &&
        s.options.length > 2
      );
    },
    undefined,
    { timeout: 90000 },
  );
  const options = await weaponSelect
    .locator('option')
    .evaluateAll((entries) =>
      entries
        .map((o) => ({ value: o.value, label: o.textContent?.trim() ?? '' }))
        .filter((o) => o.value),
    );
  const staffCandidates = options
    .map((option) => ({ option, id: option.value.split(':')[2] }))
    .filter((x) =>
      catalogue.weapons.some(
        (item) => item.id === x.id && item.type === 'STAFF',
      ),
    );
  if (!staffCandidates.length)
    throw new Error(
      `No source catalogue Magus staff options. Candidate option strings: ${JSON.stringify(options.filter((x) => /staff|2h/i.test(x.label + ' ' + x.value)).slice(0, 20))}`,
    );
  const selected = staffCandidates.find((x) => x.id === '1885');
  if (
    !selected ||
    !catalogue.weapons
      .find((x) => x.id === selected.id)
      ?.careerRestriction?.includes('MAGUS')
  )
    throw new Error(
      'The source-backed Magus-restricted Ninestaff of the Subjugator option is missing',
    );
  await page.locator('#gear-career').selectOption('KNIGHT_OF_THE_BLAZING_SUN');
  await page.waitForFunction(
    () =>
      document.querySelector('#gear-career')?.value ===
        'KNIGHT_OF_THE_BLAZING_SUN' &&
      document.querySelector('#gear-weapon-set-choice') instanceof
        HTMLSelectElement &&
      !document.querySelector('#gear-weapon-set-choice').disabled,
    undefined,
    { timeout: 90000 },
  );
  const knightOptions = await page
    .locator('#gear-weapon-set-choice option')
    .evaluateAll((entries) =>
      entries
        .map((o) => ({ value: o.value, label: o.textContent?.trim() ?? '' }))
        .filter((o) => o.value),
    );
  if (
    knightOptions.some((option) => option.value.split(':')[2] === selected.id)
  )
    throw new Error('Magus-restricted staff leaked into Knight weapon options');
  await page.locator('#gear-career').selectOption('MAGUS');
  await page.waitForFunction(
    () =>
      document.querySelector('#gear-career')?.value === 'MAGUS' &&
      document.querySelector('#gear-weapon-set-choice') instanceof
        HTMLSelectElement &&
      !document.querySelector('#gear-weapon-set-choice').disabled &&
      [...document.querySelector('#gear-weapon-set-choice').options].some(
        (o) => o.value.split(':')[2] === '1885',
      ),
    undefined,
    { timeout: 90000 },
  );
  const item = catalogue.weapons.find((x) => x.id === selected.id);
  const meta = heldMetadata[item.id];
  const heldModel = heldModels[item.modelId];
  if (
    !meta ||
    meta[3] !== 10 ||
    meta[4] !== true ||
    !heldModel ||
    heldModel.skeletonHeld == null ||
    heldModel.skeletonStowed == null
  )
    throw new Error(
      `Staff does not match authoritative 2H main-hand metadata: ${JSON.stringify({ item, meta, heldModel })}`,
    );
  await weaponSelect.selectOption(selected.option.value);
  await page.waitForFunction(
    (name) => {
      const labels = [
        ...document.querySelectorAll('.gear-preview__slot-select'),
      ].map((b) => b.getAttribute('aria-label') ?? '');
      return (
        labels.some((label) => label.startsWith('Main Hand: ' + name + '.')) &&
        labels.some(
          (label) => label.startsWith('Off Hand:') && label.includes('Empty'),
        )
      );
    },
    item.name,
    { timeout: 45000 },
  );
  await page.waitForTimeout(1200);
  const labels = await page
    .locator('.gear-preview__slot-select')
    .evaluateAll((buttons) =>
      buttons.map((b) => b.getAttribute('aria-label') ?? ''),
    );
  const mainLabel = labels.find((label) => label.startsWith('Main Hand:'));
  const mainName = mainLabel.match(/^Main Hand: (.*?)\. /)?.[1];
  const apiItem = apiItems.find((row) => row.name === mainName);
  const front = path.join(os.tmpdir(), 'gear-preview-magus-staff-front.png');
  const rear = path.join(os.tmpdir(), 'gear-preview-magus-staff-rear.png');
  await canvas.screenshot({ path: front });
  const box = await canvas.boundingBox();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.88, box.y + box.height * 0.5, {
    steps: 12,
  });
  await page.mouse.up();
  await page.waitForTimeout(700);
  await canvas.screenshot({ path: rear });
  const response = glbResponses.find(
    (x) => x.status === 200 && x.url.toLowerCase().includes('.glb'),
  );
  const result = {
    career: await page.locator('#gear-career').inputValue(),
    magusWeaponOptions: options.length,
    staffOptionCount: staffCandidates.length,
    knightWeaponOptions: knightOptions.length,
    restrictedStaffExcludedFromKnight: !knightOptions.some(
      (option) => option.value.split(':')[2] === selected.id,
    ),
    staff: {
      option: selected.option.label,
      itemId: item.id,
      name: item.name,
      modelId: item.modelId,
      metadata: meta,
      heldModel: {
        nifName: heldModel.nifName,
        skeletonHeld: heldModel.skeletonHeld,
        skeletonStowed: heldModel.skeletonStowed,
      },
      equippedName: mainName,
      equippedId: apiItem?.id,
      glbResponses,
      front,
      rear,
    },
    offHandEmpty: labels.some(
      (label) => label.startsWith('Off Hand:') && label.includes('Empty'),
    ),
    pageErrors,
    graphQLErrors,
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    result.career !== 'MAGUS' ||
    apiItem?.id !== item.id ||
    !result.offHandEmpty ||
    !response ||
    pageErrors.length ||
    graphQLErrors.length
  )
    throw new Error(
      'Magus staff career, handedness, slot clearing, asset loading, or render verification failed',
    );
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
