const fs = require('node:fs');
const path = require('node:path');

const sourcePath =
  process.env.ROR_ANIM_MOTION_EVENTS_CSV ??
  'E:/Warhammer Things/gitlab/Data/DATA.MYP/data/gamedata/anim_motion_events.csv';
const outputPath = path.join(
  __dirname,
  '..',
  'public/gear-preview/held-motion-events.v1.json',
);

function parseCsvLine(line) {
  const fields = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (quoted && char === '"' && line[i + 1] === '"') {
      field += '"';
      i += 1;
    } else if (char === '"') {
      quoted = !quoted;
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
}

if (!fs.existsSync(sourcePath))
  throw new Error(`Authorized client CSV is unavailable: ${sourcePath}`);
const lines = fs
  .readFileSync(sourcePath, 'utf8')
  .replace(/^\uFEFF/, '')
  .split(/\r?\n/)
  .filter(Boolean);
if (lines.length < 4)
  throw new Error('The client animation motion-event CSV is incomplete');
const headers = parseCsvLine(lines[0]).map((value) =>
  value.trim().toLowerCase(),
);
const column = (name) => headers.indexOf(name);
for (const required of ['category', 'action', 'type', 'id']) {
  if (column(required) < 0)
    throw new Error(`Required CSV column is missing: ${required}`);
}

const rows = [];
for (const line of lines.slice(3)) {
  const fields = parseCsvLine(line);
  if ((fields[column('category')] ?? '').trim().toLowerCase() !== 'misc')
    continue;
  const type = Number((fields[column('type')] ?? '').trim());
  if (!Number.isInteger(type) || type < 1 || type > 4) continue;
  const rawTarget = (fields[column('id')] ?? '').trim();
  const target = rawTarget === '' ? 0 : Number(rawTarget);
  const action = (fields[column('action')] ?? '').trim().toLowerCase();
  if (!action || !Number.isInteger(target) || target < 0 || target > 5)
    throw new Error(`Invalid held motion event row: ${line}`);
  rows.push({ action, type, target });
}

const unique = new Map(
  rows.map((row) => [`${row.action}\0${row.type}\0${row.target}`, row]),
);
// Combat Draw_main/Holster_main events dispatch the same held-slot retrieve/stow
// operations that misc draw/stow events use for a ranged item.
for (const row of [
  { action: 'draw_main', type: 4, target: 1 },
  { action: 'holster_main', type: 3, target: 1 },
  { action: 'draw_off', type: 4, target: 2 },
  { action: 'holster_off', type: 3, target: 2 },
])
  unique.set(`${row.action}\0${row.type}\0${row.target}`, row);
const output = {
  schema: 'emissaryx/gear-preview/held-motion-events/1',
  source:
    'Authorized original Warhammer client anim_motion_events.csv misc operations and Draw_main/Holster_main combat slot events.',
  rows: [...unique.values()].sort(
    (a, b) =>
      a.action.localeCompare(b.action) ||
      a.type - b.type ||
      a.target - b.target,
  ),
};
if (!output.rows.length)
  throw new Error('No supported hide/show/stow/retrieve event rows were found');
fs.writeFileSync(outputPath, `${JSON.stringify(output)}\n`);
console.log(
  `Wrote ${output.rows.length} unique held-motion event rows to ${path.relative(path.join(__dirname, '..'), outputPath)}.`,
);
