const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
  const errors = [];
  const failed = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('requestfailed', (request) => {
    if (/figleaf|decal|gear-preview|assets\.warol/i.test(request.url())) failed.push({ url: request.url(), failure: request.failure()?.errorText });
  });
  await page.goto('http://127.0.0.1:4176/character/645193/gear-preview#gearpreview=gender=1&animate=0', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.locator('.gear-preview__scene-viewport canvas').waitFor({ state: 'visible', timeout: 60000 });
  await page.waitForFunction(() => {
    const body = [...document.querySelectorAll('.gear-preview__slot-select')].find((button) => button.getAttribute('aria-label')?.startsWith('Body:'))?.getAttribute('aria-label') ?? '';
    return body.startsWith('Body:') && !body.includes('Empty');
  }, undefined, { timeout: 45000 });
  await page.getByRole('tab', { name: 'Dyes' }).click();
  await page.waitForFunction(() => {
    const button = document.querySelector('.gear-preview__dye-palette button');
    return button instanceof HTMLButtonElement && !button.disabled;
  }, undefined, { timeout: 60000 });
  await page.getByLabel('Armour slot to dye').selectOption('BODY');
  await page.waitForTimeout(2200);
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  const captureCanvas = (name) => canvas.screenshot({ path: `C:/Users/Trevor/AppData/Local/Temp/gear-preview-equipment-dyes-${name}.png` });
  const pixelHash = async () => page.locator('.gear-preview__scene-viewport canvas').evaluate((canvas) => {
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return 'no-webgl';
    gl.finish();
    const pixels = new Uint8Array(canvas.width * canvas.height * 4);
    gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    let hash = 2166136261;
    for (const pixel of pixels) hash = Math.imul(hash ^ pixel, 16777619);
    return `${canvas.width}x${canvas.height}:${hash >>> 0}`;
  });
  const bodySlot = await page.getByRole('button', { name: /^Body:/ }).getAttribute('aria-label').catch(() => 'missing');
  const before = await pixelHash();
  await captureCanvas('before');
  await page.waitForTimeout(1000);
  const stableBefore = await pixelHash();
  const primaryOption = page.getByRole('button', { name: /Empire Red.*left-click/i });
  await primaryOption.waitFor({ state: 'visible', timeout: 15000 });
  await primaryOption.click();
  await page.waitForTimeout(1800);
  const primary = await pixelHash();
  await captureCanvas('primary');
  const secondaryOption = page.getByRole('button', { name: /Dark Sea Blue \(O\).*right-click/i });
  await secondaryOption.click({ button: 'right' });
  await page.waitForTimeout(1800);
  const secondary = await pixelHash();
  await captureCanvas('secondary');
  await page.getByRole('button', { name: 'Apply selected dyes to all armour slots' }).click();
  await page.waitForTimeout(500);
  const sharedHash = new URLSearchParams(page.url().split('#gearpreview=')[1] ?? '');
  const allSlotsApplied = ['HELM', 'SHOULDER', 'BACK', 'BODY', 'GLOVES', 'BELT', 'BOOTS'].every((slot) => sharedHash.get(`dye_primary_${slot}`) === '104' && sharedHash.get(`dye_secondary_${slot}`) === '7');
  await page.screenshot({ path: 'C:/Users/Trevor/AppData/Local/Temp/gear-preview-equipment-dyes.png' });
  const result = {
    route: page.url(), bodySlot, dataLoaded: await page.getByText('Loading game dye masks and material data…').count() === 0,
    paletteEnabled: !(await primaryOption.isDisabled()), before, stableBefore, primary, secondary,
    stableBaseline: before === stableBefore, primaryChanged: stableBefore !== primary, secondaryChanged: primary !== secondary, allSlotsApplied, errors, failed,
  };
  console.log(JSON.stringify(result, null, 2));
  if (bodySlot === 'missing' || !result.paletteEnabled || !result.stableBaseline || !result.primaryChanged || !result.secondaryChanged || !result.allSlotsApplied || errors.length || failed.length) process.exitCode = 2;
}).catch((error) => { console.error(error); process.exitCode = 1; });
