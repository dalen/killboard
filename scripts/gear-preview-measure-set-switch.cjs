const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4198';
const characterId = process.env.GEAR_PREVIEW_CHARACTER_ID ?? '645193';
const mode = process.env.GEAR_PREVIEW_MEASURE_MODE ?? 'set-switch';
const captures =
  process.env.GEAR_PREVIEW_CAPTURE_DIR ??
  path.join(os.tmpdir(), `gear-preview-${mode}`);
fs.mkdirSync(captures, { recursive: true });

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const requests = [];
  const responses = [];
  const pending = new Map();
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('request', (request) => {
    if (request.isNavigationRequest()) return;
    const record = { url: request.url(), startedAt: Date.now() };
    requests.push(record);
    const queue = pending.get(record.url) ?? [];
    queue.push(record);
    pending.set(record.url, queue);
  });
  page.on('response', (response) => {
    const queue = pending.get(response.url());
    const request = queue?.shift();
    if (queue?.length === 0) pending.delete(response.url());
    responses.push({
      url: response.url(),
      status: response.status(),
      elapsedMs: request ? Date.now() - request.startedAt : null,
    });
  });
  await page.goto(
    `${baseUrl}/character/${characterId}/gear-preview#gearpreview=animate=0`,
    { waitUntil: 'domcontentloaded', timeout: 60000 },
  );
  await page
    .locator(
      '.gear-preview__scene-viewport [data-renderer="wartool"][data-renderer-model]',
    )
    .waitFor({ state: 'visible', timeout: 90000 });
  await page
    .locator('.gear-preview__stage canvas')
    .waitFor({ state: 'visible', timeout: 45000 });
  const armor = page.locator('#gear-armor-set-choice');
  await page.waitForFunction(
    () => {
      const select = document.querySelector('#gear-armor-set-choice');
      return (
        select instanceof HTMLSelectElement &&
        !select.disabled &&
        [...select.options].some((option) => option.value)
      );
    },
    undefined,
    { timeout: 90000 },
  );
  const options = await armor.locator('option').evaluateAll((nodes) =>
    nodes
      .filter((node) => node.value)
      .map((node) => ({
        value: node.value,
        label: node.textContent?.trim(),
      })),
  );
  const selectedBefore = await armor.inputValue();
  const target =
    options.find((option) => option.value !== selectedBefore) ?? options[0];
  if (!target)
    throw new Error(
      'No alternate compatible armour set is available to measure',
    );
  const readSlots = () =>
    page
      .locator('.gear-preview__slots--left .gear-preview__slot-select')
      .evaluateAll((buttons) =>
        buttons.map((button) => button.getAttribute('aria-label')),
      );
  const slotsBefore = await readSlots();
  await page
    .locator('.gear-preview__stage')
    .screenshot({ path: path.join(captures, 'set-before.png') });
  const previousStatus = await page
    .locator('.gear-preview__dresser-fields small[role="status"]')
    .last()
    .textContent()
    .catch(() => '');
  const selectionStarted = Date.now();
  await armor.selectOption(target.value);
  await page.waitForFunction(
    (previous) => {
      const statuses = [
        ...document.querySelectorAll(
          '.gear-preview__dresser-fields small[role="status"]',
        ),
      ];
      const status = statuses.at(-1)?.textContent ?? '';
      return status !== previous && status.startsWith('Loaded ');
    },
    previousStatus,
    { timeout: 90000 },
  );
  const selectionReadyMs = Date.now() - selectionStarted;
  const slotsAfter = await readSlots();
  const slotChangeMs = Date.now() - selectionStarted;
  await page
    .locator('.gear-preview__stage')
    .screenshot({ path: path.join(captures, 'set-after.png') });
  const itemModelRequests = responses.filter(
    ({ url }) => url.includes('/art/figures/') && url.endsWith('.glb'),
  );
  const result = {
    mode,
    baseUrl,
    characterId,
    viewport: { width: 1920, height: 1080 },
    selectedBefore,
    target: target.label,
    selectionReadyMs,
    slotChangeMs,
    slotLabelsChanged:
      JSON.stringify(slotsBefore) !== JSON.stringify(slotsAfter),
    slotsBefore,
    slotsAfter,
    itemModelRequestCountAfterSwitch: itemModelRequests.filter(
      ({ elapsedMs }) => elapsedMs != null,
    ).length,
    itemModelRequestsAfterSwitch: itemModelRequests,
    requestCount: requests.length,
    responseCount: responses.length,
    pageErrors,
    captures,
  };
  const report = path.join(captures, `${mode}.json`);
  fs.writeFileSync(report, JSON.stringify(result, null, 2));
  console.log(JSON.stringify({ ...result, report }, null, 2));
  if (!result.slotLabelsChanged)
    throw new Error(
      'The armour set selector changed without a rendered equipment-slot update',
    );
  if (pageErrors.length) throw new Error(pageErrors.join(' | '));
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
