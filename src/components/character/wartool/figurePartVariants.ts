/** A figure starts with the first state (1) selected in each of its eight nibbles. */
export const resolveFigureVariantMask = (
  requests: readonly number[],
): number => {
  let mask = 0x11111111;
  for (const requested of requests) {
    for (let group = 0; group < 8; group += 1) {
      const nibble = (requested >>> (group * 4)) & 0xf;
      if (nibble === 0) continue;
      const selected = 1 << (31 - Math.clz32(nibble));
      mask = (mask & ~(0xf << (group * 4))) | (selected << (group * 4));
    }
  }
  return mask >>> 0;
};

/** A geometry/decal is eligible only when it contains every requested state bit. */
export const figurePartAllowsVariants = (
  entryMask: number,
  requestedMask: number,
): boolean =>
  ((entryMask >>> 0) & (requestedMask >>> 0)) >>> 0 === requestedMask >>> 0;

/** Original client underwear state set by the worn body, boots and back slots. */
export const resolveUnderwearVariantRequest = (
  visibleWornSlotIds: readonly number[],
): number => {
  const hasBody = visibleWornSlotIds.includes(20);
  const hasNotopPart = visibleWornSlotIds.includes(25);
  const hasNobottomPart = visibleWornSlotIds.includes(26);
  if (hasBody || (hasNotopPart && hasNobottomPart)) return 8 << 4;
  if (hasNotopPart) return 2 << 4;
  if (hasNobottomPart) return 4 << 4;
  return 0;
};
