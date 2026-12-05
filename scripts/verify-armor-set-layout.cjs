const path = require('node:path');
const os = require('node:os');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:3000';
const screenshotTag = new URL(baseUrl).hostname.replace(/[^a-z0-9]+/gi, '-');

(async () => {
  await withGearPreviewBrowser(async (browser) => {
    const loadingContext = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
    });
    const loadingPage = await loadingContext.newPage();
    let releaseImage;
    let routeStarted;
    const pendingImage = new Promise((resolve) => {
      routeStarted = resolve;
    });
    const gate = new Promise((resolve) => {
      releaseImage = resolve;
    });
    await loadingPage.route(
      '**/armor-set-previews/iron-breaker/4099.png',
      async (route) => {
        routeStarted();
        await gate;
        await route.continue();
      },
    );
    await loadingPage.goto(`${baseUrl}/items/armor-sets?career=IRON_BREAKER`, {
      waitUntil: 'domcontentloaded',
      timeout: 60_000,
    });
    const carnage = loadingPage.locator('#set-4099');
    await carnage.waitFor({ state: 'visible', timeout: 60_000 });
    await carnage.scrollIntoViewIfNeeded();
    await pendingImage;
    if (!(await carnage.locator('.armor-set-preview-loading').isVisible()))
      throw new Error('Delayed preview did not show its loading indicator.');
    if (await carnage.locator('.armor-set-preview-unavailable').count())
      throw new Error('A pending image was labeled unavailable.');
    if (await loadingPage.getByRole('button', { name: 'Preview Set' }).count())
      throw new Error('Preview Set is visible before public approval.');
    await loadingPage.screenshot({
      path: path.join(
        os.tmpdir(),
        `armor-set-preview-loading-${screenshotTag}.png`,
      ),
      fullPage: false,
    });
    releaseImage();
    await loadingPage.waitForFunction(
      () => {
        const image = document.querySelector(
          '#set-4099 .armor-set-preview-image-button img',
        );
        return (
          image?.complete &&
          image.naturalWidth === 640 &&
          image.naturalHeight === 760
        );
      },
      null,
      { timeout: 20_000 },
    );
    await loadingPage.locator('#set-4099').screenshot({
      path: path.join(
        os.tmpdir(),
        `armor-set-layout-loaded-card-${screenshotTag}.png`,
      ),
    });
    await loadingContext.close();

    const errorContext = await browser.newContext();
    const errorPage = await errorContext.newPage();
    await errorPage.route(
      '**/armor-set-previews/iron-breaker/3186.png',
      (route) =>
        route.fulfill({
          status: 404,
          contentType: 'text/plain',
          body: 'test-missing-preview',
        }),
    );
    await errorPage.goto(`${baseUrl}/items/armor-sets?career=IRON_BREAKER`, {
      waitUntil: 'networkidle',
      timeout: 60_000,
    });
    const hunters = errorPage.locator('#set-3186');
    await hunters.scrollIntoViewIfNeeded();
    await hunters
      .locator('.armor-set-preview-unavailable')
      .waitFor({ state: 'visible', timeout: 15_000 });
    await errorContext.close();

    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
    });
    const page = await context.newPage();
    const pageErrors = [];
    const imageFailures = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('response', (response) => {
      if (response.status() >= 400 && /\.png(?:\?|$)/i.test(response.url()))
        imageFailures.push({ status: response.status(), url: response.url() });
    });
    const reports = [];
    for (const career of [
      'IRON_BREAKER',
      'BLACK_ORC',
      'WITCH_ELF',
      'SWORD_MASTER',
    ]) {
      await page.goto(`${baseUrl}/items/armor-sets?career=${career}`, {
        waitUntil: 'networkidle',
        timeout: 60_000,
      });
      const setCount = await page.locator('.armor-set').count();
      const previewCount = await page
        .locator('.armor-set-preview-image-button img')
        .count();
      if (setCount !== 35 || previewCount !== 35)
        throw new Error(
          `${career}: found ${setCount} cards and ${previewCount} images; expected 35 each.`,
        );
      if (await page.getByRole('button', { name: 'Preview Set' }).count())
        throw new Error(`${career}: Preview Set is visible.`);
      const desktopSizes = [];
      for (const viewport of [
        { width: 1440, height: 1000, name: 'desktop' },
        { width: 1366, height: 768, name: 'desktop-compact' },
        { width: 1280, height: 800, name: 'desktop-small' },
      ]) {
        await page.setViewportSize({
          width: viewport.width,
          height: viewport.height,
        });
        await page.waitForTimeout(100);
        const overflows = await page
          .locator('.table-container')
          .evaluateAll((tables) =>
            tables
              .map((container, index) => ({
                index,
                scrollWidth: container.scrollWidth,
                clientWidth: container.clientWidth,
              }))
              .filter(
                (container) =>
                  container.scrollWidth > container.clientWidth + 1,
              ),
          );
        if (overflows.length)
          throw new Error(
            `${career}/${viewport.name} has desktop table overflow: ${JSON.stringify(overflows)}`,
          );
        desktopSizes.push(viewport.name);
        if (career === 'IRON_BREAKER' && viewport.name === 'desktop')
          await page.screenshot({
            path: path.join(
              os.tmpdir(),
              `armor-set-layout-desktop-${screenshotTag}.png`,
            ),
            fullPage: false,
          });
      }
      for (const viewport of [
        { width: 820, height: 1180, name: 'tablet' },
        { width: 390, height: 844, name: 'mobile' },
      ]) {
        await page.setViewportSize({
          width: viewport.width,
          height: viewport.height,
        });
        await page.waitForTimeout(100);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 1,
        );
        if (overflow)
          throw new Error(
            `${career}/${viewport.name} has page-level horizontal overflow.`,
          );
        if (career === 'IRON_BREAKER' && viewport.name === 'mobile')
          await page.screenshot({
            path: path.join(
              os.tmpdir(),
              `armor-set-layout-mobile-${screenshotTag}.png`,
            ),
            fullPage: false,
          });
      }
      reports.push({ career, setCount, previewCount, desktopSizes });
    }
    console.log(
      JSON.stringify({ reports, pageErrors, imageFailures }, null, 2),
    );
    await context.close();
    if (pageErrors.length || imageFailures.length)
      throw new Error(JSON.stringify({ pageErrors, imageFailures }));
  });
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
