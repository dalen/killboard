const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4227';
const captureDirectory = path.join(os.tmpdir(), 'gear-preview-weapon-events');
const waitForAttachment = async (page, predicate) =>
  page.waitForFunction(
    ({ minTime, maxTime, parent, parentPrefix }) => {
      const canvas = document.querySelector(
        '.gear-preview__scene-viewport canvas',
      );
      if (!canvas?.dataset.heldAttachments) return false;
      const time = Number(canvas.dataset.heldMotionTime);
      const attachments = JSON.parse(canvas.dataset.heldAttachments);
      return (
        (minTime == null || time > minTime) &&
        (maxTime == null || time < maxTime) &&
        attachments.some(
          (item) =>
            item.slot === 1 &&
            (parent == null || item.parent === parent) &&
            (parentPrefix == null || item.parent?.startsWith(parentPrefix)),
        )
      );
    },
    predicate,
    { timeout: 30_000 },
  );

withGearPreviewBrowser(async (browser) => {
  const fs = require('node:fs');
  fs.mkdirSync(captureDirectory, { recursive: true });
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(
    `${baseUrl}/character/645193/gear-preview?gpInspectHeldMotion=1#gearpreview=animate=0`,
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  await canvas.waitFor({ state: 'visible', timeout: 60_000 });
  await page.locator('#gear-career').selectOption('IRON_BREAKER');
  const weapons = page.locator('#gear-weapon-set-choice');
  await page.waitForFunction(
    () =>
      [
        ...(document.querySelector('#gear-weapon-set-choice')?.options ?? []),
      ].some(
        (option) =>
          /^1h ·/.test(option.textContent ?? '') &&
          !option.value.endsWith(':none'),
      ),
    undefined,
    { timeout: 90_000 },
  );
  const pair = await weapons
    .locator('option')
    .evaluateAll(
      (options) =>
        options.find(
          (option) =>
            /^1h ·/.test(option.textContent ?? '') &&
            !option.value.endsWith(':none'),
        )?.value,
    );
  assert.ok(
    pair,
    'Ironbreaker source-compatible one-hand and off-hand configuration exists',
  );
  await weapons.selectOption(pair);
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('.gear-preview__slot-select')].some(
        (button) =>
          button.getAttribute('aria-label')?.startsWith('Off Hand:') &&
          !button.getAttribute('aria-label')?.includes('Empty'),
      ),
    undefined,
    { timeout: 30_000 },
  );
  await page.locator('#gear-dresser-view-tab').click();
  await page.waitForFunction(
    () => document.querySelector('#gear-stance')?.value !== '',
    undefined,
    { timeout: 30_000 },
  );
  const animation = page.locator('#gear-animation');
  await animation.selectOption('cor_holster');
  await page
    .locator('.gear-preview__view-controls label')
    .filter({ hasText: 'Animate' })
    .locator('input')
    .uncheck();
  await page.waitForTimeout(1000);
  const heldParent = await canvas.evaluate(
    (element) =>
      JSON.parse(element.dataset.heldAttachments).find(
        (item) => item.slot === 1,
      )?.parent,
  );
  assert.ok(heldParent, 'The selected weapon has one attached held Root');
  const sample = async (name, predicate) => {
    await waitForAttachment(page, predicate);
    const state = await canvas.evaluate((element) => ({
      time: Number(element.dataset.heldMotionTime),
      attachments: JSON.parse(element.dataset.heldAttachments),
    }));
    await canvas.screenshot({
      path: path.join(captureDirectory, `${name}.png`),
    });
    assert.equal(state.attachments.filter((item) => item.slot === 1).length, 1);
    return state;
  };
  const beforeHolster = await sample('holster-before-event', {
    maxTime: 0.44,
    parent: heldParent,
  });
  await page
    .locator('.gear-preview__view-controls label')
    .filter({ hasText: 'Animate' })
    .locator('input')
    .check();
  const afterHolster = await sample('holster-after-event', {
    minTime: 0.48,
    parentPrefix: 'Stow_',
  });
  await animation.selectOption('cor_draw');
  const beforeDraw = await sample('draw-before-event', {
    maxTime: 0.48,
    parentPrefix: 'Stow_',
  });
  await page
    .locator('.gear-preview__view-controls label')
    .filter({ hasText: 'Animate' })
    .locator('input')
    .check();
  const afterDraw = await sample('draw-after-event', {
    minTime: 0.52,
    parent: heldParent,
  });
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify(
      {
        renderer: await page
          .locator('.gear-preview__scene-viewport')
          .getAttribute('data-renderer'),
        model: await page
          .locator('[data-renderer-model]')
          .getAttribute('data-renderer-model'),
        weapon: await weapons.locator('option:checked').textContent(),
        eventFrames: { beforeHolster, afterHolster, beforeDraw, afterDraw },
        screenshots: captureDirectory,
        pageErrors: errors,
      },
      null,
      2,
    ),
  );
});
