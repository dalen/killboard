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
const variants = JSON.parse(
  fs.readFileSync('public/gear-preview/figure-part-variants.v1.json', 'utf8'),
);
assert.equal(variants.parts['hat_light_02_b.figpart'], 2);

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const failedRequests = [];
  const assetResponses = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('requestfailed', (request) =>
    failedRequests.push(
      `${request.url()} :: ${request.failure()?.errorText ?? 'failed'}`,
    ),
  );
  page.on('response', (response) => {
    if (
      /\/art\/figures\/(hat_light_02_b|base_hair_f_01)\/hem\.glb/i.test(
        response.url(),
      )
    )
      assetResponses.push({ status: response.status(), url: response.url() });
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

    const equippedHash = await page.evaluate(() => window.location.hash);
    assert.match(
      equippedHash,
      /item_HELM=5390/,
      `City-Watch set should equip model7073/item5390: ${equippedHash}`,
    );
    const equippedFront = `${output}/gear-preview-hair-mask2-selector-equipped-front.png`;
    await page.screenshot({ path: equippedFront });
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
    const equippedBack = `${output}/gear-preview-hair-mask2-selector-equipped-back.png`;
    await page.screenshot({ path: equippedBack });

    await page
      .getByRole('button', { name: /^Helm: City-Watch Maskhelm/ })
      .click();
    await page.getByRole('button', { name: 'Remove', exact: true }).click();
    await page.waitForTimeout(1000);
    assert.equal(
      await hairOne.getAttribute('aria-pressed'),
      'true',
      'mask-2 removal must preserve Hair 1 selection',
    );
    const removedHash = await page.evaluate(() => window.location.hash);
    assert.match(removedHash, /item_HELM=0/);
    const restoredBack = `${output}/gear-preview-hair-mask2-selector-restored-back.png`;
    await page.screenshot({ path: restoredBack });
    await rotate();
    const restoredFront = `${output}/gear-preview-hair-mask2-selector-restored-front.png`;
    await page.screenshot({ path: restoredFront });

    assert.ok(
      assetResponses.some(
        (entry) =>
          entry.status === 200 && entry.url.includes('hat_light_02_b/hem.glb'),
      ),
      `mask-2 hat GLB did not load: ${JSON.stringify(assetResponses)}`,
    );
    assert.ok(
      assetResponses.some(
        (entry) =>
          entry.status === 200 && entry.url.includes('base_hair_f_01/hem.glb'),
      ),
      `selected hair GLB did not load: ${JSON.stringify(assetResponses)}`,
    );
    assert.deepEqual(pageErrors, []);
    assert.deepEqual(failedRequests, []);

    await page
      .getByRole('button', { name: 'Clear equipment', exact: true })
      .click();
    await armor.selectOption(setValue);
    await page.waitForFunction(
      () => /item_HELM=5390/.test(window.location.hash),
      undefined,
      { timeout: 30_000 },
    );
    await page.waitForTimeout(700);
    assert.equal(
      await hairOne.getAttribute('aria-pressed'),
      'true',
      'repeated request-2 equip must retain Hair 1 selection',
    );
    const repeatedEquippedFront = `${output}/hair-mask2-repeated-equipped-front.png`;
    await page.screenshot({ path: repeatedEquippedFront });
    await rotate();
    const repeatedEquippedBack = `${output}/hair-mask2-repeated-equipped-back.png`;
    await page.screenshot({ path: repeatedEquippedBack });
    await page
      .getByRole('button', { name: /^Helm: City-Watch Maskhelm/ })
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
      'repeated request-2 removal must restore the same Hair 1 selection',
    );
    const repeatedRestoredBack = `${output}/hair-mask2-repeated-restored-back.png`;
    await page.screenshot({ path: repeatedRestoredBack });
    await rotate();
    const repeatedRestoredFront = `${output}/hair-mask2-repeated-restored-front.png`;
    await page.screenshot({ path: repeatedRestoredFront });

    console.log(
      JSON.stringify(
        {
          career: 'Shadow Warrior',
          selectedHair: await hairOne.getAttribute('title'),
          equippedItem: {
            id: '5390',
            modelId: '7073',
            figurePart: 'hat_light_02_b',
            requestedVariants: 2,
          },
          normalSelectorUsed: true,
          removalRestoredHairSelection: true,
          repeatedEquipRemovePassed: true,
          captures: {
            equippedFront,
            equippedBack,
            restoredFront,
            restoredBack,
            repeatedEquippedFront,
            repeatedEquippedBack,
            repeatedRestoredFront,
            repeatedRestoredBack,
          },
          assetResponses,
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
