const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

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
  'public',
  'armor-set-previews',
  'batch-manifest.json',
);
const baseUrl = process.env.GEAR_PREVIEW_BASE_URL ?? 'http://127.0.0.1:4184';
const background = process.env.ARMOR_PREVIEW_BACKGROUND ?? '#252525';
const facing = process.env.ARMOR_PREVIEW_FACING ?? 'front';
const statuses = new Map();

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
    process.stdout.write(`\n=== ${career} ===\n`);
    await runCareer(career);
  }
  const failed = [...statuses.values()].filter(
    ({ state }) => state === 'failed',
  );
  process.stdout.write(
    `\nBatch finished: ${careers.length - failed.length}/${careers.length} careers completed.\n`,
  );
  if (failed.length) process.exitCode = 1;
})().catch((error) => {
  process.stderr.write(`${error.stack ?? error}\n`);
  process.exitCode = 1;
});
