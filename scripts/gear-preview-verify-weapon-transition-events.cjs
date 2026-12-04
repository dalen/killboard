const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4227';
const transitionMode = process.env.GEAR_PREVIEW_TRANSITION_MODE ?? 'melee';
const rangedCase = transitionMode === 'ranged';
const career = rangedCase ? 'ENGINEER' : 'IRON_BREAKER';
const heldSlot = rangedCase ? 2 : 1;
const stance = rangedCase ? 'ri' : 'hws';
const captureDirectory = path.join(
  os.tmpdir(),
  `gear-preview-weapon-events-${transitionMode}`,
);
const motionAssetResponses = [];
const waitForAttachment = async (page, predicate) =>
  page.waitForFunction(
    ({ minTime, maxTime, parent, parentPrefix, slot = 1 }) => {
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
            item.slot === slot &&
            (parent == null || item.parent === parent) &&
            (parentPrefix == null || item.parent?.startsWith(parentPrefix)),
        )
      );
    },
    predicate,
    { timeout: 30_000 },
  );
const sourceMotionForPose = async (page, stance, animation) =>
  page.evaluate(
    async ({ stance, animation }) => {
      const response = await fetch(
        'https://assets.warol.net/live/animsets/3.json',
      );
      if (!response.ok)
        throw new Error(`Animation set request failed: ${response.status}`);
      const animSet = await response.json();
      return animSet.lists[stance]?.[animation] ?? null;
    },
    { stance, animation },
  );

const waitForMotionResponse = async (page, expected) => {
  assert.ok(expected, 'The selected stance has a source animation clip');
  const suffix = `/art/anims/${expected}.glb`;
  if (motionAssetResponses.some((entry) => entry.url.endsWith(suffix))) return;
  const response = await page.waitForResponse(
    (entry) => entry.url().endsWith(suffix) && entry.ok(),
    { timeout: 30_000 },
  );
  assert.ok(response.ok(), `Selected motion ${expected} failed to load`);
  return expected;
};

withGearPreviewBrowser(async (browser) => {
  const fs = require('node:fs');
  fs.mkdirSync(captureDirectory, { recursive: true });
  const page = await browser.newPage({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('response', (response) => {
    if (response.url().includes('/art/anims/'))
      motionAssetResponses.push({
        url: response.url(),
        status: response.status(),
      });
  });
  if (/killboard\.returnofreckoning\.com/.test(baseUrl)) {
    await page.goto(`${baseUrl}/`, {
      waitUntil: 'domcontentloaded',
      timeout: 45_000,
    });
    await page.evaluate(() => {
      history.pushState(
        null,
        '',
        '/character/645193/gear-preview?gpInspectHeldMotion=1#gearpreview=animate=0',
      );
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
  } else {
    await page.goto(
      `${baseUrl}/character/645193/gear-preview?gpInspectHeldMotion=1#gearpreview=animate=0`,
      { waitUntil: 'domcontentloaded', timeout: 45_000 },
    );
  }
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  await canvas.waitFor({ state: 'visible', timeout: 60_000 });
  await page.locator('#gear-career').selectOption(career);
  const weapons = page.locator('#gear-weapon-set-choice');
  await page.waitForFunction(
    ({ isRanged }) => {
      const select = document.querySelector('#gear-weapon-set-choice');
      if (!(select instanceof HTMLSelectElement) || select.disabled)
        return false;
      return [...select.options].some((option) =>
        isRanged
          ? option.textContent?.startsWith('Ranged · ')
          : /^One-handed ·/.test(option.textContent ?? '') &&
            !option.value.endsWith(':none'),
      );
    },
    { isRanged: rangedCase },
    { timeout: 90_000 },
  );
  const pair = await weapons
    .locator('option')
    .evaluateAll((options, isRanged) => {
      const option = isRanged
        ? options.find((entry) => entry.textContent?.startsWith('Ranged · '))
        : options.find(
            (entry) =>
              /^One-handed ·/.test(entry.textContent ?? '') &&
              !entry.value.endsWith(':none'),
          );
      return option?.value;
    }, rangedCase);
  assert.ok(pair, 'A source-compatible weapon configuration exists');
  await page.waitForFunction(
    (value) => {
      const select = document.querySelector('#gear-weapon-set-choice');
      return (
        select instanceof HTMLSelectElement &&
        !select.disabled &&
        [...select.options].some((option) => option.value === value)
      );
    },
    pair,
    { timeout: 30_000 },
  );
  await weapons.selectOption(pair);
  await page.waitForFunction(
    (slotName) =>
      [...document.querySelectorAll('.gear-preview__slot-select')].some(
        (button) =>
          button.getAttribute('aria-label')?.startsWith(`${slotName}:`) &&
          !button.getAttribute('aria-label')?.includes('Empty'),
      ),
    rangedCase ? 'Ranged' : 'Off Hand',
    { timeout: 30_000 },
  );
  await page.locator('#gear-dresser-view-tab').click();
  await page.locator('#gear-stance').selectOption(stance);
  if (rangedCase)
    assert.equal(
      await page
        .locator('.gear-preview__scene-viewport')
        .getAttribute('data-ranged-drawn'),
      'true',
      'The Engineer rifle stance must resolve to the drawn ranged pose',
    );
  await page.waitForFunction(
    () => document.querySelector('#gear-stance')?.value !== '',
    undefined,
    { timeout: 30_000 },
  );
  const animation = page.locator('#gear-animation');
  await animation.selectOption('cor_holster');
  const holsterMotion = await sourceMotionForPose(page, stance, 'cor_holster');
  await waitForMotionResponse(page, holsterMotion);
  await page
    .locator('.gear-preview__view-controls label')
    .filter({ hasText: 'Animate' })
    .locator('input')
    .uncheck();
  await page.waitForTimeout(1000);
  const heldParent = await canvas.evaluate(
    (element, slot) =>
      JSON.parse(element.dataset.heldAttachments).find(
        (item) => item.slot === slot,
      )?.parent,
    heldSlot,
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
    assert.equal(
      state.attachments.filter((item) => item.slot === heldSlot).length,
      1,
    );
    return state;
  };
  const beforeHolster = await sample('holster-before-event', {
    maxTime: 0.44,
    parent: heldParent,
    slot: heldSlot,
  });
  await page
    .locator('.gear-preview__view-controls label')
    .filter({ hasText: 'Animate' })
    .locator('input')
    .check();
  const afterHolster = await sample('holster-after-event', {
    minTime: 0.48,
    parentPrefix: 'Stow_',
    slot: heldSlot,
  });
  await page
    .locator('.gear-preview__view-controls label')
    .filter({ hasText: 'Animate' })
    .locator('input')
    .uncheck();
  await animation.selectOption('cor_draw');
  const drawMotion = await sourceMotionForPose(page, stance, 'cor_draw');
  await waitForMotionResponse(page, drawMotion);
  const beforeDraw = await sample('draw-before-event', {
    maxTime: 0.48,
    parentPrefix: 'Stow_',
    slot: heldSlot,
  });
  await page
    .locator('.gear-preview__view-controls label')
    .filter({ hasText: 'Animate' })
    .locator('input')
    .check();
  const afterDraw = await sample('draw-after-event', {
    minTime: 0.52,
    parent: heldParent,
    slot: heldSlot,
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
