const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4176';
const expectedGroups = [
  { label: 'Event and armour slots', count: 8 },
  { label: 'Pocket and weapon slots', count: 6 },
  { label: 'Jewelry and trophy slots', count: 9 },
];
const expectedSlotCounts = {
  Event: 1,
  Helm: 1,
  Shoulder: 1,
  Back: 1,
  Body: 1,
  Gloves: 1,
  Belt: 1,
  Boots: 1,
  'Jewellery 1': 1,
  'Jewellery 2': 1,
  'Jewellery 3': 1,
  'Jewellery 4': 1,
  'Trophy 1': 1,
  'Trophy 2': 1,
  'Trophy 3': 1,
  'Trophy 4': 1,
  'Trophy 5': 1,
  Pocket: 2,
  'Main Hand': 1,
  Standard: 1,
  'Off Hand': 1,
  Ranged: 1,
};
const expectedEmptyIcons = {
  Standard: 'ge_banner.png',
  Ranged: 'ge_range.png',
};
const viewports = [
  { name: 'desktop', width: 1600, height: 1000 },
  { name: 'tablet', width: 900, height: 900 },
  { name: 'phone', width: 390, height: 844 },
];

withGearPreviewBrowser(async (browser) => {
  const page = await browser.newPage({
    viewport: viewports[0],
    deviceScaleFactor: 1,
  });
  const pageErrors = [];
  const relevantRequestFailures = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('requestfailed', (request) => {
    if (
      /gear-preview\/ui\/empty\/|gear-preview\/ui\/slot-frame/i.test(
        request.url(),
      )
    )
      relevantRequestFailures.push(request.url());
  });

  await page.goto(
    `${baseUrl}/character/645193/gear-preview#gearpreview=animate=0`,
    { waitUntil: 'domcontentloaded', timeout: 45_000 },
  );
  await page
    .locator('.gear-preview__scene-viewport canvas')
    .waitFor({ state: 'visible', timeout: 60_000 });
  await page
    .getByRole('button', { name: 'Clear equipment', exact: true })
    .waitFor({ state: 'visible', timeout: 30_000 });
  await page.waitForFunction(
    () => {
      const body =
        document
          .querySelector('[aria-label^="Body:"]')
          ?.getAttribute('aria-label') ?? '';
      const armor = document.querySelector('#gear-armor-set-choice');
      return (
        body.startsWith('Body:') &&
        !body.includes('Empty') &&
        armor instanceof HTMLSelectElement &&
        !armor.disabled &&
        Boolean(armor.value)
      );
    },
    undefined,
    { timeout: 60_000 },
  );
  await page
    .getByRole('button', { name: 'Clear equipment', exact: true })
    .click();
  await page.waitForFunction(
    () => {
      const buttons = [
        ...document.querySelectorAll('.gear-preview__slot-select'),
      ];
      return (
        buttons.length === 23 &&
        buttons.every((button) =>
          button.getAttribute('aria-label')?.includes(': Empty.'),
        )
      );
    },
    undefined,
    { timeout: 30_000 },
  );

  const measurements = [];
  for (const viewport of viewports) {
    await page.setViewportSize({
      width: viewport.width,
      height: viewport.height,
    });
    await page.waitForTimeout(300);
    const state = await page.evaluate(
      ({
        expectedGroups: groups,
        expectedSlotCounts: counts,
        expectedEmptyIcons: icons,
      }) => {
        const groupsState = groups.map(({ label, count }) => {
          const group = document.querySelector(`[aria-label="${label}"]`);
          const buttons = group
            ? [...group.querySelectorAll('.gear-preview__slot-select')]
            : [];
          return {
            label,
            exists: Boolean(group),
            count: buttons.length,
            expectedCount: count,
            rect: group
              ? (() => {
                  const r = group.getBoundingClientRect();
                  return { x: r.x, y: r.y, width: r.width, height: r.height };
                })()
              : null,
          };
        });
        const buttons = [
          ...document.querySelectorAll('.gear-preview__slot-select'),
        ];
        const slots = buttons.map((button) => {
          const name = button.querySelector('small')?.textContent?.trim() ?? '';
          const image = button.querySelector('img');
          const rect = button.getBoundingClientRect();
          return {
            name,
            label: button.getAttribute('aria-label'),
            image: image?.currentSrc ?? '',
            imageLoaded: Boolean(image?.complete && image?.naturalWidth > 0),
            rect: {
              x: rect.x,
              y: rect.y,
              width: rect.width,
              height: rect.height,
            },
          };
        });
        const countByName = Object.fromEntries(
          Object.keys(counts).map((name) => [
            name,
            slots.filter((slot) => slot.name === name).length,
          ]),
        );
        const iconMatches = Object.fromEntries(
          Object.entries(icons).map(([name, icon]) => {
            const slot = slots.find((entry) => entry.name === name);
            return [
              name,
              Boolean(
                slot?.label?.startsWith(`${name}: Empty.`) &&
                slot.image
                  .toLowerCase()
                  .endsWith(`/gear-preview/ui/empty/${icon}`) &&
                slot.imageLoaded,
              ),
            ];
          }),
        );
        const standard = slots.find((slot) => slot.name === 'Standard')?.rect;
        const ranged = slots.find((slot) => slot.name === 'Ranged')?.rect;
        const standardRangedOverlap = Boolean(
          standard &&
          ranged &&
          standard.x < ranged.x + ranged.width &&
          standard.x + standard.width > ranged.x &&
          standard.y < ranged.y + ranged.height &&
          standard.y + standard.height > ranged.y,
        );
        return {
          viewport: { width: innerWidth, height: innerHeight },
          documentWidth: document.documentElement.scrollWidth,
          groups: groupsState,
          slotCount: slots.length,
          countByName,
          slots,
          iconMatches,
          standardRangedOverlap,
        };
      },
      { expectedGroups, expectedSlotCounts, expectedEmptyIcons },
    );
    measurements.push({ name: viewport.name, ...state });
    await page.screenshot({
      path: path.join(
        os.tmpdir(),
        `gear-preview-empty-slots-${viewport.name}.png`,
      ),
      fullPage: true,
    });
  }

  const result = { measurements, pageErrors, relevantRequestFailures };
  console.log(JSON.stringify(result, null, 2));
  for (const measurement of measurements) {
    assert.equal(
      measurement.documentWidth,
      measurement.viewport.width,
      `${measurement.name}: page must not overflow horizontally`,
    );
    assert.equal(
      measurement.slotCount,
      23,
      `${measurement.name}: all client paper-doll slots must remain present`,
    );
    for (const group of measurement.groups) {
      assert.ok(
        group.exists &&
          group.count === group.expectedCount &&
          group.rect.width > 0 &&
          group.rect.height > 0,
        `${measurement.name}: ${group.label} must retain its complete populated layout`,
      );
    }
    for (const [name, expectedCount] of Object.entries(expectedSlotCounts)) {
      assert.equal(
        measurement.countByName[name],
        expectedCount,
        `${measurement.name}: ${name} slot count`,
      );
    }
    assert.ok(
      measurement.slots.every(
        (slot) => slot.label?.includes(': Empty.') && slot.imageLoaded,
      ),
      `${measurement.name}: every empty slot must have its empty label and loaded client icon`,
    );
    assert.deepEqual(
      measurement.iconMatches,
      { Standard: true, Ranged: true },
      `${measurement.name}: Standard and Ranged must use their matching original empty-slot icons`,
    );
    assert.equal(
      measurement.standardRangedOverlap,
      false,
      `${measurement.name}: Standard and Ranged controls must not overlap`,
    );
  }
  assert.equal(
    pageErrors.length,
    0,
    'Empty layouts must not raise page errors',
  );
  assert.equal(
    relevantRequestFailures.length,
    0,
    'Empty-slot frames and icons must load successfully',
  );
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
