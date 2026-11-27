const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('http://127.0.0.1:4176/character/645193/gear-preview#gearpreview=animate=0', { waitUntil: 'domcontentloaded', timeout: 45_000 });
  await page.getByRole('button', { name: /^Shoulder:/ }).waitFor({ state: 'visible', timeout: 60_000 });
  await page.getByLabel('Animate').uncheck().catch(() => {});
  const shoulderSlot = page.getByRole('button', { name: /^Shoulder:/ });
  await shoulderSlot.click();
  const actions = page.getByRole('group', { name: 'Shoulder item actions' });
  const chooseResult = async (search, action) => {
    await page.locator('#gear-item-search').fill(search);
    await page.locator('.gear-preview__result').first().waitFor({ state: 'visible', timeout: 30_000 });
    const result = page.locator('.gear-preview__result').first();
    const itemName = (await result.locator('strong').innerText()).trim();
    await result.click();
    await page.waitForTimeout(1200);
    return itemName;
  };
  let equippedName;
  if (await actions.count()) {
    equippedName = (await shoulderSlot.getAttribute('aria-label')).replace(/^Shoulder: /, '').split('. ')[0];
    await actions.getByRole('button', { name: 'Change appearance' }).click();
  } else {
    await chooseResult('Sovereign', 'equip');
    await page.getByRole('button', { name: /^Shoulder:/ }).click();
    await page.getByRole('group', { name: 'Shoulder item actions' }).getByRole('button', { name: 'Change appearance' }).click();
    equippedName = (await page.getByRole('button', { name: /^Shoulder:/ }).getAttribute('aria-label')).replace(/^Shoulder: /, '').split('. ')[0];
  }
  const appearanceName = await chooseResult('Ruin', 'appearance');
  const canvasPixels = async () => page.locator('.gear-preview__scene-viewport canvas').evaluate((canvas) => {
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return 0;
    gl.finish();
    const pixels = new Uint8Array(canvas.width * canvas.height * 4);
    gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    let visible = 0;
    for (let index = 3; index < pixels.length; index += 4) if (pixels[index] > 16) visible++;
    return visible;
  });
  const renderedPixelsBeforeReload = await canvasPixels();
  const updatedLabel = await page.getByRole('button', { name: /^Shoulder:/ }).getAttribute('aria-label');
  const action = await page.getByRole('button', { name: /^Shoulder:/ }).evaluate((button) => button.closest('.gear-preview__slot')?.querySelector('.gear-preview__appearance-mark')?.getAttribute('aria-label') ?? '');
  const hash = new URLSearchParams(page.url().split('#gearpreview=')[1] ?? '');
  await page.screenshot({ path: 'C:/Users/Trevor/AppData/Local/Temp/gear-preview-appearance-override-before-reload.png' });
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 45_000 });
  const restoredMark = page.locator('.gear-preview__slots--left .gear-preview__appearance-mark').first();
  await restoredMark.waitFor({ state: 'visible', timeout: 60_000 });
  await page.waitForFunction(() => {
    const canvas = document.querySelector('.gear-preview__scene-viewport canvas');
    if (!(canvas instanceof HTMLCanvasElement)) return false;
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return false;
    gl.finish();
    const pixels = new Uint8Array(canvas.width * canvas.height * 4);
    gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    let visible = 0;
    for (let index = 3; index < pixels.length; index += 4) if (pixels[index] > 16) visible++;
    return visible > 5000;
  }, { timeout: 60_000 });
  const renderedPixelsAfterReload = await canvasPixels();
  const restoredAppearanceIndicator = await restoredMark.getAttribute('aria-label');
  await page.getByRole('button', { name: /^Shoulder:/ }).click();
  const actionMessage = await page.getByRole('group', { name: 'Shoulder item actions' }).innerText();
  const result = {
    equippedName,
    equippedTooltipIdentityRetained: updatedLabel.includes(equippedName),
    appearanceName,
    appearanceIndicator: action,
    appearanceSharedId: hash.get('appearance_SHOULDER'),
    restoredAppearanceIndicator,
    renderedPixelsBeforeReload,
    renderedPixelsAfterReload,
    restoredEquippedItemLabel: await page.getByRole('button', { name: /^Shoulder:/ }).getAttribute('aria-label'),
    actionMessage,
    pageErrors: errors,
  };
  console.log(JSON.stringify(result, null, 2));
  await page.screenshot({ path: 'C:/Users/Trevor/AppData/Local/Temp/gear-preview-appearance-override.png' });
  if (!result.equippedTooltipIdentityRetained || !result.appearanceIndicator.includes(appearanceName) || !result.appearanceSharedId || !restoredAppearanceIndicator.includes(appearanceName) || renderedPixelsBeforeReload < 5000 || renderedPixelsAfterReload < 5000 || !actionMessage.includes(equippedName) || errors.length) process.exitCode = 2;
}).catch((error) => { console.error(error); process.exitCode = 1; });
