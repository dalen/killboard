const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { withGearPreviewBrowser } = require('./gear-preview-browser.cjs');

const catalogue = require('../src/data/armorSetCatalogue.json');
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:3000';
const careers = Object.keys(catalogue.sets[0].itemIdsByCareer);
const compare = (left, right) =>
  left.renown - right.renown ||
  left.setLevel - right.setLevel ||
  left.levelRequirement - right.levelRequirement ||
  left.apiName.localeCompare(right.apiName);

(async () => {
  await withGearPreviewBrowser(async (browser) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const tiersChecked = [];
    let blackOrcTier4 = [];
    for (const career of careers) {
      const slug = career.toLowerCase().replaceAll('_', '-');
      const manifest = JSON.parse(
        fs.readFileSync(
          path.join(
            process.cwd(),
            'public',
            'armor-set-previews',
            slug,
            'manifest.json',
          ),
          'utf8',
        ),
      );
      const sourceNames = new Map(
        manifest.sets.map((set) => [set.id, set.name]),
      );
      await page.goto(`${baseUrl}/items/armor-sets?career=${career}`, {
        waitUntil: 'networkidle',
        timeout: 60_000,
      });
      const tiers = await page
        .locator('.armor-sets-tier')
        .evaluateAll((sections) =>
          sections.map((section) => ({
            tier: Number(section.id.replace('tier-', '')),
            sets: [...section.querySelectorAll('.armor-set')].map((article) => {
              const metadata =
                article.querySelector('.armor-set-meta')?.textContent ?? '';
              const match = metadata.match(
                /Set level\s+(\d+)\s+·\s+Requires level\s+(\d+)(?:\s+·\s+Renown\s+(\d+))?/,
              );
              return {
                id: article.id.replace('set-', ''),
                displayName:
                  article.querySelector('h3')?.textContent?.trim() ?? '',
                setLevel: Number(match?.[1] ?? 0),
                levelRequirement: Number(match?.[2] ?? 0),
                renown: Number(match?.[3] ?? 0),
              };
            }),
          })),
        );
      for (const tier of tiers) {
        for (const set of tier.sets) {
          set.apiName = sourceNames.get(set.id);
          if (!set.apiName)
            throw new Error(
              `${career} tier ${tier.tier}: no source-manifest set name for ${set.id}.`,
            );
        }
        const expected = [...tier.sets].toSorted(compare);
        if (JSON.stringify(tier.sets) !== JSON.stringify(expected))
          throw new Error(
            `${career} tier ${tier.tier} progression order mismatch. Actual: ${tier.sets.map((set) => `${set.displayName} [${set.apiName}] RR${set.renown}/L${set.setLevel}/Req${set.levelRequirement}`).join(' | ')}; expected: ${expected.map((set) => `${set.displayName} [${set.apiName}] RR${set.renown}/L${set.setLevel}/Req${set.levelRequirement}`).join(' | ')}`,
          );
        tiersChecked.push({ career, tier: tier.tier, sets: tier.sets.length });
        if (career === 'BLACK_ORC' && tier.tier === 4) {
          blackOrcTier4 = tier.sets.filter((set) =>
            /Warlord|Sovereign/i.test(`${set.displayName} ${set.apiName}`),
          );
          const warlord = tier.sets.find((set) =>
            /Warlord/i.test(`${set.displayName} ${set.apiName}`),
          );
          await page.evaluate(
            (id) =>
              document
                .querySelector(`#set-${id}`)
                ?.scrollIntoView({ block: 'start' }),
            warlord?.id,
          );
          await page.waitForTimeout(150);
          await page.screenshot({
            path: path.join(
              os.tmpdir(),
              'armor-set-progression-black-orc-tier4.png',
            ),
            fullPage: false,
          });
        }
      }
    }
    console.log(
      JSON.stringify(
        {
          careerCount: careers.length,
          tierCount: tiersChecked.length,
          tiersChecked,
          blackOrcWarlordSovereign: blackOrcTier4,
          errors,
        },
        null,
        2,
      ),
    );
    await context.close();
    if (errors.length) throw new Error(`Page errors: ${errors.join(' | ')}`);
  });
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
