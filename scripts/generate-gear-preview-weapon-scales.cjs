const fs = require('node:fs');
const path = require('node:path');

const dataRoot = 'E:/Warhammer Things/gitlab/Data/DATA.MYP/data/gamedata';
const monstersPath = path.resolve(
  process.argv.find((arg) => arg.startsWith('--monsters='))?.split('=')[1] ??
    `${dataRoot}/monsters.csv`,
);
const monnifsPath = path.resolve(
  process.argv.find((arg) => arg.startsWith('--monnifs='))?.split('=')[1] ??
    `${dataRoot}/monnifs.csv`,
);
const outputPath = path.resolve(
  process.argv.find((arg) => arg.startsWith('--out='))?.split('=')[1] ??
    'public/gear-preview/weapon-scales.v1.json',
);

function parseCsvLine(line) {
  const fields = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < line.length; index++) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        field += '"';
        index++;
      } else quoted = !quoted;
    } else if (char === ',' && !quoted) {
      fields.push(field);
      field = '';
    } else field += char;
  }
  fields.push(field);
  return fields;
}

function readRows(file, firstDataRow) {
  return fs
    .readFileSync(file, 'utf8')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .slice(firstDataRow)
    .filter((line) => line.trim())
    .map(parseCsvLine);
}

function build(monstersFile, monnifsFile) {
  const weaponScaleByNif = new Map();
  for (const row of readRows(monnifsFile, 2)) {
    const nifId = Number(row[0]);
    const percent = Number(row[12]);
    if (Number.isInteger(nifId) && Number.isFinite(percent))
      weaponScaleByNif.set(nifId, Math.abs(percent) / 100 || 1);
  }

  const weaponScaleByCreatureModel = {};
  let matched = 0;
  for (const row of readRows(monstersFile, 2)) {
    const creatureModelId = Number(row[0]);
    const nifId = Number(row[2]);
    if (!Number.isInteger(creatureModelId) || !Number.isInteger(nifId))
      continue;
    const scale = weaponScaleByNif.get(nifId);
    if (scale == null) continue;
    matched++;
    if (scale !== 1) weaponScaleByCreatureModel[creatureModelId] = scale;
  }

  return {
    snapshot: {
      source: 'Authorized Warhammer client monsters.csv + monnifs.csv',
      generated: new Date().toISOString().slice(0, 10),
      default: 1,
      nonDefaultModelCount: Object.keys(weaponScaleByCreatureModel).length,
      matchedModelCount: matched,
      weaponScaleByCreatureModel,
    },
    weaponScaleByNif,
  };
}

function selfTest() {
  const temp = fs.mkdtempSync(
    path.join(require('node:os').tmpdir(), 'gear-weapon-scales-'),
  );
  try {
    const monsters = path.join(temp, 'monsters.csv');
    const monnifs = path.join(temp, 'monnifs.csv');
    fs.writeFileSync(
      monsters,
      ',,NIF,,,\nID,name,#,Scale,Tall,Set\n44,"Dwarf, Male",144,100,63,4\n45,Human,145,100,70,5\n',
    );
    fs.writeFileSync(
      monnifs,
      'Info,Name,Name,Anim,,,,,,,,,,Weapon Scale\nID,name,name,set,run,walk,back,strafe,type,version,root,offset,scale\n144,Dwarf,Dwarf,0,1,1,1,1,1,1,0,0,120\n145,Human,Human,0,1,1,1,1,1,1,0,0,-110\n',
    );
    const built = build(monsters, monnifs).snapshot;
    if (
      built.weaponScaleByCreatureModel['44'] !== 1.2 ||
      built.weaponScaleByCreatureModel['45'] !== 1.1 ||
      built.matchedModelCount !== 2
    )
      throw new Error('Weapon scale joins/self-test failed');
    console.log('2 weapon scale generation cases passed');
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

if (process.argv.includes('--self-test')) selfTest();
else {
  const { snapshot } = build(monstersPath, monnifsPath);
  if (!snapshot.matchedModelCount)
    throw new Error(
      'No creature model/NIF rows matched; refusing to write an empty asset',
    );
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(snapshot)}\n`);
  console.log(
    `Generated ${snapshot.nonDefaultModelCount} non-default scales from ${snapshot.matchedModelCount} model/NIF mappings: ${outputPath}`,
  );
}
