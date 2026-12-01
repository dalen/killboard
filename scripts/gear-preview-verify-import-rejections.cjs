const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(
    'http://127.0.0.1:4176/character/645193/gear-preview#gearpreview=animate=0',
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 60_000 });
  await page.waitForFunction(
    () => document.querySelectorAll('.gear-preview__slot-select').length > 0,
  );
  const originalUrl = page.url();
  const originalCareer = await page.locator('#gear-career').inputValue();
  const originalSlotLabels = await page
    .locator('.gear-preview__slot-select')
    .evaluateAll((buttons) =>
      buttons.map((button) => button.getAttribute('aria-label')),
    );
  const cases = [];
  for (const name of [
    'emissary',
    'EmissaryX',
    'NoSuchGearPreviewCharacter_2026',
  ]) {
    await page.locator('#gear-import-character').fill(name);
    await page.locator('.gear-preview__import button[type="submit"]').click();
    await page.waitForFunction(
      () => {
        const status =
          document.querySelector('.gear-preview__import [role="status"]')
            ?.textContent ?? '';
        return (
          status !== '' &&
          !status.includes('Searching for an exact character name')
        );
      },
      null,
      { timeout: 40_000 },
    );
    const status = (
      await page.locator('.gear-preview__import [role="status"]').textContent()
    ).trim();
    const career = await page.locator('#gear-career').inputValue();
    const slotLabels = await page
      .locator('.gear-preview__slot-select')
      .evaluateAll((buttons) =>
        buttons.map((button) => button.getAttribute('aria-label')),
      );
    const unchanged =
      page.url() === originalUrl &&
      career === originalCareer &&
      JSON.stringify(slotLabels) === JSON.stringify(originalSlotLabels);
    if (status !== 'No character found with that name.' || !unchanged)
      throw new Error(
        `${name}: rejection did not preserve the preview (status=${status}, unchanged=${unchanged})`,
      );
    cases.push({ name, status, previewUnchanged: unchanged });
  }
  if (errors.length) throw new Error(`Page errors: ${errors.join('; ')}`);
  console.log(
    JSON.stringify({ originalCareer, cases, pageErrors: errors }, null, 2),
  );
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
