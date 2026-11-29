const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.join(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const heldMetadata = JSON.parse(fs.readFileSync(path.join(root, 'public/gear-preview/held-item-metadata.v1.json'), 'utf8')).items;
const catalogue = JSON.parse(fs.readFileSync(path.join(root, 'public/gear-preview/catalogues/v1/BLACK_ORC.json'), 'utf8'));
const heldModels = JSON.parse(fs.readFileSync(path.join(root, 'public/gear-preview/held-models.json'), 'utf8')).models;
const weaponScales = JSON.parse(fs.readFileSync(path.join(root, 'public/gear-preview/weapon-scales.v1.json'), 'utf8'));

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
  const pageErrors = [];
  const graphQLErrors = [];
  const apiItems = [];
  const assetResponses = [];
  const playerModelResponses = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('response', async (response) => {
    const url = response.url();
    if (url.includes('/art/equipment/') && url.toLowerCase().endsWith('.glb')) assetResponses.push({ url, status: response.status() });
    const modelMatch = url.match(/\/npcs\/(\d+)\.glb(?:\?|$)/i);
    if (modelMatch) playerModelResponses.push({ id: modelMatch[1], status: response.status() });
    if (!url.includes('/graphql')) return;
    try {
      const payload = await response.json();
      for (const result of (Array.isArray(payload) ? payload : [payload])) {
        graphQLErrors.push(...(result.errors ?? []).map((error) => error.message));
        apiItems.push(...(result.data?.items?.nodes ?? []));
      }
    } catch { /* Ignore non-JSON GraphQL traffic. */ }
  });

  await page.goto(`${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`, { waitUntil: 'domcontentloaded', timeout: 45_000 });
  await page.locator('.gear-preview__scene-viewport canvas').waitFor({ state: 'visible', timeout: 60_000 });
  await page.locator('#gear-career').selectOption('BLACK_ORC');
  const weaponSelect = page.locator('#gear-weapon-set-choice');
  await page.waitForFunction(() => {
    const weapons = document.querySelector('#gear-weapon-set-choice');
    return document.querySelector('#gear-career')?.value === 'BLACK_ORC'
      && weapons instanceof HTMLSelectElement && !weapons.disabled && weapons.options.length > 2;
  }, undefined, { timeout: 90_000 });
  await page.waitForFunction(() => {
    const armour = document.querySelector('#gear-armor-set-choice');
    const body = [...document.querySelectorAll('.gear-preview__slot-select')].find((button) => button.getAttribute('aria-label')?.startsWith('Body:'))?.getAttribute('aria-label') ?? '';
    return armour instanceof HTMLSelectElement && !!armour.value && body.startsWith('Body:') && !body.includes('Empty');
  }, undefined, { timeout: 45_000 });
  await page.waitForTimeout(1_000);

  const options = await weaponSelect.locator('option').evaluateAll((entries) => entries.map((option) => ({ value: option.value, label: option.textContent?.trim() ?? '' })).filter((option) => option.value));
  const mainId = (option) => option.value.split(':')[2];
  const offId = (option) => option.value.split(':')[3];
  const shieldPair = options.find((option) => option.value.startsWith('weapon-config:') && option.value.includes('+shield:') && !option.value.endsWith(':none') && !option.label.includes('^UA'));
  const twoHand = options.find((option) => /^2h ·/.test(option.label) && option.value.endsWith(':none'));
  const invalidTwoHandPairs = options.filter((option) => /^2h ·/.test(option.label) && !option.value.endsWith(':none'));
  const pairItemRows = shieldPair ? [catalogue.weapons.find((item) => item.id === mainId(shieldPair)), catalogue.weapons.find((item) => item.id === offId(shieldPair))] : [];
  const snapshotTwoHanded = catalogue.weapons.filter((item) => heldMetadata[item.id]?.[4] === true).length;
  if (!shieldPair || !twoHand || invalidTwoHandPairs.length || pairItemRows.some((item) => !item)) {
    throw new Error(`Black Orc lacks source-compatible shield and 2H options (options=${options.length}, shield=${Boolean(shieldPair)}, 2H=${Boolean(twoHand)}, invalidPairs=${invalidTwoHandPairs.length})`);
  }

  const inspectSlots = async () => {
    const labels = await page.locator('.gear-preview__slot-select').evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')));
    return Object.fromEntries(['Main Hand', 'Off Hand'].map((slot) => {
      const label = labels.find((value) => value?.startsWith(`${slot}:`)) ?? '';
      const name = label.match(new RegExp(`^${slot}: (.*?)\\.`))?.[1];
      const item = apiItems.find((entry) => entry.name === name);
      return [slot, { label, itemId: item?.id, modelId: item?.modelId, metadata: item ? heldMetadata[item.id] : undefined }];
    }));
  };
  const waitForHands = (offEmpty) => page.waitForFunction((shouldBeEmpty) => {
    const labels = [...document.querySelectorAll('.gear-preview__slot-select')].map((button) => button.getAttribute('aria-label') ?? '');
    const main = labels.find((label) => label.startsWith('Main Hand:')) ?? '';
    const off = labels.find((label) => label.startsWith('Off Hand:')) ?? '';
    return main && !main.includes('Empty') && (shouldBeEmpty ? off.includes('Empty') : off && !off.includes('Empty'));
  }, offEmpty, { timeout: 30_000 });

  await weaponSelect.selectOption(shieldPair.value);
  await waitForHands(false);
  await page.waitForTimeout(1_200);
  const pairResult = await inspectSlots();
  await page.locator('.gear-preview__scene-viewport canvas').screenshot({ path: path.join(os.tmpdir(), 'gear-preview-black-orc-axe-shield.png') });
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  const canvasBounds = await canvas.boundingBox();
  if (!canvasBounds) throw new Error('Black Orc canvas has no measurable viewport');
  const dragX = canvasBounds.height * 0.45;
  const dragY = canvasBounds.y + canvasBounds.height * 0.5;
  await page.mouse.move(canvasBounds.x + canvasBounds.width * 0.5, dragY);
  await page.mouse.down();
  await page.mouse.move(canvasBounds.x + canvasBounds.width * 0.5 + dragX, dragY, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(500);
  await canvas.screenshot({ path: path.join(os.tmpdir(), 'gear-preview-black-orc-axe-shield-rear.png') });
  await page.mouse.move(canvasBounds.x + canvasBounds.width * 0.5 + dragX, dragY);
  await page.mouse.down();
  await page.mouse.move(canvasBounds.x + canvasBounds.width * 0.5, dragY, { steps: 8 });
  await page.mouse.up();
  await page.waitForTimeout(500);

  await weaponSelect.selectOption(twoHand.value);
  await waitForHands(true);
  await page.waitForTimeout(1_200);
  const twoHandResult = await inspectSlots();
  await page.locator('.gear-preview__scene-viewport canvas').screenshot({ path: path.join(os.tmpdir(), 'gear-preview-black-orc-twohand.png') });

  const result = { options: options.length, snapshotTwoHanded, shieldPair, pairItemRows: pairItemRows.map(({ id, name, type, slot }) => ({ id, name, type, slot })), pairResult, twoHand, twoHandResult, invalidTwoHandPairs: invalidTwoHandPairs.length, pageErrors, graphQLErrors };
  console.log(JSON.stringify(result, null, 2));
  const blackOrcCareerBit = 1 << (6 - 1);
  const careerCompatible = (metadata) => metadata?.[0] === 0 || ((metadata?.[0] ?? 0) & blackOrcCareerBit) !== 0;
  if (pairItemRows[0].type !== 'AXE' && pairItemRows[0].type !== 'HAMMER' && pairItemRows[0].type !== 'SWORD'
    || pairItemRows[1].type !== 'BASIC_SHIELD' && pairItemRows[1].type !== 'SHIELD' && pairItemRows[1].type !== 'EXPERT_SHIELD'
    || !careerCompatible(pairResult['Main Hand'].metadata) || !careerCompatible(pairResult['Off Hand'].metadata)
    || pairResult['Main Hand'].metadata?.[4] !== false || pairResult['Main Hand'].metadata?.[3] !== (pairItemRows[0].slot === 'EITHER_HAND' ? 13 : 10)
    || pairResult['Off Hand'].metadata?.[4] !== false || pairResult['Off Hand'].metadata?.[3] !== 11
    || !careerCompatible(twoHandResult['Main Hand'].metadata)
    || twoHandResult['Main Hand'].metadata?.[4] !== true || !twoHandResult['Main Hand'].itemId
    || !twoHandResult['Off Hand'].label.includes('Empty') || invalidTwoHandPairs.length || !snapshotTwoHanded
    || pageErrors.length || graphQLErrors.length) {
    throw new Error('Black Orc shield/2H loadouts failed catalogue, slot, handedness, or browser/API validation');
  }
}).catch((error) => { console.error(error); process.exitCode = 1; });
