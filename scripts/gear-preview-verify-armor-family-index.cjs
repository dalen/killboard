const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const indexPath = path.join(
  root,
  'public/gear-preview/old-world-armour-index.v1.json',
);
const index = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
const families = [
  'Ruin',
  'Annihilator',
  'Conqueror',
  'Vanquisher',
  'Invader',
  'Warlord',
  'Sovereign',
];
let setCount = 0;
let memberCount = 0;

for (const [career, careerIndex] of Object.entries(index.careers)) {
  const snapshotPath = path.join(
    root,
    'public/gear-preview/catalogues/v1',
    `${career}.json`,
  );
  const snapshot = JSON.parse(fs.readFileSync(snapshotPath, 'utf8'));
  assert.equal(snapshot.complete, true, `${career} snapshot is incomplete`);
  assert.equal(snapshot.career, career, `${career} snapshot identity mismatch`);
  assert.equal(
    snapshot.clientArmourIndexRevision,
    index.sourceRevision,
    `${career} snapshot uses a different source index revision`,
  );

  const sets = careerIndex.sets.filter((set) =>
    families.some((family) =>
      set.name.toLowerCase().includes(family.toLowerCase()),
    ),
  );
  const familyNames = new Set(
    sets.flatMap((set) =>
      families.filter((family) =>
        set.name.toLowerCase().includes(family.toLowerCase()),
      ),
    ),
  );
  assert.deepEqual(
    [...familyNames].sort(),
    [...families].sort(),
    `${career} does not list all seven target families`,
  );

  const rows = [
    ...snapshot.armor,
    ...snapshot.indexedArmourCandidateRows,
    ...snapshot.indexedArmourRelatedMemberRows,
  ];
  const itemsById = new Map(rows.map((item) => [String(item.id), item]));
  for (const set of sets) {
    setCount++;
    for (const itemId of set.itemIds) {
      const item = itemsById.get(String(itemId));
      assert(item, `${career} ${set.name} is missing item ${itemId}`);
      assert(
        !item.careerRestriction?.length ||
          item.careerRestriction.includes(career),
        `${career} ${set.name} item ${itemId} rejects its indexed career`,
      );
      memberCount++;
    }
  }
}

console.log(
  JSON.stringify({
    careers: Object.keys(index.careers).length,
    familiesPerCareer: families.length,
    indexedFamilySets: setCount,
    resolvedCareerRestrictedMembers: memberCount,
  }),
);
