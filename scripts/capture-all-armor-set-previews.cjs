const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');

const root = process.cwd();
const catalogue = JSON.parse(
  fs.readFileSync(
    path.join(root, 'src', 'data', 'armorSetCatalogue.json'),
    'utf8',
  ),
);
const careers = Object.keys(catalogue.sets[0]?.itemIdsByCareer ?? {});
const batchManifestPath = path.join(
  root,
  '.cache',
  'armor-set-previews',
  'batch-manifest.json',
);
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4186';
const background = process.env.ARMOR_PREVIEW_BACKGROUND ?? '#252525';
const facing = process.env.ARMOR_PREVIEW_FACING ?? 'front';
const statuses = new Map();
if (fs.existsSync(batchManifestPath)) {
  const previous = JSON.parse(fs.readFileSync(batchManifestPath, 'utf8'));
  for (const status of previous.careers ?? [])
    statuses.set(status.career, status);
}

const readCareerManifest = (career) => {
  const filename = path.join(
    root,
    'public',
    'armor-set-previews',
    career.toLowerCase().replaceAll('_', '-'),
    'manifest.json',
  );
  if (!fs.existsSync(filename)) return undefined;
  return JSON.parse(fs.readFileSync(filename, 'utf8'));
};

const hasValidPng = (career, record) => {
  try {
    const filename = path.join(
      root,
      'public',
      'armor-set-previews',
      career.toLowerCase().replaceAll('_', '-'),
      `${record.id}.png`,
    );
    const png = fs.readFileSync(filename);
    return (
      png
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) &&
      png.readUInt32BE(16) === 640 &&
      png.readUInt32BE(20) === 760 &&
      png.length === record.bytes
    );
  } catch {
    return false;
  }
};

const canSkipCareer = (career) => {
  const prior = statuses.get(career);
  if (prior && prior.state !== 'completed') return false;
  const manifest = readCareerManifest(career);
  if (!manifest || manifest.career !== career) return false;
  const expectedCount = prior?.totalSets ?? 35;
  if (manifest.discoveredSetIds?.length !== expectedCount) return false;
  if (manifest.sets.length !== expectedCount) return false;
  return manifest.sets.every((record) =>
    record.status === 'unavailable'
      ? Boolean(record.unavailableReason)
      : record.status === 'ready' && hasValidPng(career, record),
  );
};

const saveBatchManifest = () => {
  const manifest = {
    schema: 'emissaryx/armor-set-render-batch/1',
    updatedAt: new Date().toISOString(),
    baseUrl,
    background,
    facing,
    careers: [...statuses.values()],
  };
  fs.mkdirSync(path.dirname(batchManifestPath), { recursive: true });
  fs.writeFileSync(batchManifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
};

const runCareer = (career) =>
  new Promise((resolve) => {
    const env = { ...process.env };
    delete env.ARMOR_PREVIEW_CHARACTER_ID;
    delete env.ARMOR_PREVIEW_SET_IDS;
    env.ARMOR_PREVIEW_CAREER = career;
    env.GEAR_PREVIEW_BASE_URL = baseUrl;
    env.ARMOR_PREVIEW_BACKGROUND = background;
    env.ARMOR_PREVIEW_FACING = facing;
    const child = spawn(
      process.execPath,
      [path.join(root, 'scripts', 'capture-armor-set-previews.cjs')],
      { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] },
    );
    let output = '';
    let errorOutput = '';
    child.stdout.on('data', (chunk) => {
      const value = chunk.toString();
      output += value;
      process.stdout.write(value);
    });
    child.stderr.on('data', (chunk) => {
      const value = chunk.toString();
      errorOutput += value;
      process.stderr.write(value);
    });
    child.on('close', (code) => {
      let summary;
      const result = output.match(
        /\{\s*"career"[\s\S]*?"unavailable"[\s\S]*?\}\s*$/,
      );
      if (result) {
        try {
          summary = JSON.parse(result[0]);
        } catch {
          summary = undefined;
        }
      }
      statuses.set(career, {
        career,
        state: code === 0 ? 'completed' : 'failed',
        exitCode: code,
        ...(summary
          ? {
              character: summary.character,
              totalSets: summary.totalSets,
              ready: summary.ready,
              unavailable: summary.unavailable,
            }
          : {}),
        error: code === 0 ? undefined : errorOutput.trim(),
        completedAt: new Date().toISOString(),
      });
      saveBatchManifest();
      resolve(code === 0);
    });
  });

(async () => {
  for (const career of careers) {
    if (canSkipCareer(career)) {
      process.stdout.write(
        `\n=== ${career}: complete cache verified, skipping ===\n`,
      );
      continue;
    }
    process.stdout.write(`\n=== ${career} ===\n`);
    await runCareer(career);
  }
  const failed = [...statuses.values()].filter(
    ({ state }) => state === 'failed',
  );
  process.stdout.write(
    `\nBatch finished: ${careers.length - failed.length}/${careers.length} careers completed.\n`,
  );
  if (failed.length) {
    process.exitCode = 1;
  } else {
    const indexBuild = spawnSync(
      process.execPath,
      [path.join(root, 'scripts', 'build-armor-set-preview-index.cjs')],
      { cwd: root, encoding: 'utf8' },
    );
    if (indexBuild.stdout) process.stdout.write(indexBuild.stdout);
    if (indexBuild.stderr) process.stderr.write(indexBuild.stderr);
    if (indexBuild.status !== 0)
      throw new Error(
        `Preview index generation failed with exit ${indexBuild.status}.`,
      );
  }
})().catch((error) => {
  process.stderr.write(`${error.stack ?? error}\n`);
  process.exitCode = 1;
});
