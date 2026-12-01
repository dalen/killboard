const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const watchedSlots = ['Helm', 'Shoulder', 'Back', 'Body', 'Boots'];

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const detailItems = new Map();
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('response', async (response) => {
    if (!response.url().includes('/graphql')) return;
    try {
      const request = response.request().postDataJSON();
      const operations = Array.isArray(request) ? request : [request];
      if (
        !operations.some(
          (operation) => operation?.operationName === 'GetGearPreviewItems',
        )
      )
        return;
      const payload = await response.json();
      for (const item of payload.data?.items?.nodes ?? [])
        detailItems.set(String(item.id), item);
    } catch {
      /* Ignore unrelated or non-JSON requests. */
    }
  });
  const capture = async () =>
    Object.fromEntries(
      await Promise.all(
        watchedSlots.map(async (slot) => {
          const button = page.getByRole('button', {
            name: new RegExp('^' + slot + ':'),
          });
          const image = button.locator('img');
          return [
            slot,
            {
              label: await button.getAttribute('aria-label'),
              src: await image.evaluate((node) => node.src),
              loaded: await image.evaluate(
                (node) => node.complete && node.naturalWidth > 0,
              ),
            },
          ];
        }),
      ),
    );

  await page.goto(
    'http://127.0.0.1:4176/character/645193/gear-preview#gearpreview=animate=0',
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 60_000 });
  await page.waitForFunction(() =>
    document
      .querySelector('[aria-label^="Body:"]')
      ?.getAttribute('aria-label')
      ?.includes('Click for equipment options.'),
  );
  const imported = await capture();

  await page.locator('#gear-career').selectOption('SHADOW_WARRIOR');
  await page.waitForFunction(
    () => {
      const select = document.querySelector('#gear-armor-set-choice');
      return (
        document.querySelector('#gear-career')?.value === 'SHADOW_WARRIOR' &&
        select instanceof HTMLSelectElement &&
        !select.disabled &&
        [...select.options].some((option) => option.value === '6017')
      );
    },
    undefined,
    { timeout: 90_000 },
  );
  const afterCareerSwitch = await capture();

  const armourSelect = page.locator('#gear-armor-set-choice');
  await armourSelect.selectOption('6017');
  await page
    .getByText(
      /Loaded Braggart's Forest Courser Kit \(3 compatible pieces; other armour slots cleared\)/i,
    )
    .waitFor({ timeout: 45_000 });
  await page.waitForFunction(() =>
    ['Body', 'Belt', 'Boots'].every((slot) =>
      document
        .querySelector(`[aria-label^="${slot}:"]`)
        ?.getAttribute('aria-label')
        ?.includes('Braggart'),
    ),
  );
  const afterSet = await capture();
  const apiIconsMatchSet = (
    await Promise.all(
      ['Body', 'Boots', 'Belt'].map(async (slot) => {
        const itemId = {
          Body: '13000017',
          Boots: '13000041',
          Belt: '13000268',
        }[slot];
        const apiItem = detailItems.get(itemId);
        const button = page.getByRole('button', {
          name: new RegExp('^' + slot + ':'),
        });
        return (
          Boolean(apiItem?.iconUrl) &&
          (await button
            .locator('img')
            .evaluate(
              (image, url) => image.src === new URL(url, location.href).href,
              apiItem.iconUrl,
            ))
        );
      }),
    )
  ).every(Boolean);

  await page.getByRole('button', { name: /^Body:/ }).click();
  await page.getByRole('button', { name: 'Change equipped item' }).click();
  await page.locator('#gear-item-search').fill('tunic');
  const replacement = page.locator('.gear-preview__result').first();
  await replacement.waitFor({ state: 'visible', timeout: 45_000 });
  const replacementName = (
    await replacement.locator('strong').textContent()
  ).trim();
  const replacementIcon = await replacement
    .locator('img')
    .evaluate((image) => image.src);
  await replacement.click();
  await page.waitForFunction(
    (name) =>
      document
        .querySelector('[aria-label^="Body:"]')
        ?.getAttribute('aria-label')
        ?.startsWith(`Body: ${name}.`),
    replacementName,
    { timeout: 15_000 },
  );
  const afterReplace = await capture();
  await page.getByRole('button', { name: /^Body:/ }).hover();
  const tooltip = page
    .locator('.gear-preview__item-tooltip')
    .filter({ hasText: replacementName });
  await tooltip.waitFor({ state: 'visible', timeout: 10_000 });
  const tooltipCurrent = (await tooltip.innerText()).includes(replacementName);

  await page.getByRole('button', { name: /^Body:/ }).click();
  await page.getByRole('button', { name: 'Remove', exact: true }).click();
  const afterRemove = await capture();
  const bodyCleared =
    afterRemove.Body.label.startsWith('Body: Empty.') &&
    afterRemove.Body.src !== afterReplace.Body.src;

  await page
    .getByRole('button', { name: 'Restore original character', exact: true })
    .click();
  await page.waitForFunction(
    (label) =>
      document
        .querySelector('[aria-label^="Body:"]')
        ?.getAttribute('aria-label') === label,
    imported.Body.label,
    { timeout: 30_000 },
  );
  const restored = await capture();
  const restoredMatch = watchedSlots.every(
    (slot) =>
      restored[slot].label === imported[slot].label &&
      restored[slot].src === imported[slot].src &&
      restored[slot].loaded,
  );
  const perSlotChecks = [];
  for (const [slot, query] of [
    ['Helm', 'Sovereign'],
    ['Shoulder', 'Sovereign'],
    ['Back', 'Sovereign'],
    ['Body', 'Sovereign'],
    ['Boots', 'Sovereign'],
  ]) {
    await page
      .getByRole('button', { name: new RegExp('^' + slot + ':') })
      .click();
    await page.getByRole('button', { name: 'Change equipped item' }).click();
    await page.locator('#gear-item-search').fill(query);
    const choice = page.locator('.gear-preview__result').first();
    await choice.waitFor({ state: 'visible', timeout: 45_000 });
    const itemName = (await choice.locator('strong').textContent()).trim();
    const expectedIcon = await choice
      .locator('img')
      .evaluate((image) => image.src);
    await choice.click();
    await page.waitForFunction(
      ({ slotName, expectedName }) =>
        document
          .querySelector(`[aria-label^="${slotName}:"]`)
          ?.getAttribute('aria-label')
          ?.startsWith(`${slotName}: ${expectedName}.`),
      { slotName: slot, expectedName: itemName },
      { timeout: 15_000 },
    );
    const equippedIcon = await page
      .getByRole('button', { name: new RegExp('^' + slot + ':') })
      .locator('img')
      .evaluate((image) => ({
        src: image.src,
        loaded: image.complete && image.naturalWidth > 0,
      }));
    await page
      .getByRole('button', { name: new RegExp('^' + slot + ':') })
      .hover();
    const currentTooltip = page
      .locator('.gear-preview__item-tooltip')
      .filter({ hasText: itemName });
    await currentTooltip.waitFor({ state: 'visible', timeout: 10_000 });
    const tooltipMatches = (await currentTooltip.innerText()).includes(
      itemName,
    );
    await page
      .getByRole('button', { name: new RegExp('^' + slot + ':') })
      .click();
    await page.getByRole('button', { name: 'Remove', exact: true }).click();
    const removed = await page
      .getByRole('button', { name: new RegExp('^' + slot + ':') })
      .evaluate((button) => ({
        label: button.getAttribute('aria-label'),
        src: button.querySelector('img')?.src,
        loaded: Boolean(
          button.querySelector('img')?.complete &&
          button.querySelector('img')?.naturalWidth > 0,
        ),
      }));
    perSlotChecks.push({
      slot,
      query,
      itemName,
      expectedIcon,
      equippedIcon,
      tooltipMatches,
      removed,
    });
  }
  await page
    .getByRole('button', { name: 'Restore original character', exact: true })
    .click();
  await page.waitForFunction(
    (label) =>
      document
        .querySelector('[aria-label^="Body:"]')
        ?.getAttribute('aria-label') === label,
    imported.Body.label,
    { timeout: 30_000 },
  );
  const restoredAfterPerSlot = await capture();
  const restoredAfterPerSlotMatch = watchedSlots.every(
    (slot) =>
      restoredAfterPerSlot[slot].label === imported[slot].label &&
      restoredAfterPerSlot[slot].src === imported[slot].src &&
      restoredAfterPerSlot[slot].loaded,
  );
  const result = {
    imported,
    afterCareerSwitch,
    afterSet,
    apiIconsMatchSet,
    replacementName,
    replacementIcon,
    afterReplace,
    tooltipCurrent,
    afterRemove,
    bodyCleared,
    restored,
    restoredMatch,
    perSlotChecks,
    restoredAfterPerSlot,
    restoredAfterPerSlotMatch,
    pageErrors,
  };
  console.log(JSON.stringify(result, null, 2));
  await page.screenshot({
    path: path.join(os.tmpdir(), 'gear-preview-equipment-icons-restored.png'),
  });
  if (
    !watchedSlots.every(
      (slot) =>
        imported[slot].loaded &&
        afterCareerSwitch[slot].loaded &&
        afterSet[slot].loaded &&
        afterReplace[slot].loaded &&
        afterRemove[slot].loaded,
    ) ||
    !apiIconsMatchSet ||
    replacementIcon === afterSet.Body.src ||
    !tooltipCurrent ||
    !bodyCleared ||
    !restoredMatch ||
    perSlotChecks.length !== watchedSlots.length ||
    perSlotChecks.some(
      (entry) =>
        entry.expectedIcon !== entry.equippedIcon.src ||
        !entry.equippedIcon.loaded ||
        !entry.tooltipMatches ||
        !entry.removed.label.startsWith(entry.slot + ': Empty.') ||
        !entry.removed.loaded,
    ) ||
    !restoredAfterPerSlotMatch ||
    pageErrors.length
  ) {
    throw new Error(
      'Equipment icon synchronization failed a rendered import/switch/set/replace/remove/restore check',
    );
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
