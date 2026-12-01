'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');

const CAREERS_BY_CLIENT_ID = [
  'IRON_BREAKER',
  'SLAYER',
  'RUNE_PRIEST',
  'ENGINEER',
  'BLACK_ORC',
  'CHOPPA',
  'SHAMAN',
  'SQUIG_HERDER',
  'WITCH_HUNTER',
  'KNIGHT_OF_THE_BLAZING_SUN',
  'BRIGHT_WIZARD',
  'WARRIOR_PRIEST',
  'CHOSEN',
  'MARAUDER',
  'ZEALOT',
  'MAGUS',
  'SWORD_MASTER',
  'SHADOW_WARRIOR',
  'WHITE_LION',
  'ARCHMAGE',
  'BLACK_GUARD',
  'WITCH_ELF',
  'DISCIPLE_OF_KHAINE',
  'SORCERER',
];

function csvLine(line) {
  const cells = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"' && quoted && line[i + 1] === '"') {
      cell += '"';
      i++;
    } else if (char === '"') quoted = !quoted;
    else if (char === ',' && !quoted) {
      cells.push(cell);
      cell = '';
    } else cell += char;
  }
  if (quoted) throw new Error('Malformed quoted CSV row');
  cells.push(cell);
  return cells;
}

function lines(text) {
  return text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((line) => line.length);
}
function requiredPath(args, name) {
  const index = args.indexOf(`--${name}`);
  if (index < 0 || !args[index + 1]) throw new Error(`Missing --${name} path`);
  return path.resolve(args[index + 1]);
}
function digest(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}
function decodeText(buffer) {
  if (buffer[0] === 0xff && buffer[1] === 0xfe)
    return buffer.subarray(2).toString('utf16le');
  if (buffer[0] === 0xfe && buffer[1] === 0xff) {
    const swapped = Buffer.from(buffer.subarray(2));
    for (let i = 0; i + 1 < swapped.length; i += 2)
      [swapped[i], swapped[i + 1]] = [swapped[i + 1], swapped[i]];
    return swapped.toString('utf16le');
  }
  return buffer.toString('utf8');
}

function compile({
  entriesText,
  tiersText,
  namesText,
  columnsText,
  hashes,
  generatedAt,
}) {
  const columnRows = lines(columnsText).slice(1).map(csvLine);
  const columnMap = new Map(
    columnRows.map(([column, careerId]) => [Number(column), Number(careerId)]),
  );
  if (
    columnMap.size !== 24 ||
    CAREERS_BY_CLIENT_ID.some(
      (_, index) => columnMap.get(index + 1) !== index + 1,
    )
  ) {
    throw new Error(
      'Client career-column mapping is incomplete or differs from the verified 1–24 career IDs',
    );
  }

  const tierRows = lines(tiersText).slice(1).map(csvLine);
  const tiers = new Map(
    tierRows.map(([id, tier]) => [Number(id), Number(tier)]),
  );
  if (
    !tiers.size ||
    [...tiers.values()].some(
      (tier) => !Number.isInteger(tier) || tier < 1 || tier > 4,
    )
  ) {
    throw new Error('Invalid client armour-set tier data');
  }

  const names = new Map();
  for (const line of lines(namesText)) {
    const split = line.indexOf('\t');
    if (split < 0) continue;
    const id = Number(line.slice(0, split));
    const name = line.slice(split + 1).trim();
    if (Number.isInteger(id) && name) names.set(id, name);
  }

  const header = csvLine(lines(entriesText)[0]);
  const careerColumns = CAREERS_BY_CLIENT_ID.map((_, index) =>
    header.indexOf(`career ${index + 1}`),
  );
  const setColumn = header.indexOf('set id');
  if (setColumn < 0 || careerColumns.some((index) => index < 0))
    throw new Error('Armour entry CSV is missing expected columns');
  const grouped = new Map(
    CAREERS_BY_CLIENT_ID.map((career) => [career, new Map()]),
  );
  const entryRows = lines(entriesText).slice(1).map(csvLine);
  for (const row of entryRows) {
    const setId = Number(row[setColumn]);
    if (!tiers.has(setId) || !names.has(setId))
      throw new Error(`Set ${setId} lacks a source name or tier`);
    for (let index = 0; index < careerColumns.length; index++) {
      const itemId = row[careerColumns[index]]?.trim();
      if (!itemId) continue;
      if (!/^\d+$/.test(itemId))
        throw new Error(`Invalid item ID for ${CAREERS_BY_CLIENT_ID[index]}`);
      if (itemId === '0') continue; // Client data uses zero to mean an intentionally empty career slot.
      const career = CAREERS_BY_CLIENT_ID[index];
      if (!grouped.get(career).has(setId))
        grouped.get(career).set(setId, new Set());
      grouped.get(career).get(setId).add(itemId);
    }
  }

  const careers = Object.fromEntries(
    [...grouped].map(([career, sets]) => [
      career,
      {
        clientCareerId: CAREERS_BY_CLIENT_ID.indexOf(career) + 1,
        sets: [...sets.entries()]
          .map(([id, itemIds]) => ({
            clientSetId: id,
            name: names.get(id),
            tier: tiers.get(id),
            itemIds: [...itemIds],
          }))
          .sort((a, b) => a.tier - b.tier || a.clientSetId - b.clientSetId),
      },
    ]),
  );
  const itemCount = Object.values(careers).reduce(
    (sum, career) =>
      sum + career.sets.reduce((sub, set) => sub + set.itemIds.length, 0),
    0,
  );
  if (itemCount < entryRows.length)
    throw new Error(
      `Unexpectedly few career item references (${itemCount} found)`,
    );
  return {
    schemaVersion: 1,
    source: 'authorized-client-oldworldarmory',
    generatedAt,
    sourceRevision: Object.entries(hashes)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, hash]) => `${name}:${hash}`)
      .join('|'),
    counts: {
      careers: Object.keys(careers).length,
      sets: tiers.size,
      sourceRows: entryRows.length,
      itemReferences: itemCount,
    },
    careers,
  };
}

