const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const sourcePath = path.resolve(
  __dirname,
  '../src/components/character/gearPreviewTraits.ts',
);
const source = fs.readFileSync(sourcePath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const loadedModule = { exports: {} };
new Function(
  'exports',
  'require',
  'module',
  '__filename',
  '__dirname',
  compiled,
)(
  loadedModule.exports,
  require,
  loadedModule,
  sourcePath,
  path.dirname(sourcePath),
);
const { resolveTraitComposition } = loadedModule.exports;

// Reuse the expected ownership cases in Wartool's characterArt.test.ts:
// hair/beard replace the head's scalp/chin locations; None returns uncovered
// head locations. Local FigurePart names and location IDs come from the
// authorized figure-part-locations catalog.
const groups = [
  {
    index: 0,
    options: [
      { value: 0, parts: ['base_head_a_01'] },
      { value: 1, parts: ['base_head_a_02'] },
    ],
  },
  {
    index: 1,
    options: [
      { value: 0, parts: ['base_hair_a_01'] },
      { value: 1, parts: ['base_hair_a_02'] },
    ],
  },
  {
    index: 2,
    options: [
      { value: 0, parts: [] },
      { value: 1, parts: ['base_beard_e_01'] },
      { value: 2, parts: ['base_beard_a_01'] },
    ],
  },
];
const locations = {
  base_head_a_01: [20, 22, 23, 24, 25],
  base_head_a_02: [20, 22],
  base_hair_a_01: [23, 25],
  base_hair_a_02: [23],
  base_beard_e_01: [24],
  base_beard_a_01: [24],
};

assert.deepEqual(
  resolveTraitComposition(groups, { 0: 1, 1: 0, 2: 1 }, locations),
  {
    decided: [20, 22, 23, 24, 25],
    parts: [
      { part: 'base_head_a_02', locations: [20, 22] },
      { part: 'base_hair_a_01', locations: [23, 25] },
      { part: 'base_beard_e_01', locations: [24] },
    ],
  },
);
assert.deepEqual(
  resolveTraitComposition(groups, { 0: 0, 1: 1, 2: 0 }, locations),
  {
    decided: [20, 22, 23, 24, 25],
    parts: [
      { part: 'base_head_a_01', locations: [20, 22, 24, 25] },
      { part: 'base_hair_a_02', locations: [23] },
    ],
  },
);
console.log(
  'Wartool traitLook location-ownership cases passed against the local resolver.',
);
