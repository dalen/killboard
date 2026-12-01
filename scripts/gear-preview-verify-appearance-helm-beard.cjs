const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  const failures = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('requestfailed', (request) => {
    if (/figleaf|decal|gear-preview|assets\.warol/i.test(request.url()))
      failures.push(request.url());
  });
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  const capture = (name) =>
    page.screenshot({
      path: `C:/Users/Trevor/AppData/Local/Temp/gear-preview-${name}.png`,
    });
  const pixelHash = (region = 'full') =>
    canvas.evaluate((element, region) => {
      const gl = element.getContext('webgl2') || element.getContext('webgl');
      if (!gl) return 'no-webgl';
      gl.finish();
      const x = region === 'head' ? Math.floor(element.width * 0.32) : 0;
      const y = region === 'head' ? Math.floor(element.height * 0.68) : 0;
      const width =
        region === 'head' ? Math.floor(element.width * 0.36) : element.width;
      const height =
        region === 'head' ? Math.floor(element.height * 0.3) : element.height;
      const pixels = new Uint8Array(width * height * 4);
      gl.readPixels(x, y, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let hash = 2166136261;
      for (const pixel of pixels) hash = Math.imul(hash ^ pixel, 16777619);
      return `${width}x${height}:${hash >>> 0}`;
    }, region);
  await page.goto(
    'http://127.0.0.1:4176/character/645193/gear-preview#gearpreview=animate=0',
    { waitUntil: 'domcontentloaded', timeout: 45000 },
  );
  await canvas.waitFor({ state: 'visible', timeout: 60000 });
  await page
    .locator('#gear-career')
    .selectOption({ label: 'Knight of the Blazing Sun' });
  await page.waitForFunction(
    () => !document.body.innerText.includes('Loading armour sets…'),
    null,
    { timeout: 60000 },
  );
  await page
    .getByRole('button', { name: 'Clear equipment', exact: true })
    .click();
  await page.waitForTimeout(900);
  const clearedSetIndicators = {
    armor: await page.locator('#gear-armor-set-choice').inputValue(),
    weapon: await page.locator('#gear-weapon-set-choice').inputValue(),
  };
  const hairGroup = page
    .locator('.gear-preview__look-group')
    .filter({ has: page.locator('strong', { hasText: /^Hair$/ }) });
  const beardGroup = page
    .locator('.gear-preview__look-group')
    .filter({ has: page.locator('strong', { hasText: /^Beard$/ }) });
  const hairThree = hairGroup.getByRole('button', {
    name: 'Hair 3',
    exact: true,
  });
  await hairThree.click();
  const beardOne = beardGroup.getByRole('button', {
    name: 'Beard 1',
    exact: true,
  });
  await beardOne.click();
  await page.waitForTimeout(2200);
  const beardOneSelected =
    (await beardOne.getAttribute('aria-pressed')) === 'true';
  const beardHash = await pixelHash();
  await capture('kotbs-beard1-face');
  const beardNone = beardGroup.getByRole('button', {
    name: 'None',
    exact: true,
  });
  await beardNone.click();
  await page.waitForTimeout(1500);
  const noBeardHash = await pixelHash();
  await capture('kotbs-no-beard-face');

  const armor = page.locator('#gear-armor-set-choice');
  const helmLabel = process.env.GEAR_PREVIEW_HELM ?? 'City-Watch';
  const helmTag = helmLabel
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const ruin = await armor
    .locator('option')
    .evaluateAll(
      (options, label) =>
        options.find((option) => option.textContent.trim() === label)?.value ??
        '',
      helmLabel,
    );
  let helmHair = null;
  if (ruin) {
    await armor.selectOption(ruin);
    await page.waitForTimeout(4500);
    const helmetHairHash = await pixelHash();
    const helmetHairHeadHash = await pixelHash('head');
    await capture(`kotbs-hair3-${helmTag}-helm`);
    const bounds = await canvas.boundingBox();
    const drag = async (deltaX) => {
      const x = bounds.x + bounds.width / 2;
      const y = bounds.y + bounds.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + deltaX, y, { steps: 16 });
      await page.mouse.up();
      // OrbitControls uses damping; let the rear angle settle before comparing
      // otherwise identical head pixels across appearance-state changes.
      await page.waitForTimeout(2200);
    };
    await drag(-Math.round(bounds.height / 2));
    const rearHair3Hash = await pixelHash();
    const rearHair3HeadHash = await pixelHash('head');
    await capture(`kotbs-rear-hair3-${helmTag}-helm`);
    await hairGroup.getByRole('button', { name: 'None', exact: true }).click();
    await page.waitForTimeout(1800);
    const rearNoHairHash = await pixelHash();
    const rearNoHairHeadHash = await pixelHash('head');
    await capture(`kotbs-rear-no-hair-${helmTag}-helm`);
    await hairThree.click();
    await page.waitForTimeout(1800);
    const rearPlain = page.getByLabel('Show plain helm');
    await rearPlain.check();
    await page.waitForTimeout(1200);
    const rearNoHelmHash = await pixelHash();
    const rearNoHelmHeadHash = await pixelHash('head');
    await capture(`kotbs-rear-hair3-${helmTag}-helm-removed`);
    await rearPlain.uncheck();
    await page.waitForTimeout(900);
    await drag(Math.round(bounds.height / 2));
    await hairGroup.getByRole('button', { name: 'None', exact: true }).click();
    await page.waitForTimeout(1200);
    const helmWithNoHairHash = await pixelHash();
    const helmWithNoHairHeadHash = await pixelHash('head');
    await capture(`kotbs-no-hair-${helmTag}-helm`);
    await hairThree.click();
    await page.waitForTimeout(1200);
    const plainHelm = page.getByLabel('Show plain helm');
    if (await plainHelm.count()) {
      await plainHelm.check();
      await page.waitForTimeout(1200);
      const removedHash = await pixelHash();
      const removedHeadHash = await pixelHash('head');
      await capture(`kotbs-hair3-${helmTag}-helm-removed`);
      await plainHelm.uncheck();
      await page.waitForTimeout(1200);
      helmHair = {
        setSelected:
          (await page.locator('#gear-armor-set-choice').inputValue()) === ruin,
        selectedHairAfterRemove:
          (await hairThree.getAttribute('aria-pressed')) === 'true',
        helmetChangesRender: helmetHairHash !== removedHash,
        selectedHairChangesRenderUnderHelm:
          helmetHairHash !== helmWithNoHairHash,
        selectedHairChangesHeadUnderHelm:
          helmetHairHeadHash !== helmWithNoHairHeadHash,
        rearHelmetChangesRender: rearHair3Hash !== rearNoHelmHash,
        selectedHairChangesRenderUnderHelmRear:
          rearHair3Hash !== rearNoHairHash,
        selectedHairChangesHeadUnderHelmRear:
          rearHair3HeadHash !== rearNoHairHeadHash,
        rearHeadChangesWhenHelmRemoved:
          rearHair3HeadHash !== rearNoHelmHeadHash,
        frontHeadChangesWhenHelmRemoved: helmetHairHeadHash !== removedHeadHash,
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
    noBeardSelected: (await beardNone.getAttribute('aria-pressed')) === 'true',
    clearedSetIndicators,
    pageErrors: errors,
    failedRelevantRequests: [...new Set(failures)],
  };
  console.log(JSON.stringify(result, null, 2));
  const expectHairHidden = process.env.GEAR_PREVIEW_EXPECT_HAIR_HIDDEN === '1';
  if (
    !result.beardSelectionChangesRender ||
    !result.beardSelected ||
    !result.noBeardSelected ||
    clearedSetIndicators.armor !== '' ||
    clearedSetIndicators.weapon !== '' ||
    !result.hair3SelectedAfterHelmRemoval ||
    (ruin &&
      (!helmHair?.helmetChangesRender ||
        !helmHair?.rearHelmetChangesRender ||
        !helmHair?.frontHeadChangesWhenHelmRemoved ||
        !helmHair?.rearHeadChangesWhenHelmRemoved ||
        (expectHairHidden &&
          (helmHair?.selectedHairChangesHeadUnderHelm ||
            helmHair?.selectedHairChangesHeadUnderHelmRear)))) ||
    errors.length ||
    failures.length
  )
    process.exitCode = 2;
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
