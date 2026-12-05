const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.join(__dirname, '..');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4256';
const cases = [
  {
    career: 'IRON_BREAKER',
    selected: 'besieger-IRON_BREAKER-22001-22002',
    label: /Besieger · 1h .*Hammer.*Defender/i,
    mainId: '22001',
    mainName: 'Hammer of the Besieger',
    offId: '22002',
    offName: 'Defender of the Besieger',
    rangedId: null,
  },
  {
    career: 'WITCH_HUNTER',
    selected: 'besieger-WITCH_HUNTER-22022-22023',
    label: /Besieger · 1h .*Rapier.*Pistol/i,
    mainId: '22022',
    mainName: 'Rapier of the Besieger',
    offId: '22023',
    offName: 'Pistol of the Besieger',
    rangedId: null,
  },
  {
    career: 'SHADOW_WARRIOR',
    selected: 'besieger-SHADOW_WARRIOR-22042',
    label: /Besieger · Falcata of the Besieger/i,
    mainId: '22042',
    mainName: 'Falcata of the Besieger',
    offId: null,
    rangedId: '22043',
    rangedName: 'Warbow of the Besieger',
  },
];

for (const { career, mainId, offId, rangedId } of cases) {
  const catalogue = JSON.parse(
    fs.readFileSync(
      path.join(root, `public/gear-preview/catalogues/v1/${career}.json`),
      'utf8',
    ),
  );
  assert.equal(catalogue.complete, true, `${career} catalogue is incomplete`);
  for (const itemId of [mainId, offId, rangedId].filter(Boolean)) {
    const item = catalogue.weapons.find((entry) => entry.id === itemId);
    assert(item, `${career} Besieger item ${itemId} is missing`);
    assert(
      item.careerRestriction.includes(career),
      `${item.name} does not identify ${career} in its source career restriction`,
    );
  }
}

const readEquipment = async (page) =>
  page.locator('.gear-preview__slot-select').evaluateAll((buttons) => {
    const labels = buttons.map(
      (button) => button.getAttribute('aria-label') ?? '',
    );
    const find = (slot) =>
      labels.find((label) => label.startsWith(`${slot}:`)) ?? '';
    return {
      main: find('Main Hand'),
      off: find('Off Hand'),
      ranged: find('Ranged'),
    };
  });

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  const results = [];

  await page.goto(
    `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0&rotate=0`,
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 60_000 });
  const careerSelect = page.locator('#gear-career');

  for (const config of cases) {
    await careerSelect.selectOption(config.career);
    await page.waitForFunction(
      ({ career, selected }) => {
        const weapon = document.querySelector('#gear-weapon-set-choice');
        const status =
          document.querySelector('.gear-preview__dresser [role="status"]')
            ?.textContent ?? '';
        return (
          document.querySelector('#gear-career')?.value === career &&
          weapon instanceof HTMLSelectElement &&
          weapon.value === selected &&
          status.includes('Loaded the compatible Besieger weapon configuration')
        );
      },
      { career: config.career, selected: config.selected },
      { timeout: 90_000 },
    );
    const selectorLabel = await page
      .locator('#gear-weapon-set-choice option:checked')
      .textContent();
    assert.match(selectorLabel ?? '', config.label);
    await page.waitForTimeout(1000);
    const sharedState = await page.evaluate(() =>
      Object.fromEntries(new URLSearchParams(location.hash.slice(13))),
    );
    assert.equal(
      sharedState.item_MAIN_HAND,
      config.mainId,
      `${config.career} main hand was not written to share state: ${JSON.stringify(sharedState)}`,
    );
    assert.ok(
      config.offId
        ? sharedState.item_OFF_HAND === config.offId
        : sharedState.item_OFF_HAND === '0' ||
            sharedState.item_OFF_HAND === undefined,
      `${config.career} off-hand share state is wrong: ${JSON.stringify(sharedState)}`,
    );
    assert.ok(
      config.rangedId
        ? sharedState.item_RANGED_WEAPON === config.rangedId
        : sharedState.item_RANGED_WEAPON === '0' ||
            sharedState.item_RANGED_WEAPON === undefined,
      `${config.career} ranged share state is wrong: ${JSON.stringify(sharedState)}`,
    );
    const shareUrl = page.url();
    const stateBeforeReload = await readEquipment(page);
    await page.goto(shareUrl, {
      waitUntil: 'domcontentloaded',
      timeout: 45_000,
    });
    await page
      .locator('.gear-preview__scene-viewport canvas')
      .waitFor({ state: 'visible', timeout: 60_000 });
    await page.waitForFunction(
      ({ career, mainName, offName, rangedName, offId, rangedId }) => {
        if (document.querySelector('#gear-career')?.value !== career)
          return false;
        const labels = [
          ...document.querySelectorAll('.gear-preview__slot-select'),
        ].map((button) => button.getAttribute('aria-label') ?? '');
        const slot = (name) =>
          labels.find((label) => label.startsWith(`${name}:`)) ?? '';
        return (
          slot('Main Hand').includes(mainName) &&
          (offId
            ? slot('Off Hand').includes(offName)
            : slot('Off Hand').includes('Empty')) &&
          (rangedId
            ? slot('Ranged').includes(rangedName)
            : slot('Ranged').includes('Empty'))
        );
      },
      config,
      { timeout: 90_000 },
    );
    const stateAfterReload = await readEquipment(page);
    assert.deepEqual(stateAfterReload, stateBeforeReload);
    results.push({
      career: config.career,
      selector: config.selected,
      selectorLabel: selectorLabel?.trim(),
      stateBeforeReload,
      stateAfterReload,
      shareUrl,
    });
  }

  assert.deepEqual(pageErrors, []);
  console.log(JSON.stringify({ results, pageErrors }));
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
