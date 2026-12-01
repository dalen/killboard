#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');

const repo = path.resolve(__dirname, '..');
const defaultClientRoot = 'E:/Warhammer Things/gitlab/Data/DATA.MYP/data';
const args = new Map();
for (let i = 2; i < process.argv.length; i += 1) {
  if (process.argv[i].startsWith('--'))
    args.set(process.argv[i], process.argv[i + 1]);
}
const featuresPath = path.resolve(
  args.get('--features') ??
    path.join(defaultClientRoot, 'gamedata/pregame_features.csv'),
);
const stringsPath = path.resolve(
  args.get('--strings') ??
    path.join(
      defaultClientRoot,
      'strings/english/pregame/creationfeatures.txt',
    ),
);
const outputPath = path.resolve(
  args.get('--out') ??
    path.join(repo, 'public/gear-preview/character-features.v1.json'),
);

const careerLines = [
  ['IRON_BREAKER', 'IRON_BREAKER'],
  ['SLAYER', 'SLAYER'],
  ['RUNE_PRIEST', 'RUNE_PRIEST'],
  ['ENGINEER', 'ENGINEER'],
  ['BLACK_ORC', 'BLACK_ORC'],
  ['CHOPPA', 'CHOPPA'],
  ['SHAMAN', 'SHAMAN'],
  ['SQUIG_HERDER', 'SQUIG_HERDER'],
  ['WITCH_HUNTER', 'WITCH_HUNTER'],
  ['KNIGHT_OF_THE_BLAZING_SUN', 'KNIGHT'],
  ['BRIGHT_WIZARD', 'BRIGHT_WIZARD'],
  ['WARRIOR_PRIEST', 'WARRIOR_PRIEST'],
  ['CHOSEN', 'CHOSEN'],
  ['MARAUDER', 'MARAUDER'],
  ['ZEALOT', 'ZEALOT'],
  ['MAGUS', 'MAGUS'],
  ['SWORD_MASTER', 'SWORDMASTER'],
  ['SHADOW_WARRIOR', 'SHADOW_WARRIOR'],
  ['WHITE_LION', 'WHITE_LION'],
  ['ARCHMAGE', 'ARCHMAGE'],
  ['BLACK_GUARD', 'BLACKGUARD'],
  ['WITCH_ELF', 'WITCH_ELF'],
  ['DISCIPLE_OF_KHAINE', 'DISCIPLE'],
  ['SORCERER', 'SORCERER'],
];
const displayLabels = {
  LABEL_FEATURE_ACCESSORY: 'Accessory',
  LABEL_FEATURE_BEARD: 'Beard',
  LABEL_FEATURE_CIRCLET: 'Circlet',
  LABEL_FEATURE_CIRCLET_COLOR: 'Circlet colour',
  LABEL_FEATURE_EARS: 'Ears',
  LABEL_FEATURE_EYE_COLOR: 'Eye colour',
  LABEL_FEATURE_FACE: 'Face',
  LABEL_FEATURE_HAIR: 'Hair',
  LABEL_FEATURE_HAIR_COLOR: 'Hair colour',
  LABEL_FEATURE_JEWELRY: 'Jewellery',
  LABEL_FEATURE_METAL_COLOR: 'Metal colour',
  LABEL_FEATURE_SCAR: 'Scar',
  LABEL_FEATURE_SKIN_COLOR: 'Skin colour',
  LABEL_FEATURE_TATOO: 'Tattoo',
  LABEL_FEATURE_TATOO_COLOR: 'Tattoo colour',
  LABEL_FEATURE_TEETH: 'Teeth',
  LABEL_FEATURE_TEETH_COLOR: 'Teeth colour',
  LABEL_FEATURE_TEETH_METAL_COLOR: 'Teeth metal colour',
};

function parseCsvLine(line) {
  const cells = [];
  let value = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"' && quoted && line[i + 1] === '"') {
      value += '"';
      i += 1;
    } else if (char === '"') quoted = !quoted;
    else if (char === ',' && !quoted) {
      cells.push(value);
      value = '';
    } else value += char;
  }
  cells.push(value);
  return cells;
}

