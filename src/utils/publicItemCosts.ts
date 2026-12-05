/** Item ID for the administrator-only developer test currency in the live API. */
export const DEVELOPER_ONLY_CURRENCY_ITEM_IDS = new Set(['666666']);

export type ItemCurrencyRequirement = {
  item?: { id?: string | null } | null;
};

export type ItemCostOffer = {
  requiredItems?: readonly ItemCurrencyRequirement[] | null;
} | null;

/** True only when an offer explicitly requires a known developer-only currency item. */
export const requiresDeveloperOnlyCurrency = (offer: ItemCostOffer): boolean =>
  (offer?.requiredItems ?? []).some((required) =>
    DEVELOPER_ONLY_CURRENCY_ITEM_IDS.has(required.item?.id ?? ''),
  );

/** Keep authoritative source rows intact while selecting player-accessible offers for display. */
export const playerAccessibleItemOffers = <
  T extends { requiredItems?: readonly ItemCurrencyRequirement[] | null },
>(
  offers: readonly T[] | null | undefined,
): T[] =>
  (offers ?? []).filter((offer) => !requiresDeveloperOnlyCurrency(offer));
