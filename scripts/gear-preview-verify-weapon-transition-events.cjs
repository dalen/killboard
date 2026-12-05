const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4227';
const transitionMode = process.env.GEAR_PREVIEW_TRANSITION_MODE ?? 'melee';
const caseByMode = {
  melee: {
    career: 'IRON_BREAKER',
    slot: 1,
    stance: 'hws',
    label: 'Off Hand',
    prefix: 'One-handed ·',
    requiresPair: true,
  },
  ranged: {
    career: 'ENGINEER',
    slot: 2,
    stance: 'ri',
    label: 'Ranged',
    prefix: 'Ranged ·',
  },
  axe: {
    career: 'IRON_BREAKER',
    slot: 0,
    stance: 'ga',
    label: 'Main Hand',
    prefix: 'Two-handed ·',
  },
  staff: {
    profile: 455483,
    animationSet: 8,
    slot: 0,
    stance: 'st',
    label: 'Main Hand',
  },
};
const selectedCase = caseByMode[transitionMode];
assert.ok(
  selectedCase,
  'Expected melee, ranged, axe, or staff transition mode',
);
const {
  career,
  slot: heldSlot,
  stance,
  profile = 645193,
  animationSet = 3,
} = selectedCase;
const captureDirectory =
  process.env.GEAR_PREVIEW_TRANSITION_CAPTURE_DIR ??
  path.join(os.tmpdir(), `gear-preview-weapon-events-${transitionMode}`);
const motionAssetResponses = [];
const waitForAttachment = async (page, predicate) =>
  page.waitForFunction(
    ({
      minTime,
      maxTime,
      parent,
      parentPrefix,
      pauseWhenMatched,
      slot = 1,
    }) => {
      const canvas = document.querySelector(
        '.gear-preview__scene-viewport canvas',
      );
      if (!canvas?.dataset.heldAttachments) return false;
      const time = Number(canvas.dataset.heldMotionTime);
      const attachments = JSON.parse(canvas.dataset.heldAttachments);
      const matched =
        (minTime == null || time > minTime) &&
        (maxTime == null || time < maxTime) &&
        attachments.some(
          (item) =>
            item.slot === slot &&
            (parent == null || item.parent === parent) &&
            (parentPrefix == null || item.parent?.startsWith(parentPrefix)),
        );
      if (matched && pauseWhenMatched) {
        const animate = [
          ...document.querySelectorAll('.gear-preview__view-controls label'),
        ]
          .find((label) => label.textContent.trim() === 'Animate')
          ?.querySelector('input');
        if (animate?.checked) animate.click();
      }
      return matched ? { time, attachments } : undefined;
    },
    predicate,
    { timeout: 30_000 },
  );
const sourceMotionForPose = async (page, stance, animation) =>
  page.evaluate(
    async ({ stance, animation, animationSet }) => {
      const response = await fetch(
        `https://assets.warol.net/live/animsets/${animationSet}.json`,
      );
      if (!response.ok)
        throw new Error(`Animation set request failed: ${response.status}`);
      const animSet = await response.json();
      return animSet.lists[stance]?.[animation] ?? null;
    },
    { stance, animation, animationSet },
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
  const session = await page.context().newCDPSession(page);
  await session.send('Network.setCacheDisabled', { cacheDisabled: true });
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
    await page.evaluate((profile) => {
      history.pushState(
        null,
        '',
        `/character/${profile}/gear-preview?gpInspectHeldMotion=1#gearpreview=animate=0`,
      );
      window.dispatchEvent(new PopStateEvent('popstate'));
    }, profile);
  } else {
    await page.goto(
      `${baseUrl}/character/${profile}/gear-preview?gpInspectHeldMotion=1#gearpreview=animate=0`,
      { waitUntil: 'domcontentloaded', timeout: 45_000 },
    );
  }
  const canvas = page.locator('.gear-preview__scene-viewport canvas');
  await canvas.waitFor({ state: 'visible', timeout: 60_000 });
  const weapons = page.locator('#gear-weapon-set-choice');
  if (career != null) {
    await page.locator('#gear-career').selectOption(career);
    await page.locator('#gear-dresser-weapons-tab').click();
    const option = await page.waitForFunction(
      ({ prefix, requiresPair, stance }) => {
        const select = document.querySelector('#gear-weapon-set-choice');
        if (!(select instanceof HTMLSelectElement) || select.disabled) return;
        return [...select.options].find(
          (option) =>
            option.textContent?.startsWith(prefix) &&
            (!requiresPair || !option.value.endsWith(':none')) &&
            (stance !== 'ga' ||
              /lucky pickaxe/i.test(option.textContent ?? '')),
        )?.value;
      },
      selectedCase,
      { timeout: 55_000 },
    );
    const pair = await option.jsonValue();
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
  }
  await page.waitForFunction(
    (slotName) =>
      [...document.querySelectorAll('.gear-preview__slot-select')].some(
        (button) =>
          button.getAttribute('aria-label')?.startsWith(`${slotName}:`) &&
          !button.getAttribute('aria-label')?.includes('Empty'),
      ),
    selectedCase.label,
    { timeout: 30_000 },
  );
  await page.locator('#gear-dresser-view-tab').click();
  const stanceSelect = page.locator('#gear-stance');
  if (await stanceSelect.count()) await stanceSelect.selectOption(stance);
  await page.waitForFunction(
    (tag) =>
      new URLSearchParams(location.hash.slice('#gearpreview='.length)).get(
        'stance',
      ) === tag,
    stance,
    { timeout: 15_000 },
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
    const matched = await waitForAttachment(page, predicate);
    const state = await matched.jsonValue();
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
    minTime:
      transitionMode === 'axe'
        ? 0.55
        : transitionMode === 'staff'
          ? 0.35
          : 0.48,
    pauseWhenMatched: true,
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
    maxTime: transitionMode === 'axe' ? 0.27 : 0.48,
    parentPrefix: 'Stow_',
    slot: heldSlot,
  });
  await page
    .locator('.gear-preview__view-controls label')
    .filter({ hasText: 'Animate' })
    .locator('input')
    .check();
  const afterDraw = await sample('draw-after-event', {
    minTime: transitionMode === 'axe' ? 0.3 : 0.52,
    parent: heldParent,
    slot: heldSlot,
  });
  if (transitionMode === 'ranged') {
    for (const frame of [beforeHolster, afterHolster, beforeDraw, afterDraw]) {
      const melee = frame.attachments.find(({ slot }) => slot === 0);
      assert.ok(
        melee && melee.parent === melee.stowBone,
        'The inactive melee weapon stays on its original stow bone in the ranged stance',
      );
    }
  }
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
        worktree: process.cwd(),
        revision: execFileSync('git', ['rev-parse', 'HEAD'], {
          encoding: 'utf8',
        }).trim(),
        modified: Boolean(
          execFileSync('git', ['status', '--porcelain'], {
            encoding: 'utf8',
          }).trim(),
        ),
        url: page.url(),
        cacheDisabled: true,
        gpu: await canvas.evaluate((element) => {
          const gl = element.getContext('webgl2');
          const debug = gl?.getExtension('WEBGL_debug_renderer_info');
          return debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : null;
        }),
        motionAssetResponses,
        weapon:
          career == null
            ? await page
                .getByRole('button', { name: /^Main Hand:/ })
                .getAttribute('aria-label')
            : await weapons.locator('option:checked').textContent(),
        eventFrames: { beforeHolster, afterHolster, beforeDraw, afterDraw },
        screenshots: captureDirectory,
        pageErrors: errors,
      },
      null,
      2,
    ),
  );
});
