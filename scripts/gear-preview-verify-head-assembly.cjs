const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');
const fs = require('node:fs');

const origin = process.env.GEAR_PREVIEW_ORIGIN ?? 'http://127.0.0.1:4184';
const output =
  process.env.GEAR_PREVIEW_CAPTURE_DIR ?? 'C:/Users/Trevor/AppData/Local/Temp';
const rendererMode = 'wartool';
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const variantCatalog = JSON.parse(
  fs.readFileSync('public/gear-preview/figure-part-variants.v1.json', 'utf8'),
);

withGearPreviewBrowser(async (browser) => {
  const context = await browser.newContext({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  const errors = [];
  const failed = [];
  const responses = [];
  const consoleMessages = [];
  const jsonRequests = [];
  const geometryLoads = [];
  const geometryReadbacks = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning')
      consoleMessages.push(`${message.type()}: ${message.text()}`);
  });
  page.on('requestfailed', (request) =>
    failed.push(
      `${request.method()} ${request.url()} ${request.failure()?.errorText}`,
    ),
  );
  page.on('response', (response) => {
    if (response.status() >= 400)
      responses.push(`${response.status()} ${response.url()}`);
  });
  page.on('response', (response) => {
    const match = response
      .url()
      .match(/\/art\/figures\/([^/]+)\/([^/]+)\.glb(?:[?#].*)?$/i);
    if (!match || !/^base_hair_/.test(match[1])) return;
    geometryReadbacks.push(
      response
        .body()
        .then((body) => {
          if (body.toString('ascii', 0, 4) !== 'glTF') return;
          const jsonLength = body.readUInt32LE(12);
          const json = JSON.parse(body.toString('utf8', 20, 20 + jsonLength));
          geometryLoads.push({
            part: match[1],
            body: match[2],
            meshNames: (json.meshes ?? []).map((mesh) => mesh.name),
          });
        })
        .catch((error) => {
          consoleMessages.push(
            `warning: hair GLB parse failed: ${error.message}`,
          );
        }),
    );
  });
  page.on('request', (request) => {
    if (/gear-preview|graphql/i.test(request.url()))
      jsonRequests.push(request.url());
  });
  try {
    await page.goto(
      `${origin}/character/645193/gear-preview#gearpreview=animate=0`,
      { waitUntil: 'domcontentloaded', timeout: 45000 },
    );
    const canvas = page.locator('.gear-preview__scene-viewport canvas');
    await canvas.waitFor({ state: 'visible', timeout: 60000 });
    const resolverChecks = await page.evaluate(
      async (masks) => {
        const { resolveGearPreviewHairGeometry, resolveGearPreviewHairState } =
          await import('/src/components/character/GearPreview.tsx');
        const item = (equipSlot) => ({ body: 'emm', equipSlot });
        const state = resolveGearPreviewHairState(
          [
            ['dw_helm_ib_03_a', item('BELT')],
            ['de_helm_bg_04', item('HELM')],
          ],
          (part) => masks[part],
        );
        const withoutHelm = resolveGearPreviewHairState(
          [['dw_helm_ib_03_a', item('BELT')]],
          (part) => masks[part],
        );
        const hat = resolveGearPreviewHairState(
          [['he_helm_sw_05', item('HELM')]],
          (part) => masks[part],
        );
        const full = resolveGearPreviewHairState([], (part) => masks[part]);
        const hair = 'base_hair_e_01';
        const fullGeometry = resolveGearPreviewHairGeometry(
          ['base_head_c_03', hair],
          'full',
          'emm',
          { [hair]: ['emm'] },
        );
        const removed = resolveGearPreviewHairGeometry(
          ['base_head_c_03', hair],
          'none',
          'emm',
          { [hair]: ['emm'] },
        );
        const legacyHelm = resolveGearPreviewHairGeometry(
          ['base_head_c_03', hair],
          'helm',
          'emm',
          { [hair]: ['emm'] },
        );
        const legacyNone = resolveGearPreviewHairGeometry(
          ['base_head_c_03', hair],
          'none',
          'emm',
          { [hair]: ['emm'] },
        );
        const helmVariant = resolveGearPreviewHairGeometry(
          ['base_head_c_03', hair],
          'helm',
          'emm',
          { [hair]: ['emm'], [`${hair}__helm`]: ['emm'] },
        );
        const missingStateVariant = resolveGearPreviewHairGeometry(
          ['base_head_c_03', hair],
          'helm',
          'emm',
          { [hair]: ['emm'], [`${hair}__hat`]: ['emm'] },
        );
        return {
          state,
          withoutHelm,
          hat,
          full,
          fullGeometry,
          removed,
          legacyHelm,
          legacyNone,
          helmVariant,
          missingStateVariant,
        };
      },
      {
        dw_helm_ib_03_a: variantCatalog.parts['dw_helm_ib_03_a.figpart'],
        de_helm_bg_04: variantCatalog.parts['de_helm_bg_04.figpart'],
        he_helm_sw_05: variantCatalog.parts['he_helm_sw_05.figpart'],
      },
    );
    if (
      resolverChecks.state !== 'none' ||
      resolverChecks.withoutHelm !== 'helm' ||
      resolverChecks.hat !== 'hat' ||
      resolverChecks.full !== 'full' ||
      resolverChecks.fullGeometry.parts.length !== 2 ||
      resolverChecks.fullGeometry.suppressHair ||
      resolverChecks.removed.parts.includes('base_hair_e_01') ||
      !resolverChecks.removed.suppressHair ||
      resolverChecks.legacyHelm.parts.at(-1) !== 'base_hair_e_01' ||
      resolverChecks.legacyNone.parts.includes('base_hair_e_01') ||
      !resolverChecks.legacyNone.suppressHair ||
      resolverChecks.helmVariant.parts.at(-1) !== 'base_hair_e_01__helm' ||
      resolverChecks.missingStateVariant.parts.includes('base_hair_e_01') ||
      !resolverChecks.missingStateVariant.suppressHair
    ) {
      throw new Error(
        `Hair state resolver regression: ${JSON.stringify(resolverChecks)}`,
      );
    }
    const career = page.locator('#gear-career');
    // Let the initially selected career finish its own catalog request before
    // changing careers. The app intentionally serializes this request state.
    const initialCareerName =
      (await career.locator('option:checked').textContent())?.trim() ?? '';
    await page.waitForFunction(
      (name) =>
        new RegExp(
          `${name}: armour catalogue (?:loaded|failed to load)|${name}: no armour sets`,
        ).test(document.body.innerText),
      initialCareerName,
      { timeout: 45000 },
    );
    if (initialCareerName !== 'Knight of the Blazing Sun')
      await career.selectOption({ label: 'Knight of the Blazing Sun' });
    await page.waitForFunction(
      () =>
        /Knight of the Blazing Sun: armour catalogue (?:loaded|failed to load)|Knight of the Blazing Sun: no armour sets/.test(
          document.body.innerText,
        ),
      null,
      { timeout: 45000 },
    );
    await wait(500);
    const armor = page.locator('#gear-armor-set-choice');
    const setOptions = await armor.locator('option').allTextContents();
    if (setOptions.length < 2)
      throw new Error(
        `Armor sets did not load; options=${JSON.stringify(setOptions)}; requests=${JSON.stringify(jsonRequests)}; failures=${JSON.stringify(failed)}; http=${JSON.stringify(responses)}; console=${JSON.stringify(consoleMessages)}; page=${(await page.locator('body').innerText()).slice(0, 1000)}`,
      );
    const appearance = async (label, setName, showPlainHelm) => {
      const option = await armor
        .locator('option')
        .evaluateAll(
          (options, name) =>
            options.find((item) => item.textContent.trim() === name)?.value ??
            '',
          setName,
        );
      if (!option)
        throw new Error(
          `Missing armor set ${setName}; available: ${setOptions.join(' | ')}`,
        );
      await armor.selectOption(option);
      await wait(2500);
      const appliedSetValue = await armor.inputValue();
      const appliedSetLabel =
        (await armor.locator('option:checked').textContent())?.trim() ?? '';
      const choose = async (groupName, value) => {
        const group = page.locator('.gear-preview__look-group').filter({
          has: page.locator('strong', {
            hasText: new RegExp(`^${groupName}$`),
          }),
        });
        const button = group.getByRole('button', { name: value, exact: true });
        if (!(await button.count()))
          throw new Error(`Missing ${groupName} option ${value}`);
        await button.click();
      };
      await choose('Face', 'Face 1');
      await choose('Hair', 'Hair 1');
      await choose('Beard', 'Beard 1');
      const scarGroup = page
        .locator('.gear-preview__look-group')
        .filter({ has: page.locator('strong', { hasText: /^Scar$/ }) });
      const scarButton = scarGroup.getByRole('button', {
        name: 'Eye Patch 1',
        exact: true,
      });
      if (await scarButton.count()) await scarButton.click();
      const plain = page.getByLabel('Show plain helm');
      if (showPlainHelm == null) {
        if (await plain.count()) await plain.check();
      } else if (showPlainHelm) await plain.check();
      else await plain.uncheck();
      await wait(2200);
      const capture = async (view) => {
        const file = `${output}/gear-preview-head-assembly-${rendererMode}-${label}-${view}.png`;
        await page.screenshot({ path: file });
        return file;
      };
      const captureThreeViews = async (stateName) => {
        const views = { front: await capture(`${stateName}-front`) };
        const bounds = await canvas.boundingBox();
        const orbit = async (fraction) => {
          await page.mouse.move(
            bounds.x + bounds.width / 2,
            bounds.y + bounds.height / 2,
          );
          await page.mouse.down();
          await page.mouse.move(
            bounds.x + bounds.width / 2 + Math.round(bounds.width * fraction),
            bounds.y + bounds.height / 2,
            { steps: 16 },
          );
          await page.mouse.up();
          await wait(1200);
        };
        await orbit(0.23);
        views.side = await capture(`${stateName}-side`);
        await orbit(0.27);
        views.rear = await capture(`${stateName}-rear`);
        await orbit(-0.5);
        return views;
      };
      const headPixels = async () => {
        // Read pixels from the browser-composited WebGL canvas screenshot. The
        // extracted Wartool Canvas does not preserve its drawing buffer, so
        // canvas.toDataURL() can sample an empty/stale frame after rendering.
        const screenshot = await canvas.screenshot({ type: 'png' });
        return page.evaluate(
          async (dataUrl) => {
            const image = new Image();
            image.src = dataUrl;
            await image.decode();
            const sample = document.createElement('canvas');
            sample.width = 180;
            sample.height = 220;
            const context = sample.getContext('2d');
            context.drawImage(
              image,
              image.width * 0.35,
              image.height * 0.04,
              image.width * 0.3,
              image.height * 0.42,
              0,
              0,
              sample.width,
              sample.height,
            );
            return Array.from(
              context.getImageData(0, 0, sample.width, sample.height).data,
            );
          },
          `data:image/png;base64,${screenshot.toString('base64')}`,
        );
      };
      const difference = (left, right) => {
        if (left.length !== right.length)
          return { changedFraction: 1, meanAbsoluteError: 255 };
        let changed = 0;
        let total = 0;
        for (let index = 0; index < left.length; index += 4) {
          const distance = Math.max(
            Math.abs(left[index] - right[index]),
            Math.abs(left[index + 1] - right[index + 1]),
            Math.abs(left[index + 2] - right[index + 2]),
          );
          if (distance > 8) changed++;
          total +=
            Math.abs(left[index] - right[index]) +
            Math.abs(left[index + 1] - right[index + 1]) +
            Math.abs(left[index + 2] - right[index + 2]);
        }
        const count = left.length / 4;
        return {
          changedFraction: changed / count,
          meanAbsoluteError: total / (count * 3),
        };
      };
      const views = {};
      views.targetState = showPlainHelm
        ? 'full (Show Plain Helm)'
        : 'visible helmet';
      views.initial = await captureThreeViews(
        showPlainHelm ? 'plain-helm' : 'helm-visible',
      );
      const frontHair1Selected = await page
        .locator('.gear-preview__look-group')
        .filter({ has: page.locator('strong', { hasText: /^Hair$/ }) })
        .getByRole('button', { name: 'Hair 1', exact: true })
        .getAttribute('aria-pressed');
      const initialHeadPixels = await headPixels();
      await plain.setChecked(!showPlainHelm);
      await wait(1500);
      views.oppositeState = showPlainHelm
        ? 'visible helmet'
        : 'full (Show Plain Helm)';
      views.helmOppositeVisibility = await captureThreeViews(
        showPlainHelm ? 'helm-visible' : 'helm-hidden',
      );
      const oppositeVisibilityHeadPixels = await headPixels();
      await plain.setChecked(showPlainHelm);
      await wait(1200);
      views.restoredTargetState = await captureThreeViews(
        showPlainHelm ? 'plain-helm-restored' : 'helm-visible-restored',
      );
      if (setName === 'City-Watch') {
        const helmChoice = page.locator('#gear-helm-choice');
        await plain.uncheck();
        await helmChoice.selectOption('0');
        await wait(1500);
        views.helmRemoved = await captureThreeViews('helm-removed');
        const removedHeadPixels = await headPixels();
        const hideRemoveDifference = difference(
          oppositeVisibilityHeadPixels,
          removedHeadPixels,
        );
        if (
          hideRemoveDifference.changedFraction > 0.04 ||
          hideRemoveDifference.meanAbsoluteError > 3
        )
          throw new Error(
            `City-Watch helmet hidden vs removed changed the head ROI: ${JSON.stringify(hideRemoveDifference)}`,
          );
        const hairGroup = page
          .locator('.gear-preview__look-group')
          .filter({ has: page.locator('strong', { hasText: /^Hair$/ }) });
        await hairGroup
          .getByRole('button', { name: 'Hair 2', exact: true })
          .click();
        await wait(1200);
        const hair2HeadPixels = await headPixels();
        await hairGroup
          .getByRole('button', { name: 'Hair 1', exact: true })
          .click();
        await wait(1200);
        const hair1RestoredHeadPixels = await headPixels();
        const hairSwitchDifference = difference(
          oppositeVisibilityHeadPixels,
          hair2HeadPixels,
        );
        const hairRestoreDifference = difference(
          oppositeVisibilityHeadPixels,
          hair1RestoredHeadPixels,
        );
        const hair1Selected = await hairGroup
          .getByRole('button', { name: 'Hair 1', exact: true })
          .getAttribute('aria-pressed');
        const hair2Selected = await hairGroup
          .getByRole('button', { name: 'Hair 2', exact: true })
          .getAttribute('aria-pressed');
        if (
          hairSwitchDifference.changedFraction < 0.01 ||
          hair1Selected !== 'true' ||
          hair2Selected !== 'false' ||
          frontHair1Selected !== 'true'
        ) {
          throw new Error(
            `Hair switch/restore did not restore the selected source FigurePart: Hair1→Hair2 ${JSON.stringify(hairSwitchDifference)}; Hair1 restore ${JSON.stringify(hairRestoreDifference)}; aria=${hair1Selected}/${hair2Selected}`,
          );
        }
        views.hairSwitchRestored = await capture('hair-switch-restored-front');
        await plain.check();
        await wait(1000);
        views.sharedHash = await page.evaluate(() => window.location.hash);
        await page.reload({ waitUntil: 'domcontentloaded', timeout: 45000 });
        await canvas.waitFor({ state: 'visible', timeout: 60000 });
        await page.waitForFunction(
          () =>
            /Knight of the Blazing Sun: armour catalogue (?:loaded|failed to load)|Knight of the Blazing Sun: no armour sets/.test(
              document.body.innerText,
            ),
          null,
          { timeout: 45000 },
        );
        await wait(2500);
        const refreshedHair1Selected = await page
          .locator('.gear-preview__look-group')
          .filter({ has: page.locator('strong', { hasText: /^Hair$/ }) })
          .getByRole('button', { name: 'Hair 1', exact: true })
          .getAttribute('aria-pressed');
        const refreshedPlainHelm = await page
          .getByLabel('Show plain helm')
          .isChecked();
        if (refreshedHair1Selected !== 'true' || !refreshedPlainHelm)
          throw new Error(
            `Shared-link refresh lost selected Hair1/hidden helm state: hair=${refreshedHair1Selected}, hidden=${refreshedPlainHelm}; hash=${views.sharedHash}`,
          );
        views.sharedUrlRefresh = await captureThreeViews('shared-url-refresh');
        views.headTransitionMetrics = {
          hideRemove: hideRemoveDifference,
          hair1ToHair2: hairSwitchDifference,
          hair1Restore: hairRestoreDifference,
        };
      }
      const helm = page.locator('#gear-helm-choice');
      const helmOption = await helm
        .locator('option:checked')
        .evaluate((option) => ({
          value: option.value,
          label: option.textContent?.trim() ?? '',
        }))
        .catch(() => null);
      return {
        setName,
        selectedSet: { value: appliedSetValue, label: appliedSetLabel },
        selectedHelm: helmOption,
        showPlainHelm: await plain.isChecked().catch(() => null),
        initialHeadPixels: initialHeadPixels.length,
        views,
      };
    };
    const cityWatch = await appearance('city-watch', 'City-Watch', false);
    const sovereignPlain = await appearance(
      'sovereign-plain',
      'Sovereign',
      true,
    );
    const renderer = await canvas.evaluate((element) => {
      const gl = element.getContext('webgl2') || element.getContext('webgl');
      return gl
        ? {
            vendor: gl.getParameter(gl.VENDOR),
            renderer: gl.getParameter(gl.RENDERER),
            version: gl.getParameter(gl.VERSION),
            debugRenderer: gl.getExtension('WEBGL_debug_renderer_info')
              ? gl.getParameter(
                  gl.getExtension('WEBGL_debug_renderer_info')
                    .UNMASKED_RENDERER_WEBGL,
                )
              : null,
          }
        : null;
    });
    await Promise.all(geometryReadbacks);
    const hairOwnership = JSON.parse(
      fs.readFileSync(
        'public/gear-preview/figure-part-locations.v1.json',
        'utf8',
      ),
    );
    const hairLocationEntry = Object.values(hairOwnership.parts).find(
      (entry) => entry.name === 'base_hair_e_01.figpart',
    );
    const selectedGeometry = geometryLoads.find(
      (entry) =>
        typeof entry === 'object' &&
        entry.part === 'base_hair_e_01' &&
        entry.body === 'emm',
    );
    const meshLocations =
      selectedGeometry?.meshNames
        .map((name) => Number(/_(\d+)$/.exec(name)?.[1]))
        .filter(Number.isFinite) ?? [];
    if (
      !selectedGeometry ||
      !hairLocationEntry?.locations.some((location) =>
        meshLocations.includes(location),
      )
    ) {
      throw new Error(
        `Selected Hair1 FigurePart has no observed owned GLB mesh: ownership=${JSON.stringify(hairLocationEntry)} mesh=${JSON.stringify(selectedGeometry)}`,
      );
    }
    console.log(
      JSON.stringify(
        {
          resolverChecks,
          hairOwnership: hairLocationEntry,
          selectedHairGeometry: selectedGeometry,
          observedMeshLocations: meshLocations,
          cityWatch,
          sovereignPlain,
          renderer,
          pageErrors: errors,
          consoleMessages,
          requestFailures: failed,
          httpErrors: responses,
        },
        null,
        2,
      ),
    );
    if (!renderer || /swiftshader|llvmpipe/i.test(JSON.stringify(renderer)))
      throw new Error(
        `Hardware WebGL was not used: ${JSON.stringify(renderer)}`,
      );
    if (errors.length) throw new Error(`Page errors: ${errors.join('; ')}`);
  } finally {
    await context.close();
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
