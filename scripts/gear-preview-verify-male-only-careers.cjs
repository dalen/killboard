const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const cases = [
  {
    career: 'SLAYER',
    modelId: '1001',
    skeleton: 'dwm_skeleton',
    showSexControl: true,
  },
  {
    career: 'BLACK_ORC',
    modelId: '1003',
    skeleton: 'orm_skeleton',
    showSexControl: false,
  },
  {
    career: 'CHOPPA',
    modelId: '1003',
    skeleton: 'orm_skeleton',
    showSexControl: false,
  },
  {
    career: 'SHAMAN',
    modelId: '1004',
    skeleton: 'gom_skeleton',
    showSexControl: false,
  },
  {
    career: 'SQUIG_HERDER',
    modelId: '1004',
    skeleton: 'gom_skeleton',
    showSexControl: false,
  },
  {
    career: 'CHOSEN',
    modelId: '1009',
    skeleton: 'cwm_skeleton',
    showSexControl: true,
  },
  {
    career: 'MARAUDER',
    modelId: '1009',
    skeleton: 'cwm_skeleton',
    showSexControl: true,
  },
];
const knownUnavailableAssetPaths = [
  '/figures/dw_base_hair_sl_c_01/dwm.glb',
  '/figures/decals/dwm_base_beard_c/specular/dwm_base_beard_c_spec_01.png',
  '/figures/decals/gom_base_hacc_06/tint/gom_base_hacc_06_tint_01.png',
  '/figures/decals/gom_base_ears_07/specular/gom_base_ears_07_spec_01.png',
  '/figures/decals/gom_base_teef_c/specular/gom_base_teef_c_spec_01.png',
  '/figures/decals/gom_base_hacc_03/tint/gom_base_hacc_03_tint_01.png',
  '/figures/decals/gom_base_ears_12/specular/gom_base_ears_12_spec_01.png',
  '/figures/decals/gom_base_teef_a/specular/gom_base_teef_a_spec_01.png',
  '/figures/decals/cmm_base_hacc_02/tint/cmm_base_hacc_01_tint_01.png',
];
const knownHairGeometryError = '/figures/dw_base_hair_sl_c_01/dwm.glb';

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const consoleErrors = [];
  const graphQLErrors = [];
  const failedRequests = [];
  const badResponses = [];
  const npcResponses = [];
  const npcRequests = [];
  const apiItems = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('requestfailed', (request) =>
    failedRequests.push({
      url: request.url(),
      error: request.failure()?.errorText,
    }),
  );
  page.on('request', (request) => {
    if (/\/npcs\/[^/?]+\.glb(?:\?|$)/i.test(request.url()))
      npcRequests.push(request.url());
  });
  page.on('response', async (response) => {
    const url = response.url();
    if (response.status() >= 400)
      badResponses.push({ url, status: response.status() });
    const model = url.match(/\/npcs\/(\d+)\.glb(?:\?|$)/i);
    if (model) npcResponses.push({ id: model[1], status: response.status() });
    if (!url.includes('/graphql')) return;
    try {
      const payload = await response.json();
      for (const result of Array.isArray(payload) ? payload : [payload]) {
        graphQLErrors.push(
          ...(result.errors ?? []).map((error) => error.message),
        );
        apiItems.push(...(result.data?.items?.nodes ?? []));
      }
    } catch {
      /* Ignore non-JSON GraphQL traffic. */
    }
  });

  await page.goto(
    `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`,
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  await canvas.waitFor({ state: 'visible', timeout: 60_000 });
  const results = [];
  for (const testCase of cases) {
    await page.locator('#gear-career').selectOption(testCase.career);
    await page.waitForFunction(
      (career) => {
        const select = document.querySelector('#gear-career');
        const radios = [
          ...document.querySelectorAll('input[name="gear-body"]'),
        ];
        const sexControl = document.querySelector('.gear-preview__sex-control');
        const looksPanel = document.querySelector('.gear-preview__looks-panel');
        const body =
          [...document.querySelectorAll('.gear-preview__slot-select')]
            .find((button) =>
              button.getAttribute('aria-label')?.startsWith('Body:'),
            )
            ?.getAttribute('aria-label') ?? '';
        const greenskin = [
          'BLACK_ORC',
          'CHOPPA',
          'SHAMAN',
          'SQUIG_HERDER',
        ].includes(career);
        const genderValid = greenskin
          ? !sexControl && radios.length === 0
          : sexControl &&
            radios.length === 2 &&
            radios[0].checked &&
            !radios[0].disabled &&
            radios[1].disabled;
        return (
          select?.value === career &&
          genderValid &&
          looksPanel?.dataset.gender === '1' &&
          body.startsWith('Body:') &&
          !body.includes('Empty')
        );
      },
      testCase.career,
      { timeout: 90_000 },
    );
    await page.waitForTimeout(1_000);
    const gender = await page
      .locator('input[name="gear-body"]')
      .evaluateAll((radios) =>
        radios.map((radio) => ({
          checked: radio.checked,
          disabled: radio.disabled,
        })),
      );
    const sexControlVisible =
      (await page.locator('.gear-preview__sex-control').count()) > 0;
    const bodyLabel = await page
      .locator('.gear-preview__slot-select')
      .evaluateAll((buttons) =>
        buttons
          .map((button) => button.getAttribute('aria-label') ?? '')
          .find((label) => label.startsWith('Body:')),
      );
    const scene = await canvas.evaluate((element) => {
      const fiberKey = Object.keys(element).find((key) =>
        key.startsWith('__reactFiber$'),
      );
      let fiber = fiberKey ? element[fiberKey] : null;
      const rendererStates = [];
      while (fiber) {
        let hook = fiber.memoizedState;
        while (hook) {
          const candidate = hook.memoizedState?.current;
          if (candidate?.scene?.isScene && candidate.gl?.isWebGLRenderer)
            rendererStates.push(candidate);
          hook = hook.next;
        }
        fiber = fiber.return;
      }
      const state = rendererStates[0];
      if (!state) return { error: 'R3F scene state not found' };
      const components = [];
      const pendingFibers = fiberKey ? [element[fiberKey]] : [];
      const seenFibers = new Set();
      while (pendingFibers.length) {
        const current = pendingFibers.pop();
        if (!current || seenFibers.has(current)) continue;
        seenFibers.add(current);
        const name =
          typeof current.type === 'function'
            ? (current.type.displayName ?? current.type.name)
            : '';
        const props = current.memoizedProps;
        if (
          name?.includes('CharacterModel') ||
          name?.includes('NpcModel') ||
          name?.includes('Npc')
        ) {
          components.push({
            name,
            modelId: props?.modelId,
            body: props?.body,
            career:
              typeof props?.career === 'string' ? props.career : undefined,
          });
        }
        if (current.child) pendingFibers.push(current.child);
        if (current.sibling) pendingFibers.push(current.sibling);
      }
      state.scene.updateMatrixWorld(true);
      let meshCount = 0;
      state.scene.traverse((object) => {
        if (object.isMesh && object.geometry?.attributes?.position) meshCount++;
      });
      const context = state.gl.getContext();
      const rendererInfo = context.getExtension('WEBGL_debug_renderer_info');
      return {
        meshCount,
        components,
        renderer: rendererInfo
          ? context.getParameter(rendererInfo.UNMASKED_RENDERER_WEBGL)
          : context.getParameter(context.RENDERER),
      };
    });
    const screenshot = path.join(
      os.tmpdir(),
      `gear-preview-male-only-${testCase.career.toLowerCase()}.png`,
    );
    await canvas.screenshot({ path: screenshot });
    const pageScreenshot = path.join(
      os.tmpdir(),
      `gear-preview-male-only-${testCase.career.toLowerCase()}-controls.png`,
    );
    await page.screenshot({ path: pageScreenshot });
    results.push({
      ...testCase,
      gender,
      sexControlVisible,
      bodyLabel,
      scene,
      screenshot,
      pageScreenshot,
    });
  }

  await page.locator('#gear-career').selectOption('BLACK_ORC');
  await page.waitForFunction(
    () =>
      document.querySelector('#gear-career')?.value === 'BLACK_ORC' &&
      !document.querySelector('.gear-preview__sex-control') &&
      document.querySelector('.gear-preview__looks-panel')?.dataset.gender ===
        '1',
  );
  const responsive = [];
  for (const viewport of [
    { width: 1024, height: 900 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await page.waitForTimeout(250);
    const layout = await page.evaluate(() => ({
      viewportWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      sexControlVisible: !!document.querySelector('.gear-preview__sex-control'),
      selectedCareer: document.querySelector('#gear-career')?.value ?? '',
    }));
    const screenshot = path.join(
      os.tmpdir(),
      `gear-preview-male-only-${viewport.width}.png`,
    );
    await page.screenshot({ path: screenshot });
    responsive.push({ ...viewport, ...layout, screenshot });
  }

  const unavailableAssets = badResponses.filter(
    (response) =>
      response.status === 404 &&
      knownUnavailableAssetPaths.some((path) => response.url.endsWith(path)),
  );
  const unexpectedBadResponses = badResponses.filter(
    (response) => !unavailableAssets.includes(response),
  );
  const unexpectedPageErrors = pageErrors.filter(
    (message) => !message.includes(knownHairGeometryError),
  );
  const expectedReactWarnings = consoleErrors.filter(
    (message) =>
      message.includes('Accessing element.ref was removed in React 19') ||
      (message.includes(
        'Each child in a list should have a unique "key" prop',
      ) &&
        message.includes('CharacterItemPopup')),
  );
  const result = {
    results,
    responsive,
    npcRequests,
    npcResponses,
    pageErrors,
    consoleErrors,
    expectedReactWarnings,
    graphQLErrors,
    failedRequests,
    unavailableAssets,
    unexpectedBadResponses,
    unexpectedPageErrors,
  };
  console.log(JSON.stringify(result, null, 2));
  const successfulNpcIds = new Set(
    npcResponses
      .filter((entry) => entry.status === 200)
      .map((entry) => entry.id),
  );
  const valid =
    results.length === cases.length &&
    results.every((entry) => {
      const controlState = entry.showSexControl
        ? entry.sexControlVisible &&
          entry.gender.length === 2 &&
          entry.gender[0].checked &&
          !entry.gender[0].disabled &&
          !entry.gender[1].checked &&
          entry.gender[1].disabled
        : !entry.sexControlVisible && entry.gender.length === 0;
      return (
        controlState &&
        entry.bodyLabel &&
        entry.scene.meshCount > 0 &&
        entry.scene.renderer.includes('NVIDIA') &&
        successfulNpcIds.has(entry.modelId)
      );
    });
  const generic404ConsoleErrors = consoleErrors.filter((message) =>
    /Failed to load resource: the server responded with a status of 404/.test(
      message,
    ),
  );
  const unexpectedConsoleErrors = consoleErrors.filter(
    (message) =>
      !/Failed to load resource: the server responded with a status of 404/.test(
        message,
      ) && !expectedReactWarnings.includes(message),
  );
  if (
    !valid ||
    unexpectedPageErrors.length ||
    unexpectedConsoleErrors.length ||
    generic404ConsoleErrors.length !== unavailableAssets.length ||
    unavailableAssets.length !== badResponses.length ||
    graphQLErrors.length ||
    failedRequests.length ||
    unexpectedBadResponses.length ||
    responsive.some(
      (entry) =>
        entry.documentWidth !== entry.viewportWidth ||
        entry.selectedCareer !== 'BLACK_ORC' ||
        entry.sexControlVisible,
    )
  ) {
    throw new Error(
      'One-sex career radio/body/model verification or browser/network checks failed',
    );
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
