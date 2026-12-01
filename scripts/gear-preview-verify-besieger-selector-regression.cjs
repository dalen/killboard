const crypto = require('node:crypto');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.resolve(__dirname, '..');
const baseUrl = 'http://127.0.0.1:4206';
const careers = [
  {
    id: 'KNIGHT_OF_THE_BLAZING_SUN',
    pair: 'besieger-KNIGHT_OF_THE_BLAZING_SUN-22019-22020',
    alternative: 'besieger-KNIGHT_OF_THE_BLAZING_SUN-22021',
  },
  {
    id: 'WARRIOR_PRIEST',
    pair: 'besieger-WARRIOR_PRIEST-22026-22028',
    alternative: 'besieger-WARRIOR_PRIEST-22029',
  },
];
const serverOutput = [];
let server;
let serverExit;

async function startServer() {
  const vitePath = path.join(root, 'node_modules/vite/bin/vite.js');
  server = spawn(
    process.execPath,
    [vitePath, '--host', '127.0.0.1', '--port', '4206', '--strictPort'],
    {
      cwd: root,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  );
  server.stdout.on('data', (chunk) => serverOutput.push(chunk.toString()));
  server.stderr.on('data', (chunk) => serverOutput.push(chunk.toString()));
  serverExit = new Promise((resolve) =>
    server.once('exit', (code, signal) => resolve({ code, signal })),
  );
  for (let i = 0; i < 80; i += 1) {
    if (server.exitCode !== null)
      throw new Error(`Vite exited before startup: ${serverOutput.join('')}`);
    try {
      if ((await fetch(`${baseUrl}/`)).ok) return;
    } catch {
      /* Wait for Vite. */
    }
    await delay(250);
  }
  throw new Error(`Vite startup timed out: ${serverOutput.join('')}`);
}

async function stopServer() {
  if (!server || server.exitCode !== null) return;
  server.kill();
  await Promise.race([serverExit, delay(5000)]);
  if (server.exitCode === null) {
    server.kill('SIGKILL');
    await Promise.race([serverExit, delay(2000)]);
  }
}

async function verify(browser) {
  const page = await browser.newPage({
    viewport: { width: 1500, height: 960 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const consoleErrors = [];
  const requestFailures = [];
  const badResponses = [];
  const gql = [];
  const gqlCalls = [];
  const sourceFiles = [];
  const requestStarted = new WeakMap();
  page.on('request', (request) => {
    requestStarted.set(request, Date.now());
    if (!request.url().includes('/graphql')) return;
    try {
      const payload = request.postDataJSON();
      const operations = Array.isArray(payload) ? payload : [payload];
      for (const operation of operations)
        gqlCalls.push({
          operationName: operation?.operationName ?? null,
          career: operation?.variables?.career ?? null,
          startedAt: Date.now(),
          status: null,
          elapsedMs: null,
        });
    } catch {
      /* Not all GraphQL requests use JSON bodies. */
    }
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
      badResponses.push({ url: response.url(), status: response.status() });
    if (
      /\/gear-preview\/(?:catalogues\/v1\/[^/]+\.json|old-world-armour-index\.v1\.json|held-item-metadata\.v1\.json)/i.test(
        response.url(),
      )
    )
      sourceFiles.push({
        url: response.url(),
        status: response.status(),
        elapsedMs:
          Date.now() - (requestStarted.get(response.request()) ?? Date.now()),
      });
    if (!response.url().includes('/graphql')) return;
    let request;
    try {
      request = response.request().postDataJSON();
    } catch {
      return;
    }
    const operations = Array.isArray(request) ? request : [request];
    for (const op of operations) {
      const call = [...gqlCalls]
        .reverse()
        .find(
          (entry) =>
            entry.operationName === op?.operationName &&
            entry.career === (op?.variables?.career ?? null) &&
            entry.status == null,
        );
      if (call) {
        call.status = response.status();
        call.elapsedMs = Date.now() - call.startedAt;
      }
      if (op?.operationName !== 'SearchGearPreviewBesiegerWeapons') continue;
      try {
        const payload = await response.json();
        const entries = Array.isArray(payload) ? payload : [payload];
        const found = entries.find(
          (entry) => entry?.data?.items || entry?.errors?.length,
        );
        gql.push({
          career: op.variables?.career,
          ids: (found?.data?.items?.nodes ?? []).map((item) => String(item.id)),
          errors: (found?.errors ?? []).map((error) => error.message),
        });
      } catch (error) {
        gql.push({
          career: op.variables?.career,
          errors: [`parse: ${error.message}`],
        });
      }
    }
  });

  const snapshot = async (career) =>
    page.evaluate((careerId) => {
      const select = document.querySelector('#gear-weapon-set-choice');
      const status =
        document.querySelector('.gear-preview__dresser [role="status"]')
          ?.textContent ?? '';
      return {
        career: document.querySelector('#gear-career')?.value ?? null,
        expectedCareer: careerId,
        disabled: select instanceof HTMLSelectElement ? select.disabled : null,
        value: select instanceof HTMLSelectElement ? select.value : null,
        optionCount:
          select instanceof HTMLSelectElement ? select.options.length : 0,
        options:
          select instanceof HTMLSelectElement
            ? Array.from(select.options, (option) => ({
                value: option.value,
                label: option.textContent?.trim() ?? '',
              }))
                .filter(
                  (option) =>
                    /Besieger/i.test(option.label) || option.value === '',
                )
                .slice(0, 8)
            : [],
        status,
        shareItems: Object.fromEntries(
          new URLSearchParams(
            location.hash.replace(/^#gearpreview=/, ''),
          ).entries(),
        ),
      };
    }, career);

  const waitReady = async (career, expected) => {
    await page.waitForFunction(
      ({ careerId, expectedValue }) => {
        const select = document.querySelector('#gear-weapon-set-choice');
        const status =
          document.querySelector('.gear-preview__dresser [role="status"]')
            ?.textContent ?? '';
        return (
          document.querySelector('#gear-career')?.value === careerId &&
          select instanceof HTMLSelectElement &&
          Array.from(select.options).some(
            (option) => option.value === expectedValue,
          ) &&
          status.includes('Loaded the compatible') &&
          status.includes('Besieger')
        );
      },
      { careerId: career, expectedValue: expected },
      { timeout: 90_000 },
    );
  };

  const attemptSelection = async (value, careerId) => {
    try {
      await page
        .locator('#gear-weapon-set-choice')
        .selectOption(value, { timeout: 3_000 });
      await page.waitForTimeout(500);
      return {
        attempted: value,
        succeeded: true,
        resultingState: await snapshot(careerId),
      };
    } catch (error) {
      return { attempted: value, succeeded: false, error: error.message };
    }
  };

  try {
    await page.goto(
      `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0&rotate=0`,
      { waitUntil: 'domcontentloaded', timeout: 45_000 },
    );
    const canvas = page.locator('.gear-preview__scene-viewport canvas');
    await canvas.waitFor({ state: 'visible', timeout: 60_000 });
    const gl = await canvas.evaluate((element) => {
      const context =
        element.getContext('webgl2') || element.getContext('webgl');
      const ext = context?.getExtension('WEBGL_debug_renderer_info');
      return {
        version: context?.getParameter(context.VERSION),
        renderer: ext
          ? context.getParameter(ext.UNMASKED_RENDERER_WEBGL)
          : context?.getParameter(context.RENDERER),
      };
    });
    const states = [];
    const interactions = [];
    const screenshots = [];
    const initialCareer = await page.locator('#gear-career').inputValue();
    states.push({
      career: initialCareer,
      phase: 'initial-route-before-switch',
      ...(await snapshot(initialCareer)),
    });
    let initialCatalogueReady = false;
    try {
      await page.waitForFunction(
        () => {
          const select = document.querySelector('#gear-weapon-set-choice');
          return (
            select instanceof HTMLSelectElement &&
            !select.disabled &&
            select.options.length > 3
          );
        },
        undefined,
        { timeout: 45_000 },
      );
      initialCatalogueReady = true;
    } catch {
      /* Preserve before/after evidence even if the initial catalogue is already stalled. */
    }
    states.push({
      career: initialCareer,
      phase: 'initial-route-catalogue-wait-result',
      initialCatalogueReady,
      ...(await snapshot(initialCareer)),
    });
    const initialShot = path.join(
      os.tmpdir(),
      'gear-preview-besieger-selector-knight-before-switch.png',
    );
    const initialPng = await page.screenshot({
      path: initialShot,
      fullPage: true,
    });
    screenshots.push({
      career: initialCareer,
      phase: 'before-switch',
      file: initialShot,
      sha256: crypto.createHash('sha256').update(initialPng).digest('hex'),
    });

    for (const [index, config] of careers.entries()) {
      await page.locator('#gear-career').selectOption(config.id);
      states.push({
        career: config.id,
        phase: 'immediate-after-switch',
        ...(await snapshot(config.id)),
      });
      await waitReady(config.id, config.pair);
      states.push({
        career: config.id,
        phase: 'catalogue-and-preset-ready',
        ...(await snapshot(config.id)),
      });
      for (const ms of [250, 1_000, 5_000]) {
        await page.waitForTimeout(ms);
        states.push({
          career: config.id,
          phase: `stable-after-${ms}ms`,
          ...(await snapshot(config.id)),
        });
      }
      if (index === 0) {
        const file = path.join(
          os.tmpdir(),
          'gear-preview-besieger-selector-knight.png',
        );
        const png = await page.screenshot({ path: file, fullPage: true });
        screenshots.push({
          career: config.id,
          file,
          sha256: crypto.createHash('sha256').update(png).digest('hex'),
        });
      }
      const ready = states
        .filter(
          (entry) =>
            entry.career === config.id &&
            entry.phase === 'catalogue-and-preset-ready',
        )
        .at(-1);
      const interaction = await attemptSelection(config.alternative, config.id);
      interactions.push({
        career: config.id,
        startingDisabled: ready.disabled,
        ...interaction,
      });
      if (interaction.succeeded) {
        await page.waitForFunction(
          (expectedId) => {
            const state = new URLSearchParams(
              location.hash.replace(/^#gearpreview=/, ''),
            );
            return state.get('item_MAIN_HAND') === expectedId;
          },
          config.alternative.split('-').at(-1),
          { timeout: 15_000 },
        );
        const restore = await attemptSelection(config.pair, config.id);
        interactions.push({ career: config.id, restore: true, ...restore });
      }
    }

    const browserErrors = [...consoleErrors];
    const relevantBad = badResponses.filter((entry) =>
      /graphql|gear-preview\/held-item-metadata|assets\.warol\.net\/live\/art\/equipment/i.test(
        entry.url,
      ),
    );
    console.log(
      JSON.stringify(
        {
          head: require('node:child_process')
            .execFileSync('git', ['rev-parse', 'HEAD'], {
              cwd: root,
              encoding: 'utf8',
            })
            .trim(),
          testedCareers: careers.map((entry) => entry.id),
          gpu: gl,
          states: states.map(
            ({
              career,
              phase,
              disabled,
              value,
              optionCount,
              status,
              shareItems,
            }) => ({
              career,
              phase,
              disabled,
              value,
              optionCount,
              status,
              shareItems,
            }),
          ),
          interactions: interactions.map(
            ({
              career,
              startingDisabled,
              attempted,
              succeeded,
              error,
              resultingState,
              restore,
            }) => ({
              career,
              startingDisabled,
              attempted,
              succeeded,
              error: error?.split('`n')[0],
              restore,
              resultingState: resultingState && {
                disabled: resultingState.disabled,
                value: resultingState.value,
                status: resultingState.status,
                shareItems: resultingState.shareItems,
              },
            }),
          ),
          gql,
          gqlCalls,
          sourceFiles,
          screenshots,
          pageErrors,
          consoleErrors: browserErrors,
          requestFailures,
          badResponses,
          relevantBad,
        },
        null,
        2,
      ),
    );
  } finally {
    await page.close().catch(() => {});
  }
}

(async () => {
  await startServer();
  await withGearPreviewBrowser(verify);
})()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(stopServer);
