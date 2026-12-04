export type ItemSetMembership = {
  id: string;
  membershipIds?: readonly string[];
  aliases?: string[];
};

/** Collapse aliases only when their complete source item membership is identical. */
export const dedupeSetsByMembership = <T extends ItemSetMembership>(
  sets: readonly T[],
): T[] => {
  const unique = new Map<string, T>();
  for (const set of sets) {
    const membershipIds = [...(set.membershipIds ?? [])].sort();
    const key = membershipIds.length
      ? JSON.stringify(membershipIds)
      : `set:${set.id}`;
    const existing = unique.get(key);
    if (existing) {
      unique.set(key, {
        ...existing,
        aliases: [...(existing.aliases ?? [existing.id]), set.id],
      });
    } else {
      unique.set(key, { ...set, aliases: [set.id] });
    }
  }
  return [...unique.values()];
};
