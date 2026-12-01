const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync(
  path.join(
    __dirname,
    '../src/components/character/gearPreviewWeaponMetadata.ts',
  ),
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
const { getDefinedWeaponStance, heldItemMatchesWeaponKind } = mod.exports;
const MAIN = 'MAIN_HAND';
const OFF = 'OFF_HAND';
const EITHER = 'EITHER_HAND';
const twoHandedSword = [512, 2097153, 1, 10, true];
const oneHandedSword = [512, 1, 1, 10, false];
const shield = [512, 512, 7, 11, false];

assert.equal(
  heldItemMatchesWeaponKind(twoHandedSword, 10, MAIN, [MAIN, EITHER], true),
  true,
);
assert.equal(
  heldItemMatchesWeaponKind(twoHandedSword, 10, MAIN, [MAIN, EITHER], false),
  false,
);
assert.equal(
  heldItemMatchesWeaponKind(oneHandedSword, 10, MAIN, [MAIN, EITHER], false),
  true,
);
assert.equal(
  heldItemMatchesWeaponKind(shield, 10, OFF, [OFF, EITHER], false),
  true,
);
assert.equal(
  heldItemMatchesWeaponKind(twoHandedSword, 9, MAIN, [MAIN, EITHER], true),
  false,
);
assert.equal(
  heldItemMatchesWeaponKind(shield, 10, MAIN, [MAIN, EITHER], false),
  false,
);
assert.equal(
  heldItemMatchesWeaponKind(undefined, 10, MAIN, [MAIN, EITHER], false),
  false,
);

const matrix = 'id,main,unarmed,onehand\n0,42,1,2';
const stanceMap = { 1: 'un', 2: 'hw' };
assert.equal(getDefinedWeaponStance(matrix, 42, 1, stanceMap), 'hw');
assert.equal(getDefinedWeaponStance(matrix, 42, 2, stanceMap), undefined);
assert.equal(
  getDefinedWeaponStance('id,main,unarmed\n0,42,1', 42, 1, stanceMap),
  undefined,
);
assert.equal(getDefinedWeaponStance(matrix, 99, 1, stanceMap), undefined);

console.log(
  '11 authoritative handedness, career, slot and defined-matrix cases passed',
);
