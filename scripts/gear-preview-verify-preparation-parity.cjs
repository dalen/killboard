const assert = require('node:assert/strict');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4236';
const cases = [
  {
    id: 2237440,
    body: 'emm',
    models: [2549, 2550],
    unplacedArmoryTrophy: {
      slot: 'TROPHY1',
      itemId: '88922',
      trophyLocation: 0,
      trophyLocationIndex: 0,
    },
  },
  { id: 645193, body: 'emm', models: [9704, 9706], mountedTrophies: true },
];
const surfaces = ['armory', 'gear-preview'];

async function preparedAppearance(page, surface, testCase) {
  const { id, models, mountedTrophies } = testCase;
  const settings = surface === 'gear-preview' ? '#gearpreview=animate=0' : '';
  await page.goto(
    `${baseUrl}/character/${id}/${surface}?gpInspectWartoolMaterials=1&gpInspectTrophies=1${settings}`,
    { waitUntil: 'domcontentloaded' },
  );
  await page.waitForFunction(
    ({ id, models, mountedTrophies }) => {
      const canvas = document.querySelector('[data-renderer-model] canvas');
      const fiberKey =
        canvas &&
        Object.keys(canvas).find((key) => key.startsWith('__reactFiber$'));
      for (let node = fiberKey && canvas[fiberKey]; node; node = node.return) {
        const snapshot = node.memoizedProps?.snapshot;
        if (
          snapshot?.identity.characterId === id &&
          snapshot.look.figure.length > 1 &&
          models.every((id) =>
            snapshot.renderer.wornModels.some(
              (item) => item.modelId === id && item.dyes,
            ),
          )
        ) {
          const model = canvas.closest('[data-renderer-model]').dataset
            .rendererModel;
          const rendered = window.__gearPreviewWartoolMaterials?.[model];
          return (
            rendered?.figureTextureAtlases?.length > 0 &&
            rendered.wornParts.length > 0 &&
            (!mountedTrophies ||
              JSON.parse(canvas.dataset.trophyAttachments ?? '[]').length > 0)
          );
        }
      }
      return false;
    },
    { id, models, mountedTrophies },
    { timeout: 30_000 },
  );

  const canvas = page.locator('[data-renderer-model] canvas').first();
  return canvas.evaluate(
    (element, expected) => {
      const fiberKey = Object.keys(element).find((key) =>
        key.startsWith('__reactFiber$'),
      );
      for (let node = element[fiberKey]; node; node = node.return) {
        const snapshot = node.memoizedProps?.snapshot;
        if (snapshot?.identity.characterId !== expected.id) continue;
        const { identity, look, renderer, attachments, visibility, equipment } =
          snapshot;
        const bySlot = (a, b) =>
          String(a.slot).localeCompare(String(b.slot), 'en');
        const sorted = (records) => [...records].sort(bySlot);
        const model = element.closest('[data-renderer-model]').dataset
          .rendererModel;
        return {
          identity: {
            career: identity.career,
            careerId: identity.careerId,
            race: identity.race,
            sex: identity.sex,
            body: identity.body,
            artId: identity.artId,
            renderedModel: model,
          },
          figure: look.figure,
          parts: look.parts,
          variantRequests: [...look.variantRequests].sort(),
          visibleArmour: sorted(renderer.wornModels),
          heldItems: sorted(renderer.heldItems),
          weaponScale: renderer.weaponScale,
          alternateArmour: sorted(
            equipment
              .filter(
                (entry) =>
                  entry.visible &&
                  expected.models.includes(
                    entry.alternateAppearanceModelId ?? entry.modelId,
                  ),
              )
              .map(
                ({
                  slot,
                  itemId,
                  alternateAppearanceId,
                  alternateAppearanceModelId,
                  modelId,
                }) => ({
                  slot,
                  itemId,
                  visualItemId: alternateAppearanceId ?? itemId,
                  visualModelId: alternateAppearanceModelId ?? modelId,
                }),
              ),
          ),
          showHelm: visibility.showHelm,
          showCloak: visibility.showCloak,
          heraldry: attachments.heraldry,
          trophies: sorted(attachments.trophies).map(
            ({ slot, itemId, trophyLocation, trophyLocationIndex }) => ({
              slot,
              itemId,
              trophyLocation,
              trophyLocationIndex,
            }),
          ),
        };
      }
      throw Error('Prepared character snapshot is missing');
    },
    { id, models },
  );
}

withGearPreviewBrowser(async (browser) => {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));

    for (const testCase of cases) {
      const prepared = [];
      for (const surface of surfaces) {
        prepared.push(await preparedAppearance(page, surface, testCase));
      }
      const [armory, gearPreview] = prepared;
      assert.equal(armory.identity.body, testCase.body);
      const unplaced = testCase.unplacedArmoryTrophy;
      if (unplaced && !process.argv.includes('--strict-trophies')) {
        const isUnplacedSlot = ({ slot }) => slot === unplaced.slot;
        assert.deepEqual(
          armory.trophies.filter(isUnplacedSlot),
          [unplaced],
          'Expected the documented Armory-only unplaced trophy record',
        );
        assert.deepEqual(
          gearPreview.trophies.filter(isUnplacedSlot),
          [],
          'Gear Preview must exclude the unplaced trophy',
        );
        console.log(
          `Known raw snapshot difference for ${testCase.id}: Armory retains ${unplaced.slot} at location 0`,
        );
        assert.deepEqual(
          gearPreview,
          {
            ...armory,
            trophies: armory.trophies.filter((entry) => !isUnplacedSlot(entry)),
          },
          `Renderable preparation differs for profile ${testCase.id}`,
        );
      } else {
        assert.deepEqual(
          gearPreview,
          armory,
          `Equivalent profile ${testCase.id} prepared differently in Gear Preview and Armory`,
        );
      }
      console.log(`Prepared character parity passed for ${testCase.id}`);
    }
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
