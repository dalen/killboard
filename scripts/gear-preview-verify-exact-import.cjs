const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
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
  const result = {
    importedName: 'Emissary',
    characterId: page.url().match(/\/character\/(\d+)\/gear-preview/)?.[1],
    career: await page.locator('#gear-career').inputValue(),
    importInputCleared: (await page.locator('#gear-import-character').inputValue()) === '',
    importStatus: await page.locator('.gear-preview__import [role="status"]').textContent().catch(() => ''),
    pageErrors: errors,
  };
  if (result.characterId !== '645193') throw new Error(`Exact-name import resolved to ${result.characterId ?? 'no route ID'}`);
  if (errors.length) throw new Error(`Page errors: ${errors.join('; ')}`);
  console.log(JSON.stringify(result, null, 2));
}).catch((error) => { console.error(error); process.exitCode = 1; });
