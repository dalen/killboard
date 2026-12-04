import { describe, expect, it } from 'vitest';
import eventIndex from '../../../public/gear-preview/held-motion-events.v1.json';
import {
  clipHeldMotionOrders,
  heldMotionOrders,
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
});
