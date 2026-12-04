import { describe, expect, it } from 'vitest';
import {
  availableAppearanceOptions,
  firstAvailableAppearanceOption,
  matchesSelectedAppearanceBody,
  resolveAppearanceOption,
} from './gearPreviewAppearanceOptions';

const isAvailable = (option: { parts: string[] }) =>
  option.parts.every((part) => part !== 'missing-part');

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

  it('uses the first valid source option when a previous model selection is incompatible', () => {
    const femaleFaceOptions = [
      { value: 0, parts: ['female-face-1'] },
      { value: 1, parts: ['female-face-2'] },
    ];

    expect(resolveAppearanceOption(femaleFaceOptions, 6, isAvailable)).toEqual(
      femaleFaceOptions[0],
    );
  });

  it('keeps a valid explicitly selected appearance option', () => {
    const options = [
      { value: 0, parts: ['face-1'] },
      { value: 1, parts: ['face-2'] },
    ];

    expect(resolveAppearanceOption(options, 1, isAvailable)).toEqual(
      options[1],
    );
  });

  it('skips unavailable options when selecting a model default', () => {
    const options = [
      { value: 0, parts: ['missing-part'] },
      { value: 1, parts: ['available-face'] },
    ];

    expect(firstAvailableAppearanceOption(options, isAvailable)).toEqual(
      options[1],
    );
  });
});

describe('imported model body compatibility', () => {
  it('rejects the imported body when the selected gender changes', () => {
    expect(matchesSelectedAppearanceBody({ race: 2, gender: 1 }, 2, 2)).toBe(
      false,
    );
  });

  it('keeps a matching imported body and a gender-neutral body', () => {
    expect(matchesSelectedAppearanceBody({ race: 2, gender: 2 }, 2, 2)).toBe(
      true,
    );
    expect(matchesSelectedAppearanceBody({ race: 2, gender: 0 }, 2, 2)).toBe(
      true,
    );
  });

  it('rejects the imported body when the selected race changes', () => {
    expect(matchesSelectedAppearanceBody({ race: 2, gender: 1 }, 4, 1)).toBe(
      false,
    );
  });
});
