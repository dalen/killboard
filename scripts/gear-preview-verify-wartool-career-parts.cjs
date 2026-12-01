const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const origin = process.env.GEAR_PREVIEW_ORIGIN ?? 'http://127.0.0.1:4192';
const captureDir =
  process.env.GEAR_PREVIEW_CAPTURE_DIR ?? 'C:/Users/Trevor/AppData/Local/Temp';
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

withGearPreviewBrowser(async (browser) => {
  const context = await browser.newContext({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  const errors = [];
  const failed = [];
  const httpErrors = [];
  const figureRequests = [];
  const npcModels = [];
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
    const npc = url.match(/\/npcs\/(\d+)\.glb/i);
    if (npc) npcModels.push({ id: Number(npc[1]), status: response.status() });
    if (response.status() >= 400)
      httpErrors.push(`${response.status()} ${url}`);
  });

  try {
    await page.goto(
      `${origin}/character/645193/gear-preview#gearpreview=animate=0`,
      {
        waitUntil: 'domcontentloaded',
        timeout: 45_000,
      },
    );
    const canvas = page.locator('.gear-preview__scene-viewport canvas');
    await canvas.waitFor({ state: 'visible', timeout: 60_000 });
    await page
      .locator('#gear-career')
      .waitFor({ state: 'visible', timeout: 30_000 });
    await wait(2_500);

    const mapping = await page.evaluate(async () => {
      const figures = await (
        await fetch('https://assets.warol.net/live/art/figures/index.json')
      ).json();
      const { wornPart, paintedPart } =
        await import('/src/components/character/wartool/npcAssets.ts');
      const modelIds = [8196, 8193, 8198, 7186, 8195, 8197, 7190];
      return Object.fromEntries(
        modelIds.map((id) => [
          id,
          {
            mapped:
              wornPart(figures, id, 'emm_skeleton', '10') ??
              paintedPart(figures, id, 'emm_skeleton', '10'),
            generic:
              wornPart(figures, id, 'emm_skeleton') ??
              paintedPart(figures, id, 'emm_skeleton'),
          },
        ]),
      );
    });
    const expected = {
      8196: 'em_armor_kn_06_gloves',
      8193: 'em_armor_kn_06_belt',
      8198: 'em_helm_kn_06',
      7186: 'em_armor_kn_06_body',
      8195: 'em_armor_kn_06_boots',
      8197: 'em_armor_kn_06_shoulder',
      7190: 'em_cloak_kn_06',
    };
    for (const [id, part] of Object.entries(expected)) {
      if (
        mapping[id].mapped?.part !== part ||
        mapping[id].mapped?.body !== 'emm'
      ) {
        throw new Error(
          `Career FigurePart mapping mismatch for ${id}: ${JSON.stringify(mapping[id])}`,
        );
      }
      if (
        !['7186', '7190'].includes(id) &&
        mapping[id].generic?.part === part
      ) {
        throw new Error(
          `Career mapping was not distinguished from generic mapping for ${id}`,
        );
      }
    }

    await page.screenshot({
      path: `${captureDir}/gear-preview-wartool-career-parts-front.png`,
      fullPage: false,
    });
    const stage = await page
      .locator('.gear-preview__scene-viewport')
      .boundingBox();
    if (!stage)
      throw new Error('Gear Preview viewport disappeared before rear capture');
    await page.mouse.move(
      stage.x + stage.width * 0.7,
      stage.y + stage.height * 0.5,
    );
    await page.mouse.down();
    await page.mouse.move(
      stage.x + stage.width * 0.1,
      stage.y + stage.height * 0.5,
      { steps: 12 },
    );
    await page.mouse.up();
    await wait(900);
    await page.screenshot({
      path: `${captureDir}/gear-preview-wartool-career-parts-rear.png`,
      fullPage: false,
    });

    if (!npcModels.some(({ id, status }) => id === 1005 && status === 200)) {
      throw new Error(
        `Knight did not load its published player-body model 1005: ${JSON.stringify(npcModels)}`,
      );
    }

    const gl = await canvas.evaluate((element) => {
      const context =
        element.getContext('webgl2') || element.getContext('webgl');
      const debug = context?.getExtension('WEBGL_debug_renderer_info');
      return context
        ? {
            version: context.getParameter(context.VERSION),
            renderer: context.getParameter(context.RENDERER),
            unmaskedRenderer: debug
              ? context.getParameter(debug.UNMASKED_RENDERER_WEBGL)
              : 'unavailable',
          }
        : null;
    });
    if (!gl) throw new Error('WebGL context unavailable');
    const knightFigureRequests = figureRequests.filter(
      ({ part, body, status }) =>
        status < 400 &&
        body === 'emm' &&
        /^em_(?:armor|helm|cloak)_kn_06/.test(part),
    );
    if (knightFigureRequests.length === 0)
      throw new Error(
        `No Knight career-specific figure geometry loaded: ${JSON.stringify(figureRequests)}`,
      );
    if (errors.length || failed.length)
      throw new Error(
        `Browser errors=${JSON.stringify(errors)} failed=${JSON.stringify(failed)}`,
      );
    console.log(
      JSON.stringify(
        {
          mapping,
          knightFigureRequests,
          npcModels,
          gl,
          httpErrors,
          screenshots: [
            `${captureDir}/gear-preview-wartool-career-parts-front.png`,
            `${captureDir}/gear-preview-wartool-career-parts-rear.png`,
          ],
        },
        null,
        2,
      ),
    );
  } finally {
    await context.close();
  }
});
