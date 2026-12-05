const fs = require('node:fs');
const path = require('node:path');
const catalogue = JSON.parse(
  fs.readFileSync('src/data/armorSetCatalogue.json', 'utf8'),
);
const index = JSON.parse(
  fs.readFileSync('src/data/armorSetPreviewImages.json', 'utf8'),
);
const gaps = JSON.parse(
  fs.readFileSync('public/armor-set-previews/catalogue-gaps.json', 'utf8'),
);
const root = 'public/armor-set-previews';
const careers = Object.keys(catalogue.sets[0].itemIdsByCareer);
const allPaths = [];
const errors = [];
for (const career of careers) {
  const slug = career.toLowerCase().replaceAll('_', '-');
  const manifest = JSON.parse(
    fs.readFileSync(path.join(root, slug, 'manifest.json'), 'utf8'),
  );
  const ids = manifest.discoveredSetIds ?? [];
  if (manifest.career !== career || ids.length !== 35)
    errors.push(`${career}: expected 35 discovered API ItemSets.`);
  const records = new Map(manifest.sets.map((record) => [record.id, record]));
  const expectedImages = manifest.sets.filter(
    (record) => record.status === 'ready',
  ).length;
  if (Object.keys(index[career] ?? {}).length !== expectedImages)
    errors.push(`${career}: image index doesn't cover every ready API set.`);
  for (const id of ids) {
    const record = records.get(id);
    const image = index[career]?.[id];
    if (!record) {
      errors.push(`${career}/${id}: missing manifest record.`);
      continue;
    }
    if (record.status === 'unavailable') {
      if (image)
        errors.push(
          `${career}/${id}: unavailable model has a substituted index image.`,
        );
      if (
        !gaps.unavailableModels?.some(
          (entry) => entry.career === career && entry.setId === id,
        )
      )
        errors.push(
          `${career}/${id}: unavailable model is missing from the gap report.`,
        );
      continue;
    }
    if (record.status !== 'ready' || !image) {
      errors.push(
        `${career}/${id}: missing ready manifest record or index path.`,
      );
      continue;
    }
    const filename = path.join('public', image.replace(/^\//, ''));
    if (!fs.existsSync(filename)) {
      errors.push(
        `${career}/${id}: referenced image file is missing (${image}).`,
      );
      continue;
    }
    const bytes = fs.readFileSync(filename);
    if (
      !bytes
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ||
      bytes.readUInt32BE(16) !== 640 ||
      bytes.readUInt32BE(20) !== 760
    ) {
      errors.push(`${career}/${id}: invalid PNG signature or dimensions.`);
    }
    if (record.image !== image)
      errors.push(`${career}/${id}: manifest and application index differ.`);
    allPaths.push(image);
  }
}
if (gaps.rows.length !== 72)
  errors.push(
    `Expected 72 unavailable static-catalogue rows; found ${gaps.rows.length}.`,
  );
for (const unavailable of gaps.unavailableModels ?? []) {
  const careerManifest = JSON.parse(
    fs.readFileSync(
      path.join(
        root,
        unavailable.career.toLowerCase().replaceAll('_', '-'),
        'manifest.json',
      ),
      'utf8',
    ),
  );
  const record = careerManifest.sets.find(
    (set) => set.id === unavailable.setId,
  );
  if (record?.status !== 'unavailable')
    errors.push(
      `${unavailable.career}/${unavailable.setId}: gap entry has no unavailable manifest record.`,
    );
}
if (errors.length) {
  process.stderr.write(`${JSON.stringify({ errors }, null, 2)}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(
    `${JSON.stringify({ careers: careers.length, renderedSets: allPaths.length, uniqueReferencedImages: new Set(allPaths).size, unavailableCatalogueRows: gaps.rows.length, unavailableModels: (gaps.unavailableModels ?? []).length, verified: true }, null, 2)}\n`,
  );
}
