const fs = require('node:fs');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.join(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const figleafParts = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/figleaf-item-appearance.json'),
    'utf8',
  ),
).parts;
const figleafSourceStrings = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/figleaf-item-source-strings.json'),
    'utf8',
  ),
).strings;
const itemTintSets = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/figleaf-item-tint-sets.json'),
    'utf8',
  ),
);
const careerSnapshot = JSON.parse(
  fs.readFileSync(
    path.join(
      root,
      'public/gear-preview/catalogues/v1/KNIGHT_OF_THE_BLAZING_SUN.json',
    ),
    'utf8',
  ),
);
const saviorSetItems = careerSnapshot.armor.filter(
  (item) =>
    item.itemSet?.id === '4485' &&
    ['HELM', 'SHOULDER', 'BACK', 'BODY', 'GLOVES', 'BELT', 'BOOTS'].includes(
      item.slot,
    ),
);
const saviorSetBySlot = Object.fromEntries(
  saviorSetItems.map((item) => [item.slot, item]),
);
const requiredArmorSlots = [
  'HELM',
  'SHOULDER',
  'BACK',
  'BODY',
  'GLOVES',
  'BELT',
  'BOOTS',
];
if (
  requiredArmorSlots.some((slot) => !saviorSetBySlot[slot]) ||
  saviorSetItems.length !== requiredArmorSlots.length
) {
  throw new Error(
    'The source catalogue no longer has one Savior-set item for each of the seven armour slots.',
  );
}
const tintFieldIndex = Object.fromEntries(
  itemTintSets.fields.map((field, index) => [field, index]),
);
const tintSetKeys = new Set(
  itemTintSets.rows.map((row) =>
    [
      row[tintFieldIndex.maskSourceIndex],
      row[tintFieldIndex.colorSourceIndex],
      row[tintFieldIndex.tintSourceIndex],
    ].join(','),
  ),
);
const sourceConfirmedMaleDyeDecals = (partName) => {
  const record = figleafParts[`${partName}.figpart`];
  if (!record)
    return { partName, reason: 'No matching local Figleaf FigurePart record.' };
  const matchingDecals = record.decals.flatMap((decal) => {
    const ids = [decal.maskMale, decal.diffuseMale, decal.diffuseTintMale];
    if (
      ids.some((id) => typeof id !== 'number') ||
      !tintSetKeys.has(ids.join(','))
    )
      return [];
    if (ids.some((id) => !figleafSourceStrings[String(id)])) return [];
    return [
      {
        maskSourceIndex: ids[0],
        colorSourceIndex: ids[1],
        tintSourceIndex: ids[2],
      },
    ];
  });
  return matchingDecals.length
    ? { partName, matchingDecals }
    : {
        partName,
        reason:
          'No male diffuse mask/color/tint tuple in the local tint-set table.',
        decalCount: record.decals.length,
      };
};

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  const failed = [];
  const figurePartRequests = new Set();
  const figureIndexResponse = page.waitForResponse(
    (response) =>
      /\/art\/figures\/index\.json(?:[?#].*)?$/i.test(response.url()),
    { timeout: 60000 },
  );
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    try {
      const url = new URL(request.url());
      const match = url.pathname.match(/\/art\/figures\/([^/]+)\/[^/]+\.glb$/i);
      if (match) figurePartRequests.add(decodeURIComponent(match[1]));
    } catch {
      /* Ignore non-URL requests. */
    }
  });
  page.on('requestfailed', (request) => {
    if (/figleaf|decal|gear-preview|assets\.warol/i.test(request.url()))
      failed.push({
        url: request.url(),
        failure: request.failure()?.errorText,
      });
  });
  const itemState = requiredArmorSlots
    .flatMap((slot) => [
      `item_${slot}=${saviorSetBySlot[slot].id}`,
      `appearance_${slot}=0`,
    ])
    .join('&');
  await page.goto(
    `${baseUrl}/character/645193/gear-preview#gearpreview=gender=1&animate=0&${itemState}`,
    { waitUntil: 'domcontentloaded', timeout: 45000 },
  );
  const figures = await (await figureIndexResponse).json();
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 60000 });
  await page.waitForFunction(
    () => {
      const body =
        [...document.querySelectorAll('.gear-preview__slot-select')]
          .find((button) =>
            button.getAttribute('aria-label')?.startsWith('Body:'),
          )
          ?.getAttribute('aria-label') ?? '';
      return body.startsWith('Body:') && !body.includes('Empty');
    },
    undefined,
    { timeout: 45000 },
  );
  await page.getByRole('tab', { name: 'Dyes' }).click();
  await page.waitForFunction(
    () => {
      const button = document.querySelector(
        '.gear-preview__dye-palette button',
      );
      return button instanceof HTMLButtonElement && !button.disabled;
    },
    undefined,
    { timeout: 60000 },
  );
  await page.getByLabel('Armour slot to dye').selectOption('BODY');
  await page.waitForTimeout(2200);
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  const captureCanvas = (name) =>
    canvas.screenshot({
      path: `C:/Users/Trevor/AppData/Local/Temp/gear-preview-equipment-dyes-${name}.png`,
    });
  const pixelHash = async (region = null) =>
    page
      .locator('.gear-preview__scene-viewport canvas')
      .evaluate((canvas, normalizedRegion) => {
        const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
        if (!gl) return 'no-webgl';
        gl.finish();
        const left = normalizedRegion
          ? Math.floor(canvas.width * normalizedRegion.left)
          : 0;
        const top = normalizedRegion
          ? Math.floor(canvas.height * normalizedRegion.top)
          : 0;
        const width = normalizedRegion
          ? Math.floor(canvas.width * normalizedRegion.width)
          : canvas.width;
        const height = normalizedRegion
          ? Math.floor(canvas.height * normalizedRegion.height)
          : canvas.height;
        const pixels = new Uint8Array(width * height * 4);
        gl.readPixels(
          left,
          canvas.height - top - height,
          width,
          height,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          pixels,
        );
        let hash = 2166136261;
        for (const pixel of pixels) hash = Math.imul(hash ^ pixel, 16777619);
        return `${canvas.width}x${canvas.height}:${hash >>> 0}`;
      }, region);
  const readPixels = async (region) =>
    page
      .locator('.gear-preview__scene-viewport canvas')
      .evaluate((canvas, normalizedRegion) => {
        const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
        const left = Math.floor(canvas.width * normalizedRegion.left);
        const top = Math.floor(canvas.height * normalizedRegion.top);
        const width = Math.floor(canvas.width * normalizedRegion.width);
        const height = Math.floor(canvas.height * normalizedRegion.height);
        const pixels = new Uint8Array(width * height * 4);
        gl.finish();
        gl.readPixels(
          left,
          canvas.height - top - height,
          width,
          height,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          pixels,
        );
        return Array.from(pixels);
      }, region);
  const changedPixels = (before, after, tolerance = 8) => {
    let changed = 0;
    for (let i = 0; i < before.length; i += 4) {
      if (
        Math.max(
          Math.abs(before[i] - after[i]),
          Math.abs(before[i + 1] - after[i + 1]),
          Math.abs(before[i + 2] - after[i + 2]),
        ) > tolerance
      )
        changed++;
    }
    return changed;
  };
  const bodySlot = await page
    .getByRole('button', { name: /^Body:/ })
    .getAttribute('aria-label')
    .catch(() => 'missing');
  const before = await pixelHash();
  await captureCanvas('before');
  await page.waitForTimeout(1000);
  const stableBefore = await pixelHash();
  const primaryOption = page.getByRole('button', {
    name: /Empire Red.*left-click/i,
  });
  await primaryOption.waitFor({ state: 'visible', timeout: 15000 });
  await primaryOption.click();
  await page.waitForTimeout(1800);
  const primary = await pixelHash();
  await captureCanvas('primary');
  const secondaryOption = page.getByRole('button', {
    name: /Dark Sea Blue \(O\).*right-click/i,
  });
  await secondaryOption.click({ button: 'right' });
  await page.waitForTimeout(1800);
  const secondary = await pixelHash();
  await captureCanvas('secondary');
  const bootsROI = { left: 0.29, top: 0.7, width: 0.42, height: 0.25 };
  const bodyROI = { left: 0.29, top: 0.34, width: 0.42, height: 0.25 };
  const bootsSlot = await page
    .getByRole('button', { name: /^Boots:/ })
    .getAttribute('aria-label')
    .catch(() => 'missing');
  if (bootsSlot === 'missing' || bootsSlot.includes('Empty')) {
    throw new Error(
      `Boots dye regression requires an equipped Boots item; observed slot: ${bootsSlot}`,
    );
  }
  const requestedBootsParts = [...figurePartRequests].filter((part) =>
    /_boots(?:_|$)/i.test(part),
  );
  const verifiedBootsParts = requestedBootsParts
    .map(sourceConfirmedMaleDyeDecals)
    .filter((result) => result.matchingDecals?.length);
  if (verifiedBootsParts.length !== 1) {
    const diagnostics = requestedBootsParts.map(sourceConfirmedMaleDyeDecals);
    throw new Error(
      `Cannot establish exactly one source-confirmed dyeable FigurePart for the equipped Boots slot (${bootsSlot}). Requested boots parts: ${JSON.stringify(diagnostics)}. Refusing to assume dyeability.`,
    );
  }
  const bootsPart = verifiedBootsParts[0];
  const bootsItem = saviorSetBySlot.BOOTS;
  const bootsFigureMapping = figures.items?.[String(bootsItem.modelId)];
  const bootsMappedPart =
    bootsFigureMapping?.careers?.['10'] ?? bootsFigureMapping?.part;
  if (
    !bootsSlot.includes(bootsItem.name) ||
    bootsMappedPart !== bootsPart.partName
  ) {
    throw new Error(
      `Boots UI item, catalogue model and runtime FigurePart mapping disagree: ${JSON.stringify({ bootsSlot, item: bootsItem, bootsMappedPart, requestedPart: bootsPart.partName })}`,
    );
  }
  const bootsSourceItem = {
    itemId: bootsItem.id,
    modelId: bootsItem.modelId,
    slotLabel: bootsSlot,
    part: bootsPart.partName,
    dyeDecal: bootsPart.matchingDecals[0],
  };
  await page.getByLabel('Armour slot to dye').selectOption('BOOTS');
  await page.waitForTimeout(700);
  const bootsBaselineFirst = await pixelHash(bootsROI);
  const bodyControlBaseline = await pixelHash(bodyROI);
  const bodyPixelsBeforeBootsDye = await readPixels(bodyROI);
  await page.waitForTimeout(1000);
  const bootsBaseline = await pixelHash(bootsROI);
  const bodyControlStable = bodyControlBaseline === (await pixelHash(bodyROI));
  const bootsPrimaryOption = page.getByRole('button', {
    name: /Empire Red.*left-click/i,
  });
  await bootsPrimaryOption.click();
  await page.waitForTimeout(1800);
  const bootsPrimary = await pixelHash(bootsROI);
  const bodyAfterBootsPrimary = await pixelHash(bodyROI);
  await captureCanvas('boots-primary');
  await page
    .getByRole('button', { name: 'Reset both channels for this slot' })
    .click();
  await page.waitForTimeout(1800);
  const bootsAfterPrimaryReset = await pixelHash(bootsROI);
  const bootsSecondaryOption = page.getByRole('button', {
    name: /Dark Sea Blue \(O\).*right-click/i,
  });
  await bootsSecondaryOption.click({ button: 'right' });
  await page.waitForTimeout(1800);
  const bootsSecondary = await pixelHash(bootsROI);
  const bodyAfterBootsSecondary = await pixelHash(bodyROI);
  const bodyPixelsAfterBootsDye = await readPixels(bodyROI);
  const bodyPixelsChangedByBootsDye = changedPixels(
    bodyPixelsBeforeBootsDye,
    bodyPixelsAfterBootsDye,
  );
  await captureCanvas('boots-secondary');
  const bootsSecondaryResetButton = page.getByRole('button', {
    name: 'Reset both channels for this slot',
  });
  await bootsSecondaryResetButton.click();
  await page.waitForTimeout(1800);
  const bootsAfterSecondaryReset = await pixelHash(bootsROI);

  const armorSlotLabel = (slot) => `${slot[0]}${slot.slice(1).toLowerCase()}`;
  const slotROIs = {
    HELM: { left: 0.39, top: 0.08, width: 0.24, height: 0.25 },
    SHOULDER: { left: 0.27, top: 0.22, width: 0.46, height: 0.24 },
    BACK: { left: 0.27, top: 0.39, width: 0.46, height: 0.47 },
    BODY: bodyROI,
    GLOVES: { left: 0.25, top: 0.34, width: 0.5, height: 0.35 },
    BELT: { left: 0.32, top: 0.45, width: 0.36, height: 0.2 },
  };
  const rotateCharacter = async (deltaX) => {
    const bounds = await canvas.boundingBox();
    const x = bounds.x + bounds.width / 2;
    const y = bounds.y + bounds.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + deltaX, y, { steps: 14 });
    await page.mouse.up();
    await page.waitForTimeout(700);
  };
  const remainingSlotDyes = [];
  for (const slot of ['HELM', 'SHOULDER', 'BACK', 'BODY', 'GLOVES', 'BELT']) {
    const item = saviorSetBySlot[slot];
    const itemSlotLabel = await page
      .getByRole('button', { name: new RegExp(`^${armorSlotLabel(slot)}:`) })
      .getAttribute('aria-label');
    if (
      !itemSlotLabel?.includes(item.name) ||
      itemSlotLabel.includes('Empty')
    ) {
      throw new Error(
        `${slot} slot is not the catalogue-selected Savior item ${item.id} (${item.name}): ${itemSlotLabel}`,
      );
    }
    const modelMapping = figures.items?.[String(item.modelId)];
    const partName = modelMapping?.careers?.['10'] ?? modelMapping?.part;
    if (!partName || !figurePartRequests.has(partName)) {
      throw new Error(
        `${slot} item ${item.id}/model ${item.modelId} has no source-confirmed, actually requested FigurePart: ${JSON.stringify({ partName, requested: [...figurePartRequests] })}`,
      );
    }
    const dyeSource = sourceConfirmedMaleDyeDecals(partName);
    if (!dyeSource.matchingDecals?.length) {
      throw new Error(
        `${slot} source FigurePart ${partName} has no authorized local male dye tuple: ${JSON.stringify(dyeSource)}`,
      );
    }
    await page.getByLabel('Armour slot to dye').selectOption(slot);
    if (slot === 'BACK') await rotateCharacter(300);
    const reset = page.getByRole('button', {
      name: 'Reset both channels for this slot',
    });
    await reset.click();
    await page.waitForTimeout(1300);
    const roi = slotROIs[slot];
    const baseline = await pixelHash(roi);
    const baselinePixels = await readPixels(roi);
    await page.waitForTimeout(700);
    const stable = await pixelHash(roi);
    const stablePixels = await readPixels(roi);
    const stablePixelDelta = changedPixels(baselinePixels, stablePixels);
    await page.getByRole('button', { name: /Empire Red.*left-click/i }).click();
    await page.waitForTimeout(1500);
    const primary = await pixelHash(roi);
    await captureCanvas(`${slot.toLowerCase()}-primary`);
    await page
      .getByRole('button', { name: /Dark Sea Blue \(O\).*right-click/i })
      .click({ button: 'right' });
    await page.waitForTimeout(1500);
    const secondary = await pixelHash(roi);
    await captureCanvas(`${slot.toLowerCase()}-secondary`);
    await reset.click();
    await page.waitForTimeout(1500);
    const restored = await pixelHash(roi);
    const restoredPixels = await readPixels(roi);
    const restoredPixelDelta = changedPixels(baselinePixels, restoredPixels);
    if (slot === 'BACK') await rotateCharacter(-300);
    remainingSlotDyes.push({
      slot,
      itemId: item.id,
      modelId: item.modelId,
      itemName: item.name,
      partName,
      dyeDecals: dyeSource.matchingDecals,
      roi,
      stableBaseline: baseline === stable || stablePixelDelta <= 5,
      stablePixelDelta,
      primaryChanged: baseline !== primary,
      secondaryChanged: primary !== secondary,
      resetReturnedToBaseline: restored === baseline || restoredPixelDelta <= 5,
      restoredPixelDelta,
    });
  }

  const armorSlotLabels = await page
    .locator('.gear-preview__slot-select')
    .evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute('aria-label') ?? ''),
    );
  let emptySlot = [
    'HELM',
    'SHOULDER',
    'BACK',
    'BODY',
    'GLOVES',
    'BELT',
    'BOOTS',
  ].find((slot) => {
    const label =
      armorSlotLabels.find((value) =>
        value.startsWith(`${slot[0]}${slot.slice(1).toLowerCase()}:`),
      ) ?? '';
    return /: Empty\./i.test(label);
  });
  if (!emptySlot) {
    emptySlot = 'BACK';
    const backButton = page.getByRole('button', { name: /^Back:/ });
    const backLabel = await backButton.getAttribute('aria-label');
    if (!backLabel?.includes('Empty')) {
      await backButton.click();
      await page
        .getByRole('button', { name: 'Remove item', exact: true })
        .click();
      await page.waitForFunction(() =>
        document
          .querySelector('[aria-label^="Back:"]')
          ?.getAttribute('aria-label')
          ?.startsWith('Back: Empty.'),
      );
    }
  }
  const emptySlotLabel = await page
    .getByRole('button', {
      name: new RegExp(`^${emptySlot[0]}${emptySlot.slice(1).toLowerCase()}:`),
    })
    .getAttribute('aria-label');
  if (!emptySlotLabel?.includes('Empty'))
    throw new Error(
      `Failed to prepare an empty armour slot for dye verification: ${emptySlotLabel}`,
    );
  await page.getByLabel('Armour slot to dye').selectOption(emptySlot);
  await page.waitForTimeout(700);
  const emptyHintVisible = await page
    .getByText(
      'Select or equip an armour item in this slot to preview its dye.',
      { exact: true },
    )
    .isVisible();
  const emptySlotBaseline = await pixelHash();
  await page.waitForTimeout(1000);
  const emptySlotStable = emptySlotBaseline === (await pixelHash());
  const emptySlotPaletteDisabled =
    (await primaryOption.isDisabled()) && (await secondaryOption.isDisabled());
  await captureCanvas('empty-slot');
  await page.getByLabel('Armour slot to dye').selectOption('BODY');
  await page.getByRole('button', { name: /Empire Red.*left-click/i }).click();
  await page
    .getByRole('button', { name: /Dark Sea Blue \(O\).*right-click/i })
    .click({ button: 'right' });
  await page.waitForFunction(
    () => {
      const apply = document.querySelector('.gear-preview__dye-apply-all');
      return apply instanceof HTMLButtonElement && !apply.disabled;
    },
    undefined,
    { timeout: 15_000 },
  );
  await page
    .getByRole('button', { name: 'Apply selected dyes to all armour slots' })
    .click();
  await page.waitForTimeout(500);
  const sharedHash = new URLSearchParams(
    page.url().split('#gearpreview=')[1] ?? '',
  );
  const allSlotsApplied = requiredArmorSlots.every((slot) =>
    slot === emptySlot
      ? !sharedHash.has(`dye_primary_${slot}`) &&
        !sharedHash.has(`dye_secondary_${slot}`)
      : sharedHash.get(`dye_primary_${slot}`) === '104' &&
        sharedHash.get(`dye_secondary_${slot}`) === '7',
  );
  await page.screenshot({
    path: 'C:/Users/Trevor/AppData/Local/Temp/gear-preview-equipment-dyes.png',
  });
  const result = {
    route: page.url(),
    bodySlot,
    dataLoaded:
      (await page
        .getByText('Loading game dye masks and material data…')
        .count()) === 0,
    paletteEnabled: !(await primaryOption.isDisabled()),
    before,
    stableBefore,
    primary,
    secondary,
    stableBaseline: before === stableBefore,
    primaryChanged: stableBefore !== primary,
    secondaryChanged: primary !== secondary,
    bootsSourceItem: bootsSourceItem,
    boots: {
      baselineStable: bootsBaselineFirst === bootsBaseline,
      primaryChanged: bootsBaseline !== bootsPrimary,
      secondaryChanged: bootsBaseline !== bootsSecondary,
      primaryResetReturnedToBaseline: bootsAfterPrimaryReset === bootsBaseline,
      secondaryResetReturnedToBaseline:
        bootsAfterSecondaryReset === bootsBaseline,
      bodyStableDuringPrimary:
        bodyControlStable && bodyAfterBootsPrimary === bodyControlBaseline,
      bodyStableDuringSecondary: bodyPixelsChangedByBootsDye <= 5,
      bodyPixelsChangedByBootsDye,
      roi: bootsROI,
      bodyRoi: bodyROI,
    },
    remainingSlotDyes,
    emptySlot: {
      slot: emptySlot,
      label: emptySlotLabel,
      hintVisible: emptyHintVisible,
      stableBaseline: emptySlotStable,
      paletteDisabled: emptySlotPaletteDisabled,
    },
    allSlotsApplied,
    errors,
    failed,
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    bodySlot === 'missing' ||
    !result.paletteEnabled ||
    !result.stableBaseline ||
    !result.primaryChanged ||
    !result.secondaryChanged ||
    !result.boots.baselineStable ||
    !result.boots.primaryChanged ||
    !result.boots.secondaryChanged ||
    !result.boots.primaryResetReturnedToBaseline ||
    !result.boots.secondaryResetReturnedToBaseline ||
    !result.boots.bodyStableDuringPrimary ||
    !result.boots.bodyStableDuringSecondary ||
    remainingSlotDyes.length !== 6 ||
    remainingSlotDyes.some(
      (entry) =>
        !entry.stableBaseline ||
        !entry.primaryChanged ||
        !entry.secondaryChanged ||
        !entry.resetReturnedToBaseline,
    ) ||
    !result.emptySlot.hintVisible ||
    !result.emptySlot.stableBaseline ||
    !result.emptySlot.paletteDisabled ||
    !result.allSlotsApplied ||
    errors.length ||
    failed.length
  )
    process.exitCode = 2;
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
