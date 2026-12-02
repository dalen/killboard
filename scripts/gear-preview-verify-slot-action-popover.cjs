const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4203';
const characterId = process.env.GEAR_PREVIEW_CHARACTER_ID ?? '645193';
const captures =
  process.env.GEAR_PREVIEW_CAPTURE_DIR ??
  path.join(os.tmpdir(), 'gear-preview-slot-popover');
fs.mkdirSync(captures, { recursive: true });

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const failedRequests = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('requestfailed', (request) =>
    failedRequests.push({
      url: request.url(),
      error: request.failure()?.errorText,
    }),
  );

  await page.goto(
    `${baseUrl}/character/${characterId}/gear-preview#gearpreview=animate=0`,
    {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    },
  );
  await page
    .locator(
      '.gear-preview__scene-viewport [data-renderer="wartool"][data-renderer-model]',
    )
    .waitFor({ state: 'visible', timeout: 90000 });
  await page
    .locator('.gear-preview__stage canvas')
    .waitFor({ state: 'visible', timeout: 30000 });
  await page.waitForTimeout(2500);

  const body = page
    .locator('.gear-preview__slots--left button[aria-label^="Body:"]')
    .first();
  const bodyBounds = await body.boundingBox();
  assert.ok(bodyBounds, 'Imported character body slot should be visible');
  await body.click();
  const actions = page.getByRole('dialog', { name: 'Body item actions' });
  await actions.waitFor({ state: 'visible', timeout: 5000 });
  const actionBounds = await actions.boundingBox();
  assert.ok(
    actionBounds,
    'The item action popover should have a rendered position',
  );
  assert.equal(
    await actions.evaluate((element) => getComputedStyle(element).position),
    'fixed',
  );
  assert.ok(
    Math.abs(actionBounds.x - bodyBounds.x) < 500 &&
      Math.abs(actionBounds.y - bodyBounds.y) < 500,
    `The action popover should open beside the selected slot: slot=${JSON.stringify(bodyBounds)}, popup=${JSON.stringify(actionBounds)}`,
  );
  assert.ok(
    actionBounds.x >= 0 &&
      actionBounds.y >= 0 &&
      actionBounds.x + actionBounds.width <= 1920 &&
      actionBounds.y + actionBounds.height <= 1080,
    `The action popover should remain within the desktop viewport: ${JSON.stringify(actionBounds)}`,
  );
  const actionText = await actions.innerText();
  assert.ok(
    actionText.includes('Sovereign Corslet of the Savior'),
    'The item name should remain at the top of the context menu',
  );
  assert.ok(
    actionText.includes('Appearance: Sentinel Corslet'),
    'The active alternate appearance should be named in the context menu',
  );
  assert.equal(
    await actions.getByRole('button', { name: 'Close', exact: true }).count(),
    0,
    'The context menu should dismiss by outside click or Escape, not a Close action',
  );
  assert.equal(
    await actions
      .getByRole('button', { name: 'Reset appearance', exact: true })
      .count(),
    1,
    'The menu should expose the clearer Reset appearance action',
  );
  await page.screenshot({
    path: path.join(captures, 'body-actions-1920x1080.png'),
  });

  await page.keyboard.press('Escape');
  await actions.waitFor({ state: 'detached', timeout: 5000 });
  await body.click();
  const removeActions = page.getByRole('dialog', {
    name: 'Body item actions',
  });
  await removeActions.waitFor({ state: 'visible', timeout: 5000 });
  const canvas = page.locator('.gear-preview__stage canvas');
  const beforeRemove = await canvas.evaluate((element) => element.toDataURL());
  await removeActions
    .getByRole('button', { name: 'Remove item', exact: true })
    .click();
  await page.waitForFunction(
    () =>
      document
        .querySelector('.gear-preview__slots--left button[aria-label^="Body:"]')
        ?.getAttribute('aria-label')
        ?.includes('Body: Empty'),
    undefined,
    { timeout: 15000 },
  );
  assert.equal(
    await body.locator('.gear-preview__appearance-mark').count(),
    0,
    'An empty equipment slot must not keep its LOOK badge',
  );
  const unequippedLookBadge = await page
    .locator('.gear-preview__slots button[aria-label]')
    .evaluateAll((buttons) => {
      const button = buttons.find((candidate) => {
        const label = candidate.getAttribute('aria-label') ?? '';
        return (
          !label.includes('Empty') &&
          !label.includes('Visual appearance:') &&
          !label.startsWith('Trophy')
        );
      });
      return button
        ? {
            label: button.getAttribute('aria-label'),
            hasLookBadge: Boolean(
              button.querySelector('.gear-preview__appearance-mark'),
            ),
          }
        : null;
    });
  assert.ok(
    unequippedLookBadge,
    'A non-empty slot without an override should be present',
  );
  assert.equal(
    unequippedLookBadge.hasLookBadge,
    false,
    `An item without an alternate appearance must not show LOOK: ${unequippedLookBadge.label}`,
  );
  await page.waitForTimeout(800);
  const afterRemove = await canvas.evaluate((element) => element.toDataURL());
  assert.notEqual(
    afterRemove,
    beforeRemove,
    'Removing equipped Body must also remove its alternate-appearance mesh from the paperdoll',
  );
  await page.screenshot({
    path: path.join(
      captures,
      'body-removed-with-profile-appearance-1920x1080.png',
    ),
  });

  await page.getByRole('button', { name: 'Reset look', exact: true }).click();
  await page.waitForFunction(
    () =>
      document
        .querySelector('.gear-preview__slots--left button[aria-label^="Body:"]')
        ?.getAttribute('aria-label')
        ?.includes('Visual appearance: Sentinel Corslet'),
    undefined,
    { timeout: 15000 },
  );
  const restoredCanvas = await canvas.evaluate((element) =>
    element.toDataURL(),
  );
  assert.notEqual(
    restoredCanvas,
    afterRemove,
    'Reset Look must restore the imported equipped appearance',
  );

  await body.click();
  const reopenedActions = page.getByRole('dialog', {
    name: 'Body item actions',
  });
  await reopenedActions.waitFor({ state: 'visible', timeout: 5000 });
  await reopenedActions
    .getByRole('button', { name: 'Reset appearance', exact: true })
    .click();
  await reopenedActions.waitFor({ state: 'detached', timeout: 5000 });
  await body.click();
  const resetActions = page.getByRole('dialog', { name: 'Body item actions' });
  await resetActions.waitFor({ state: 'visible', timeout: 5000 });
  assert.ok(
    (await resetActions.innerText()).includes(
      'Appearance: Matches equipped item',
    ),
    'Reset appearance should restore the equipped item appearance',
  );
  await page.screenshot({
    path: path.join(captures, 'after-reset-appearance-0ms-1920x1080.png'),
  });
  await page.waitForTimeout(2000);
  await page.screenshot({
    path: path.join(captures, 'after-reset-appearance-2000ms-1920x1080.png'),
  });
  const bodyLabelAfterReset = await body.getAttribute('aria-label');
  await resetActions.getByRole('button', { name: 'Change appearance' }).click();
  const appearanceSearch = page.getByRole('dialog', {
    name: 'Change Body Armour Appearance',
  });
  await appearanceSearch.waitFor({ state: 'visible', timeout: 5000 });
  const appearanceSearchBounds = await appearanceSearch.boundingBox();
  assert.ok(
    appearanceSearchBounds &&
      appearanceSearchBounds.x >= 0 &&
      appearanceSearchBounds.y >= 0 &&
      appearanceSearchBounds.x + appearanceSearchBounds.width <= 1920 &&
      appearanceSearchBounds.y + appearanceSearchBounds.height <= 1080,
    `Appearance search should remain within the desktop viewport: ${JSON.stringify(appearanceSearchBounds)}`,
  );
  assert.ok(
    (await appearanceSearch.innerText()).includes('Appearance only'),
    'Appearance selection should be clearly distinguished from equipment replacement',
  );
  await appearanceSearch.locator('#gear-item-search').fill('Sentinel');
  await appearanceSearch
    .locator('.gear-preview__result')
    .first()
    .waitFor({ state: 'visible', timeout: 15000 });
  await page.screenshot({
    path: path.join(captures, 'body-appearance-search-1920x1080.png'),
  });
  await page.locator('.gear-preview__identity').click();
  await appearanceSearch.waitFor({ state: 'detached', timeout: 5000 });
  assert.equal(
    await body.getAttribute('aria-label'),
    bodyLabelAfterReset,
    'Dismissing appearance search should not change the equipped item',
  );

  await body.click();
  const replacementActions = page.getByRole('dialog', {
    name: 'Body item actions',
  });
  await replacementActions.waitFor({ state: 'visible', timeout: 5000 });
  await replacementActions
    .getByRole('button', { name: 'Change equipped item' })
    .click();

  const bodySearch = page.getByRole('dialog', { name: 'Replace Body Armour' });
  await bodySearch.waitFor({ state: 'visible', timeout: 5000 });
  const replacementSearchBounds = await bodySearch.boundingBox();
  assert.ok(
    replacementSearchBounds &&
      replacementSearchBounds.x >= 0 &&
      replacementSearchBounds.y >= 0 &&
      replacementSearchBounds.x + replacementSearchBounds.width <= 1920 &&
      replacementSearchBounds.y + replacementSearchBounds.height <= 1080,
    `Equipment replacement search should remain within the desktop viewport: ${JSON.stringify(replacementSearchBounds)}`,
  );
  assert.equal(
    await bodySearch
      .getByRole('button', { name: 'Close', exact: true })
      .count(),
    0,
    'The search popover should use an X control instead of the oversized Close button',
  );
  assert.equal(
    await bodySearch
      .getByRole('button', { name: 'Close item selection' })
      .count(),
    1,
  );
  const bodyInput = bodySearch.locator('#gear-item-search');
  await bodyInput.waitFor({ state: 'visible' });
  assert.equal(
    await bodyInput.evaluate((input) => input === document.activeElement),
    true,
    'Opening replacement search should focus the type box',
  );
  await bodyInput.fill('Sovereign');
  await page.mouse.move(12, 12);
  await bodySearch
    .locator('.gear-preview__results')
    .waitFor({ state: 'visible', timeout: 15000 });
  await bodySearch
    .locator('.gear-preview__result')
    .first()
    .waitFor({ state: 'visible', timeout: 15000 });
  const matchingRows = await bodySearch
    .locator('.gear-preview__result')
    .evaluateAll((rows) => rows.map((row) => row.innerText));
  assert.ok(
    matchingRows.some(
      (text) => text.includes('Very Rare') && text.includes("Invader's Ward"),
    ),
    `Search results should show player-facing rarity and distinguishing item details: ${JSON.stringify(matchingRows)}`,
  );
  assert.ok(
    matchingRows.every(
      (text) => !text.includes('VERY_RARE') && !text.includes('Equip in BODY'),
    ),
    `Search results should not show raw database enum text: ${JSON.stringify(matchingRows)}`,
  );
  assert.equal(await bodyInput.inputValue(), 'Sovereign');
  await page.screenshot({
    path: path.join(captures, 'body-replacement-search-1920x1080.png'),
  });
  await bodySearch.locator('.gear-preview__result').first().hover();
  const resultTooltip = page.locator('.gear-preview__item-tooltip').last();
  await resultTooltip.waitFor({ state: 'visible', timeout: 5000 });
  assert.ok(
    (await resultTooltip.innerText()).includes(
      'Sovereign Corslet of the Savior',
    ),
    'Search results should retain the existing in-game item hover tooltip',
  );
  await page.locator('.gear-preview__identity').click();
  await bodySearch.waitFor({ state: 'detached', timeout: 5000 });
  assert.equal(
    await body.getAttribute('aria-label'),
    bodyLabelAfterReset,
    'Dismissing replacement search should not change the equipped item',
  );

  const empty = page
    .locator('.gear-preview__slots--left button[aria-label^="Event: Empty"]')
    .first();
  await empty.click();
  const emptySearch = page.getByRole('dialog', { name: 'Replace Event' });
  await emptySearch.waitFor({ state: 'visible', timeout: 5000 });
  await emptySearch.locator('#gear-item-search').fill('test');
  await page.locator('.gear-preview__identity').click();
  await emptySearch.waitFor({ state: 'detached', timeout: 5000 });

  const back = page
    .locator('.gear-preview__slots--left button[aria-label^="Back:"]')
    .first();
  const backBounds = await back.boundingBox();
  assert.ok(backBounds, 'Imported character back slot should be visible');
  await back.click();
  const backActions = page.getByRole('dialog', { name: 'Back item actions' });
  await backActions.waitFor({ state: 'visible', timeout: 5000 });
  const backActionBounds = await backActions.boundingBox();
  assert.ok(backActionBounds);
  assert.ok(
    Math.abs(backActionBounds.x - backBounds.x) < 500 &&
      Math.abs(backActionBounds.y - backBounds.y) < 500,
    'Back slot actions should use the same anchored context menu',
  );
  await backActions
    .getByRole('button', { name: 'Change equipped item' })
    .click();
  const backSearch = page.getByRole('dialog', { name: 'Replace Back' });
  await backSearch.waitFor({ state: 'visible', timeout: 5000 });
  await backSearch.locator('#gear-item-search').fill('cloak');
  await page.locator('.gear-preview__identity').click();
  await backSearch.waitFor({ state: 'detached', timeout: 5000 });

  assert.deepEqual(
    pageErrors,
    [],
    `Browser page errors: ${pageErrors.join(' | ')}`,
  );
  assert.deepEqual(
    failedRequests,
    [],
    `Failed browser requests: ${JSON.stringify(failedRequests)}`,
  );
  console.log(
    JSON.stringify(
      {
        characterId,
        viewport: { width: 1920, height: 1080 },
        actionPopover: actionBounds,
        actionPopoverAnchoredNearSlot: true,
        replacementInputFocusedAndTyped: true,
        clickOutsideDismissedReplacement: true,
        emptySlotOpenedAndDismissedSearch: true,
        backSlotUsesSameAnchoredMenu: true,
        removalClearedAppearanceMesh: true,
        itemUnchangedAfterDismissal: true,
        pageErrors,
        failedRequests,
        captures,
      },
      null,
      2,
    ),
  );
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
