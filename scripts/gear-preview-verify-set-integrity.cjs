const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
  const errors = [];
  let omitNextDetails = false;
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/graphql', async (route) => {
    const body = route.request().postData() ?? '';
    if (omitNextDetails && body.includes('GetGearPreviewItems')) {
      omitNextDetails = false;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: { items: { nodes: [] } } }) });
      return;
    }
    await route.continue();
  });
  await page.goto('http://127.0.0.1:4176/character/645193/gear-preview#gearpreview=animate=0', { waitUntil: 'domcontentloaded', timeout: 45_000 });
  await page.locator('#gear-career').selectOption('SHADOW_WARRIOR');
  const weaponSelect = page.locator('#gear-weapon-set-choice');
  await page.waitForFunction(() => {
    const select = document.querySelector('#gear-weapon-set-choice');
    return select instanceof HTMLSelectElement && !select.disabled && [...select.options].some((option) => option.textContent?.startsWith('Ranged · '));
  }, { timeout: 90_000 });
  await page.waitForFunction(() => document.querySelector('[aria-label="Main hand:"]') || [...document.querySelectorAll('.gear-preview__slot-select')].some((slot) => slot.getAttribute('aria-label')?.startsWith('Main Hand:')));
  const mainBefore = await page.getByRole('button', { name: /^Main Hand:/ }).getAttribute('aria-label');
  const offBefore = await page.getByRole('button', { name: /^Off Hand:/ }).getAttribute('aria-label');
  const rangedOption = await weaponSelect.locator('option').evaluateAll((options) => options.find((option) => option.textContent?.startsWith('Ranged · '))?.value);
  if (!rangedOption) throw new Error('No ranged-only option was available for Shadow Warrior');
  await weaponSelect.selectOption(rangedOption);
  await page.getByText(/Loaded .* compatible pieces/).waitFor({ timeout: 30_000 });
  const mainAfter = await page.getByRole('button', { name: /^Main Hand:/ }).getAttribute('aria-label');
  const offAfter = await page.getByRole('button', { name: /^Off Hand:/ }).getAttribute('aria-label');
  const rangedAfter = await page.getByRole('button', { name: /^Ranged:/ }).getAttribute('aria-label');

  const armourSelect = page.locator('#gear-armor-set-choice');
  await page.waitForFunction(() => {
    const select = document.querySelector('#gear-armor-set-choice');
    return select instanceof HTMLSelectElement && !select.disabled && select.options.length > 1;
  }, { timeout: 90_000 });
  const armorBefore = await Promise.all(['Helm', 'Shoulder', 'Back', 'Body', 'Gloves', 'Belt', 'Boots'].map(async (slot) => [slot, await page.getByRole('button', { name: new RegExp(`^${slot}:`) }).getAttribute('aria-label')]));
  const armorOption = await armourSelect.locator('option').evaluateAll((options) => options.find((option) => option.value)?.value);
  if (!armorOption) throw new Error('No armour set was available for hydration failure check');
  omitNextDetails = true;
  await armourSelect.selectOption(armorOption);
  await page.getByText(/Could not load .*current equipment was kept/i).waitFor({ timeout: 30_000 });
  const armorAfter = await Promise.all(['Helm', 'Shoulder', 'Back', 'Body', 'Gloves', 'Belt', 'Boots'].map(async (slot) => [slot, await page.getByRole('button', { name: new RegExp(`^${slot}:`) }).getAttribute('aria-label')]));
  await page.screenshot({ path: 'C:/Users/Trevor/AppData/Local/Temp/gear-preview-set-integrity.png' });
  const result = {
    career: 'SHADOW_WARRIOR',
    rangedSelectionPreservedMelee: mainBefore === mainAfter && offBefore === offAfter,
    rangedSelectionUpdatedRangedSlot: rangedAfter?.includes('Click for equipment options.'),
    rangedSlot: rangedAfter,
    incompleteHydrationPreservedEquipment: JSON.stringify(armorBefore) === JSON.stringify(armorAfter),
    pageErrors: errors,
  };
  console.log(JSON.stringify(result, null, 2));
  if (!result.rangedSelectionPreservedMelee || !result.rangedSelectionUpdatedRangedSlot || !result.incompleteHydrationPreservedEquipment || errors.length) process.exitCode = 2;
}).catch((error) => { console.error(error); process.exitCode = 1; });
