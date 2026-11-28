const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
  const errors = [];
  const failures = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('requestfailed', (request) => {
    if (/figleaf|decal|gear-preview|assets\.warol/i.test(request.url())) failures.push(request.url());
  });
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  const capture = (name) => page.screenshot({ path: `C:/Users/Trevor/AppData/Local/Temp/gear-preview-${name}.png` });
  const pixelHash = () => canvas.evaluate((element) => {
    const gl = element.getContext('webgl2') || element.getContext('webgl');
    if (!gl) return 'no-webgl';
    gl.finish();
    const pixels = new Uint8Array(element.width * element.height * 4);
    gl.readPixels(0, 0, element.width, element.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    let hash = 2166136261;
    for (const pixel of pixels) hash = Math.imul(hash ^ pixel, 16777619);
    return `${element.width}x${element.height}:${hash >>> 0}`;
  });

  await page.goto('http://127.0.0.1:4176/character/645193/gear-preview#gearpreview=animate=0', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await canvas.waitFor({ state: 'visible', timeout: 60000 });
  await page.locator('#gear-career').selectOption({ label: 'Knight of the Blazing Sun' });
  await page.waitForFunction(() => !document.body.innerText.includes('Loading armour sets…'), null, { timeout: 60000 });
  await page.getByRole('button', { name: 'Clear equipment', exact: true }).click();
  await page.waitForTimeout(900);
  const clearedSetIndicators = {
    armor: await page.locator('#gear-armor-set-choice').inputValue(),
    weapon: await page.locator('#gear-weapon-set-choice').inputValue(),
  };
  const hairGroup = page.locator('.gear-preview__look-group').filter({ has: page.locator('strong', { hasText: /^Hair$/ }) });
  const beardGroup = page.locator('.gear-preview__look-group').filter({ has: page.locator('strong', { hasText: /^Beard$/ }) });
  const hairThree = hairGroup.getByRole('button', { name: 'Hair 3', exact: true });
  await hairThree.click();
  const beardOne = beardGroup.getByRole('button', { name: 'Beard 1', exact: true });
  await beardOne.click();
  await page.waitForTimeout(2200);
  const beardOneSelected = await beardOne.getAttribute('aria-pressed') === 'true';
  const beardHash = await pixelHash();
  await capture('kotbs-beard1-face');
  const beardNone = beardGroup.getByRole('button', { name: 'None', exact: true });
  await beardNone.click();
  await page.waitForTimeout(1500);
  const noBeardHash = await pixelHash();
  await capture('kotbs-no-beard-face');

  const armor = page.locator('#gear-armor-set-choice');
  const ruin = await armor.locator('option').evaluateAll((options) => options.find((option) => option.textContent.trim() === 'Ruin')?.value ?? '');
  let helmHair = null;
  if (ruin) {
    await armor.selectOption(ruin);
    await page.waitForTimeout(4500);
    const helmetHairHash = await pixelHash();
    await capture('kotbs-hair3-ruin-helm');
    await hairGroup.getByRole('button', { name: 'None', exact: true }).click();
    await page.waitForTimeout(1200);
    const helmWithNoHairHash = await pixelHash();
    await capture('kotbs-no-hair-ruin-helm');
    await hairThree.click();
    await page.waitForTimeout(1200);
    const plainHelm = page.getByLabel('Show plain helm');
    if (await plainHelm.count()) {
      await plainHelm.check();
      await page.waitForTimeout(1200);
      const removedHash = await pixelHash();
      await capture('kotbs-hair3-helm-removed');
      await plainHelm.uncheck();
      await page.waitForTimeout(1200);
      helmHair = {
        setSelected: await page.locator('#gear-armor-set-choice').inputValue() === ruin,
        selectedHairAfterRemove: await hairThree.getAttribute('aria-pressed') === 'true',
        helmetChangesRender: helmetHairHash !== removedHash,
        selectedHairChangesRenderUnderHelm: helmetHairHash !== helmWithNoHairHash,
        removedHelmHash: removedHash,
        helmVisibleHash: helmetHairHash,
      };
    }
  }

  const result = {
    selectedCareer: await page.locator('#gear-career').inputValue(),
    hair3SelectedAfterHelmRemoval: helmHair?.selectedHairAfterRemove ?? false,
    helmetSelected: !!ruin,
    helmHair,
    beardSelectionChangesRender: beardHash !== noBeardHash,
    beardSelected: beardOneSelected,
    noBeardSelected: await beardNone.getAttribute('aria-pressed') === 'true',
    clearedSetIndicators,
    pageErrors: errors,
    failedRelevantRequests: [...new Set(failures)],
  };
  console.log(JSON.stringify(result, null, 2));
  if (!result.beardSelectionChangesRender || !result.beardSelected || !result.noBeardSelected
    || clearedSetIndicators.armor !== '' || clearedSetIndicators.weapon !== ''
    || !result.hair3SelectedAfterHelmRemoval || (ruin && (!helmHair?.helmetChangesRender || helmHair?.selectedHairChangesRenderUnderHelm))
    || errors.length || failures.length) process.exitCode = 2;
}).catch((error) => { console.error(error); process.exitCode = 1; });
