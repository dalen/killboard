import type { Object3D } from 'three';

export type MiscHeldMotionRow = {
  action: string;
  type: number;
  target: number;
};
export type HeldMotionEvent = {
  time: number;
  type: string;
  parameter: string;
};
export type HeldMotionOrder = { time: number; type: number; target: number };
export type HeldMotionState = { hidden: boolean; stowed: boolean };
export type HeldMotionBaseline = ReadonlyMap<number, HeldMotionState>;

/**
 * WARDEV's combat motion processor (0x58ed38–0x58ee39) routes off-hand draw and
 * holster events to Main Hand for the Great Axe (4) and Staff (6) matrix kinds.
 */
export const heldMotionRowsForWeaponPose = (
  rows: readonly MiscHeldMotionRow[],
  rangedDrawn: boolean,
  mainHandKind = 0,
): MiscHeldMotionRow[] =>
  rows.map((row) => {
    const action = row.action.toLowerCase();
    if (rangedDrawn && ['draw_main', 'holster_main'].includes(action)) {
      return { ...row, target: 3 };
    }
    if (
      !rangedDrawn &&
      (mainHandKind === 4 || mainHandKind === 6) &&
      ['draw_off', 'holster_off'].includes(action)
    ) {
      return { ...row, target: 1 };
    }
    return row;
  });

const undoOf: Record<number, number> = { 1: 2, 2: 1, 3: 4, 4: 3 };
const heldSlots = [0, 1, 2, 3, 4];

/** Adapted from Wartool castHeldOrders.ts for player preview hide/show/stow/retrieve events. */
export const heldMotionOrders = (
  events: HeldMotionEvent[],
  rows: MiscHeldMotionRow[],
  actionEnd: number | null,
): HeldMotionOrder[] => {
  const orders: HeldMotionOrder[] = [];
  const active = new Map<string, MiscHeldMotionRow[]>();
  const undo = (name: string, time: number) => {
    const rowsForEvent = active.get(name);
    if (!rowsForEvent) return;
    active.delete(name);
    for (const row of rowsForEvent) {
      const type = undoOf[row.type];
      if (type != null) orders.push({ time, type, target: row.target });
    }
  };

  for (const event of [...events].sort((a, b) => a.time - b.time)) {
    const type = event.type.toLowerCase();
    const name = event.parameter.toLowerCase();
    if (type === 'combat') {
      const played = rows.filter((row) => row.action.toLowerCase() === name);
      for (const row of played) {
        if (row.type >= 1 && row.type <= 4)
          orders.push({ time: event.time, type: row.type, target: row.target });
      }
      continue;
    }
    if (type === 'misc_off') {
      undo(name, event.time);
      continue;
    }
    if (type !== 'misc_on' && type !== 'misc') continue;
    const played = rows.filter((row) => row.action.toLowerCase() === name);
    for (const row of played) {
      if (row.type >= 1 && row.type <= 4)
        orders.push({ time: event.time, type: row.type, target: row.target });
    }
    active.set(name, played);
  }
  if (actionEnd != null)
    for (const name of active.keys()) undo(name, actionEnd);
  return orders;
};

/** Returns Wartool's held-slot state at an animation time. Target 0 addresses every slot. */
export const heldMotionStateAt = (
  orders: HeldMotionOrder[],
  time: number,
  baseline?: HeldMotionBaseline,
): Map<number, HeldMotionState> => {
  const state = new Map(
    heldSlots.map((slot) => [
      slot,
      { ...(baseline?.get(slot) ?? { hidden: false, stowed: false }) },
    ]),
  );
  for (const order of orders) {
    if (order.time > time) continue;
    for (const slot of order.target === 0 ? heldSlots : [order.target - 1]) {
      const held = state.get(slot);
      if (!held) continue;
      if (order.type === 1 || order.type === 2) held.hidden = order.type === 1;
      else if (order.type === 3 || order.type === 4)
        held.stowed = order.type === 3;
    }
  }
  return state;
};

/** Mirrors Wartool CastScene.poseHeld: hide models or move their Root to a stow/held bone. */
export const poseHeldMotionItems = (
  body: Object3D,
  orders: HeldMotionOrder[],
  time: number,
  baseline?: HeldMotionBaseline,
) => {
  if (orders.length === 0) return;
  const states = heldMotionStateAt(orders, time, baseline);
  const items: Object3D[] = [];
  body.traverse((object) => {
    if (typeof object.userData.heldSlot === 'number') items.push(object);
  });
  for (const item of items) {
    const state = states.get(Number(item.userData.heldSlot));
    item.visible = state?.hidden !== true;
    const wanted =
      state?.stowed === true && typeof item.userData.stowBone === 'string'
        ? item.userData.stowBone
        : item.userData.heldBone;
    if (typeof wanted === 'string' && item.parent?.name !== wanted)
      body.getObjectByName(wanted)?.add(item);
  }
  body.updateMatrixWorld(true);
};

export const captureHeldMotionBaseline = (
  body: Object3D,
): Map<number, HeldMotionState> => {
  const baseline = new Map(
    heldSlots.map((slot) => [slot, { hidden: false, stowed: false }]),
  );
  body.traverse((item) => {
    const slot = item.userData.heldSlot;
    if (typeof slot !== 'number') return;
    const state = baseline.get(slot);
    if (!state) return;
    state.hidden = !item.visible;
    state.stowed =
      typeof item.userData.stowBone === 'string' &&
      item.parent?.name === item.userData.stowBone;
  });
  return baseline;
};

export const clipHeldMotionOrders = (
  clip: { userData?: Record<string, unknown>; duration: number },
  rows: MiscHeldMotionRow[],
  metadata?: Record<string, unknown>,
) => {
  const extras = { ...clip.userData, ...metadata };
  const events = Array.isArray(extras.war_events)
    ? extras.war_events.flatMap((entry): HeldMotionEvent[] => {
        if (entry == null || typeof entry !== 'object') return [];
        const value = entry as Record<string, unknown>;
        return typeof value.start === 'number' &&
          typeof value.type === 'string' &&
          typeof value.parameter === 'string' &&
          ['combat', 'misc_on', 'misc_off', 'misc'].includes(
            value.type.toLowerCase(),
          )
          ? [
              {
                time: value.start,
                type: value.type,
                parameter: value.parameter,
              },
            ]
          : [];
      })
    : [];
  const actionEnd =
    typeof extras.war_duration === 'number' &&
    Number.isFinite(extras.war_duration)
      ? extras.war_duration
      : null;
  return heldMotionOrders(events, rows, actionEnd);
};
