import { describe, expect, it } from 'vitest';
import { hasFigurePartDyeLayer } from './figurePartDecalSources';
import type { FigurePartDecal } from './types';

const decal: FigurePartDecal = {
  textureAtlasId: 0,
  alphaBits: 0,
  variants: 0xffffffff,
  maskMale: 1,
  diffuseMale: 2,
  diffuseTintMale: 3,
};

describe('hasFigurePartDyeLayer', () => {
  it('requires both a body tint source and its matching TintSet', () => {
    const body = { race: 2, gender: 1 };
    expect(
      hasFigurePartDyeLayer([decal], new Map(), body, new Set(['2,2,3'])),
    ).toBe(true);
    expect(
      hasFigurePartDyeLayer([decal], new Map(), body, new Set(['2,2,4'])),
    ).toBe(false);
    expect(
      hasFigurePartDyeLayer(
        [{ ...decal, diffuseTintMale: null }],
        new Map(),
        body,
        new Set(['2,2,3']),
      ),
    ).toBe(false);
  });

  it('resolves the selected body and accepts art switch zero', () => {
    const body = { race: 2, gender: 2 };
    const switches = new Map([[0, { decalValues: { humanFemale: 8 } }]]);
    const keys = new Set(['7,7,8']);
    expect(hasFigurePartDyeLayer([decal], switches, body, keys)).toBe(false);
    expect(
      hasFigurePartDyeLayer(
        [
          {
            ...decal,
            maskFemale: 6,
            diffuseFemale: 7,
            diffuseTintArtSwitch: 0,
          },
        ],
        switches,
        body,
        keys,
      ),
    ).toBe(true);
  });
});
