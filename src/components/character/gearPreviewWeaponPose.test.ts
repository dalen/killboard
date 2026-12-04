import { describe, expect, it } from 'vitest';
import { defaultReadyMotion, resolveWeaponPose } from './gearPreviewWeaponPose';

describe('shared default idle animation selection', () => {
  it('prefers COR_READY for the resolved weapon stance', () => {
    expect(
      defaultReadyMotion(
        {
          hws: { Attack_01: 'hws_attack.glb', COR_READY: 'hws_idle.glb' },
          un: { COR_READY: 'unarmed_idle.glb' },
        },
        'hws',
      ),
    ).toBe('hws_idle.glb');
  });

  it('uses a named ready clip and rejects stances without a ready animation', () => {
    expect(
      defaultReadyMotion(
        { ar: { attack: 'attack.glb', Bow_Ready: 'bow_idle.glb' } },
        'ar',
      ),
    ).toBe('bow_idle.glb');
    expect(
      defaultReadyMotion({ gs: { attack: 'greatsword.glb' } }, 'gs'),
    ).toBeNull();
    expect(defaultReadyMotion({ un: { idle: null } }, 'un')).toBeNull();
  });

  it('uses the existing weapon stance resolver before selecting the ready clip', () => {
    const stance = resolveWeaponPose(
      1,
      0,
      0,
      '',
      ['un', 'hw'],
      () => 'hw',
    ).stance;
    expect(stance).toBe('hw');
    expect(
      defaultReadyMotion({ hw: { COR_READY: 'handweapon_idle.glb' } }, stance),
    ).toBe('handweapon_idle.glb');
  });
});
