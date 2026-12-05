import { Career } from '@/__generated__/graphql';

// Image availability from the local RoR CharacterSelectWindow career table.
const careerGenderOptions: Partial<Record<Career, readonly number[]>> = {
  [Career.Slayer]: [1],
  [Career.BlackOrc]: [1],
  [Career.Choppa]: [1],
  [Career.Shaman]: [1],
  [Career.SquigHerder]: [1],
  [Career.Chosen]: [1],
  [Career.Marauder]: [1],
  [Career.WitchElf]: [2],
};

export const validGendersForCareer = (career: Career): readonly number[] =>
  careerGenderOptions[career] ?? [1, 2];

export const defaultGenderForCareer = (career: Career): number =>
  validGendersForCareer(career)[0];
