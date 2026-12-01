const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');
const origin = process.env.GEAR_PREVIEW_ORIGIN ?? 'http://127.0.0.1:4192';

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const responses = [];
  page.on('response', (response) => {
    if (
      /assets\.warol\.net\/live\/(?:art\/figures|npcs)\//i.test(response.url())
    )
      responses.push({ status: response.status(), url: response.url() });
  });
  await page.goto(
    `${origin}/character/645193/gear-preview#gearpreview=animate=0`,
    { waitUntil: 'domcontentloaded' },
  );
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 60_000 });
  await page.locator('#gear-career').selectOption('ZEALOT');
  await page.locator('input[name="gear-body"]').nth(1).check();
  await page.waitForFunction(
    () =>
      document.querySelector('.gear-preview__looks-panel')?.dataset.career ===
        'ZEALOT' &&
      document.querySelector('.gear-preview__looks-panel')?.dataset.gender ===
        '2',
  );
  await page
    .getByRole('button', { name: 'Clear equipment', exact: true })
    .click();
  await page
    .getByRole('status')
    .filter({ hasText: 'Cleared all equipment slots.' })
    .waitFor();
  await page.waitForTimeout(4000);
  const runtime = await page.evaluate(() => {
    const canvas = document.querySelector(
      '.gear-preview__scene-viewport canvas',
    );
    const fibers = [];
    let fiber = Object.values(canvas ?? {}).find(
      (value) =>
        value &&
        typeof value === 'object' &&
        (value.return !== undefined || value.memoizedProps !== undefined),
    );
    if (!fiber) {
      const key = Object.keys(canvas ?? {}).find((name) =>
        name.startsWith('__reactFiber$'),
      );
      fiber = key ? canvas[key] : null;
    }
    for (let count = 0; fiber && count < 35; count++, fiber = fiber.return) {
      const props = fiber.memoizedProps;
      fibers.push({
        type:
          typeof fiber.type === 'function'
            ? fiber.type.displayName || fiber.type.name
            : typeof fiber.type === 'string'
              ? fiber.type
              : fiber.type?.displayName ||
                fiber.type?.name ||
                typeof fiber.type,
        props: props && typeof props === 'object' ? Object.keys(props) : [],
        values: ['playerBaseBody', 'creatureModelId', 'careerId', 'look']
          .filter((key) => props?.[key] !== undefined)
          .map((key) => [
            key,
            typeof props[key] === 'object'
              ? key === 'look'
                ? {
                    body: props[key]?.body,
                    gender: props[key]?.gender,
                    artId: props[key]?.art?.artId,
                    figures: props[key]?.figure?.uses?.length,
                  }
                : props[key]
              : props[key],
          ]),
      });
      for (const [key, value] of Object.entries(props ?? {})) {
        if (key === 'scene' && value?.traverse) {
          const meshes = [];
          value.traverse((node) => {
            if (node.isMesh || node.isSkinnedMesh)
              meshes.push({
                name: node.name,
                type: node.type,
                visible: node.visible,
                vertices: node.geometry?.attributes?.position?.count ?? 0,
                material: (Array.isArray(node.material)
                  ? node.material
                  : [node.material]
                ).map((material) => ({
                  name: material?.name,
                  type: material?.type,
                  map: material?.map?.name ?? null,
                  mapImage: material?.map?.image
                    ? [material.map.image.width, material.map.image.height]
                    : null,
                })),
              });
          });
          fibers[fibers.length - 1].sceneMeshes = meshes;
        }
      }
    }
    return {
      canvas: {
        width: canvas?.width,
        height: canvas?.height,
        keys: Object.keys(canvas ?? {}),
      },
      fibers,
    };
  });
  console.log(JSON.stringify({ runtime, responses }, null, 2));
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
