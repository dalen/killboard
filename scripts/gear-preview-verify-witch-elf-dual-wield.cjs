const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.join(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const heldMetadata = JSON.parse(fs.readFileSync(path.join(root, 'public/gear-preview/held-item-metadata.v1.json'), 'utf8')).items;

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
  const pageErrors = [];
  const graphQLErrors = [];
  const apiItems = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('response', async (response) => {
    if (!response.url().includes('/graphql')) return;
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
  await page.locator('#gear-career').selectOption('WITCH_ELF');
  const weaponSelect = page.locator('#gear-weapon-set-choice');
  await page.waitForFunction(() => {
    const weapons = document.querySelector('#gear-weapon-set-choice');
    return document.querySelector('#gear-career')?.value === 'WITCH_ELF'
      && weapons instanceof HTMLSelectElement && !weapons.disabled && weapons.options.length > 2;
  }, undefined, { timeout: 90_000 });
  await page.waitForTimeout(1_000);

  const options = await weaponSelect.locator('option').evaluateAll((entries) => entries
    .map((option) => ({ value: option.value, label: option.textContent?.trim() ?? '' })).filter((option) => option.value));
  const dualWield = options.find((option) => /^1h ·/i.test(option.label)
    && option.value.includes('+off-DAGGER:') && !option.value.endsWith(':none'));
  const invalidTwoHandPairs = options.filter((option) => /^2h ·/i.test(option.label) && !option.value.endsWith(':none'));
  if (!dualWield || invalidTwoHandPairs.length) throw new Error('Witch Elf lacks its legal dagger pair or exposes an invalid two-handed/off-hand pair');

  await weaponSelect.selectOption(dualWield.value);
  await page.waitForFunction(() => ['Main Hand', 'Off Hand'].every((slot) => {
    const label = [...document.querySelectorAll('.gear-preview__slot-select')]
      .find((button) => button.getAttribute('aria-label')?.startsWith(`${slot}:`))?.getAttribute('aria-label') ?? '';
    return label && !label.includes('Empty');
  }), undefined, { timeout: 30_000 });
  await page.waitForTimeout(1_500);

  const labels = await page.locator('.gear-preview__slot-select').evaluateAll((buttons) => buttons
    .map((button) => button.getAttribute('aria-label')));
  const equipped = Object.fromEntries(['Main Hand', 'Off Hand'].map((slot) => {
    const label = labels.find((value) => value?.startsWith(`${slot}:`)) ?? '';
    const name = label.match(new RegExp(`^${slot}: (.*?)\\.`))?.[1];
    const item = apiItems.find((entry) => entry.name === name);
    const metadata = item ? heldMetadata[item.id] : undefined;
    return [slot, { label, itemId: item?.id, modelId: item?.modelId, twoHanded: metadata?.[4], slotId: metadata?.[3] }];
  }));
  await page.locator('.gear-preview__scene-viewport canvas').screenshot({ path: path.join(os.tmpdir(), 'gear-preview-witch-elf-dual-wield.png') });

  const result = { optionCount: options.length, dualWield, invalidTwoHandPairs, equipped, pageErrors, graphQLErrors };
  console.log(JSON.stringify(result, null, 2));
  if (Object.values(equipped).some((item) => item.twoHanded !== false || !item.itemId)
    || pageErrors.length || graphQLErrors.length) {
    throw new Error('Witch Elf dual-wield selection does not match authoritative item metadata');
  }
}).catch((error) => { console.error(error); process.exitCode = 1; });
