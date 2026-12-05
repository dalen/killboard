const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4256';
const characterId = process.env.GEAR_PREVIEW_CHARACTER_ID ?? '645193';
const cases = [
  { career: 'SLAYER', expectedGender: 1 },
  { career: 'WITCH_ELF', expectedGender: 2 },
];

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  const pageErrors = [];
  const figureResponses = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('response', (response) => {
    if (/\/art\/figures\/.*\.glb(?:[?#].*)?$/i.test(response.url()))
      figureResponses.push({ status: response.status(), url: response.url() });
  });
  const results = [];

  for (const { career, expectedGender } of cases) {
    if (!results.length) {
      await page.goto(
        `${baseUrl}/character/${characterId}/gear-preview#gearpreview=animate=0&rotate=0`,
        { waitUntil: 'domcontentloaded', timeout: 45_000 },
      );
    }
    await page.locator('#gear-career').selectOption(career);
    const looks = page.locator('#gear-preview-looks-panel');
    await looks.waitFor({ state: 'visible', timeout: 60_000 });
    await page
      .locator(
        `#gear-preview-looks-panel[data-career="${career}"][data-gender="${expectedGender}"]`,
      )
      .waitFor({ state: 'visible', timeout: 60_000 });
    const identity = await looks.evaluate((element) => ({
      career: element.getAttribute('data-career'),
      gender: element.getAttribute('data-gender'),
      artId: element.getAttribute('data-art-id'),
    }));
    assert.equal(identity.career, career, JSON.stringify(identity));
    assert.equal(
      identity.gender,
      String(expectedGender),
      JSON.stringify(identity),
    );
    assert.match(identity.artId ?? '', /^\d+$/, JSON.stringify(identity));
    await page
      .locator(
        '.gear-preview__scene-viewport [data-renderer="wartool"][data-renderer-model]',
      )
      .waitFor({ state: 'visible', timeout: 60_000 });
    const canvas = page.locator('.gear-preview__scene-viewport canvas');
    const canvasFingerprints = [];
    for (let sample = 0; sample < 5; sample++) {
      await page.waitForTimeout(1000);
      canvasFingerprints.push(
        await canvas.evaluate((element) => element.toDataURL()),
      );
    }
    assert.equal(
      await page.locator('.gear-preview__sex-control').count(),
      0,
      `${career} should not offer a gender unsupported by the client career image table.`,
    );
    results.push({
      career,
      renderedGender: expectedGender,
      artId: await looks.getAttribute('data-art-id'),
      model: await page
        .locator('.gear-preview__scene-viewport [data-renderer="wartool"]')
        .getAttribute('data-renderer-model'),
      faceChoice: await page
        .locator('.gear-preview__looks-panel select[aria-label="Face"]')
        .inputValue()
        .catch(() => null),
      rendererNotes: await page
        .locator('.gear-preview__scene-viewport [data-renderer="wartool"]')
        .innerText(),
      canvasChangedWhileSettling: new Set(canvasFingerprints).size > 1,
      screenshot: path.join(
        os.tmpdir(),
        `gear-preview-${career.toLowerCase()}.png`,
      ),
    });
    await canvas.screenshot({ path: results.at(-1).screenshot });
  }

  assert.deepEqual(pageErrors, []);
  console.log(JSON.stringify({ results, pageErrors, figureResponses }));
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
