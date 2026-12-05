import { describe, expect, it } from 'vitest';
import { mergeFigurePartSnapshots } from './sourceData';

describe('mergeFigurePartSnapshots', () => {
  it('keeps the character FigurePart used by the ID-based decal compositor', () => {
    const beard = {
      id: 5326,
      requestedVariants: 0,
      decals: [{ diffuseMale: 533473 }],
    };
    const equipmentBeard = {
      requestedVariants: 0,
      decals: [{ diffuseMale: 533473 }],
    };
    const armor = { requestedVariants: 8, decals: [] };
    const result = mergeFigurePartSnapshots(
      { 'dw_base_beard_me_01.figpart': beard },
      { 'dw_base_beard_me_01.figpart': equipmentBeard, 'helm.figpart': armor },
    );

    expect(result['dw_base_beard_me_01.figpart']).toBe(beard);
    expect(result['helm.figpart']).toBe(armor);
  });
});
