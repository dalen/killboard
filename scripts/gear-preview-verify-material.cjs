const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const origin = process.env.GEAR_PREVIEW_ORIGIN ?? 'http://127.0.0.1:4176';
const renderer = 'wartool';
const screenshotRoot =
  process.env.GEAR_PREVIEW_CAPTURE_DIR ?? 'C:/Users/Trevor/AppData/Local/Temp';
const captureTag = process.env.GEAR_PREVIEW_CAPTURE_TAG ?? 'current';

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  const runtimeErrors = [];
  const failedModels = [];
  const failedResponses = [];
  const modelResponses = [];
  page.on('pageerror', (error) => {
    runtimeErrors.push({ message: error.message, stack: error.stack });
    errors.push(error.message);
  });
  page.on('console', async (message) => {
    if (message.type() === 'error') {
      const details = await Promise.all(
        message
          .args()
          .map((argument) =>
            argument
              .evaluate((value) =>
                value instanceof Error
                  ? value.stack
                  : typeof value === 'string'
                    ? value
                    : String(value),
              )
              .catch(() => '[unserializable console arg]'),
          ),
      );
      const entry = {
        text: message.text(),
        location: message.location(),
        details,
      };
      if (
        !errors.some(
          (existing) => JSON.stringify(existing) === JSON.stringify(entry),
        )
      )
        errors.push(entry);
    }
  });
  page.on('requestfailed', (request) => {
    if (
      /assets\.warol\.net\/live\/(?:art\/figures|npcs)\//i.test(request.url())
    ) {
      failedModels.push({
        url: request.url(),
        failure: request.failure()?.errorText,
      });
    }
  });
  page.on('response', (response) => {
    if (response.status() >= 400)
      failedResponses.push({ status: response.status(), url: response.url() });
    if (
      /assets\.warol\.net\/live\/(?:art\/figures|npcs)\/.*\.glb/i.test(
        response.url(),
      )
    )
      modelResponses.push({ status: response.status(), url: response.url() });
  });

  await page.goto(
    `${origin}/character/645193/gear-preview#gearpreview=animate=0`,
    {
      waitUntil: 'domcontentloaded',
      timeout: 45_000,
    },
  );
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  await canvas.waitFor({ state: 'visible', timeout: 30_000 });
  await page
    .getByLabel('Animate')
    .uncheck()
    .catch(() => {});
  await page.waitForTimeout(6_000);

  const canvasPng = await canvas.screenshot();
  const rendered = await page.evaluate(
    async (dataUrl) => {
      const element = document.querySelector(
        '.gear-preview__scene-viewport canvas',
      );
      const gl = element?.getContext('webgl2') || element?.getContext('webgl');
      if (!gl) return { context: false };
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      const image = new Image();
      image.src = dataUrl;
      await image.decode();
      const sample = document.createElement('canvas');
      sample.width = image.width;
      sample.height = image.height;
      const context = sample.getContext('2d');
      context.drawImage(image, 0, 0);
      const pixels = context.getImageData(
        0,
        0,
        sample.width,
        sample.height,
      ).data;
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
        readback: true,
        renderer: debug
          ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)
          : gl.getParameter(gl.RENDERER),
        vendor: debug
          ? gl.getParameter(debug.UNMASKED_VENDOR_WEBGL)
          : gl.getParameter(gl.VENDOR),
        width: image.width,
        height: image.height,
        visiblePixels,
        hash: hash >>> 0,
      };
    },
    `data:image/png;base64,${canvasPng.toString('base64')}`,
  );
  const screenshot = `${screenshotRoot}/gear-preview-material-fidelity-${renderer}-${captureTag}-front.png`;
  await page.screenshot({ path: screenshot, fullPage: true });
  const bounds = await canvas.boundingBox();
  const x = bounds.x + bounds.width / 2;
  const y = bounds.y + bounds.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + bounds.height / 2, y, { steps: 24 });
  await page.mouse.up();
  await page.waitForTimeout(1400);
  const rearScreenshot = `${screenshotRoot}/gear-preview-material-fidelity-${renderer}-${captureTag}-rear.png`;
  await page.screenshot({ path: rearScreenshot, fullPage: true });
  const modelRequests = [
    ...new Set(
      modelResponses
        .filter((response) => response.status === 200)
        .map((response) => response.url),
    ),
  ];
  const armourModels = modelRequests.filter((url) =>
    /\/art\/figures\/(?!base_(?:body|head|hair))/.test(url),
  );
  const shaderErrors = errors.filter((message) =>
    /shader|program|webgl.*error|failed to compile/i.test(
      typeof message === 'string' ? message : message.text,
    ),
  );
  const updateDepthErrors = errors.filter((message) =>
    /Maximum update depth exceeded/i.test(
      typeof message === 'string' ? message : message.text,
    ),
  );

  const result = {
    route: page.url(),
    renderer,
    rendered,
    screenshots: { front: screenshot, rear: rearScreenshot },
    modelRequests,
    modelResponses,
    armourModels,
    errors,
    runtimeErrors,
    failedResponses,
    failedModels,
    shaderErrors,
    updateDepthErrors,
  };
  console.log(JSON.stringify(result, null, 2));
  if (
    !rendered.context ||
    rendered.visiblePixels < 1000 ||
    !armourModels.length ||
    shaderErrors.length ||
    updateDepthErrors.length ||
    failedModels.length
  )
    process.exitCode = 2;
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
