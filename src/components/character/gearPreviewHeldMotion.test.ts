import { describe, expect, it } from 'vitest';
import eventIndex from '../../../public/gear-preview/held-motion-events.v1.json';
import {
  clipHeldMotionOrders,
  heldMotionOrders,
  heldMotionRowsForWeaponPose,
  heldMotionStateAt,
} from './gearPreviewHeldMotion';

describe('source event driven weapon transitions', () => {
  const rows = eventIndex.rows;

  it('retrieves the main hand at the original Draw_main combat event time', () => {
    expect(
      clipHeldMotionOrders(
        {
          duration: 1,
          userData: {
            war_duration: 1,
            war_events: [
              { start: 0.5, type: 'combat', parameter: 'Draw_main' },
            ],
          },
        },
        rows,
      ),
    ).toEqual([{ time: 0.5, type: 4, target: 1 }]);
  });

  it('keeps the main hand stowed after the Holster_main event', () => {
    expect(
      clipHeldMotionOrders(
        {
          duration: 1,
          userData: {
            war_duration: 1,
            war_events: [
              { start: 0.45, type: 'combat', parameter: 'Holster_main' },
            ],
          },
        },
        rows,
      ),
    ).toEqual([{ time: 0.45, type: 3, target: 1 }]);
  });

  it('does not treat unrelated combat events as held-slot operations', () => {
    expect(
      heldMotionOrders(
        [{ time: 0.25, type: 'combat', parameter: 'hit_main' }],
        rows,
        1,
      ),
    ).toEqual([]);
  });

  it('preserves the captured stowed attachment before the draw event', () => {
    expect(
      heldMotionStateAt(
        [{ time: 0.5, type: 4, target: 1 }],
        0.25,
        new Map([[0, { hidden: false, stowed: true }]]),
      ).get(0),
    ).toEqual({ hidden: false, stowed: true });
  });

  it('routes main-hand combat mappings to the drawn ranged slot for ranged poses', () => {
    expect(
      heldMotionRowsForWeaponPose(
        [
          { action: 'draw_main', type: 4, target: 1 },
          { action: 'holster_main', type: 3, target: 1 },
          { action: 'draw_off', type: 4, target: 2 },
        ],
        true,
      ),
    ).toEqual([
      { action: 'draw_main', type: 4, target: 3 },
      { action: 'holster_main', type: 3, target: 3 },
      { action: 'draw_off', type: 4, target: 2 },
    ]);
    expect(
      heldMotionRowsForWeaponPose(
        [{ action: 'draw_main', type: 4, target: 1 }],
        false,
      ),
    ).toEqual([{ action: 'draw_main', type: 4, target: 1 }]);
  });

  it.each([4, 6])(
    'routes combat off-hand events to main hand for native matrix kind %i',
    (kind) => {
      const events = [
        { time: 0.25, type: 'combat', parameter: 'Holster_off' },
        { time: 0.5, type: 'combat', parameter: 'Draw_off' },
      ];
      const orders = heldMotionOrders(
        events,
        heldMotionRowsForWeaponPose(rows, false, kind),
        1,
      );
      expect(heldMotionStateAt(orders, 0.25).get(0)?.stowed).toBe(true);
      expect(heldMotionStateAt(orders, 0.5).get(0)?.stowed).toBe(false);
      expect(heldMotionStateAt(orders, 0.25).get(1)?.stowed).toBe(false);
    },
  );

  it('preserves true off-hand events with a one-handed main weapon', () => {
    const orders = heldMotionOrders(
      [{ time: 0.25, type: 'combat', parameter: 'Holster_off' }],
      heldMotionRowsForWeaponPose(rows, false, 1),
      1,
    );
    expect(orders).toEqual([{ time: 0.25, type: 3, target: 2 }]);
  });

  it('keeps the ranged weapon held until the mapped draw event fires', () => {
    const rangedRows = heldMotionRowsForWeaponPose(
      [{ action: 'draw_main', type: 4, target: 1 }],
      true,
    );
    const baseline = new Map([[2, { hidden: false, stowed: true }]]);
    const orders = [{ time: 0.25, type: 4, target: rangedRows[0].target }];
    expect(heldMotionStateAt(orders, 0.24, baseline).get(2)).toEqual({
      hidden: false,
      stowed: true,
    });
    expect(heldMotionStateAt(orders, 0.25, baseline).get(2)).toEqual({
      hidden: false,
      stowed: false,
    });
  });
});
