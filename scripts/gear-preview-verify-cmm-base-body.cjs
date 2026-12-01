const assert = require('node:assert/strict');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const origin = process.env.GEAR_PREVIEW_ORIGIN ?? 'http://127.0.0.1:4192';
const captureDir =
  process.env.GEAR_PREVIEW_CAPTURE_DIR ?? 'C:/Users/Trevor/AppData/Local/Temp';
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const careers = [
  { id: 'ZEALOT', artId: 18 },
  { id: 'MAGUS', artId: 17 },
];

withGearPreviewBrowser(async (browser) => {
  const context = await browser.newContext({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const results = [];
  const errors = [];
  const failed = [];
  const httpErrors = [];
  const figureRequests = [];

  try {
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('requestfailed', (request) =>
      failed.push(
        `${request.method()} ${request.url()} ${request.failure()?.errorText}`,
      ),
    );
    page.on('response', (response) => {
      const url = response.url();
      const figure = url.match(/\/art\/figures\/([^/]+)\/([^/]+)\.glb/i);
      if (figure)
        figureRequests.push({
          part: figure[1],
          body: figure[2],
          status: response.status(),
        });
      if (response.status() >= 400)
        httpErrors.push(`${response.status()} ${url}`);
    });

    for (const renderer of ['wartool']) {
      await page.goto(
        `${origin}/character/645193/gear-preview#gearpreview=animate=0`,
        {
          waitUntil: 'domcontentloaded',
          timeout: 45_000,
        },
      );
      await page
        .locator('.gear-preview__scene-viewport canvas')
        .waitFor({ state: 'visible', timeout: 60_000 });
      const canvas = page
        .locator('.gear-preview__scene-viewport canvas')
        .last();
      const captureFrontRear = async (name) => {
        const front = `${captureDir}/gear-preview-cmm-${name}-front.png`;
        const rear = `${captureDir}/gear-preview-cmm-${name}-rear.png`;
        await wait(1_000);
        await canvas.screenshot({ path: front });
        const bounds = await canvas.boundingBox();
        assert(bounds, `${name} character canvas is unavailable`);
        const x = bounds.x + bounds.width / 2;
        const y = bounds.y + bounds.height / 2;
        const delta = bounds.height * 0.45;
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + delta, y, { steps: 12 });
        await page.mouse.up();
        await wait(600);
        await canvas.screenshot({ path: rear });
        await page.mouse.move(x + delta, y);
        await page.mouse.down();
        await page.mouse.move(x, y, { steps: 12 });
        await page.mouse.up();
        await wait(600);
        return { front, rear };
      };
      const careerSelect = page.locator('#gear-career');
      await careerSelect.waitFor({ state: 'visible', timeout: 30_000 });

      for (const { id, artId } of careers) {
        await careerSelect.selectOption(id);
        await page.waitForFunction(
          (expected) =>
            document.querySelector('#gear-career')?.value === expected.id &&
            document
              .querySelector('.gear-preview__looks-panel')
              ?.getAttribute('data-art-id') === String(expected.artId),
          { id, artId },
          { timeout: 60_000 },
        );
        await wait(2_000);

        const equipped = await page
          .locator('.gear-preview__slot-select')
          .evaluateAll((buttons) =>
            buttons.map((button) => button.getAttribute('aria-label')),
          );
        assert(
          equipped.some((label) => label && !label.includes('Empty')),
          `${renderer}/${id} did not begin with equipped items`,
        );
        if (renderer === 'wartool' && id === 'ZEALOT') {
          const decalOnlyWarning = await page
            .getByText(
              'Trait parts not in client assets for this body: cm_base_bacc_07',
              { exact: true },
            )
            .count();
          assert.equal(
            decalOnlyWarning,
            0,
            'Known atlas-only Zealot tattoo was reported as missing render geometry',
          );
        }
        const equippedScreenshots = await captureFrontRear(
          `${renderer}-${id.toLowerCase()}-equipped`,
        );

        await page
          .getByRole('button', { name: 'Clear equipment', exact: true })
          .click();
        await wait(2_000);
        const bare = await page
          .locator('.gear-preview__slot-select')
          .evaluateAll((buttons) =>
            buttons.map((button) => button.getAttribute('aria-label')),
          );
        assert(
          bare.length > 0 &&
            bare.every(
              (label) =>
                label?.includes('Empty') &&
                !label.includes('Visual appearance:'),
            ),
          `${renderer}/${id} retained equipment after Clear Equipment: ${JSON.stringify(bare)}`,
        );
        const bareScreenshots = await captureFrontRear(
          `${renderer}-${id.toLowerCase()}-bare`,
        );
        const gl = await canvas.evaluate((element) => {
          const context =
            element.getContext('webgl2') || element.getContext('webgl');
          const debug = context?.getExtension('WEBGL_debug_renderer_info');
          return context
            ? {
                version: context.getParameter(context.VERSION),
                renderer: debug
                  ? context.getParameter(debug.UNMASKED_RENDERER_WEBGL)
                  : context.getParameter(context.RENDERER),
              }
            : null;
        });
        assert(gl, `${renderer}/${id} has no WebGL context`);
        const alerts = await page.locator('[role="alert"]').allTextContents();
        assert.equal(
          alerts.length,
          0,
          `${renderer}/${id} displayed viewer errors: ${JSON.stringify(alerts)}`,
        );
        results.push({
          renderer,
          career: id,
          equipped,
          bare,
          gl,
          equippedScreenshots,
          bareScreenshots,
        });
      }
    }

    for (const { id } of careers) {
      const wartool = results.find(
        (entry) => entry.renderer === 'wartool' && entry.career === id,
      );
      assert(
        wartool,
        `${id} was not checked with the extracted WarTool renderer`,
      );
      assert(
        wartool.equipped.some((label) => label && !label.includes('Empty')),
        `${id} initial equipment was not populated`,
      );
      assert(
        wartool.bare.length > 0 &&
          wartool.bare.every((label) => label?.includes('Empty')),
        `${id} did not clear to an unarmored state`,
      );
    }
    assert(
      figureRequests.some(
        ({ part, body, status }) =>
          part === 'base_body_01' && body === 'cmm' && status === 200,
      ),
      `CMM base FigurePart did not load: ${JSON.stringify(figureRequests)}`,
    );
    assert.equal(errors.length, 0, `Browser errors: ${JSON.stringify(errors)}`);
    assert.equal(
      failed.length,
      0,
      `Failed requests: ${JSON.stringify(failed)}`,
    );
    console.log(
      JSON.stringify(
        { results, figureRequests, httpErrors, errors, failed },
        null,
        2,
      ),
    );
  } finally {
    await context.close();
  }
});
