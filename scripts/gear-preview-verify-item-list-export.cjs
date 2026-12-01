const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4192';
const pageErrors = [];
const browserDiagnostics = {
  consoleErrors: [],
  failedRequests: [],
  failedResponses: [],
};

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 950 },
    deviceScaleFactor: 1,
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error')
      browserDiagnostics.consoleErrors.push(message.text());
  });
  page.on('requestfailed', (request) =>
    browserDiagnostics.failedRequests.push({
      url: request.url(),
      error: request.failure()?.errorText,
    }),
  );
  page.on('response', (response) => {
    if (response.status() >= 400)
      browserDiagnostics.failedResponses.push({
        status: response.status(),
        url: response.url(),
      });
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await page.addInitScript(() => {
    window.__gearPreviewDownloads = [];
    const nativeClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.hasAttribute('download') && this.href.startsWith('blob:')) {
        const name = this.download;
        fetch(this.href)
          .then((response) => response.text())
          .then((text) => window.__gearPreviewDownloads.push({ name, text }));
        return;
      }
      return nativeClick.call(this);
    };
  });

  await page.goto(
    `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`,
    {
      waitUntil: 'domcontentloaded',
      timeout: 45000,
    },
  );
  try {
    await page
      .locator(
        '.gear-preview__scene-viewport [data-renderer="wartool"][data-renderer-model]',
      )
      .waitFor({ state: 'visible', timeout: 60000 });
  } catch (error) {
    console.log(
      JSON.stringify(
        {
          route: page.url(),
          browserDiagnostics,
          pageErrors,
          pageText: (await page.locator('body').innerText()).slice(0, 1600),
        },
        null,
        2,
      ),
    );
    throw error;
  }
  await page
    .getByRole('button', { name: /Helm: Sovereign Casque of the Savior/ })
    .waitFor({ state: 'visible', timeout: 30000 });
  await page.getByRole('button', { name: 'Download item list' }).click();
  await page.waitForFunction(() =>
    window.__gearPreviewDownloads.some(
      (entry) => typeof entry.text === 'string',
    ),
  );

  const result = await page.evaluate(() => ({
    activeRenderer: document
      .querySelector('.gear-preview__scene-viewport [data-renderer-model]')
      ?.getAttribute('data-renderer'),
    rendererModel: document
      .querySelector('.gear-preview__scene-viewport [data-renderer-model]')
      ?.getAttribute('data-renderer-model'),
    origin: window.location.origin,
    robots: document.querySelector('meta[name="robots"]')?.content,
    previewNavigationLinks: [...document.querySelectorAll('a[href]')].filter(
      (anchor) => anchor.getAttribute('href')?.includes('/gear-preview'),
    ).length,
    downloads: window.__gearPreviewDownloads,
  }));
  const downloadText =
    result.downloads.find((entry) => typeof entry.text === 'string')?.text ??
    '';
  const itemLines = downloadText
    .split(/\r?\n/)
    .filter((line) => /\(item \d+/.test(line));
  const downloadName = result.downloads.find((entry) => entry.name)?.name;
  const passed =
    result.activeRenderer === 'wartool' &&
    Boolean(result.rendererModel) &&
    result.origin === 'http://127.0.0.1:4192' &&
    result.robots === 'noindex,nofollow,noarchive' &&
    result.previewNavigationLinks === 0 &&
    downloadName === 'Emissary-gear-list.txt' &&
    downloadText.includes('Character:') &&
    downloadText.includes('Career:') &&
    itemLines.length > 0 &&
    browserDiagnostics.failedResponses.length === 0 &&
    browserDiagnostics.failedRequests.length === 0 &&
    pageErrors.length === 0;

  console.log(
    JSON.stringify(
      {
        origin: result.origin,
        cacheDisabled: true,
        activeRenderer: result.activeRenderer,
        rendererModel: result.rendererModel,
        robots: result.robots,
        previewNavigationLinks: result.previewNavigationLinks,
        downloadName,
        listedItems: itemLines.length,
        ...(!passed ? { downloadPreview: downloadText.slice(0, 500) } : {}),
        browserDiagnostics,
        pageErrors,
        passed,
      },
      null,
      2,
    ),
  );
  if (!passed) process.exitCode = 2;
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
