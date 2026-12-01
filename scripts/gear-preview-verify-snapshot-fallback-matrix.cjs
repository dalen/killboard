const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const fallbackRequests = [];
  const snapshotResponses = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('request', (request) => {
    if (!request.url().includes('/graphql')) return;
    try {
      const body = request.postDataJSON();
      const operations = Array.isArray(body) ? body : [body];
      for (const operation of operations) {
        if (
          operation?.variables?.career &&
          [
            'GearPreviewClientArmourItems',
            'GearPreviewCareerWeaponCatalog',
          ].includes(operation.operationName)
        ) {
          fallbackRequests.push({
            career: operation.variables.career,
            operation: operation.operationName,
          });
        }
      }
    } catch {
      /* Ignore non-GraphQL requests. */
    }
  });

  const cases = [
    {
      name: 'malformed JSON',
      career: 'ARCHMAGE',
      status: 200,
      contentType: 'application/json',
      body: '{"schemaVersion":',
    },
    {
      name: 'invalid schema',
      career: 'BLACK_GUARD',
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ schemaVersion: 99, career: 'BLACK_GUARD' }),
    },
    {
      name: 'incomplete snapshot',
      career: 'CHOPPA',
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        schemaVersion: 1,
        source: 'killboard-api',
        sourceRevision: 'partial',
        generatedAt: new Date().toISOString(),
        career: 'CHOPPA',
        complete: true,
        counts: { armor: 1, weapons: 1, armorSets: 0 },
        armor: [],
        weapons: [],
      }),
    },
    {
      name: 'unavailable snapshot',
      career: 'WITCH_HUNTER',
      status: 404,
      contentType: 'text/plain',
      body: 'Not found',
    },
  ];

  await page.goto(
    'http://127.0.0.1:4176/character/645193/gear-preview#gearpreview=animate=0',
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 60_000 });
  const careerSelect = page.locator('#gear-career');
  const results = [];
  for (const testCase of cases) {
    let intercepted = false;
    await page.route(
      `**/gear-preview/catalogues/v1/${testCase.career}.json`,
      async (route) => {
        intercepted = true;
        snapshotResponses.push({
          career: testCase.career,
          status: testCase.status,
          case: testCase.name,
        });
        await route.fulfill({
          status: testCase.status,
          contentType: testCase.contentType,
          body: testCase.body,
        });
      },
    );
    const beforeRequests = fallbackRequests.length;
    const beforeResponses = snapshotResponses.length;
    const liveRequest = page.waitForRequest(
      (request) => {
        if (!request.url().includes('/graphql')) return false;
        try {
          const body = request.postDataJSON();
          const operations = Array.isArray(body) ? body : [body];
          return operations.some(
            (operation) =>
              operation?.variables?.career === testCase.career &&
              [
                'GearPreviewClientArmourItems',
                'GearPreviewCareerWeaponCatalog',
              ].includes(operation.operationName),
          );
        } catch {
          return false;
        }
      },
      { timeout: 30_000 },
    );
    await careerSelect.selectOption(testCase.career);
    const request = await liveRequest;
    const result = {
      case: testCase.name,
      career: testCase.career,
      snapshotIntercepted:
        intercepted && snapshotResponses.length > beforeResponses,
      liveFallbackRequested: request.url().includes('/graphql'),
      fallbackOperationsObserved: fallbackRequests
        .slice(beforeRequests)
        .map((entry) => entry.operation),
    };
    results.push(result);
    if (!result.snapshotIntercepted || !result.liveFallbackRequested)
      throw new Error(
        `${testCase.name}: live catalogue fallback was not requested`,
      );
    await page.unroute(`**/gear-preview/catalogues/v1/${testCase.career}.json`);
  }
  console.log(JSON.stringify({ results, pageErrors }, null, 2));
  if (pageErrors.length)
    throw new Error(`Page errors: ${pageErrors.join('; ')}`);
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
