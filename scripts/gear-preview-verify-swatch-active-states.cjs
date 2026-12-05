const assert = require('node:assert/strict');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const origin = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4256';
const readState = (locator) =>
  locator.evaluate((button) => {
    const style = getComputedStyle(button);
    return {
      backgroundImage: style.backgroundImage,
      backgroundColor: style.backgroundColor,
      ariaPressed: button.getAttribute('aria-pressed'),
      primary: button.getAttribute('data-primary'),
      secondary: button.getAttribute('data-secondary'),
      borderColor: style.borderColor,
      outlineStyle: style.outlineStyle,
      outlineColor: style.outlineColor,
      boxShadow: style.boxShadow,
    };
  });

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto(
    `${origin}/character/645193/gear-preview#gearpreview=animate=0`,
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );

  const lookSwatch = page
    .locator('.gear-preview__look-colors button:not([disabled])')
    .first();
  await lookSwatch.waitFor({ state: 'visible', timeout: 60_000 });
  await lookSwatch.focus();
  const lookBefore = await readState(lookSwatch);
  assert.notEqual(lookBefore.backgroundColor, 'rgba(0, 0, 0, 0)');
  assert.equal(lookBefore.backgroundImage, 'none');
  assert.notEqual(
    lookBefore.outlineStyle,
    'none',
    'Looks swatches should retain keyboard focus styling.',
  );
  const lookBox = await lookSwatch.boundingBox();
  assert(lookBox);
  await page.mouse.move(
    lookBox.x + lookBox.width / 2,
    lookBox.y + lookBox.height / 2,
  );
  assert.equal((await readState(lookSwatch)).backgroundImage, 'none');
  await page.mouse.down();
  const lookPressed = await readState(lookSwatch);
  assert.equal(lookPressed.backgroundImage, 'none');
  assert.equal(lookPressed.backgroundColor, lookBefore.backgroundColor);
  await page.mouse.up();
  await lookSwatch.press('Enter');
  assert.equal((await readState(lookSwatch)).backgroundImage, 'none');

  await page.locator('#gear-preview-dyes-tab').click();
  const dyeSwatch = page
    .locator('.gear-preview__dye-palette button:not([disabled])')
    .first();
  await dyeSwatch.waitFor({ state: 'visible', timeout: 60_000 });
  const tooltip = await dyeSwatch.getAttribute('title');
  const label = await dyeSwatch.getAttribute('aria-label');
  assert.match(tooltip, /primary.*secondary/i);
  assert.match(label, /left-click.*right-click/i);
  const dyeBefore = await readState(dyeSwatch);
  await page.locator('input[placeholder="Search game dyes"]').focus();
  await page.keyboard.press('Tab');
  assert.equal(
    await dyeSwatch.evaluate((button) => document.activeElement === button),
    true,
    'Tab should move from dye search to the first available dye swatch.',
  );
  assert.notEqual(
    (await readState(dyeSwatch)).outlineStyle,
    'none',
    'Dye swatches should retain keyboard focus styling.',
  );
  assert.equal((await readState(dyeSwatch)).backgroundImage, 'none');
  await dyeSwatch.hover();
  const dyeHover = await readState(dyeSwatch);
  assert.equal(dyeHover.backgroundImage, 'none');
  assert.equal(dyeHover.backgroundColor, dyeBefore.backgroundColor);
  const dyeBox = await dyeSwatch.boundingBox();
  assert(dyeBox);
  await page.mouse.move(
    dyeBox.x + dyeBox.width / 2,
    dyeBox.y + dyeBox.height / 2,
  );
  await page.mouse.down();
  const dyePressed = await readState(dyeSwatch);
  assert.equal(dyePressed.backgroundImage, 'none');
  assert.equal(dyePressed.backgroundColor, dyeBefore.backgroundColor);
  await page.mouse.up();
  await dyeSwatch.click();
  const primarySelected = await readState(dyeSwatch);
  assert.equal(primarySelected.primary, 'true');
  assert.notEqual(primarySelected.outlineStyle, 'none');
  assert.equal(primarySelected.backgroundImage, 'none');
  await dyeSwatch.focus();
  await dyeSwatch.press('Enter');
  assert.equal(
    (await readState(dyeSwatch)).primary,
    'true',
    'Keyboard selection should retain primary dye state.',
  );
  await dyeSwatch.click({ button: 'right' });
  const secondarySelected = await readState(dyeSwatch);
  assert.equal(secondarySelected.secondary, 'true');
  assert.notEqual(secondarySelected.borderColor, primarySelected.borderColor);
  assert.notEqual(secondarySelected.boxShadow, 'none');
  assert.equal(secondarySelected.backgroundImage, 'none');
  assert.deepEqual(pageErrors, []);
  console.log(
    `Looks and Dyes swatches passed hover, pressed, selected, primary and secondary checks. Tooltip and keyboard focus preserved. Other circular swatches: ${await page.locator('.gear-preview__look-colors button, .gear-preview__dye-palette button').count()}.`,
  );
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
