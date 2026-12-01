import { describe, expect, it } from 'vitest';
import { availableAppearanceOptions } from './gearPreviewAppearanceOptions';

describe('appearance choices after a FigurePart asset fails', () => {
  it('removes only the unavailable hair choice and retains a source-backed fallback', () => {
    const options = [
      { value: 0, parts: ['dw_base_hair_sl_c_01'] },
      { value: 1, parts: ['dw_base_hair_sl_d_01'] },
      { value: 2, parts: [] },
    ];

    expect(
      availableAppearanceOptions(
        options,
        new Set(['dw_base_hair_sl_c_01@dwm']),
        'dwm',
      ),
    ).toEqual([options[1], options[2]]);
  });
});
