const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const sourceFiles = [
  path.join(root, 'public/gear-preview/figleaf-appearance.json'),
  path.join(root, 'public/gear-preview/figleaf-item-appearance.json'),
];
const parts = {};
for (const file of sourceFiles) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const [name, part] of Object.entries(data.parts ?? {})) {
    const requestedVariants = Number(part.requestedVariants ?? 0) >>> 0;
    if (requestedVariants !== 0) parts[name] = requestedVariants;
  }
}

const output = {
  schema: 'emissaryx/gear-preview/figure-part-variants/1',
  generated: new Date().toISOString().slice(0, 10),
  source: sourceFiles.map((file) => path.relative(root, file).replaceAll(path.sep, '/')),
  parts: Object.fromEntries(Object.entries(parts).sort(([a], [b]) => a.localeCompare(b))),
};
fs.writeFileSync(path.join(root, 'public/gear-preview/figure-part-variants.v1.json'), `${JSON.stringify(output)}\n`);
console.log(`Generated ${Object.keys(parts).length} non-default Figleaf variant requests.`);
