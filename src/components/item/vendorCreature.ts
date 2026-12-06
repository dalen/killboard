export type VendorCreatureCandidate = {
  id: string;
  name: string;
  spawns?: readonly { id: string }[] | null;
};

/** Choose the vendor entity with a recorded location when duplicate profiles share a name. */
export const vendorCreatureWithRecordedLocation = <
  T extends VendorCreatureCandidate,
>(
  creatures: readonly T[] | null | undefined,
): T | undefined =>
  creatures?.find((creature) => (creature.spawns?.length ?? 0) > 0) ??
  creatures?.[0];
