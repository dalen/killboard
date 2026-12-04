import { describe, expect, it } from 'vitest';
import indexJson from '../../../public/gear-preview/animation-states.v1.json';
import type {
  AnimationSetLists,
  AnimationStateIndex,
} from './gearPreviewAnimationStates';
import {
  legacyPoseForAnimation,
  motionPhaseForPose,
  resolvePoseMotions,
} from './gearPreviewAnimationStates';

const list = (slots: Record<number, string | null>) =>
  Object.fromEntries(
    Array.from({ length: 200 }, (_, offset) => [
      `slot${offset + 1}`,
      slots[offset + 1] ?? null,
    ]),
  );
const index = indexJson as AnimationStateIndex;
const humanMaleSwordAndShield: AnimationSetLists = {
  lists: {
    core: list({
      11: 'emm_un_cor_run-lo',
      21: 'emm_un_react_dodge',
    }),
    hws: list({ 7: 'emm_hws_cor_run' }),
  },
};

describe('source-based animation-state resolution', () => {
  it('resolves Human Male sword-and-shield Run through state 1206 and both source layers', () => {
    const resolved = resolvePoseMotions(
      index,
      humanMaleSwordAndShield,
      4,
      0,
      5,
    );
    expect(resolved).toMatchObject({
      poseId: 4,
      name: 'Run',
      stateId: 1206,
      motions: [
        { list: 'core', slot: 11, file: 'emm_un_cor_run-lo' },
        { list: 'hws', slot: 7, file: 'emm_hws_cor_run' },
      ],
    });
    expect(motionPhaseForPose(resolved!.motions)).toEqual(resolved!.motions);
  });

  it('does not expose the empty Human Male sword-and-shield Slow pose', () => {
    expect(index.posesByWield['5']).not.toContain(18);
    expect(
      resolvePoseMotions(index, humanMaleSwordAndShield, 18, 0, 5),
    ).toBeNull();
  });

  it('keeps the valid layer when another source list slot is empty', () => {
    const missingCoreLayer: AnimationStateIndex = {
      ...index,
      states: {
        ...index.states,
        1206: [
          { list: 'core', slot: 11, phase: 'active', loops: 0 },
          { list: 'hws', slot: 7, phase: 'active', loops: 0 },
        ],
      },
    };
    const lists: AnimationSetLists = {
      lists: {
        core: list({}),
        hws: list({ 7: 'emm_hws_cor_run' }),
      },
    };
    expect(
      resolvePoseMotions(missingCoreLayer, lists, 4, 0, 5)?.motions,
    ).toEqual([
      expect.objectContaining({ list: 'hws', file: 'emm_hws_cor_run' }),
    ]);
  });

  it('follows the explicit Unarmed list for the Dodge state', () => {
    const resolved = resolvePoseMotions(
      index,
      humanMaleSwordAndShield,
      56,
      0,
      5,
    );
    expect(resolved?.motions).toContainEqual(
      expect.objectContaining({
        list: 'core',
        slot: 21,
        file: 'emm_un_react_dodge',
      }),
    );
  });

  it('maps existing slot-key share links to their source pose IDs', () => {
    expect(legacyPoseForAnimation(index, 'cor_ready')).toBe(1);
    expect(legacyPoseForAnimation(index, 'cor_run')).toBe(4);
    expect(legacyPoseForAnimation(index, 'cor_slow')).toBe(18);
  });
});
