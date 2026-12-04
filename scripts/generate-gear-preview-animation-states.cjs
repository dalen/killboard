const fs = require('node:fs');
const path = require('node:path');

const dataRoot =
  process.env.ROR_CLIENT_GAMEDATA ??
  'E:/Warhammer Things/gitlab/Data/DATA.MYP/data/gamedata';
const outputPath = path.join(
  __dirname,
  '..',
  'public/gear-preview/animation-states.v1.json',
);

const parseCsvLine = (line) => {
  const fields = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        field += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === ',' && !quoted) {
      fields.push(field);
      field = '';
    } else {
      field += char;
    }
  }
  fields.push(field);
  if (quoted) throw new Error('Unterminated quoted CSV field');
  return fields;
};

const readCsv = (name) =>
  fs
    .readFileSync(path.join(dataRoot, name), 'utf8')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter(Boolean)
    .map(parseCsvLine);

const readLookupTree = () => {
  const xml = fs.readFileSync(
    path.join(dataRoot, 'anim_statedef_lookup.xml'),
    'utf8',
  );
  const root = { children: [] };
  const stack = [root];
  for (const match of xml.matchAll(/<\/?statedef_lookup\b[^>]*>/g)) {
    const tag = match[0];
    if (tag.startsWith('</')) {
      stack.pop();
      continue;
    }
    const attributes = Object.fromEntries(
      [...tag.matchAll(/([A-Za-z][\w-]*)="([^"]*)"/g)].map((entry) => [
        entry[1],
        entry[2],
      ]),
    );
    const node = { ...attributes, children: [] };
    stack.at(-1).children.push(node);
    if (!tag.endsWith('/>')) stack.push(node);
  }
  return root.children[0]?.children ?? [];
};

const sourcePoseRows = readCsv('anim_pose.csv');
const poseLabels = new Map(
  sourcePoseRows[0].flatMap((id, index) =>
    index >= 2 && /^\d+$/.test(id) && sourcePoseRows[2]?.[index]?.trim()
      ? [[Number(id), sourcePoseRows[2][index].trim()]]
      : [],
  ),
);
const posesByWield = Object.fromEntries(
  sourcePoseRows.slice(3).flatMap((row) => {
    const wieldId = Number(row[0]);
    if (!Number.isInteger(wieldId)) return [];
    const ids = sourcePoseRows[0].flatMap((id, column) =>
      column >= 2 && /^\d+$/.test(id) && row[column]?.trim()
        ? [Number(id)]
        : [],
    );
    return [[wieldId, ids]];
  }),
);
const lookups = {};
for (const poseNode of readLookupTree()) {
  const xmlCase = Number(poseNode.case);
  if (!Number.isInteger(xmlCase)) continue;
  const poseId = xmlCase;
  const add = (moveTypeId, wieldId, stateId) => {
    const id = Number(stateId);
    if (!Number.isInteger(id) || id === 0) return;
    (lookups[poseId] ??= []).push({ moveTypeId, wieldId, stateId: id });
  };
  if (poseNode.stateId != null) {
    add(null, null, poseNode.stateId);
    continue;
  }
  for (const move of poseNode.children) {
    const moveTypeId = /^\d+$/.test(move.case ?? '') ? Number(move.case) : null;
    if (move.stateId != null) {
      add(moveTypeId, null, move.stateId);
      continue;
    }
    for (const wield of move.children) {
      add(
        moveTypeId,
        /^\d+$/.test(wield.case ?? '') ? Number(wield.case) : null,
        wield.stateId,
      );
    }
  }
}
for (const [poseId, entries] of Object.entries(lookups)) {
  const unique = new Map(
    entries.map((entry) => [
      `${entry.moveTypeId ?? '*'}:${entry.wieldId ?? '*'}:${entry.stateId}`,
      entry,
    ]),
  );
  lookups[poseId] = [...unique.values()];
}

const states = {};
for (const row of readCsv('anim_statedef.csv').slice(2)) {
  const id = Number(row[0]);
  if (!Number.isInteger(id)) continue;
  const motions = [];
  for (let column = 3; column + 2 < row.length; column += 3) {
    const list = row[column]?.trim().toLowerCase();
    const slot = Number(row[column + 1]);
    const phaseText = row[column + 2]?.trim().toLowerCase();
    if (!list || !Number.isInteger(slot) || slot <= 0 || !phaseText) continue;
    const phase =
      phaseText === 'in' || phaseText === 'inloop' || phaseText === 'out'
        ? phaseText
        : /^active=\d+$/.test(phaseText)
          ? 'active'
          : null;
    if (!phase) continue;
    motions.push({
      list,
      slot,
      phase,
      loops: Number(phaseText.match(/^active=(\d+)$/)?.[1] ?? 0),
    });
  }
  if (motions.length) states[id] = motions;
}

const poses = [...poseLabels]
  .filter(([id]) => lookups[id]?.length)
  .map(([id, name]) => ({ id, name }));
const output = {
  schema: 'emissaryx/gear-preview/animation-states/1',
  source:
    'Original Client/Data anim_pose.csv, anim_statedef_lookup.xml and anim_statedef.csv',
  poses,
  posesByWield,
  lookups,
  states,
};
if (!poses.some(({ id, name }) => id === 4 && name === 'Run'))
  throw new Error('Human Male run state pose 4 source fixture is missing');
if (posesByWield[5]?.includes(18))
  throw new Error('Human Male Slow pose/state source fixture is missing');
if (
  !states[1206]?.some(
    (motion) => motion.list === 'core' && motion.slot === 11,
  ) ||
  !states[1206]?.some((motion) => motion.list === 'hws' && motion.slot === 7)
)
  throw new Error('Human Male sword-and-shield Run layers are missing');
fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, `${JSON.stringify(output)}\n`);
console.log(
  `Wrote ${poses.length} selectable poses, ${Object.keys(lookups).length} lookup groups and ${Object.keys(states).length} states to ${outputPath}`,
);
