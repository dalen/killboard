const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  const metadataResponses = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    if (response.url().includes('/gear-preview/held-item-metadata.v1.json')) metadataResponses.push(response.status());
  });
  await page.goto('http://127.0.0.1:4176/character/645193/gear-preview#gearpreview=animate=0', { waitUntil: 'domcontentloaded', timeout: 45_000 });
  await page.locator('.gear-preview__scene-viewport canvas').waitFor({ state: 'visible', timeout: 60_000 });
  const weaponSelect = page.locator('#gear-weapon-set-choice');
  await page.waitForFunction(() => {
    const select = document.querySelector('#gear-weapon-set-choice');
    return select && !select.disabled && select.options.length > 1;
  }, null, { timeout: 60_000 });
  const options = await weaponSelect.locator('option').evaluateAll((nodes) => nodes.map((option) => ({ label: option.textContent.trim(), value: option.value })));
  const optionLabels = options.map(({ label }) => label);
  if (metadataResponses.at(-1) !== 200) throw new Error(`Held item metadata response was ${metadataResponses.at(-1) ?? 'not observed'}`);
  if (!optionLabels.some((label) => /\b1h\b|\b2h\b/i.test(label))) throw new Error('No handedness-labelled weapon configurations were exposed');
  const validOneHandPair = options.some(({ label, value }) => /^1h ·/.test(label) && !value.endsWith(':none'));
  const invalidTwoHandPair = options.some(({ label, value }) => /^2h ·/.test(label) && !value.endsWith(':none'));
  if (!validOneHandPair) throw new Error('No valid one-hand/off-hand configuration was exposed');
  if (invalidTwoHandPair) throw new Error('A two-handed weapon was paired with an off-hand item');
  if (errors.length) throw new Error(`Page errors: ${errors.join('; ')}`);
  console.log(JSON.stringify({ metadataStatus: metadataResponses.at(-1), weaponOptions: optionLabels.length - 1, validOneHandPair, invalidTwoHandPair, sample: optionLabels.filter((label) => /\b1h\b|\b2h\b/i.test(label)).slice(0, 8), pageErrors: errors }, null, 2));
}).catch((error) => { console.error(error); process.exitCode = 1; });
