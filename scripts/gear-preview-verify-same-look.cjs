const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4192';
const pageErrors = [];
const consoleErrors = [];
const knownConsoleErrors = [];
const failedRequests = [];
const failedResponses = [];
const downloads = [];

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    if (/Accessing element\.ref was removed (?:from|in) React 19/.test(text))
      knownConsoleErrors.push(text);
    else consoleErrors.push(text);
  });
  page.on('requestfailed', (request) =>
    failedRequests.push({
      url: request.url(),
      error: request.failure()?.errorText,
    }),
  );
  page.on('response', (response) => {
    if (response.status() >= 400)
      failedResponses.push({ status: response.status(), url: response.url() });
  });
  await page.addInitScript(() => {
    window.__sameLookDownloads = [];
    const nativeClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.hasAttribute('download') && this.href.startsWith('blob:')) {
        const name = this.download;
        fetch(this.href)
          .then((response) => response.text())
          .then((text) => window.__sameLookDownloads.push({ name, text }));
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
  await page
    .locator(
      '.gear-preview__scene-viewport [data-renderer="wartool"][data-renderer-model]',
    )
    .waitFor({ state: 'visible', timeout: 60000 });
  await page
    .getByRole('button', { name: /^Helm: Sovereign Casque of the Savior\./ })
    .waitFor({ state: 'visible', timeout: 60000 });
  try {
    await page
      .getByRole('button', { name: 'Same look', exact: true })
      .click({ timeout: 30000 });
  } catch (error) {
    console.log(
      JSON.stringify(
        {
          route: page.url(),
          buttons: await page.locator('button').allTextContents(),
          pageText: (await page.locator('body').innerText()).slice(0, 1200),
        },
        null,
        2,
      ),
    );
    throw error;
  }
  const dialog = page.getByRole('dialog', { name: 'Same look' });
  await dialog.waitFor({ state: 'visible', timeout: 30000 });
  await dialog
    .getByRole('heading', { name: /Helm ·/ })
    .waitFor({ state: 'visible', timeout: 90000 });
  const helmet = page.locator('section[data-match-kind][data-slot="HELM"]');
  await helmet
    .getByText('Sovereign Casque of the Savior', { exact: true })
    .waitFor({ state: 'visible', timeout: 60000 });
  await helmet
    .locator('li')
    .nth(1)
    .waitFor({ state: 'visible', timeout: 90000 });
  const stillLoading = await dialog
    .getByText('Finding matching items…', { exact: true })
    .count();
  if (stillLoading)
    throw new Error(
      'Same-look item search still reports loading after alternatives rendered',
    );
  const helmetLinks = await helmet
    .locator('nav a')
    .evaluateAll((links) =>
      links.map((link) => ({ label: link.textContent, href: link.href })),
    );
  if (
    !helmetLinks.some((link) => link.label === 'Item Finder') ||
    !helmetLinks.some((link) => link.label === 'Killboard')
  ) {
    throw new Error(
      `Same-look item links missing: ${JSON.stringify({ helmetLinks, section: await helmet.evaluate((element) => element.outerHTML) })}`,
    );
  }
  const helmetItems = await helmet
    .locator('li')
    .evaluateAll((items) =>
      items
        .map((item) => item.querySelector('strong')?.textContent?.trim())
        .filter(Boolean),
    );
  if (helmetItems.length < 2)
    throw new Error(
      `Expected another source for the Sovereign helm, got ${helmetItems.length}. Dialog: ${(await dialog.innerText()).slice(0, 800)}`,
    );
  await dialog.getByRole('button', { name: 'Download text' }).click();
  await page.waitForFunction(
    () => window.__sameLookDownloads.length > 0,
    undefined,
    { timeout: 30000 },
  );
  const downloaded = await page.evaluate(() => window.__sameLookDownloads[0]);
  if (
    !downloaded.name.startsWith('ror-same-look-knight_of_the_blazing_sun-') ||
    !downloaded.text.includes('Same look · Knight of the Blazing Sun') ||
    !downloaded.text.includes('Sovereign Casque of the Savior') ||
    !downloaded.text.includes('killboard.returnofreckoning.com/item/')
  ) {
    throw new Error(
      `Same-look text download has unexpected content: ${JSON.stringify(downloaded)}`,
    );
  }
  const responsiveWidths = [];
  for (const viewport of [
    { width: 900, height: 900 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    responsiveWidths.push(
      await dialog.evaluate((element) => ({
        viewport: innerWidth,
        dialog: Math.round(element.getBoundingClientRect().width),
        contentWidth: element.scrollWidth,
        clientWidth: element.clientWidth,
      })),
    );
  }
  const dialogOpened = await dialog.isVisible();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden', timeout: 5000 });
  const focusReturned = await page
    .getByRole('button', { name: 'Same look', exact: true })
    .evaluate((button) => document.activeElement === button);
  const unexpectedConsoleErrors = consoleErrors.filter((message) => {
    if (
      /Accessing element\.ref was removed (?:from|in) React 19/.test(message)
    ) {
      knownConsoleErrors.push(message);
      return false;
    }
    if (
      message.includes(
        'Failed to load resource: the server responded with a status of 404',
      )
    ) {
      const expected404s = failedResponses.filter(
        (response) =>
          response.status === 404 &&
          /\/art\/figures\/decals\/(?:emm_base_beard_b\/specular|emm_base_hacc_02\/tint|emm_base_hacc_eyepatch_01\/(?:specular|tint))\//.test(
            response.url,
          ),
      );
      if (expected404s.length) {
        knownConsoleErrors.push(message);
        return false;
      }
    }
    return true;
  });
  const unexpectedFailedResponses = failedResponses.filter(
    (response) =>
      response.status !== 404 ||
      !/\/art\/figures\/decals\/(?:emm_base_beard_b\/specular|emm_base_hacc_02\/tint|emm_base_hacc_eyepatch_01\/(?:specular|tint))\//.test(
        response.url,
      ),
  );
  const result = {
    route: page.url(),
    activeRenderer: await page
      .locator('.gear-preview__scene-viewport [data-renderer-model]')
      .getAttribute('data-renderer'),
    sameLookDialog: dialogOpened,
    escapeClosesDialog: !(await dialog.isVisible()),
    focusReturned,
    helmItems: helmetItems,
    helmetLinks,
    downloadName: downloaded.name,
    downloadContainsWornAndAlternatives:
      downloaded.text.includes('Worn: Sovereign Casque of the Savior') &&
      helmetItems.length > 1,
    responsiveWidths,
    pageErrors,
    consoleErrors,
    knownConsoleErrors,
    failedRequests,
    failedResponses,
    unexpectedConsoleErrors,
    unexpectedFailedResponses,
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    result.activeRenderer !== 'wartool' ||
    !result.sameLookDialog ||
    !result.downloadContainsWornAndAlternatives ||
    pageErrors.length ||
    unexpectedConsoleErrors.length ||
    failedRequests.length ||
    unexpectedFailedResponses.length ||
    responsiveWidths.some(
      (size) =>
        size.dialog > size.viewport || size.contentWidth > size.clientWidth,
    ) ||
    !result.escapeClosesDialog ||
    !result.focusReturned
  ) {
    process.exitCode = 2;
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
