import { describe, expect, it } from 'vitest';
import { Career } from '@/__generated__/graphql';
import {
  defaultGenderForCareer,
  validGendersForCareer,
} from './gearPreviewCareerEligibility';

describe('source-backed Gear Preview career gender eligibility', () => {
  it.each([
    [Career.Slayer, [1]],
    [Career.BlackOrc, [1]],
    [Career.Choppa, [1]],
    [Career.Shaman, [1]],
    [Career.SquigHerder, [1]],
    [Career.Chosen, [1]],
    [Career.Marauder, [1]],
    [Career.WitchElf, [2]],
  ] as const)('uses the client image choices for %s', (career, genders) => {
    expect(validGendersForCareer(career)).toEqual(genders);
    expect(defaultGenderForCareer(career)).toBe(genders[0]);
  });

  it('allows both genders when the client career table provides both images', () => {
    expect(validGendersForCareer(Career.IronBreaker)).toEqual([1, 2]);
    expect(defaultGenderForCareer(Career.IronBreaker)).toBe(1);
    expect(validGendersForCareer(Career.Magus)).toEqual([1, 2]);
  });
});
