const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { execFileSync } = require('node:child_process');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const root = path.resolve(__dirname, '..');
const port = 4210;
const baseUrl = `http://127.0.0.1:${port}`;
const expected = {
  id: '5382',
  name: 'City-Watch Casque',
  modelId: 6034,
  slot: 'HELM',
  career: 'KNIGHT_OF_THE_BLAZING_SUN',
  careerMask: 512,
  figurePart: 'helm_hvy_02_b',
  body: 'emm',
};
const output = path.join(os.tmpdir(), 'gear-preview-armor-slot-next28');
const serverOutput = [];
let server;
let serverExit;

const startServer = async () => {
  const vite = path.join(root, 'node_modules/vite/bin/vite.js');
  assert.ok(fs.existsSync(vite), `Vite executable missing: ${vite}`);
  server = spawn(
    process.execPath,
    [vite, '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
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
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (server.exitCode !== null)
      throw new Error(`Vite exited before startup: ${serverOutput.join('')}`);
    try {
      if ((await fetch(`${baseUrl}/`)).ok) return;
    } catch {
      /* Await Vite startup. */
    }
    await delay(250);
  }
  throw new Error(`Vite startup timed out: ${serverOutput.join('')}`);
};

const stopServer = async () => {
  if (!server || server.exitCode !== null) return;
  server.kill();
  await Promise.race([serverExit, delay(5000)]);
  if (server.exitCode === null) {
    server.kill('SIGKILL');
    await Promise.race([serverExit, delay(2000)]);
  }
};

const run = async () => {
  await startServer();
  await withGearPreviewBrowser(async (browser) => {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 1000 },
      deviceScaleFactor: 1,
    });
    const searches = [];
    const pageErrors = [];
    const consoleErrors = [];
    const requestFailures = [];
    const relevantBadResponses = [];
    const optionalAppearanceFailures = [];
    const figureResponses = [];
    const figurePartResponses = [];
    const modelResponses = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    page.on('requestfailed', (request) => {
      if (
        /assets\.warol\.net\/live\/art\/figures\/decals\//i.test(request.url())
      )
        optionalAppearanceFailures.push({
          url: request.url(),
          error: request.failure()?.errorText,
        });
      else
        requestFailures.push({
          url: request.url(),
          error: request.failure()?.errorText,
        });
    });
    page.on('response', async (response) => {
      if (
        /assets\.warol\.net\/live\/art\/figures\/index\.json/i.test(
          response.url(),
        )
      )
        figureResponses.push({
          url: response.url(),
          status: response.status(),
        });
      if (
        /assets\.warol\.net\/live\/art\/figures\/.+\.glb/i.test(response.url())
      )
        figurePartResponses.push({
          url: response.url(),
          status: response.status(),
        });
      if (/assets\.warol\.net\/live\/art\/equipment\//i.test(response.url()))
        modelResponses.push({ url: response.url(), status: response.status() });
      if (response.status() >= 400) {
        if (
          /assets\.warol\.net\/live\/art\/figures\/decals\//i.test(
            response.url(),
          )
        )
          optionalAppearanceFailures.push({
            url: response.url(),
            status: response.status(),
          });
        else if (
          /graphql|gear-preview|assets\.warol\.net\/live\/art\/figures\/index\.json|assets\.warol\.net\/live\/art\/equipment\//i.test(
            response.url(),
          )
        )
          relevantBadResponses.push({
            url: response.url(),
            status: response.status(),
          });
      }
      if (!response.url().includes('/graphql')) return;
      try {
        const body = response.request().postDataJSON();
        for (const operation of Array.isArray(body) ? body : [body]) {
          if (operation?.operationName !== 'SearchGearPreviewItems') continue;
          const payload = await response.json();
          const data = Array.isArray(payload)
            ? payload.find(
                (entry) => entry?.data?.items || entry?.errors?.length,
              )
            : payload;
          searches.push({
            name: operation.variables?.where?.name?.contains,
            slots:
              operation.variables?.where?.slot?.in ??
              (operation.variables?.where?.slot?.eq
                ? [operation.variables.where.slot.eq]
                : []),
            career: operation.variables?.career,
            nodes: data?.data?.items?.nodes ?? [],
            errors: data?.errors ?? [],
          });
        }
      } catch {
        /* Ignore unrelated/non-JSON GraphQL responses. */
      }
    });

    try {
      await page.goto(
        `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`,
        { waitUntil: 'domcontentloaded', timeout: 45_000 },
      );
      const canvas = page.locator('.gear-preview__scene-viewport canvas');
      await canvas.waitFor({ state: 'visible', timeout: 60_000 });
      const gpu = await canvas.evaluate((element) => {
        const gl = element.getContext('webgl2') || element.getContext('webgl');
        const ext = gl?.getExtension('WEBGL_debug_renderer_info');
        return gl
          ? {
              version: gl.getParameter(gl.VERSION),
              renderer: ext
                ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
                : gl.getParameter(gl.RENDERER),
            }
          : null;
      });
      assert.ok(
        gpu?.renderer && !/swiftshader|software raster/i.test(gpu.renderer),
        `Hardware WebGL required: ${JSON.stringify(gpu)}`,
      );
      await page.locator('#gear-career').selectOption(expected.career);
      await page.waitForFunction(
        (career) =>
          document.querySelector('#gear-career')?.value === career &&
          document.querySelector('.gear-preview__looks-panel')?.dataset
            .career === career,
        expected.career,
        { timeout: 45_000 },
      );
      await page.waitForFunction(
        () => {
          const selector = document.querySelector('#gear-armor-set-choice');
          return selector instanceof HTMLSelectElement && !selector.disabled;
        },
        undefined,
        { timeout: 60_000 },
      );

      const openSearch = async (slotName) => {
        const label =
          slotName === 'HELM'
            ? 'Helm'
            : slotName === 'SHOULDER'
              ? 'Shoulder'
              : slotName;
        const slot = page
          .locator(`.gear-preview__slot-select[aria-label^="${label}:"]`)
          .first();
        await slot.click();
        const change = page.getByRole('button', {
          name: 'Change equipped item',
          exact: true,
        });
        if (await change.count()) await change.click();
        await page.locator('#gear-item-search').fill(expected.name);
        await page.waitForFunction(
          () => {
            const results = document.querySelector('.gear-preview__results');
            return results && !results.textContent?.includes('Searching…');
          },
          undefined,
          { timeout: 45_000 },
        );
        await page.waitForTimeout(350);
        const labels = await page
          .locator('.gear-preview__result')
          .evaluateAll((nodes) =>
            nodes.map((node) => node.textContent?.trim() ?? ''),
          );
        const operation = [...searches]
          .reverse()
          .find(
            (entry) =>
              entry.name === expected.name &&
              entry.career === expected.career &&
              entry.slots?.includes(slotName),
          );
        return { labels, operation };
      };

      const positive = await openSearch('HELM');
      const sourceRow = positive.operation?.nodes.find(
        (item) => String(item.id) === expected.id,
      );
      assert.deepEqual(positive.operation?.slots, ['HELM']);
      assert.ok(
        positive.labels.some((label) => label.includes(expected.name)),
        'Knight should see City-Watch Casque in Helm',
      );
      assert.deepEqual(
        sourceRow && [
          String(sourceRow.id),
          sourceRow.name,
          sourceRow.slot,
          sourceRow.modelId,
        ],
        [expected.id, expected.name, expected.slot, expected.modelId],
      );
      assert.deepEqual(sourceRow?.careerRestriction, [expected.career]);
      const resultIndex = await page
        .locator('.gear-preview__result')
        .evaluateAll(
          (nodes, name) =>
            nodes.findIndex(
              (node) =>
                node.querySelector('strong')?.textContent?.trim() === name,
            ),
          expected.name,
        );
      assert.notEqual(resultIndex, -1);
      await page.locator('.gear-preview__result').nth(resultIndex).click();
      await page.waitForFunction(
        (itemId) => {
          const slot = document.querySelector(
            '.gear-preview__slot-select[aria-label^="Helm:"]',
          );
          const state = new URLSearchParams(
            location.hash.replace(/^#gearpreview=/, ''),
          );
          return (
            slot?.getAttribute('aria-label')?.includes('City-Watch Casque') &&
            state.get('item_HELM') === itemId
          );
        },
        expected.id,
        { timeout: 20_000 },
      );
      await page.waitForTimeout(1500);
      const helmetResponse =
        figurePartResponses.find(
          (entry) =>
            entry.status === 200 &&
            entry.url
              .toLowerCase()
              .endsWith(`/${expected.figurePart}/${expected.body}.glb`),
        ) ?? null;
      assert.ok(
        helmetResponse,
        `The correct source FigurePart GLB was not loaded: ${JSON.stringify(figurePartResponses)}`,
      );
      await fs.promises.mkdir(output, { recursive: true });
      const front = path.join(output, 'city-watch-helm-front.png');
      await page.screenshot({ path: front });

      const wrongSlot = await openSearch('SHOULDER');
      const wrongSlotCandidate = wrongSlot.operation?.nodes.find(
        (item) => String(item.id) === expected.id,
      );
      assert.deepEqual(wrongSlot.operation?.slots, ['SHOULDER']);
      assert.equal(
        wrongSlotCandidate,
        undefined,
        'The helmet item must not leak into the Shoulder query',
      );
      assert.ok(
        !wrongSlot.labels.some((label) => label.includes(expected.name)),
      );

      console.log(
        JSON.stringify(
          {
            head: execFileSync('git', ['rev-parse', 'HEAD'], {
              cwd: root,
              encoding: 'utf8',
            }).trim(),
            source: expected,
            positive: {
              querySlots: positive.operation?.slots,
              item: sourceRow,
              state: await page.evaluate(() => location.hash),
              screenshot: front,
              helmetModelResponse: helmetResponse,
            },
            negative: {
              querySlots: wrongSlot.operation?.slots,
              candidatePresent: Boolean(wrongSlotCandidate),
              labels: wrongSlot.labels,
            },
            hardwareWebGL: gpu,
            pageErrors,
            consoleErrors,
            requestFailures,
            relevantBadResponses,
            optionalAppearanceFailures,
            figureResponses,
            figurePartResponses,
            modelResponses,
          },
          null,
          2,
        ),
      );
      assert.equal(
        pageErrors.length,
        0,
        `Page errors: ${JSON.stringify(pageErrors)}`,
      );
      assert.equal(
        requestFailures.length,
        0,
        `Request failures: ${JSON.stringify(requestFailures)}`,
      );
      assert.equal(
        relevantBadResponses.length,
        0,
        `Relevant bad responses: ${JSON.stringify(relevantBadResponses)}`,
      );
    } finally {
      await page.close().catch(() => {});
    }
  });
};

run()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(stopServer);
