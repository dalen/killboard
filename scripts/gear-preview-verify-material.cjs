const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
  const errors = [];
  const runtimeErrors = [];
  const failedModels = [];
  const failedResponses = [];
  page.on('pageerror', (error) => { runtimeErrors.push({ message: error.message, stack: error.stack }); errors.push(error.message); });
  page.on('console', async (message) => {
    if (message.type() === 'error') {
      const details = await Promise.all(message.args().map((argument) => argument.evaluate((value) =>
        value instanceof Error ? value.stack : typeof value === 'string' ? value : String(value)).catch(() => '[unserializable console arg]')));
      const entry = { text: message.text(), location: message.location(), details };
      if (!errors.some((existing) => JSON.stringify(existing) === JSON.stringify(entry))) errors.push(entry);
    }
  });
  page.on('requestfailed', (request) => {
    if (/assets\.warol\.net\/live\/(?:art\/figures|npcs)\//i.test(request.url())) {
      failedModels.push({ url: request.url(), failure: request.failure()?.errorText });
    }
  });
  page.on('response', (response) => {
    if (response.status() >= 400) failedResponses.push({ status: response.status(), url: response.url() });
  });

  await page.goto('http://127.0.0.1:4176/character/645193/gear-preview#gearpreview=animate=0', {
    waitUntil: 'domcontentloaded',
    timeout: 45_000,
  });
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  await canvas.waitFor({ state: 'visible', timeout: 30_000 });
  await page.getByLabel('Animate').uncheck().catch(() => {});
  await page.waitForTimeout(6_000);

  const rendered = await canvas.evaluate((element) => {
    const gl = element.getContext('webgl2') || element.getContext('webgl');
    if (!gl) return { context: false };
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    const pixels = new Uint8Array(element.width * element.height * 4);
    gl.finish();
    gl.readPixels(0, 0, element.width, element.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    let hash = 2166136261;
    let visiblePixels = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] || pixels[i + 1] || pixels[i + 2]) visiblePixels++;
      hash = Math.imul(hash ^ pixels[i], 16777619);
      hash = Math.imul(hash ^ pixels[i + 1], 16777619);
      hash = Math.imul(hash ^ pixels[i + 2], 16777619);
    }
    return {
      context: true,
      renderer: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      vendor: debug ? gl.getParameter(debug.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
      width: element.width,
      height: element.height,
      visiblePixels,
      hash: hash >>> 0,
    };
  });
  const screenshot = 'C:/Users/Trevor/AppData/Local/Temp/gear-preview-material-fidelity.png';
  await page.screenshot({ path: screenshot, fullPage: true });
  const modelRequests = await page.evaluate(() => performance.getEntriesByType('resource')
    .map((entry) => entry.name)
    .filter((url) => /assets\.warol\.net\/live\/(?:art\/figures|npcs)\/.*\.glb/i.test(url)));
  const armourModels = modelRequests.filter((url) => /\/art\/figures\/(?!base_(?:body|head|hair))/.test(url));
  const shaderErrors = errors.filter((message) => /shader|program|webgl.*error|failed to compile/i.test(typeof message === 'string' ? message : message.text));
  const updateDepthErrors = errors.filter((message) => /Maximum update depth exceeded/i.test(typeof message === 'string' ? message : message.text));

  const result = { route: page.url(), rendered, screenshot, modelRequests, armourModels, errors, runtimeErrors, failedResponses, failedModels, shaderErrors, updateDepthErrors };
  console.log(JSON.stringify(result, null, 2));
  if (!rendered.context || rendered.visiblePixels < 1000 || !armourModels.length || shaderErrors.length || updateDepthErrors.length || failedModels.length) process.exitCode = 2;
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
