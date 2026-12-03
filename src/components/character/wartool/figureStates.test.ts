import { describe, expect, it } from 'vitest';
import { EquipSlot } from '@/__generated__/graphql';
import {
  orderVisibleFigureParts,
  resolveGearPreviewHairGeometry,
  resolveGearPreviewHairState,
  resolveVisibleFigureStateRequests,
} from './figureStates';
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
    expect(
      resolveGearPreviewHairState([...parts], (part) => requests[part]),
    ).toBe('helm');
  });

  it('lets a later full-state request restore full hair after an earlier override', () => {
    const parts: VisibleFigurePart[] = [
      ['body', { body: 'emm', equipSlot: EquipSlot.Body }],
      ['helm', { body: 'emm', equipSlot: EquipSlot.Helm }],
    ];
    const requests: Record<string, number> = { body: 0x08, helm: 0x01 };
    expect(resolveGearPreviewHairState(parts, (part) => requests[part])).toBe(
      'full',
    );
  });

  it('decodes combined hair-state bits the same way as the complete FigurePart mask', () => {
    const helm = [
      ['helm', { body: 'emm', equipSlot: EquipSlot.Helm }],
    ] as VisibleFigurePart[];
    expect(resolveGearPreviewHairState(helm, () => 0x06)).toBe('helm');
    expect(resolveGearPreviewHairState(helm, () => 0x09)).toBe('none');
    expect(resolveGearPreviewHairState(helm, () => 0x00)).toBe('full');
  });

  it('rebuilds complete nibble requests with the helm last and resets them when removed', () => {
    const parts: VisibleFigurePart[] = [
      ['helm', { body: 'emm', equipSlot: EquipSlot.Helm }],
      ['gloves', { body: 'emm', equipSlot: EquipSlot.Gloves }],
      ['body', { body: 'emm', equipSlot: EquipSlot.Body }],
    ];
    const requests: Record<string, number> = {
      body: 0x20,
      gloves: 0x40,
      helm: 0x04,
    };
    expect(orderVisibleFigureParts(parts).map(([part]) => part)).toEqual([
      'body',
      'gloves',
      'helm',
    ]);
    const equipped = resolveFigureVariantMask([
      0x08,
      ...resolveVisibleFigureStateRequests(parts, (part) => requests[part]),
    ]);
    const removed = resolveFigureVariantMask([
      0x08,
      ...resolveVisibleFigureStateRequests(
        parts.filter(([part]) => part !== 'helm'),
        (part) => requests[part],
      ),
    ]);
    expect(equipped).toBe(0x1111_1144);
    expect(removed).toBe(0x1111_1148);
  });

  it.each(['full', 'hat', 'helm', 'none'] as const)(
    'reconstructs the %s hair state',
    (state) => {
      const variants = {
        dw_hair_01: ['emm'],
        dw_hair_01__hat: ['emm'],
        dw_hair_01__helm: ['emm'],
        dw_hair_01__none: ['emm'],
      };
      const result = resolveGearPreviewHairGeometry(
        ['dw_hair_01', 'dw_beard_01'],
        state,
        'emm',
        variants,
      );
      if (state === 'full') {
        expect(result.parts).toEqual(['dw_hair_01', 'dw_beard_01']);
      } else {
        expect(result.parts).toEqual([`dw_hair_01__${state}`, 'dw_beard_01']);
        expect(result.partOverrides.dw_hair_01).toBe(`dw_hair_01__${state}`);
        expect(result.suppressHair).toBe(state === 'none');
      }
    },
  );

  it('uses the original hair when the requested state is not listed for the body', () => {
    const hair = 'dw_hair_01';
    const result = resolveGearPreviewHairGeometry(
      [hair],
      'hat',
      'emm',
      {
        [hair]: ['emm'],
        [`${hair}__helm`]: ['emm'],
      },
      { [hair]: { helm: ['emm'] } },
    );
    expect(result).toEqual({
      parts: [hair],
      partOverrides: {},
      suppressHair: false,
    });
  });

  it('suppresses hair when the live index lists a state but its GLB is absent', () => {
    const slayerHair = 'dw_base_hair_sl_c_01';
    const publishedStates = {
      [slayerHair]: {
        hat: ['dwm'],
        helm: ['dwm'],
        none: ['dwm'],
      },
    };
    const missingHelm = resolveGearPreviewHairGeometry(
      [slayerHair],
      'helm',
      'dwm',
      { [slayerHair]: ['dwm'] },
      publishedStates,
    );
    expect(missingHelm.parts).toEqual([]);
    expect(missingHelm.suppressHair).toBe(true);

    const bodyNotListed = resolveGearPreviewHairGeometry(
      [slayerHair],
      'helm',
      'emf',
      {
        [slayerHair]: ['dwm'],
        [`${slayerHair}__helm`]: ['dwm'],
      },
      publishedStates,
    );
    expect(bodyNotListed.parts).toEqual([slayerHair]);
    expect(bodyNotListed.suppressHair).toBe(false);

    const publishedHelm = resolveGearPreviewHairGeometry(
      [slayerHair],
      'helm',
      'dwm',
      {
        [slayerHair]: ['dwm'],
        [`${slayerHair}__helm`]: ['dwm'],
      },
      publishedStates,
    );
    expect(publishedHelm.parts).toEqual([`${slayerHair}__helm`]);
    expect(publishedHelm.partOverrides[slayerHair]).toBe(`${slayerHair}__helm`);
    expect(publishedHelm.suppressHair).toBe(false);
  });
});
