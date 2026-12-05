const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const root = process.cwd();
const previewRoot = path.join(root, 'public', 'armor-set-previews');
const catalogue = JSON.parse(
  fs.readFileSync(
    path.join(root, 'src', 'data', 'armorSetCatalogue.json'),
    'utf8',
  ),
);
const careers = Object.keys(catalogue.sets[0]?.itemIdsByCareer ?? {});
const index = {};
const hashToImage = new Map();
const duplicates = [];
const issues = [];
const catalogueGaps = [];
const unavailableModels = [];
const manifestUpdates = [];

for (const career of careers) {
  const slug = career.toLowerCase().replaceAll('_', '-');
  const directory = path.join(previewRoot, slug);
  const manifestPath = path.join(directory, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    issues.push({ career, reason: 'Career manifest is missing.' });
    continue;
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const expectedSetIds = manifest.discoveredSetIds ?? [];
  const expectedSetCount = expectedSetIds.length;
  const records = new Map(manifest.sets.map((record) => [record.id, record]));
  if (records.size !== expectedSetCount)
    issues.push({
      career,
      expectedSetCount,
      foundSetCount: records.size,
      reason:
        'Career manifest does not cover its discovered production API ItemSets.',
    });
  index[career] = {};
  for (const setId of expectedSetIds) {
    const record = records.get(setId);
    if (!record) {
      issues.push({
        career,
        setId,
        reason: 'Discovered production API set is missing a manifest record.',
      });
      continue;
    }
    if (record.status === 'unavailable') {
      unavailableModels.push({
        career,
        setId,
        name: record.name,
        reason: record.unavailableReason,
        items: record.items,
      });
      continue;
    }
    if (record.status !== 'ready') {
      issues.push({
        career,
        setId,
        reason: record.unavailableReason ?? record.status,
      });
      continue;
    }
    const filename = path.join(directory, `${setId}.png`);
    if (!fs.existsSync(filename)) {
      issues.push({ career, setId, reason: 'PNG cache file is missing.' });
      continue;
    }
    const png = fs.readFileSync(filename);
    const validPng =
      png
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
      png.readUInt32BE(16) === 640 &&
      png.readUInt32BE(20) === 760 &&
      png.length === record.bytes;
    if (!validPng) {
      issues.push({ career, setId, reason: 'PNG cache validation failed.' });
      continue;
    }
    const hash = createHash('sha256').update(png).digest('hex');
    const ownPath = `/armor-set-previews/${slug}/${setId}.png`;
    record.sha256 = hash;
    const prior = hashToImage.get(hash);
    if (prior) {
      index[career][setId] = prior.image;
      record.image = prior.image;
      record.reusedFrom = prior;
      duplicates.push({
        career,
        setId,
        image: prior.image,
        reusedFrom: prior,
        sha256: hash,
      });
    } else {
      index[career][setId] = ownPath;
      record.image = ownPath;
      delete record.reusedFrom;
      hashToImage.set(hash, { career, setId, image: ownPath });
    }
  }
  manifestUpdates.push({ filename: manifestPath, manifest });
  const apiItemIds = new Set(
    manifest.sets.flatMap(
      (record) => record.items?.map((item) => item.id) ?? [],
    ),
  );
  for (const row of catalogue.sets) {
    if (!(row.itemIdsByCareer[career] ?? []).some((id) => id !== '0')) continue;
    const represented = (row.itemIdsByCareer[career] ?? []).some((id) =>
      apiItemIds.has(id),
    );
    if (!represented)
      catalogueGaps.push({
        career,
        catalogueRowId: row.id,
        tier: row.tier,
        itemIds: row.itemIdsByCareer[career].filter((id) => id !== '0'),
      });
  }
}

if (issues.length) {
  process.stderr.write(`${JSON.stringify({ issues }, null, 2)}\n`);
  process.exitCode = 1;
} else {
  for (const { filename, manifest } of manifestUpdates)
    fs.writeFileSync(filename, `${JSON.stringify(manifest, null, 2)}\n`);
  const target = path.join(root, 'src', 'data', 'armorSetPreviewImages.json');
  fs.writeFileSync(target, `${JSON.stringify(index, null, 2)}\n`);
  const gapsPath = path.join(previewRoot, 'catalogue-gaps.json');
  fs.writeFileSync(
    gapsPath,
    `${JSON.stringify(
      {
        checkedAt: new Date().toISOString(),
        source:
          'Production GraphQL item(id) and items(where:{id:{in}}) lookups',
        note: 'These static catalogue rows have item IDs but none of their career item IDs were returned by the production API, so they are excluded from the published preview index until their item records are available.',
        itemIdsNotFoundByCareer: catalogueGaps.reduce(
          (count, row) => count + row.itemIds.length,
          0,
        ),
        rows: catalogueGaps,
        unavailableModels,
      },
      null,
      2,
    )}\n`,
  );
  process.stdout.write(
    `${JSON.stringify({ careers: Object.keys(index).length, images: Object.values(index).reduce((sum, career) => sum + Object.keys(career).length, 0), uniqueImageHashes: hashToImage.size, deduplicated: duplicates.length, unavailableCatalogueRows: catalogueGaps.length, unavailableModels: unavailableModels.length, index: target, gaps: gapsPath }, null, 2)}\n`,
  );
}
