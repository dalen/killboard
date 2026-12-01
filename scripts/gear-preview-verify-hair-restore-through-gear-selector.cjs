const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const origin =
  process.env.GEAR_PREVIEW_BASE_URL ??
  process.env.GEAR_PREVIEW_ORIGIN ??
  'http://127.0.0.1:4192';
const output =
  process.env.GEAR_PREVIEW_CAPTURE_DIR ??
  path.resolve('verification/current/helmet-matrix-2026-11-30');
fs.mkdirSync(output, { recursive: true });

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const failedRequests = [];
  const relevantResponses = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('requestfailed', (request) =>
    failedRequests.push(
      `${request.url()} :: ${request.failure()?.errorText ?? 'failed'}`,
    ),
  );
  page.on('response', (response) => {
    if (/\/art\/figures\/.*\.glb/i.test(response.url()))
      relevantResponses.push({
        status: response.status(),
        url: response.url(),
      });
  });
  try {
    await page.goto(
      `${origin}/character/645193/gear-preview?gpInspectWartoolMaterials=1#gearpreview=career=SHADOW_WARRIOR&gender=1&animate=0`,
      { waitUntil: 'domcontentloaded', timeout: 45_000 },
    );
    const canvas = page.locator('.gear-preview__scene-viewport canvas');
    await canvas.waitFor({ state: 'visible', timeout: 60_000 });
    await page.waitForFunction(
      () =>
        /Shadow Warrior: armour catalogue loaded/.test(document.body.innerText),
      null,
      { timeout: 45_000 },
    );
    const armor = page.locator('#gear-armor-set-choice');
    const setValue = await armor
      .locator('option')
      .evaluateAll(
        (options) =>
          options.find((option) =>
            /City-Watch Forest Courser's Kit/i.test(option.textContent ?? ''),
          )?.value ?? '',
      );
    assert.ok(setValue, 'expected source-backed Shadow Warrior City-Watch set');
    await armor.selectOption(setValue);
    await page.waitForTimeout(1000);
    const hair = page
      .locator('.gear-preview__look-group')
      .filter({ has: page.locator('strong', { hasText: /^Hair$/ }) });
    const hairOne = hair.getByRole('button', { name: 'Hair 1', exact: true });
    await hairOne.click();

    const helmSlot = page.getByRole('button', { name: /^Helm:/ });
    await helmSlot.click();
    await page.getByRole('button', { name: 'Change equipped item' }).click();
    await page
      .locator('#gear-item-search')
      .fill("Lothern Sea Ranger's Maskhelm");
    const desired = page
      .locator('.gear-preview__result')
      .filter({ hasText: "Lothern Sea Ranger's Maskhelm" });
    await desired.waitFor({ state: 'visible', timeout: 30_000 });
    await desired.click();
    await page.waitForTimeout(1000);
    const equippedHash = await page.evaluate(() => window.location.hash);
    assert.match(equippedHash, /item_HELM=452137/);
    const readMask8Ownership = () =>
      page.evaluate(() => {
        const all = window.__gearPreviewWartoolMaterials ?? {};
        const value = Object.values(all).find(
          (entry) =>
            entry &&
            typeof entry === 'object' &&
            entry.wornParts?.includes('hat_pirate_22_01'),
        );
        return value == null
          ? null
          : {
              modelUrl: value.modelUrl,
              wornParts: value.wornParts,
              traitParts: value.traitParts,
            };
      });
    await page.waitForFunction(
      () =>
        Object.values(window.__gearPreviewWartoolMaterials ?? {}).some(
          (entry) =>
            entry &&
            typeof entry === 'object' &&
            entry.wornParts?.includes('hat_pirate_22_01'),
        ),
      undefined,
      { timeout: 20_000 },
    );
    const equippedOwnership = await readMask8Ownership();
    assert.ok(
      !equippedOwnership?.traitParts?.some(
        (piece) => piece.part === 'base_hair_f_01',
      ),
      'mask 8 must remove selected Hair 1 geometry while equipped',
    );
    const equipped = `${output}/gear-preview-figurepart-7260-normal-selector-equipped-front.png`;
    await page.screenshot({ path: equipped });
    const rotate = async () => {
      const bounds = await canvas.boundingBox();
      const x = bounds.x + bounds.width / 2;
      const y = bounds.y + bounds.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + bounds.height / 2, y, { steps: 24 });
      await page.mouse.up();
      await page.waitForTimeout(1400);
    };
    await rotate();
    const equippedBack = `${output}/gear-preview-figurepart-7260-normal-selector-equipped-back.png`;
    await page.screenshot({ path: equippedBack });

    await page
      .getByRole('button', { name: /^Helm: Lothern Sea Ranger's Maskhelm/ })
      .click();
    await page.getByRole('button', { name: 'Remove', exact: true }).click();
    await page.waitForTimeout(1200);
    assert.equal(
      await hairOne.getAttribute('aria-pressed'),
      'true',
      'removing the hat must preserve Hair 1 selection',
    );
    const removedHash = await page.evaluate(() => window.location.hash);
    assert.match(removedHash, /item_HELM=0/);
    await page.waitForFunction(
      () =>
        Object.values(window.__gearPreviewWartoolMaterials ?? {}).some(
          (entry) =>
            entry &&
            typeof entry === 'object' &&
            !entry.wornParts?.includes('hat_pirate_22_01') &&
            entry.traitParts?.some((piece) => piece.part === 'base_hair_f_01'),
        ),
      undefined,
      { timeout: 20_000 },
    );
    const restoredBack = `${output}/gear-preview-figurepart-7260-normal-selector-restored-back.png`;
    await page.screenshot({ path: restoredBack });
    await rotate();
    const restoredFront = `${output}/gear-preview-figurepart-7260-normal-selector-restored-front.png`;
    await page.screenshot({ path: restoredFront });

    assert.ok(
      relevantResponses.some(
        (entry) =>
          entry.status === 200 && entry.url.includes('hat_pirate_22_01/'),
      ),
      `exact hat FigurePart did not load: ${JSON.stringify(relevantResponses)}`,
    );
    assert.ok(
      relevantResponses.some(
        (entry) => entry.status === 200 && /base_hair_.*\.glb/i.test(entry.url),
      ),
      `selected hair FigurePart did not load: ${JSON.stringify(relevantResponses)}`,
    );
    assert.deepEqual(pageErrors, []);
    if (
      failedRequests.some((request) =>
        /hat_pirate_22_01|base_hair_h_01/i.test(request),
      )
    )
      throw new Error(
        `hair/hat asset request failed: ${failedRequests.join('; ')}`,
      );

    await page
      .getByRole('button', { name: 'Clear equipment', exact: true })
      .click();
    await page.waitForFunction(
      () => /item_HELM=0/.test(window.location.hash),
      undefined,
      { timeout: 15_000 },
    );
    await page.waitForFunction(
      () => {
        const select = document.querySelector('#gear-armor-set-choice');
        return select instanceof HTMLSelectElement && select.value === '';
      },
      undefined,
      { timeout: 15_000 },
    );
    await page.getByRole('button', { name: /^Helm: Empty/ }).click();
    await page
      .locator('#gear-item-search')
      .fill("Lothern Sea Ranger's Maskhelm");
    const repeatedDesired = page
      .locator('.gear-preview__result')
      .filter({ hasText: "Lothern Sea Ranger's Maskhelm" });
    await repeatedDesired.waitFor({ state: 'visible', timeout: 30_000 });
    await repeatedDesired.click();
    await page.waitForFunction(
      () => /item_HELM=452137/.test(window.location.hash),
      undefined,
      { timeout: 30_000 },
    );
    await page.waitForTimeout(700);
    assert.equal(
      await hairOne.getAttribute('aria-pressed'),
      'true',
      'repeated request-8 equip must retain Hair 1 selection',
    );
    const repeatedEquipped = `${output}/figurepart-7260-repeated-equipped-front.png`;
    const repeatedOwnership = await readMask8Ownership();
    assert.ok(
      !repeatedOwnership?.traitParts?.some(
        (piece) => piece.part === 'base_hair_f_01',
      ),
      'repeated request-8 equip must still suppress Hair 1 geometry',
    );
    await page.screenshot({ path: repeatedEquipped });
    await rotate();
    const repeatedEquippedBack = `${output}/figurepart-7260-repeated-equipped-back.png`;
    await page.screenshot({ path: repeatedEquippedBack });
    await page
      .getByRole('button', { name: /^Helm: Lothern Sea Ranger's Maskhelm/ })
      .click();
    await page.getByRole('button', { name: 'Remove', exact: true }).click();
    await page.waitForFunction(
      () => /item_HELM=0/.test(window.location.hash),
      undefined,
      { timeout: 15_000 },
    );
    await page.waitForTimeout(800);
    assert.equal(
      await hairOne.getAttribute('aria-pressed'),
      'true',
      'repeated request-8 removal must restore the same Hair 1 selection',
    );
    const repeatedRestoredBack = `${output}/figurepart-7260-repeated-restored-back.png`;
    await page.screenshot({ path: repeatedRestoredBack });
    await rotate();
    const repeatedRestoredFront = `${output}/figurepart-7260-repeated-restored-front.png`;
    await page.screenshot({ path: repeatedRestoredFront });

    console.log(
      JSON.stringify(
        {
          career: 'Shadow Warrior',
          selectedHair: 'Hair 1',
          selectedHairButton: await hairOne.getAttribute('title'),
          equippedItem: {
            id: '452137',
            figurePartId: 7260,
            part: 'hat_pirate_22_01',
            requestedVariants: 8,
          },
          normalSelectorUsed: true,
          removalRestoredHairSelection: true,
          repeatedEquipRemovePassed: true,
          screenshots: {
            hatFront: equipped,
            hatBack: equippedBack,
            restoredFront,
            restoredBack,
            repeatedEquipped,
            repeatedEquippedBack,
            repeatedRestoredFront,
            repeatedRestoredBack,
          },
          relevantResponses,
          pageErrors,
          failedRequests,
        },
        null,
        2,
      ),
    );
  } finally {
    await page.context().close();
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
