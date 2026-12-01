const path = require('node:path');
const os = require('node:os');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto(
    'http://127.0.0.1:4176/character/645193/gear-preview#gearpreview=animate=0',
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 60_000 });
  const helmSelect = page.locator('#gear-helm-choice');
  await page.waitForFunction(
    () => {
      const select = document.querySelector('#gear-helm-choice');
      return (
        select instanceof HTMLSelectElement &&
        !select.disabled &&
        select.options.length > 2
      );
    },
    undefined,
    { timeout: 45_000 },
  );
  const equippedLabel = await page
    .getByRole('button', { name: /^Helm:/ })
    .getAttribute('aria-label');
  const equippedName = equippedLabel.match(/^Helm: (.*?)\. /)?.[1];
  if (!equippedName || equippedName === 'Empty')
    throw new Error(
      'Imported character has no equipped helm for tooltip comparison',
    );
  const equippedIconBefore = await page
    .getByRole('button', { name: /^Helm:/ })
    .locator('img')
    .evaluate((image) => image.src);
  const options = await helmSelect.locator('option').evaluateAll((nodes) =>
    nodes.map((option) => ({
      value: option.value,
      label: option.textContent?.trim(),
    })),
  );
  const appearanceOption = options.find(
    (option) =>
      option.value !== '__base__' &&
      option.value !== '0' &&
      option.label &&
      !option.label.includes(equippedName),
  );
  if (!appearanceOption)
    throw new Error('No alternate helmet appearance option was available');
  await helmSelect.selectOption(appearanceOption.value);
  await page.waitForFunction(
    (itemName) =>
      document
        .querySelector('[aria-label^="Helm:"]')
        ?.getAttribute('aria-label')
        ?.startsWith(`Helm: ${itemName}.`),
    appearanceOption.label,
    { timeout: 15_000 },
  );
  const newlyEquippedIcon = await page
    .getByRole('button', { name: /^Helm:/ })
    .locator('img')
    .evaluate((image) => image.src);

  await page.getByRole('button', { name: /^Helm:/ }).click();
  await page.getByRole('button', { name: 'Change appearance' }).click();
  await page.locator('#gear-item-search').fill('Sovereign');
  const appearanceResults = page.locator('.gear-preview__result');
  await appearanceResults
    .first()
    .waitFor({ state: 'visible', timeout: 45_000 });
  const visualOption = await appearanceResults.evaluateAll(
    (nodes, currentName) => {
      const node = nodes.find(
        (entry) =>
          entry.querySelector('strong')?.textContent?.trim() !== currentName,
      );
      return node
        ? {
            name: node.querySelector('strong')?.textContent?.trim(),
            icon: node.querySelector('img')?.src,
          }
        : null;
    },
    appearanceOption.label,
  );
  if (!visualOption?.name)
    throw new Error(
      'No distinct visual-only helm appearance option was available',
    );
  await appearanceResults
    .filter({ hasText: visualOption.name })
    .first()
    .click();
  await page.waitForFunction(
    ({ equippedName, appearanceName }) => {
      const helm = document.querySelector('[aria-label^="Helm:"]');
      return (
        helm
          ?.getAttribute('aria-label')
          ?.startsWith(`Helm: ${equippedName}.`) &&
        helm
          ?.getAttribute('aria-label')
          ?.includes(`Visual appearance: ${appearanceName}.`)
      );
    },
    { equippedName: appearanceOption.label, appearanceName: visualOption.name },
    { timeout: 15_000 },
  );
  await helmSelect.hover();
  const tooltip = page
    .locator('.gear-preview__item-tooltip')
    .filter({ hasText: appearanceOption.label })
    .first();
  await tooltip.waitFor({ state: 'visible', timeout: 10_000 });
  const tooltipText = await tooltip.innerText();
  const tooltipNamesEquippedItem = tooltipText.includes(appearanceOption.label);
  const tooltipDoesNotClaimAppearanceIsEquipped = !tooltipText.includes(
    visualOption.name,
  );
  const equippedIconAfter = await page
    .getByRole('button', { name: /^Helm:/ })
    .locator('img')
    .evaluate((image) => image.src);
  const rarityPalette = await page.evaluate(() => {
    const types = [
      'utility',
      'common',
      'uncommon',
      'rare',
      'very-rare',
      'mythic',
      'item-set',
    ];
    return Object.fromEntries(
      types.map((type) => {
        const node = document.createElement('span');
        node.className = `item-figure item-figure-${type}`;
        document.body.append(node);
        const color = getComputedStyle(node).borderTopColor;
        node.remove();
        return [type, color];
      }),
    );
  });
  const paletteRendered = Object.values(rarityPalette).every(
    (color) => color && color !== 'rgba(0, 0, 0, 0)',
  );
  await page
    .getByRole('button', { name: 'Restore original character', exact: true })
    .click();
  await page.waitForFunction(
    (label) =>
      document
        .querySelector('[aria-label^="Helm:"]')
        ?.getAttribute('aria-label') === label,
    equippedLabel,
    { timeout: 30_000 },
  );
  const restoredIcon = await page
    .getByRole('button', { name: /^Helm:/ })
    .locator('img')
    .evaluate((image) => image.src);
  const result = {
    equippedName,
    appearanceOption,
    visualOption,
    tooltipNamesEquippedItem,
    tooltipDoesNotClaimAppearanceIsEquipped,
    equippedIconBefore,
    equippedIconAfter,
    restoredIcon,
    rarityPalette,
    paletteRendered,
    pageErrors,
  };
  console.log(JSON.stringify(result, null, 2));
  await page.screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-helm-tooltip-restored.png'),
  });
  if (
    !tooltipNamesEquippedItem ||
    !tooltipDoesNotClaimAppearanceIsEquipped ||
    newlyEquippedIcon === equippedIconBefore ||
    equippedIconAfter !== newlyEquippedIcon ||
    restoredIcon !== equippedIconBefore ||
    !paletteRendered ||
    pageErrors.length
  ) {
    throw new Error(
      'Helm tooltip or native rarity styling diverged from equipped/appearance state',
    );
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
