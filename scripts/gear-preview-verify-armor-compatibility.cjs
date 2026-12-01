const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4192';
const searchResponses = [];
const pageErrors = [];
const consoleErrors = [];
const requestFailures = [];
const httpFailures = [];
let figureIndex;

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
  });
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text());
  });
  page.on('requestfailed', (request) =>
    requestFailures.push({
      url: request.url(),
      error: request.failure()?.errorText,
    }),
  );
  page.on('response', async (response) => {
    if (response.status() >= 400)
      httpFailures.push({ url: response.url(), status: response.status() });
    if (
      /assets\.warol\.net\/live\/art\/figures\/index\.json(?:[?#].*)?$/i.test(
        response.url(),
      )
    ) {
      try {
        figureIndex = await response.json();
      } catch {
        /* Asset failure is recorded separately. */
      }
    }
    if (!response.url().includes('/graphql')) return;
    try {
      const request = response.request();
      const body = request.postDataJSON();
      for (const operation of Array.isArray(body) ? body : [body]) {
        if (operation?.operationName !== 'SearchGearPreviewItems') continue;
        const data = await response.json();
        searchResponses.push({
          name: operation.variables?.where?.name?.contains,
          slot: operation.variables?.where?.slot?.eq,
          career: operation.variables?.career,
          nodes: data.data?.items?.nodes ?? [],
          errors: data.errors ?? [],
        });
      }
    } catch {
      /* Keep other network evidence; batched/non-JSON requests are irrelevant. */
    }
  });

  await page.goto(
    `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`,
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 60_000 });
  const renderer = await page
    .locator('.gear-preview__scene-viewport canvas')
    .evaluate((canvas) => {
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (!gl) return 'no-webgl';
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      return debug
        ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)
        : gl.getParameter(gl.RENDERER);
    });

  const waitCareer = async (career) => {
    await page.locator('#gear-career').selectOption(career);
    await page.waitForFunction(
      (expected) => {
        const select = document.querySelector('#gear-career');
        const panel = document.querySelector('.gear-preview__looks-panel');
        return select?.value === expected && panel?.dataset.career === expected;
      },
      career,
      { timeout: 45_000 },
    );
    await page.waitForFunction(
      () => {
        const select = document.querySelector('#gear-armor-set-choice');
        return select instanceof HTMLSelectElement && !select.disabled;
      },
      undefined,
      { timeout: 60_000 },
    );
  };

  const search = async (slotLabel, needle, career) => {
    const target = page
      .locator(`.gear-preview__slot-select[aria-label^="${slotLabel}"]`)
      .first();
    await target.click();
    const changeButton = page.getByRole('button', {
      name: 'Change equipped item',
      exact: true,
    });
    if (await changeButton.count()) await changeButton.click();
    const input = page.locator('#gear-item-search');
    await input.fill(needle);
    await page.waitForFunction(
      (expected) => {
        const results = document.querySelector('.gear-preview__results');
        return results && !results.textContent?.includes('Searching…');
      },
      undefined,
      { timeout: 45_000 },
    );
    await page.waitForTimeout(500);
    const labels = await page
      .locator('.gear-preview__result')
      .evaluateAll((nodes) =>
        nodes.map((node) => node.textContent?.trim() ?? ''),
      );
    const operation = [...searchResponses]
      .reverse()
      .find((entry) => entry.name === needle && entry.career === career);
    await page.keyboard.press('Escape').catch(() => {});
    await page
      .getByRole('button', { name: 'Close', exact: true })
      .click()
      .catch(() => {});
    return { labels, operation };
  };

  const assertions = [];
  await waitCareer('ARCHMAGE');
  let result = await search('Back:', "Shining Steward's Cloak", 'ARCHMAGE');
  const highElfAllowed = result.labels.some((text) =>
    text.includes("Shining Steward's Cloak"),
  );
  assertions.push({
    case: 'race restriction allowed for High Elf Archmage',
    visible: highElfAllowed,
    returnedBySearch: result.operation?.nodes.some(
      (node) => node.id === '9113',
    ),
    sourceRace: result.operation?.nodes.find((node) => node.id === '9113')
      ?.raceRestriction,
  });

  await waitCareer('IRON_BREAKER');
  result = await search('Back:', "Shining Steward's Cloak", 'IRON_BREAKER');
  const dwarfExcluded = !result.labels.some((text) =>
    text.includes("Shining Steward's Cloak"),
  );
  assertions.push({
    case: 'race restriction excluded for Dwarf Ironbreaker',
    absent: dwarfExcluded,
    returnedBySearch: result.operation?.nodes.some(
      (node) => node.id === '9113',
    ),
    sourceRace: result.operation?.nodes.find((node) => node.id === '9113')
      ?.raceRestriction,
  });

  await waitCareer('ARCHMAGE');
  result = await search('Helm:', "Redeemer's Circlet", 'ARCHMAGE');
  const careerAllowed = result.labels.some((text) =>
    text.includes("Redeemer's Circlet"),
  );
  assertions.push({
    case: 'career restriction allowed for Archmage',
    visible: careerAllowed,
    returnedBySearch: result.operation?.nodes.some((node) => node.id === '542'),
    sourceCareer: result.operation?.nodes.find((node) => node.id === '542')
      ?.careerRestriction,
  });

  await waitCareer('SWORD_MASTER');
  result = await search('Helm:', "Redeemer's Circlet", 'SWORD_MASTER');
  const careerExcluded = !result.labels.some((text) =>
    text.includes("Redeemer's Circlet"),
  );
  assertions.push({
    case: 'career restriction excluded for Swordmaster',
    absent: careerExcluded,
    returnedBySearch: result.operation?.nodes.some((node) => node.id === '542'),
    sourceCareer: result.operation?.nodes.find((node) => node.id === '542')
      ?.careerRestriction,
  });

  await waitCareer('ARCHMAGE');
  result = await search('Back:', "Redeemer's Circlet", 'ARCHMAGE');
  const slotMismatchExcluded = !result.labels.some((text) =>
    text.includes("Redeemer's Circlet"),
  );
  assertions.push({
    case: 'Helm item excluded from Back slot',
    absent: slotMismatchExcluded,
    serverRows: result.operation?.nodes.length,
    queriedSlot: result.operation?.slot,
  });

  result = await search('Belt:', 'Cincture of the Arcanist', 'ARCHMAGE');
  const validBody = result.labels.some((text) =>
    text.includes('Cincture of the Arcanist'),
  );
  const validModelId = result.operation?.nodes.find(
    (node) => node.name === 'Cincture of the Arcanist',
  )?.modelId;
  const validPart =
    figureIndex?.items?.[String(validModelId)]?.careers?.['20'] ??
    figureIndex?.items?.[String(validModelId)]?.part;
  const validPartBodies = validPart
    ? (figureIndex?.parts?.[validPart] ?? [])
    : [];
  assertions.push({
    case: 'FigurePart supports Hem body',
    visible: validBody,
    modelId: validModelId,
    part: validPart,
    partBodies: validPartBodies,
  });

  result = await search('Belt:', 'Captain Belt', 'ARCHMAGE');
  const wrongBodyExcluded = !result.labels.some((text) =>
    text.includes('Captain Belt'),
  );
  const wrongModelId = result.operation?.nodes.find(
    (node) => node.name === 'Captain Belt',
  )?.modelId;
  const wrongPart =
    figureIndex?.items?.[String(wrongModelId)]?.careers?.['20'] ??
    figureIndex?.items?.[String(wrongModelId)]?.part;
  const wrongPartBodies = wrongPart
    ? (figureIndex?.parts?.[wrongPart] ?? [])
    : [];
  assertions.push({
    case: 'known Empire-only FigurePart excluded from High Elf body',
    absent: wrongBodyExcluded,
    returnedBySearch: result.operation?.nodes.some(
      (node) => node.name === 'Captain Belt',
    ),
    modelId: wrongModelId,
    part: wrongPart,
    partBodies: wrongPartBodies,
  });

  await waitCareer('KNIGHT_OF_THE_BLAZING_SUN');
  const setSelect = page.locator('#gear-armor-set-choice');
  await page.waitForFunction(
    () => {
      const select = document.querySelector('#gear-armor-set-choice');
      return (
        select instanceof HTMLSelectElement &&
        [...select.options].some((option) => option.value === '6009')
      );
    },
    undefined,
    { timeout: 60_000 },
  );
  await setSelect.selectOption('6009');
  await page.waitForFunction(
    () =>
      document.querySelector('#gear-armor-set-choice')?.value === '6009' &&
      [...document.querySelectorAll('.gear-preview__slot-select')].some(
        (button) =>
          button
            .getAttribute('aria-label')
            ?.startsWith('Belt: Faulds of the Braggart.'),
      ),
    undefined,
    { timeout: 60_000 },
  );
  const absentMeshSetBelt = await page
    .locator('.gear-preview__slot-select[aria-label^="Belt:"]')
    .getAttribute('aria-label');
  const absentMeshModel = figureIndex?.items?.['2630'];
  const absentMeshPart =
    absentMeshModel?.careers?.['10'] ?? absentMeshModel?.part;
  const absentMeshHasPartRecord = Boolean(
    absentMeshPart && Object.hasOwn(figureIndex?.parts ?? {}, absentMeshPart),
  );
  assertions.push({
    case: 'set hydration retains item whose armor FigurePart mapping is absent',
    setId: '6009',
    retainedBelt: absentMeshSetBelt,
    expectedItemId: '13000260',
    modelMapping: absentMeshModel ?? null,
    selectedPart: absentMeshPart ?? null,
    hasPartGeometryRecord: absentMeshHasPartRecord,
  });
  await page.screenshot({
    path: require('node:os').tmpdir() + '/gear-preview-armor-compatibility.png',
  });

  const output = {
    renderer,
    figureIndexLoaded: Boolean(figureIndex),
    assertions,
    pageErrors,
    consoleErrors,
    requestFailures,
    httpFailures,
  };
  console.log(JSON.stringify(output, null, 2));
  if (
    assertions.some(
      (entry) => entry.visible === false || entry.absent === false,
    ) ||
    assertions
      .find((entry) => entry.case === 'FigurePart supports Hem body')
      ?.partBodies.includes('hem') !== true ||
    assertions.find(
      (entry) =>
        entry.case ===
        'known Empire-only FigurePart excluded from High Elf body',
    )?.returnedBySearch !== true ||
    assertions
      .find(
        (entry) =>
          entry.case ===
          'known Empire-only FigurePart excluded from High Elf body',
      )
      ?.partBodies.includes('hem') !== false ||
    !String(absentMeshSetBelt).includes('Faulds of the Braggart') ||
    assertions.find((entry) => entry.case.startsWith('set hydration retains'))
      ?.hasPartGeometryRecord !== false ||
    pageErrors.length ||
    httpFailures.some((entry) => /graphql|\/api\//i.test(entry.url))
  ) {
    throw new Error(
      'The live armour compatibility selector checks did not all pass.',
    );
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
