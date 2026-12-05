const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:3000';

const cases = [
  { career: 'IRON_BREAKER', name: 'Ironbreaker' },
  { career: 'BLACK_ORC', name: 'Black Orc' },
  { career: 'WITCH_ELF', name: 'Witch Elf' },
  { career: 'SWORD_MASTER', name: 'Swordmaster' },
];

(async () => {
  await withGearPreviewBrowser(async (browser) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();
    const errors = [];
    const failures = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('response', (response) => {
      if (response.status() >= 400)
        failures.push({ status: response.status(), url: response.url() });
    });
    const reports = [];
    for (const testCase of cases) {
      await page.goto(
        `${baseUrl}/equipment/armor-sets?career=${testCase.career}`,
        { waitUntil: 'networkidle', timeout: 60_000 },
      );
      const sets = page.locator('.armor-set');
      await sets.first().waitFor({ state: 'visible', timeout: 60_000 });
      const count = await sets.count();
      if (count !== 35)
        throw new Error(
          `${testCase.career} rendered ${count} sets instead of 35.`,
        );
      const imageCount = await page
        .locator('.armor-set-preview-image-button img')
        .count();
      if (imageCount !== 35)
        throw new Error(
          `${testCase.career} rendered ${imageCount} previews instead of 35.`,
        );
      for (const sampleIndex of [0, 17, 34]) {
        const image = page
          .locator('.armor-set-preview-image-button img')
          .nth(sampleIndex);
        await image.scrollIntoViewIfNeeded();
        await page.waitForFunction(
          (index) => {
            const img = document.querySelectorAll(
              '.armor-set-preview-image-button img',
            )[index];
            return (
              img?.complete &&
              img.naturalWidth === 640 &&
              img.naturalHeight === 760
            );
          },
          sampleIndex,
          { timeout: 15_000 },
        );
      }
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({
        path: path.join(
          os.tmpdir(),
          `armor-set-catalogue-${testCase.career.toLowerCase()}.png`,
        ),
        fullPage: false,
      });
      reports.push({
        career: testCase.career,
        sets: count,
        indexedPreviews: imageCount,
      });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${baseUrl}/equipment/armor-sets?career=IRON_BREAKER`, {
      waitUntil: 'networkidle',
      timeout: 60_000,
    });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    if (overflow) throw new Error('Armor Sets has mobile horizontal overflow.');
    await page.screenshot({
      path: path.join(os.tmpdir(), 'armor-set-catalogue-mobile.png'),
      fullPage: false,
    });
    console.log(
      JSON.stringify(
        { reports, mobileHorizontalOverflow: overflow, errors, failures },
        null,
        2,
      ),
    );
    await context.close();
    if (errors.length || failures.length)
      throw new Error(JSON.stringify({ errors, failures }));
  });
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
