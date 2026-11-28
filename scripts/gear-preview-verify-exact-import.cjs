const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const pixelHash = async () => page.locator('.gear-preview__scene-viewport canvas').evaluate((canvas) => {
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) throw new Error('WebGL context unavailable');
    gl.finish();
    const pixels = new Uint8Array(canvas.width * canvas.height * 4);
    gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    let hash = 2166136261;
    for (const pixel of pixels) hash = Math.imul(hash ^ pixel, 16777619);
    return `${canvas.width}x${canvas.height}:${hash >>> 0}`;
  });
  await page.goto('http://127.0.0.1:4176/character/645193/gear-preview#gearpreview=animate=0', { waitUntil: 'domcontentloaded', timeout: 45_000 });
  await page.locator('.gear-preview__scene-viewport canvas').waitFor({ state: 'visible', timeout: 60_000 });
  await page.locator('#gear-import-character').fill('Emissary');
  await page.locator('.gear-preview__import button[type="submit"]').click();
  await page.waitForFunction(() => location.pathname === '/character/645193/gear-preview', null, { timeout: 30_000 });
  await page.waitForFunction(() => {
    const status = document.querySelector('.gear-preview__import [role="status"]')?.textContent ?? '';
    return document.querySelector('#gear-import-character')?.value === '' || (status !== '' && !status.includes('Searching for an exact character name'));
  }, null, { timeout: 30_000 });
  await page.locator('.gear-preview__scene-viewport canvas').waitFor({ state: 'visible', timeout: 60_000 });
  await page.waitForFunction(() => document.querySelectorAll('.gear-preview__slot-select').length > 0);
  const originalSlotLabels = await page.locator('.gear-preview__slot-select').evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')));
  await page.waitForTimeout(900);
  const originalRender = await pixelHash();
  await page.getByRole('button', { name: 'Clear equipment', exact: true }).click();
  await page.waitForTimeout(1200);
  const editableSlotLabels = await page.locator('.gear-preview__slot-select').evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')));
  const hairColorGroup = page.locator('.gear-preview__look-group').filter({ has: page.locator('strong', { hasText: /^Hair colour$/ }) });
  await hairColorGroup.waitFor({ state: 'visible', timeout: 30_000 });
  const hairGroup = page.locator('.gear-preview__look-group').filter({ has: page.locator('strong', { hasText: /^Hair$/ }) });
  const hairChoices = hairGroup.getByRole('button');
  const hairChoiceIndex = await hairChoices.evaluateAll((buttons) => {
    const index = buttons.findIndex((button) => button.getAttribute('aria-pressed') !== 'true' && button.textContent.trim() !== 'None');
    return index < 0 ? -1 : index;
  });
  if (hairChoiceIndex < 0) throw new Error('No alternate hair style was available after clearing equipment');
  await hairChoices.nth(hairChoiceIndex).click();
  await page.waitForTimeout(900);
  const unarmouredRender = await pixelHash();
  const swatches = hairColorGroup.locator('button:not([disabled])');
  const changedSwatchIndex = await swatches.evaluateAll((buttons) => buttons.findIndex((button) => button.getAttribute('aria-pressed') !== 'true' && button.getAttribute('aria-label') !== 'Hair colour 1'));
  if (changedSwatchIndex < 0) throw new Error('No alternate available hair colour was found');
  await swatches.nth(changedSwatchIndex).click();
  await page.waitForFunction(() => new URLSearchParams(location.hash.slice(location.hash.indexOf('=') + 1)).has('hairColor'));
  await page.waitForTimeout(900);
  const editedRender = await pixelHash();
  if (editedRender === unarmouredRender) throw new Error('Manual hair colour selection did not change the rendered preview');
  await page.locator('.gear-preview__scene-viewport canvas').screenshot({ path: 'C:/Users/Trevor/AppData/Local/Temp/gear-preview-imported-appearance-edit.png' });
  const editedSlotLabels = await page.locator('.gear-preview__slot-select').evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')));
  if (JSON.stringify(editedSlotLabels) !== JSON.stringify(editableSlotLabels)) throw new Error('Appearance editing changed equipment state');
  await page.getByRole('button', { name: 'Restore original character' }).click();
  await page.waitForFunction(() => !new URLSearchParams(location.hash.slice(location.hash.indexOf('=') + 1)).has('hairColor'));
  await page.waitForTimeout(900);
  const restoredRender = await pixelHash();
  const restoredSlotLabels = await page.locator('.gear-preview__slot-select').evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')));
  if (restoredRender !== originalRender) throw new Error('Restoring the original character did not restore the starting preview appearance');
  if (JSON.stringify(restoredSlotLabels) !== JSON.stringify(originalSlotLabels)) throw new Error('Restoring appearance edits changed imported equipment state');
  const result = {
    importedName: 'Emissary',
    characterId: page.url().match(/\/character\/(\d+)\/gear-preview/)?.[1],
    career: await page.locator('#gear-career').inputValue(),
    importInputCleared: (await page.locator('#gear-import-character').inputValue()) === '',
    importStatus: await page.locator('.gear-preview__import [role="status"]').textContent().catch(() => ''),
    previewAppearanceIndependent: editedRender !== unarmouredRender && JSON.stringify(editedSlotLabels) === JSON.stringify(editableSlotLabels),
    restoreReturnedToImportedLook: restoredRender === originalRender,
    pageErrors: errors,
  };
  if (result.characterId !== '645193') throw new Error(`Exact-name import resolved to ${result.characterId ?? 'no route ID'}`);
  if (errors.length) throw new Error(`Page errors: ${errors.join('; ')}`);
  console.log(JSON.stringify(result, null, 2));
}).catch((error) => { console.error(error); process.exitCode = 1; });
