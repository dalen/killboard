import { describe, expect, it } from 'vitest';
import { publishedDecalDyeReferences } from './figurePartDyes';

describe('published decal dye references', () => {
  it('uses reference colours for the matching published body skin layer', () => {
    expect(
      publishedDecalDyeReferences(
        {
          image:
            'art/figures/decals/emm_base_body_01/diffuse/emm_base_body_01.png',
          tint: 'art/figures/decals/emm_base_body_01/tint/emm_base_body_01_tint_01.png',
          reference: {
            c1: [
              [147, 98, 67],
              [147, 98, 67],
            ],
            c2: [
              [255, 240, 189],
              [255, 255, 255],
            ],
          },
        },
        'emm_base_body_01',
        'emm_base_body_01_tint_01',
      ),
    ).toEqual({
      average: [147, 98, 67, 147, 98, 67],
      maximum: [255, 240, 189, 255, 255, 255],
    });
  });

  it('rejects references belonging to another image or tint mask', () => {
    const layer = {
      image: 'art/figures/decals/emm_base_body_01/diffuse/emm_base_body_01.png',
      tint: 'art/figures/decals/emm_base_body_01/tint/emm_base_body_01_tint_01.png',
      reference: {
        c1: [
          [147, 98, 67],
          [147, 98, 67],
        ],
        c2: [
          [255, 240, 189],
          [255, 255, 255],
        ],
      },
    };
    expect(
      publishedDecalDyeReferences(
        layer,
        'another_skin',
        'emm_base_body_01_tint_01',
      ),
    ).toBeUndefined();
    expect(
      publishedDecalDyeReferences(layer, 'emm_base_body_01', 'another_tint'),
    ).toBeUndefined();
  });
});