function readCsvRows(filePath) {
  const lines = fs
    .readFileSync(filePath, 'utf8')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter(Boolean);
  const headerIndex = lines.findIndex(
    (line) =>
      line.includes('FEATURE_GENDER') &&
      line.includes('FEATURE_CAREER') &&
      line.includes('featureStringIdBase'),
  );
  if (headerIndex < 0)
    throw new Error(`Creator feature CSV header not found: ${filePath}`);
  const headers = parseCsvLine(lines[headerIndex]);
  return lines
    .slice(headerIndex + 1)
    .map(parseCsvLine)
    .filter((cells) => /^\d+$/.test(cells[0] ?? ''))
    .map((cells) =>
      Object.fromEntries(
        headers.map((key, index) => [key, cells[index] ?? '']),
      ),
    );
}

const featureRows = readCsvRows(featuresPath);
const stringBuffer = fs.readFileSync(stringsPath);
const stringText =
  stringBuffer[0] === 0xff && stringBuffer[1] === 0xfe
    ? stringBuffer.subarray(2).toString('utf16le')
    : stringBuffer.toString('utf8').replace(/^\uFEFF/, '');
const localizedStrings = new Map();
for (const line of stringText.split(/\r?\n/)) {
  const separator = line.indexOf('\t');
  if (separator > 0)
    localizedStrings.set(line.slice(0, separator), line.slice(separator + 1));
}

const careers = {};
for (const [pageCareer, sourceCareer] of careerLines) {
  const careerRows = featureRows.filter(
    (row) => row.FEATURE_CAREER === sourceCareer,
  );
  if (!careerRows.length)
    throw new Error(
      `No original creator features for ${pageCareer} (${sourceCareer})`,
    );
  const genders = {};
  for (const genderName of ['MALE', 'FEMALE']) {
    const rows = careerRows.filter((row) => row.FEATURE_GENDER === genderName);
    if (!rows.length) continue;
    const gender = genderName === 'MALE' ? 1 : 2;
    genders[gender] = rows.map((row, index) => {
      const base = row.featureStringIdBase;
      const available = [...localizedStrings.keys()]
        .flatMap((key) => {
          const match = new RegExp(
            `^${base.replace(/[.*+?^${}()|[\\]\\]/g, '\\$&')}_(\\d+)$`,
          ).exec(key);
          return match ? [[Number(match[1]), localizedStrings.get(key)]] : [];
        })
        .sort((a, b) => a[0] - b[0]);
      if (!base || !available.length)
        throw new Error(
          `Missing localized option labels for ${pageCareer}/${genderName} feature ${row.FEATURE_LABEL}`,
        );
      for (let i = 0; i < available.length; i += 1) {
        if (available[i][0] !== i + 1)
          throw new Error(
            `Non-contiguous string IDs for ${base}; stopped at ${i + 1}`,
          );
      }
      const featureLabel = row.FEATURE_LABEL;
      return {
        index,
        featureLabel,
        label:
          displayLabels[featureLabel] ??
          featureLabel
            .replace(/^LABEL_FEATURE_/, '')
            .replaceAll('_', ' ')
            .toLowerCase(),
        featureStringIdBase: base,
        optionNames: available.map(([, name]) => name),
      };
    });
  }
  careers[pageCareer] = { sourceCareer, genders };
}

const output = {
  schema: 'emissaryx/gear-preview/character-features/1',
  generated: new Date().toISOString().slice(0, 10),
  source:
    'Authorized local Warhammer client gamedata/pregame_features.csv and English pregame/creationfeatures.txt. Labels follow filtered feature order; character-art option counts determine the supported/renderable subset.',
  careers,
};
fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, `${JSON.stringify(output)}\n`);
console.log(
  `Wrote ${Object.keys(careers).length} career feature maps to ${outputPath}`,
);