function selfTest() {
  const header = [
    'item id',
    'set id',
    ...CAREERS_BY_CLIENT_ID.map((_, index) => `career ${index + 1}`),
  ].join(',');
  const entries = [
    header,
    ...['430000', '430012', '430120'].map((firstId, row) =>
      [
        String(row + 1),
        '1',
        ...CAREERS_BY_CLIENT_ID.map((_, career) =>
          String(Number(firstId) + career),
        ),
      ].join(','),
    ),
  ].join('\n');
  const tiers = 'armor set id,tier (1 - 4)\n1,1';
  const names = "0\t\n1\tDecimator's";
  const columns = [
    'column,career',
    ...CAREERS_BY_CLIENT_ID.map((_, index) => `${index + 1},${index + 1}`),
  ].join('\n');
  const fixture = compile({
    entriesText: entries,
    tiersText: tiers,
    namesText: names,
    columnsText: columns,
    hashes: { fixture: 'fixture' },
    generatedAt: '2026-01-01T00:00:00.000Z',
  });
  if (
    fixture.careers.IRON_BREAKER.sets[0].itemIds.length !== 3 ||
    fixture.careers.SLAYER.sets[0].itemIds[0] !== '430001' ||
    fixture.counts.itemReferences !== 72
  )
    throw new Error('Client armour index self-test failed');
  let rejected = false;
  try {
    compile({
      entriesText: entries.replace('430000', 'not-an-id'),
      tiersText: tiers,
      namesText: names,
      columnsText: columns,
      hashes: { fixture: 'fixture' },
      generatedAt: '2026-01-01T00:00:00.000Z',
    });
  } catch {
    rejected = true;
  }
  if (!rejected)
    throw new Error('Client armour index accepted an invalid item ID');
  console.log('2 checks passed');
}

async function main(args) {
  if (args.includes('--self-test')) return selfTest();
  const inputs = {
    entries: requiredPath(args, 'entries'),
    tiers: requiredPath(args, 'tiers'),
    names: requiredPath(args, 'names'),
    columns: requiredPath(args, 'career-columns'),
  };
  const output = requiredPath(args, 'output');
  const force = args.includes('--force');
  if (fs.existsSync(output) && !force)
    throw new Error(
      `Refusing to overwrite existing output without --force: ${output}`,
    );
  const buffers = Object.fromEntries(
    Object.entries(inputs).map(([name, file]) => [name, fs.readFileSync(file)]),
  );
  const result = compile({
    entriesText: decodeText(buffers.entries),
    tiersText: decodeText(buffers.tiers),
    namesText: decodeText(buffers.names),
    columnsText: decodeText(buffers.columns),
    hashes: Object.fromEntries(
      Object.entries(buffers).map(([name, buffer]) => [name, digest(buffer)]),
    ),
    generatedAt: new Date().toISOString(),
  });
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, `${JSON.stringify(result, null, 2)}\n`, {
    flag: force ? 'w' : 'wx',
  });
  console.log(
    JSON.stringify(
      { output, ...result.counts, sourceRevision: result.sourceRevision },
      null,
      2,
    ),
  );
}

main(process.argv.slice(2)).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
