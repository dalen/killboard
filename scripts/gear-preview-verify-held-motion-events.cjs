const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const { Object3D } = require('three');

const root = path.join(__dirname, '..');
const sourcePath = path.join(
  root,
  'src/components/character/gearPreviewHeldMotion.ts',
);
const compiled = ts.transpileModule(fs.readFileSync(sourcePath, 'utf8'), {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const moduleRecord = { exports: {} };
new Function('exports', 'require', 'module', compiled)(
  moduleRecord.exports,
  require,
  moduleRecord,
);
const {
  clipHeldMotionOrders,
  heldMotionOrders,
  heldMotionStateAt,
  poseHeldMotionItems,
} = moduleRecord.exports;

const rows = [
  { action: 'stow', type: 1, target: 0 },
  { action: 'stow_main', type: 3, target: 1 },
  { action: 'draw_ranged', type: 4, target: 3 },
];
const grenade = heldMotionOrders(
  [
    { time: 0.04, type: 'misc_on', parameter: 'stow' },
    { time: 0.08, type: 'combat', parameter: 'hit_main' },
    { time: 1.2, type: 'misc_off', parameter: 'stow' },
  ],
  rows,
  2,
);
assert.deepEqual(grenade, [
  { time: 0.04, type: 1, target: 0 },
  { time: 1.2, type: 2, target: 0 },
]);
assert.deepEqual(heldMotionStateAt(grenade, 0.5).get(2), {
  hidden: true,
  stowed: false,
});
assert.deepEqual(heldMotionStateAt(grenade, 1.5).get(2), {
  hidden: false,
  stowed: false,
});
const hiddenBody = new Object3D();
const hiddenHand = new Object3D();
hiddenHand.name = 'Attach_Mainhand';
const hiddenStow = new Object3D();
hiddenStow.name = 'Stow_BackR';
const hiddenWeapon = new Object3D();
hiddenWeapon.userData = {
  heldSlot: 0,
  heldBone: 'Attach_Mainhand',
  stowBone: 'Stow_BackR',
};
hiddenBody.add(hiddenHand, hiddenStow);
hiddenHand.add(hiddenWeapon);
poseHeldMotionItems(hiddenBody, grenade, 0.5);
assert.equal(
  hiddenWeapon.visible,
  false,
  'misc_on hide suppresses the rendered held Root',
);
poseHeldMotionItems(hiddenBody, grenade, 1.5);
assert.equal(
  hiddenWeapon.visible,
  true,
  'misc_off restores the rendered held Root',
);

const stowOrders = heldMotionOrders(
  [
    { time: 0.1, type: 'misc_on', parameter: 'stow_main' },
    { time: 1.1, type: 'misc_off', parameter: 'stow_main' },
  ],
  rows,
  2,
);
poseHeldMotionItems(hiddenBody, stowOrders, 0.5);
assert.equal(
  hiddenWeapon.parent,
  hiddenStow,
  'type 3 reparents the held Root to its Wartool stow node',
);
poseHeldMotionItems(hiddenBody, stowOrders, 1.5);
assert.equal(
  hiddenWeapon.parent,
  hiddenHand,
  'type 4 retrieves the held Root to its original hand node',
);

const actionEnd = heldMotionOrders(
  [{ time: 0.1, type: 'misc_on', parameter: 'stow_main' }],
  rows,
  3,
);
assert.deepEqual(actionEnd, [
  { time: 0.1, type: 3, target: 1 },
  { time: 3, type: 4, target: 1 },
]);
assert.deepEqual(heldMotionStateAt(actionEnd, 1).get(0), {
  hidden: false,
  stowed: true,
});
assert.deepEqual(heldMotionStateAt(actionEnd, 3).get(0), {
  hidden: false,
  stowed: false,
});

const clip = {
  duration: 2,
  userData: {
    war_duration: 2,
    war_events: [
      { start: 0.2, type: 'misc_on', parameter: 'draw_ranged' },
      { start: 1.4, type: 'misc_off', parameter: 'draw_ranged' },
      { start: 'bad', type: 'misc_on', parameter: 'stow' },
    ],
  },
};
assert.deepEqual(clipHeldMotionOrders(clip, rows), [
  { time: 0.2, type: 4, target: 3 },
  { time: 1.4, type: 3, target: 3 },
]);

const data = JSON.parse(
  fs.readFileSync(
    path.join(root, 'public/gear-preview/held-motion-events.v1.json'),
    'utf8',
  ),
);
assert.equal(data.schema, 'emissaryx/gear-preview/held-motion-events/1');
assert.equal(data.rows.length, 15);
assert.ok(
  data.rows.some(
    (row) => row.action === 'draw_ranged' && row.type === 4 && row.target === 3,
  ),
);
assert.ok(
  data.rows.some(
    (row) => row.action === 'draw_off' && row.type === 4 && row.target === 2,
  ),
);
assert.ok(
  data.rows.every(
    (row) =>
      [1, 2, 3, 4].includes(row.type) && row.target >= 0 && row.target <= 5,
  ),
);

const readSource = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const gearPreview = readSource('src/components/character/GearPreview.tsx');
const modelView = readSource(
  'src/components/character/wartool/NpcModelView.tsx',
);
const wartoolViewer = readSource(
  'src/components/character/wartool/NpcViewer.tsx',
);
assert.ok(
  gearPreview.includes('heldMotionRows={heldMotionIndex?.schema ==='),
  'Gear Preview does not pass the authorized event rows to the Wartool viewer',
);
assert.ok(
  modelView.includes('heldMotionRows={heldMotionRows}'),
  'NpcModelView drops held-motion rows before they reach NpcViewer',
);
assert.ok(
  wartoolViewer.includes('clipHeldMotionOrders(clip, heldMotionRows)'),
  'Wartool viewer does not decode action-specific clip events',
);
assert.ok(
  wartoolViewer.includes(
    'poseHeldMotionItems(scene, active.orders, active.action.time)',
  ),
  'Wartool viewer does not apply held-item transitions at the active clip time',
);
console.log(
  `Wartool held-motion event regression passed: source hide/show, stow/retrieve Root parenting, action-end undo, clip extras, ${data.rows.length} authorized client mappings and legacy/extracted viewer wiring.`,
);
