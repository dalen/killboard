import { describe, expect, it, vi } from 'vitest';
import {
  composeDecalAtlases,
  findPublishedDecalEntry,
  isUnpublishedDecalImage,
  publishedDecalDyeReferences,
  sharedSkinReferences,
} from './figurePartDyes';
import { dyePalette, dyePixels } from './dyes';

describe('shared skin dye', () => {
  it('keeps matching neck texels continuous and preserves the head secondary dye', () => {
    const body = {
      average: [140, 93, 72, 139, 93, 71],
      maximum: [220, 158, 120, 255, 255, 255],
    };
    const head = {
      average: [173, 119, 93, 64, 66, 66],
      maximum: [239, 173, 150, 176, 176, 176],
    };
    const colors = [181, 126, 89, 255, 115, 115, 115, 255];
    const neck = [164, 105, 74, 255];
    const eye = [64, 66, 66, 255];
    const tint = new Uint8ClampedArray([255, 0, 255, 255, 0, 255, 0, 255]);
    const compose = ({
      average,
      maximum,
    }: {
      average: readonly number[];
      maximum: readonly number[];
    }) => {
      const pixels = new Uint8ClampedArray([...neck, ...eye]);
      dyePixels(pixels, 2, tint, 2, dyePalette(colors, average, maximum)!);
      return [...pixels];
    };
    const currentHead = compose(head);
    const correctedHead = compose(sharedSkinReferences(head, body));
    expect(currentHead.slice(0, 4)).not.toEqual(compose(body).slice(0, 4));
    expect(correctedHead.slice(0, 4)).toEqual(compose(body).slice(0, 4));
    expect(correctedHead.slice(4)).toEqual(currentHead.slice(4));
  });
});

describe('decal channel fallback', () => {
  it('keeps the dyed body diffuse and omits incomplete body specular', () => {
    const context = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue(null);
    try {
      const body = {
        atlas: 0,
        nominal: 1,
        pixels: {
          data: new Uint8ClampedArray([180, 120, 80, 255]),
          width: 1,
          height: 1,
        },
      };
      const head = { ...body, atlas: 1 };
      const layer = (value: typeof body) => ({
        layer: value,
        incomplete: false,
      });
      const absent = { incomplete: true };
      const decals = [{ atlas: 0 }, { atlas: 0 }, { atlas: 1 }];
      const textures = composeDecalAtlases(
        decals,
        [layer(body), layer(body), layer(head)],
        [layer(body), absent, layer(head)],
      );
      expect(textures.incompleteAtlases.has(0)).toBe(false);
      expect(textures.get(0)?.diffuse).toBeInstanceOf(HTMLCanvasElement);
      expect(textures.get(0)?.specular).toBeUndefined();
      expect(textures.get(0)?.specularOverlay).toBeUndefined();
      expect(textures.get(1)?.specular).toBeInstanceOf(HTMLCanvasElement);
      const missingDiffuse = composeDecalAtlases(
        decals,
        [layer(body), absent, layer(head)],
        [layer(body), layer(body), layer(head)],
      );
      expect(missingDiffuse.incompleteAtlases.has(0)).toBe(true);
      expect(missingDiffuse.incompleteAtlases.has(1)).toBe(false);
    } finally {
      context.mockRestore();
    }
  });
});

describe('published decal layer matching', () => {
  it('matches each same-location layer by its own image and tint paths', () => {
    const entries = [
      {
        location: 0,
        diffuse: {
          image:
            'art/figures/decals/dem_armor_hvy_05_a_rarm/diffuse/dem_armor_hvy_05_a_rarm.png',
          tint: 'art/figures/decals/dem_armor_hvy_05_a_rarm/tint/dem_armor_hvy_05_a_rarm_tint_01.png',
        },
      },
      {
        location: 0,
        diffuse: {
          image:
            'art/figures/decals/def_armor_hvy_05_a_ubody/diffuse/def_armor_hvy_05_a_ubody.png',
          tint: 'art/figures/decals/def_armor_hvy_05_a_ubody/tint/def_armor_hvy_05_a_ubody_tint_01.png',
        },
      },
    ];

    expect(
      findPublishedDecalEntry(
        entries,
        0,
        'def_armor_hvy_05_a_ubody',
        'def_armor_hvy_05_a_ubody_tint_01',
      ),
    ).toBe(entries[1]);
    expect(
      findPublishedDecalEntry(
        entries,
        0,
        'dem_armor_hvy_05_a_larm',
        'dem_armor_hvy_05_a_larm_tint_01',
      ),
    ).toBeUndefined();
    expect(
      findPublishedDecalEntry(entries, 0, undefined, undefined),
    ).toBeUndefined();
  });

  it('omits missing images only when the part and body export excludes them', () => {
    const entries = [
      { location: 0, diffuse: { image: 'body_lower.png' } },
      { location: 1, specular: { image: 'head_spec.png' } },
    ];
    expect(isUnpublishedDecalImage(entries, 0, 'diffuse', 'body_upper')).toBe(
      true,
    );
    expect(isUnpublishedDecalImage(entries, 0, 'diffuse', 'body_lower')).toBe(
      false,
    );
    expect(isUnpublishedDecalImage(entries, 0, 'specular', 'body_lower')).toBe(
      true,
    );
    expect(isUnpublishedDecalImage(entries, 1, 'specular', 'head_spec')).toBe(
      false,
    );
    expect(isUnpublishedDecalImage(undefined, 0, 'diffuse', 'body_upper')).toBe(
      false,
    );
  });
});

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
