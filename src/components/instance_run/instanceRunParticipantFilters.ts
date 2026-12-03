import type { InstanceRunFilterInput } from '@/__generated__/graphql';

export type ParticipantCountBounds = {
  minimum?: number;
  maximum?: number;
};

const parseParticipantCount = (value: string | null): number | undefined => {
  if (value == null || !/^\d+$/.test(value.trim())) return undefined;
  const count = Number(value.trim());
  return Number.isSafeInteger(count) && count > 0 ? count : undefined;
};

export const getParticipantCountBounds = (
  search: URLSearchParams,
): ParticipantCountBounds => ({
  minimum: parseParticipantCount(search.get('participantsMin')),
  maximum: parseParticipantCount(search.get('participantsMax')),
});

export const hasInvalidParticipantCountRange = (
  search: URLSearchParams,
): boolean => {
  const rawMinimum = search.get('participantsMin');
  const rawMaximum = search.get('participantsMax');
  const { minimum, maximum } = getParticipantCountBounds(search);
  const invalidMinimum =
    rawMinimum != null && rawMinimum.trim() !== '' && minimum == null;
  const invalidMaximum =
    rawMaximum != null && rawMaximum.trim() !== '' && maximum == null;

  return (
    invalidMinimum ||
    invalidMaximum ||
    (minimum != null && maximum != null && minimum > maximum)
  );
};

export const getInstanceRunParticipantCountFilters = (
  search: URLSearchParams,
): InstanceRunFilterInput => {
  if (hasInvalidParticipantCountRange(search)) return {};

  const { minimum, maximum } = getParticipantCountBounds(search);
  const scoreboardEntryCount: NonNullable<
    InstanceRunFilterInput['scoreboardEntryCount']
  > = {
    ...(minimum != null ? { gte: minimum } : {}),
    ...(maximum != null ? { lte: maximum } : {}),
  };

  return Object.keys(scoreboardEntryCount).length > 0
    ? { scoreboardEntryCount }
    : {};
};
