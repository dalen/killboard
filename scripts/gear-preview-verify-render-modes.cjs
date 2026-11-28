const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const scrytomeLook = 'https://scrytome.org/ror-gear-preview/#s=CAkAAACU3gEAAAAN__8DBwAAAAAAAAAABQQFAAAAAAAAAQRTQ0FSCwA';
const screenshotRoot = 'C:/Users/Trevor/AppData/Local/Temp';

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
  const errors = [];
  const failedRequests = [];
  const matchedSelections = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('requestfailed', (request) => failedRequests.push(`${request.url()} :: ${request.failure()?.errorText ?? 'failed'}`));

  for (const mode of ['legacy', 'studio', 'studio-pbr']) {
    const query = mode === 'legacy' ? '' : `?gpRenderer=${mode}`;
    const url = `http://127.0.0.1:4176/character/645193/gear-preview${query}#gearpreview=animate=0`;
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45_000 });
    const canvas = page.locator('.gear-preview__scene-viewport canvas');
    await canvas.waitFor({ state: 'visible', timeout: 60_000 });
    const career = page.locator('#gear-career');
    if (await career.inputValue() !== 'KNIGHT_OF_THE_BLAZING_SUN') await career.selectOption({ label: 'Knight of the Blazing Sun' });
    await page.waitForFunction(() => {
      const select = document.querySelector('#gear-armor-set-choice');
      return select && (!select.disabled || select.options[0]?.textContent === 'Armour sets failed to load');
    }, null, { timeout: 45_000 });
    console.log(`Loaded ${mode}; armour selector: ${await page.locator('#gear-armor-set-choice').inputValue() || (await page.locator('#gear-armor-set-choice option').first().textContent())}`);
    await page.getByRole('button', { name: 'Clear equipment', exact: true }).click();

    const lookGroup = (label) => page.locator('.gear-preview__look-group').filter({ has: page.locator('strong', { hasText: new RegExp(`^${label}$`) }) });
    await lookGroup('Face').getByRole('button', { name: 'Face 13', exact: true }).click();
    await lookGroup('Hair').getByRole('button', { name: 'None', exact: true }).click();
    await lookGroup('Beard').getByRole('button', { name: 'Beard 6', exact: true }).click();
    await lookGroup('Scar').getByRole('button', { name: 'None', exact: true }).click();
    await lookGroup('Hair colour').getByRole('button', { name: 'Ochre Blonde', exact: true }).click();
    await lookGroup('Skin colour').getByRole('button', { name: 'Tan', exact: true }).click();
    await lookGroup('Eye colour').getByRole('button', { name: 'Blue', exact: true }).click();
    matchedSelections.push({ mode, hairColour: 'Ochre Blonde', skinColour: 'Tan', eyeColour: 'Blue', beardColour: await lookGroup('Beard colour').locator('button[aria-pressed="true"]').getAttribute('aria-label') });
    const armor = page.locator('#gear-armor-set-choice');
    const cityWatch = await armor.locator('option').evaluateAll((options) => options.find((option) => option.textContent.trim() === 'City-Watch')?.value ?? '');
    if (!cityWatch) throw new Error('City-Watch set was not available for the KOTBS comparison.');
    await armor.selectOption(cityWatch);
    await page.waitForTimeout(2500);
    // Fit only after all selected models have loaded, so every A/B capture uses
    // the same fitted camera without changing the project's camera implementation.
    await page.locator('details.gear-preview__dresser-section').filter({ hasText: 'Backdrop and view' }).locator('summary').click();
    await page.getByRole('button', { name: 'Fit character', exact: true }).click();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${screenshotRoot}/gear-render-${mode}-front.png` });
    await canvas.evaluate((element) => { const gl = element.getContext('webgl2') || element.getContext('webgl'); gl?.finish(); });
    const bounds = await canvas.boundingBox();
    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + bounds.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    // Local OrbitControls needs a shorter drag than ScryTome for a similar
    // three-quarter rear view (half viewport width there).
    await page.mouse.move(x + bounds.width * 0.4, y, { steps: 20 });
    await page.mouse.up();
    await page.waitForTimeout(2400);
    await page.screenshot({ path: `${screenshotRoot}/gear-render-${mode}-rear.png` });
  }

  await page.goto(scrytomeLook, { waitUntil: 'domcontentloaded', timeout: 45_000 });
  await page.waitForFunction(() => document.querySelectorAll('canvas').length > 0, null, { timeout: 60_000 });
  await page.waitForTimeout(18_000);
  await page.screenshot({ path: `${screenshotRoot}/gear-render-scrytome-shared-look.png`, fullPage: true });
  const referenceCanvas = page.locator('canvas').first();
  const referenceBounds = await referenceCanvas.boundingBox();
  const referenceX = referenceBounds.x + referenceBounds.width / 2;
  const referenceY = referenceBounds.y + referenceBounds.height / 2;
  await page.mouse.move(referenceX, referenceY);
  await page.mouse.down();
  await page.mouse.move(referenceX + referenceBounds.width / 2, referenceY, { steps: 20 });
  await page.mouse.up();
  await page.waitForTimeout(2400);
  await page.screenshot({ path: `${screenshotRoot}/gear-render-scrytome-shared-look-rear.png`, fullPage: true });
  const result = { localModes: ['legacy', 'studio', 'studio-pbr'], matchedSelections, scrytomeCanvasCount: await page.locator('canvas').count(), pageErrors: errors, failedRequests: [...new Set(failedRequests)] };
  console.log(JSON.stringify(result, null, 2));
  if (errors.length || failedRequests.some((request) => /assets\.warol|scrytome/i.test(request))) process.exitCode = 2;
}).catch((error) => { console.error(error); process.exitCode = 1; });
