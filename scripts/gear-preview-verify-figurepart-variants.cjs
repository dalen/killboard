const assert = require('node:assert/strict');
const fs = require('node:fs');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const origin = process.env.GEAR_PREVIEW_ORIGIN ?? 'http://127.0.0.1:4192';
const output =
  process.env.GEAR_PREVIEW_CAPTURE_DIR ?? 'C:/Users/Trevor/AppData/Local/Temp';
const variants = JSON.parse(
  fs.readFileSync('public/gear-preview/figure-part-variants.v1.json', 'utf8'),
);
assert.equal(variants.parts['hat_pirate_22_01.figpart'], 8);
assert.equal(variants.parts['hat_pirate_19_01.figpart'], 8);

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  const failures = [];
  const responses = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('requestfailed', (request) =>
    failures.push(
      `${request.url()} :: ${request.failure()?.errorText ?? 'failed'}`,
    ),
  );
  page.on('response', (response) => {
    if (
      /\/art\/figures\/(hat_pirate_22_01\/hem|base_hair_h_01\/hem)\.glb/i.test(
        response.url(),
      )
    )
      responses.push({ status: response.status(), url: response.url() });
  });
  try {
    await page.goto(
      `${origin}/character/645193/gear-preview#gearpreview=animate=0`,
      { waitUntil: 'domcontentloaded', timeout: 45_000 },
    );
    await page
      .locator('.gear-preview__scene-viewport canvas')
      .waitFor({ state: 'visible', timeout: 60_000 });
    const mounted = await page.evaluate(
      async ({ output, outputDir }) => {
        const [
          reactModule,
          reactDomModule,
          { NpcModelView },
          appearanceResponse,
          dyeResponse,
          stringResponse,
          variantResponse,
          { resolveGearPreviewHairGeometry, resolveGearPreviewHairState },
        ] = await Promise.all([
          import('/node_modules/.vite/deps/react.js'),
          import('/node_modules/.vite/deps/react-dom_client.js'),
          import('/src/components/character/wartool/NpcModelView.tsx'),
          fetch('/gear-preview/figleaf-appearance.json').then((r) => r.json()),
          fetch('/gear-preview/figleaf-dye-data.json').then((r) => r.json()),
          fetch('/gear-preview/figleaf-switch-strings.json').then((r) =>
            r.json(),
          ),
          fetch('/gear-preview/figure-part-variants.v1.json').then((r) =>
            r.json(),
          ),
          import('/src/components/character/GearPreview.tsx'),
        ]);
        const { createElement } = reactModule.default;
        const { createRoot } = reactDomModule.default;
        const appearance = appearanceResponse;
        const emptyDyes = { tintSets: [] };
        const figurePart = 'hat_pirate_22_01';
        const sourceRequest = variantResponse.parts[`${figurePart}.figpart`];
        const state = resolveGearPreviewHairState(
          [[figurePart, { body: 'hem', equipSlot: 'HELM' }]],
          () => sourceRequest,
        );
        const facialParts = ['base_head_a_01', 'base_hair_h_01'];
        const selection = resolveGearPreviewHairGeometry(
          facialParts,
          state,
          'hem',
          { base_hair_h_01: ['hem'] },
        );
        const locations = { base_head_a_01: [20, 22], base_hair_h_01: [23] };
        const parts = selection.parts.map((part) => ({
          part,
          locations: locations[part] ?? [],
        }));
        const decided = [...new Set([20, 22, 23, 24])];
        const fullLook = {
          decided,
          parts: facialParts.map((part) => ({
            part,
            locations: locations[part] ?? [],
          })),
          figure: [],
          body: { race: 4, gender: 1, skeleton: 'hem_skeleton' },
        };
        const equippedLook = { ...fullLook, parts };
        const rootNode = document.createElement('div');
        rootNode.id = 'figurepart-variant-render';
        rootNode.style.cssText = `position:fixed;inset:40px;background:#141414;z-index:99999;width:1500px;height:900px`;
        document.body.appendChild(rootNode);
        const root = createRoot(rootNode);
        const shared = {
          creatureModelId: 1010,
          careerId: '18',
          height: 900,
          appearance,
          dyes: emptyDyes,
          strings: stringResponse,
        };
        root.render(
          createElement(
            'div',
            {
              style: {
                display: 'grid',
                gridTemplateColumns: '1fr 1fr 1fr',
                width: '100%',
                height: '100%',
              },
            },
            createElement(NpcModelView, {
              ...shared,
              look: fullLook,
              wornModels: [],
            }),
            createElement(NpcModelView, {
              ...shared,
              look: fullLook,
              wornModels: [{ modelId: 12278, slot: 22 }],
            }),
            createElement(NpcModelView, {
              ...shared,
              look: equippedLook,
              wornModels: [{ modelId: 12278, slot: 22 }],
            }),
          ),
        );
        window.__gearPreviewVariantTest = {
          sourceRequest,
          state,
          selection,
          figurePart,
          itemModelId: 12278,
          hairPart: 'base_hair_h_01',
          hairSelectedBeforeAndAfterResolution:
            facialParts.includes('base_hair_h_01'),
          cases: [
            'bare with selected hair',
            'hat with full hair geometry',
            'hat after requested none state',
          ],
        };
        return window.__gearPreviewVariantTest;
      },
      { output: 'unused', outputDir: output },
    );
    const testCanvas = page.locator('#figurepart-variant-render canvas');
    await testCanvas.nth(2).waitFor({ state: 'visible', timeout: 60_000 });
    await page.waitForTimeout(1800);
    const frontScreenshot = `${output}/gear-preview-figurepart-7260-rendered-none-front.png`;
    const renderRoot = page.locator('#figurepart-variant-render');
    await renderRoot.screenshot({ path: frontScreenshot });
    for (const index of [0, 1, 2]) {
      const box = await testCanvas.nth(index).boundingBox();
      const startX = box.x + box.width / 2;
      const startY = box.y + box.height / 2;
      await page.mouse.move(startX, startY);
      await page.mouse.down();
      await page.mouse.move(startX + box.width, startY, { steps: 24 });
      await page.mouse.up();
    }
    await page.waitForTimeout(700);
    const backScreenshot = `${output}/gear-preview-figurepart-7260-hat-with-selected-hair-back.png`;
    await renderRoot.screenshot({ path: backScreenshot });
    const result = await page.evaluate(() => window.__gearPreviewVariantTest);
    assert.equal(result.sourceRequest, 8);
    assert.equal(result.state, 'none');
    assert.equal(result.selection.suppressHair, true);
    assert.equal(result.selection.parts.includes('base_hair_h_01'), false);
    assert.equal(result.figurePart, 'hat_pirate_22_01');
    assert.equal(result.hairSelectedBeforeAndAfterResolution, true);
    assert.ok(
      responses.some(
        (entry) =>
          entry.status === 200 &&
          entry.url.includes('hat_pirate_22_01/hem.glb'),
      ),
      `the exact item must load as a visible worn FigurePart; got ${JSON.stringify(responses)}`,
    );
    assert.ok(
      responses.some(
        (entry) =>
          entry.status === 200 && entry.url.includes('base_hair_h_01/hem.glb'),
      ),
      `the selected hair must render in the bare comparison; got ${JSON.stringify(responses)}`,
    );
    assert.deepEqual(errors, []);
    if (
      failures.some((failure) =>
        /hat_pirate_22_01|base_hair_h_01/i.test(failure),
      )
    )
      throw new Error(
        `Selected hair/helm asset failed: ${failures.join('; ')}`,
      );
    console.log(
      JSON.stringify(
        {
          figurePart: {
            id: 7260,
            name: 'hat_pirate_22_01.figpart',
            requestedVariants: result.sourceRequest,
          },
          resolvedState: result.state,
          item: {
            modelId: result.itemModelId,
            name: "Lothern Sea Ranger's Maskhelm",
          },
          selectedHairGeometryRemovedWhilePreservingBareSelection: true,
          renderedCases: result.cases,
          renderedScreenshots: { front: frontScreenshot, back: backScreenshot },
          modelResponses: responses,
          pageErrors: errors,
          requestFailures: failures,
        },
        null,
        2,
      ),
    );
  } finally {
    await page.context().close();
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
