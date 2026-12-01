const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const inputPath = process.argv[2];
if (!inputPath)
  throw new Error('Provide the authorized local ScryTome bootstrap.json path');

const bootstrapBytes = fs.readFileSync(path.resolve(inputPath));
const bootstrap = JSON.parse(bootstrapBytes.toString('utf8'));
const sourceGroups = bootstrap.lookGroups;
if (!sourceGroups)
  throw new Error('The ScryTome bootstrap is missing lookGroups');

const careerKeys = [
  ...new Set(
    Object.values(sourceGroups).flatMap((rows) =>
      rows.flatMap((row) => row.careers ?? []),
    ),
  ),
].sort();
const outputDirectory = path.resolve('public/gear-preview/look-groups/v1');
fs.mkdirSync(outputDirectory, { recursive: true });
let groupCount = 0;

for (const career of careerKeys) {
  const groups = [];
  for (const [slot, rows] of Object.entries(sourceGroups)) {
    for (const row of rows) {
      if (!row.careers?.includes(career)) continue;
      if (
        typeof row.lookGroup !== 'string' ||
        !Array.isArray(row.itemIds) ||
        row.itemIds.some((id) => !Number.isInteger(id))
      ) {
        throw new Error(`Invalid look group in ${career}/${slot}`);
      }
      groups.push({
        slot,
        lookGroup: row.lookGroup,
        modelId: row.modelId ?? null,
        itemIds: [...new Set(row.itemIds)],
      });
    }
  }
  const record = {
    schema: 'emissaryx/gear-preview/look-groups/1',
    sourceRevision: createHash('sha256').update(bootstrapBytes).digest('hex'),
    career,
    groups,
  };
  fs.writeFileSync(
    path.join(outputDirectory, `${career}.json`),
    `${JSON.stringify(record)}\n`,
  );
  groupCount += groups.length;
}

console.log(
  JSON.stringify(
    {
      sourceRevision: createHash('sha256').update(bootstrapBytes).digest('hex'),
      careers: careerKeys.length,
      groups: groupCount,
      outputDirectory,
    },
    null,
    2,
  ),
);
