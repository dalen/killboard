const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const sourcePath = path.join(
  root,
  'src/components/character/gearPreviewDyes.ts',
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
const { resolveFigurePartAppearanceDyes } = loadedModule.exports;

const defaults = {
  diffuse: [1, 2, 3, 4, 5, 6, 7, 8],
  specular: [11, 12, 13, 14, 15, 16, 17, 18],
};
const sharedPalette = {
  index: 7,
  dyes: {
    diffuse: [201, 202, 203, 204, 0, 0, 0, 0],
    specular: [91, 92, 93, 94, 0, 0, 0, 0],
  },
};

assert.deepEqual(
  resolveFigurePartAppearanceDyes(
    {
      primary: 7,
      secondary: 7,
      defaultDiffuse: defaults.diffuse,
      defaultSpecular: defaults.specular,
    },
    [sharedPalette],
  ),
  {
    diffuse: [201, 202, 203, 204, 201, 202, 203, 204],
    specular: [91, 92, 93, 94, 91, 92, 93, 94],
  },
  'A and B both use the selected palette when the FigurePart shares a palette index',
);

assert.deepEqual(
  resolveFigurePartAppearanceDyes(
    {
      primary: 7,
      secondary: null,
      defaultDiffuse: defaults.diffuse,
      defaultSpecular: defaults.specular,
    },
    [sharedPalette],
  ),
  {
    diffuse: [201, 202, 203, 204, 5, 6, 7, 8],
    specular: [91, 92, 93, 94, 15, 16, 17, 18],
  },
  'An unmapped B channel preserves its original diffuse/specular defaults',
);

assert.deepEqual(
  resolveFigurePartAppearanceDyes(
    {
      primary: null,
      secondary: null,
      defaultDiffuse: defaults.diffuse,
      defaultSpecular: defaults.specular,
    },
    [],
  ),
  defaults,
  'When neither palette is available, both original channels are preserved',
);

const paletteData = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/appearance-palettes.json'),
    'utf8',
  ),
);
const bindings = Object.values(paletteData.arts).flatMap((art) =>
  Object.values(art.partPalettes ?? {}),
);
const sharedBindings = bindings.filter(
  (binding) => binding.primary != null && binding.primary === binding.secondary,
);
assert.equal(
  sharedBindings.length,
  18,
  'All 18 source records with a shared A/B palette remain represented',
);
assert.ok(
  bindings.every(
    (binding) =>
      binding.defaultDiffuse?.length === 8 &&
      binding.defaultSpecular?.length === 8,
  ),
  'Every generated FigurePart binding contains source diffuse/specular defaults for both channels',
);

console.log(
  `FigurePart appearance palette regression passed: ${sharedBindings.length} shared A/B source bindings and ${bindings.length} defaulted FigurePart mappings.`,
);
