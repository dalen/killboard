// Run from repository root: node scripts/gear-preview-verify-weapon-pose.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync(
  path.join(__dirname, '../src/components/character/gearPreviewWeaponPose.ts'),
  'utf8',
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
});
const mod = { exports: {} };
vm.runInNewContext(compiled.outputText, { exports: mod.exports, module: mod });
const { resolveWeaponPose, weaponIsStowed } = mod.exports;
const lookup = (main, off) =>
  main === 13
    ? 'ar'
    : main === 1 && off === 18
      ? 'hws'
      : main === 1
        ? 'hw'
        : 'un';
const tests = [
  [1, 0, 13, '', ['un', 'hw', 'ar'], 'hw', false, true],
  [1, 0, 13, 'ar', ['un', 'hw', 'ar'], 'ar', true, true],
  [0, 0, 13, '', ['un', 'ar'], 'ar', true, true],
  [0, 0, 13, '', ['un', 'hw'], 'un', false, true],
  [0, 0, 0, 'ar', ['un', 'ar'], 'un', false, false],
  [1, 18, 0, '', ['un', 'hws'], 'hws', false, true],
  [1, 0, 0, 'prop', ['un', 'hw', 'prop'], 'prop', false, true],
  [1, 0, 13, 'invalid', ['un', 'hw', 'ar'], 'hw', false, true],
  [1, 0, 13, 'ar', ['un', 'hw'], 'hw', false, true],
  [0, 0, 13, 'un', ['un', 'ar'], 'un', false, true],
  [0, 0, 0, '', [], 'un', false, false],
  [1, 0, 1, 'hw', ['un', 'hw'], 'hw', false, true],
];
for (const [
  main,
  off,
  ranged,
  requested,
  available,
  stance,
  drawn,
  hasWeapon,
] of tests) {
  const actual = resolveWeaponPose(
    main,
    off,
    ranged,
    requested,
    available,
    lookup,
  );
  assert.equal(actual.stance, stance);
  assert.equal(actual.rangedDrawn, drawn);
  assert.equal(actual.hasWeapon, hasWeapon);
}
const attachments = [
  ['RANGED_WEAPON', false, true],
  ['RANGED_WEAPON', true, false],
  ['MAIN_HAND', true, true],
  ['OFF_HAND', true, true],
  ['MAIN_HAND', false, false],
  ['OFF_HAND', false, false],
];
for (const [slot, drawn, expected] of attachments)
  assert.equal(weaponIsStowed(slot, drawn), expected);
console.log(tests.length + attachments.length + ' weapon pose cases passed');
