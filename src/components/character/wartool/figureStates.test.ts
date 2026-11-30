import { describe, expect, it } from 'vitest';
import { EquipSlot } from '@/__generated__/graphql';
import { orderVisibleFigureParts, resolveGearPreviewHairGeometry, resolveGearPreviewHairState, resolveVisibleFigureStateRequests } from './figureStates';
import { resolveFigureVariantMask } from './figurePartVariants';
import type { VisibleFigurePart } from './figureStates';

describe('Figure appearance state reconstruction', () => {
  it('applies visible equipment overrides in source order and ignores zero nibbles', () => {
    const parts: VisibleFigurePart[] = [
      ['boots', { body: 'emm', equipSlot: EquipSlot.Boots }],
      ['helm', { body: 'emm', equipSlot: EquipSlot.Helm }],
      ['body', { body: 'emm', equipSlot: EquipSlot.Body }],
    ];
    const requests: Record<string, number> = { boots: 8, helm: 4, body: 0x10 };
    expect(resolveGearPreviewHairState([...parts], (part) => requests[part])).toBe('helm');
  });

  it('rebuilds complete nibble requests with the helm last and resets them when removed', () => {
    const parts: VisibleFigurePart[] = [
      ['helm', { body: 'emm', equipSlot: EquipSlot.Helm }],
      ['gloves', { body: 'emm', equipSlot: EquipSlot.Gloves }],
      ['body', { body: 'emm', equipSlot: EquipSlot.Body }],
    ];
    const requests: Record<string, number> = { body: 0x20, gloves: 0x40, helm: 0x04 };
    expect(orderVisibleFigureParts(parts).map(([part]) => part)).toEqual(['body', 'gloves', 'helm']);
    const equipped = resolveFigureVariantMask([
      0x08,
      ...resolveVisibleFigureStateRequests(parts, (part) => requests[part]),
    ]);
    const removed = resolveFigureVariantMask([
      0x08,
      ...resolveVisibleFigureStateRequests(parts.filter(([part]) => part !== 'helm'), (part) => requests[part]),
    ]);
    expect(equipped).toBe(0x1111_1144);
    expect(removed).toBe(0x1111_1148);
  });

  it.each(['full', 'hat', 'helm', 'none'] as const)('reconstructs the %s hair state', (state) => {
    const variants = { dw_hair_01: ['emm'], dw_hair_01__hat: ['emm'], dw_hair_01__helm: ['emm'] };
    const result = resolveGearPreviewHairGeometry(['dw_hair_01', 'dw_beard_01'], state, 'emm', variants);
    if (state === 'none') {
      expect(result.parts).toEqual(['dw_beard_01']);
      expect(result.suppressHair).toBe(true);
    } else if (state === 'full') {
      expect(result.parts).toEqual(['dw_hair_01', 'dw_beard_01']);
    } else {
      expect(result.parts).toEqual([`dw_hair_01__${state}`, 'dw_beard_01']);
      expect(result.partOverrides['dw_hair_01']).toBe(`dw_hair_01__${state}`);
    }
  });

  it('removes a missing state variant only when state metadata exists', () => {
    expect(resolveGearPreviewHairGeometry(['dw_hair_01'], 'hat', 'emm', { 'dw_hair_01__helm': ['emm'] }).parts).toEqual([]);
    expect(resolveGearPreviewHairGeometry(['dw_hair_01'], 'hat', 'emm', {}).parts).toEqual(['dw_hair_01']);
  });
});
