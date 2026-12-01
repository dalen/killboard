'use strict';

// Compile the authorized Wartool/WarEmu DevAPI ItemInfo export into the
// item-ID lookup used by Gear Preview. Each input JSONL row is
// [id, careerMask, skillFlags, typeId, slotId, twoHanded].
const fs = require('node:fs/promises');
const path = require('node:path');

function compile(lines, generatedAt = '2026-11-27') {
  const items = {};
  for (const [index, line] of lines.entries()) {
    if (!line.trim()) continue;
    let row;
    try {
      row = JSON.parse(line);
    } catch {
      throw new Error(`Invalid JSONL row ${index + 1}`);
    }
    if (!Array.isArray(row) || row.length !== 6)
      throw new Error(`Invalid ItemInfo tuple at row ${index + 1}`);
    const [id, careerMask, skillFlags, typeId, slotId, twoHanded] = row;
    if (
      ![id, careerMask, skillFlags, typeId, slotId].every(
        Number.isSafeInteger,
      ) ||
      id <= 0 ||
      careerMask < 0 ||
      skillFlags < 0 ||
      ![10, 11, 12, 13].includes(slotId) ||
      typeof twoHanded !== 'boolean'
    )
      throw new Error(`Invalid ItemInfo values at row ${index + 1}`);
    const key = String(id);
    const value = [careerMask, skillFlags, typeId, slotId, twoHanded];
    if (items[key] && JSON.stringify(items[key]) !== JSON.stringify(value))
      throw new Error(`Conflicting ItemInfo id ${id}`);
    items[key] = value;
  }
  const ids = Object.keys(items).sort((a, b) => Number(a) - Number(b));
  const sorted = Object.fromEntries(ids.map((id) => [id, items[id]]));
  return {
    schemaVersion: 1,
    source: 'authorized Wartool/WarEmu DevAPI Items',
    generatedAt,
    count: ids.length,
    items: sorted,
  };
}

async function main() {
  const args = process.argv.slice(2);
  if (args[0] === '--self-test' && args.length === 1) {
    const out = compile(['[1,512,2097153,1,10,true]', '[2,512,1,1,10,false]']);
    if (
      out.count !== 2 ||
      out.items['1'][4] !== true ||
      out.items['2'][4] !== false
    )
      throw new Error('Handedness mapping self-test failed');
    for (const bad of ['{}', '[0,0,0,1,10,false]', '[1,0,0,1,10,"true"]']) {
      let rejected = false;
      try {
        compile([bad]);
      } catch {
        rejected = true;
      }
      if (!rejected) throw new Error('Invalid input was accepted: ' + bad);
    }
    console.log('5 checks passed');
    return;
  }
  if (args[0] !== '--input' || args.length !== 4)
    throw new Error(
      'Usage: --self-test | --input source.jsonl output.json generated-at',
    );
  const [, input, output, generatedAt] = args;
  const compiled = compile(
    (await fs.readFile(input, 'utf8')).split(/\r?\n/),
    generatedAt,
  );
  await fs.mkdir(path.dirname(output), { recursive: true });
  await fs.writeFile(output, JSON.stringify(compiled) + '\n');
  console.log(
    JSON.stringify({
      output,
      count: compiled.count,
      bytes: (await fs.stat(output)).size,
    }),
  );
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
