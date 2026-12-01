const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');
const targetSlot = process.env.GEAR_PREVIEW_OVERRIDE_SLOT ?? 'Shoulder';
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const appearanceSearch = process.env.GEAR_PREVIEW_OVERRIDE_SEARCH ?? 'Ruin';
const initialLook = process.env.GEAR_PREVIEW_OVERRIDE_LOOK ?? '';
const slotPattern = new RegExp(`^${targetSlot}:`);
const actionGroupName = `${targetSlot} item actions`;
const appearanceHashKey = `appearance_${targetSlot.toUpperCase()}`;

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(
    `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0${initialLook}`,
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  await page
    .getByRole('button', { name: slotPattern })
    .waitFor({ state: 'visible', timeout: 60_000 });
  await page
    .getByLabel('Animate')
    .uncheck()
    .catch(() => {});
  const slotButton = page.getByRole('button', { name: slotPattern });
  await slotButton.click();
  const actions = page.getByRole('group', { name: actionGroupName });
  const chooseResult = async (search, action) => {
    await page.locator('#gear-item-search').fill(search);
    await page
      .locator('.gear-preview__result')
      .first()
      .waitFor({ state: 'visible', timeout: 30_000 });
    const result = page.locator('.gear-preview__result').first();
    const itemName = (await result.locator('strong').innerText()).trim();
    await result.click();
    await page.waitForTimeout(1200);
    return itemName;
  };
  let equippedName;
  if (await actions.count()) {
    equippedName = (await slotButton.getAttribute('aria-label'))
      .replace(slotPattern, '')
      .split('. ')[0];
    await actions.getByRole('button', { name: 'Change appearance' }).click();
  } else {
    await chooseResult('Sovereign', 'equip');
    await slotButton.click();
    await page
      .getByRole('group', { name: actionGroupName })
      .getByRole('button', { name: 'Change appearance' })
      .click();
    equippedName = (await slotButton.getAttribute('aria-label'))
      .replace(slotPattern, '')
      .split('. ')[0];
  }
  const appearanceName = await chooseResult(appearanceSearch, 'appearance');
  const canvasPixels = async () =>
    page.locator('.gear-preview__scene-viewport canvas').evaluate((canvas) => {
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (!gl) return 0;
      gl.finish();
      const pixels = new Uint8Array(canvas.width * canvas.height * 4);
      gl.readPixels(
        0,
        0,
        canvas.width,
        canvas.height,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        pixels,
      );
      let visible = 0;
      for (let index = 3; index < pixels.length; index += 4)
        if (pixels[index] > 16) visible++;
      return visible;
    });
  const renderedPixelsBeforeReload = await canvasPixels();
  const updatedLabel = await slotButton.getAttribute('aria-label');
  const action = await slotButton.evaluate(
    (button) =>
      button
        .closest('.gear-preview__slot')
        ?.querySelector('.gear-preview__appearance-mark')
        ?.getAttribute('aria-label') ?? '',
  );
  const hash = new URLSearchParams(page.url().split('#gearpreview=')[1] ?? '');
  await page.screenshot({
    path: 'C:/Users/Trevor/AppData/Local/Temp/gear-preview-appearance-override-before-reload.png',
  });
  const viewportCanvas = page.locator('.gear-preview__scene-viewport canvas');
  const canvasBox = await viewportCanvas.boundingBox();
  if (!canvasBox)
    throw new Error(
      'Character canvas is unavailable for rear-view verification',
    );
  await page.mouse.move(
    canvasBox.x + canvasBox.width * 0.5,
    canvasBox.y + canvasBox.height * 0.5,
  );
  await page.mouse.down();
  await page.mouse.move(
    canvasBox.x + canvasBox.width * 0.82,
    canvasBox.y + canvasBox.height * 0.5,
    { steps: 12 },
  );
  await page.mouse.up();
  await page.waitForTimeout(700);
  await page.screenshot({
    path: 'C:/Users/Trevor/AppData/Local/Temp/gear-preview-appearance-override-rear.png',
  });
  await page.reload({ waitUntil: 'domcontentloaded', timeout: 45_000 });
  await slotButton.waitFor({ state: 'visible', timeout: 60_000 });
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 60_000 });
  await page.waitForTimeout(1500);
  const restoredAppearanceIndicator = await slotButton.evaluate(
    (button) =>
      button
        .closest('.gear-preview__slot')
        ?.querySelector('.gear-preview__appearance-mark')
        ?.getAttribute('aria-label') ?? '',
  );
  const renderedPixelsAfterReload = await canvasPixels();
  await page.getByRole('button', { name: slotPattern }).click();
  const actionMessage = await page
    .getByRole('group', { name: actionGroupName })
    .innerText();
  await page
    .getByRole('group', { name: actionGroupName })
    .getByRole('button', { name: 'Use equipped appearance' })
    .click();
  await page.waitForTimeout(1200);
  const restoredUnderlyingLabel = await page
    .getByRole('button', { name: slotPattern })
    .getAttribute('aria-label');
  const overrideAfterRemoval = await page
    .getByRole('button', { name: slotPattern })
    .evaluate(
      (button) =>
        button
          .closest('.gear-preview__slot')
          ?.querySelector('.gear-preview__appearance-mark')
          ?.getAttribute('aria-label') ?? '',
    );
  const hashAfterRemoval = new URLSearchParams(
    page.url().split('#gearpreview=')[1] ?? '',
  );
  const expectedLook = new URLSearchParams(initialLook.replace(/^&/, ''));
  const hairAfterRemoval = hashAfterRemoval.get('hair');
  const hairColorAfterRemoval = hashAfterRemoval.get('hairColor');
  const renderedPixelsAfterRemoval = await canvasPixels();
  await page.screenshot({
    path: 'C:/Users/Trevor/AppData/Local/Temp/gear-preview-appearance-override-restored.png',
  });
  const result = {
    equippedName,
    equippedTooltipIdentityRetained: updatedLabel.includes(equippedName),
    appearanceName,
    appearanceIndicator: action,
    appearanceSharedId: hash.get(appearanceHashKey),
    restoredAppearanceIndicator,
    renderedPixelsBeforeReload,
    renderedPixelsAfterReload,
    restoredEquippedItemLabel: await page
      .getByRole('button', { name: slotPattern })
      .getAttribute('aria-label'),
    actionMessage,
    restoredUnderlyingLabel,
    overrideAfterRemoval,
    sharedIdAfterRemoval: hashAfterRemoval.get(appearanceHashKey),
    hairAfterRemoval,
    hairColorAfterRemoval,
    renderedPixelsAfterRemoval,
    targetSlot,
    appearanceSearch,
    initialLook,
    pageErrors: errors,
  };
  console.log(JSON.stringify(result, null, 2));
  await page.screenshot({
    path: 'C:/Users/Trevor/AppData/Local/Temp/gear-preview-appearance-override.png',
  });
  if (
    !result.equippedTooltipIdentityRetained ||
    !result.appearanceIndicator.includes(appearanceName) ||
    !result.appearanceSharedId ||
    !restoredAppearanceIndicator.includes(appearanceName) ||
    renderedPixelsBeforeReload < 5000 ||
    renderedPixelsAfterReload < 5000 ||
    !actionMessage.includes(equippedName) ||
    overrideAfterRemoval ||
    hashAfterRemoval.has(appearanceHashKey) ||
    !restoredUnderlyingLabel.includes(equippedName) ||
    renderedPixelsAfterRemoval < 5000 ||
    (expectedLook.has('hair') &&
      hairAfterRemoval !== expectedLook.get('hair')) ||
    (expectedLook.has('hairColor') &&
      hairColorAfterRemoval !== expectedLook.get('hairColor')) ||
    errors.length
  )
    process.exitCode = 2;
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
