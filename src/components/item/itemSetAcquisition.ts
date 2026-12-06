import {
  DEVELOPER_ONLY_CURRENCY_ITEM_IDS,
  playerAccessibleItemOffers,
} from '@/utils/publicItemCosts';

export type ItemSetVendorOffer = {
  price: number;
  requiredItems: readonly {
    count: number;
    item: { id: string; name: string; iconUrl: string };
  }[];
};

/** Collapse identical prices from multiple sellers without hiding currency costs. */
export const uniquePlayerSetItemOffers = (
  offers: readonly ItemSetVendorOffer[] | null | undefined,
): ItemSetVendorOffer[] => {
  const unique = new Map<string, ItemSetVendorOffer>();
  for (const offer of playerAccessibleItemOffers(offers)) {
    const requiredItems = [...offer.requiredItems].toSorted((left, right) =>
      left.item.id.localeCompare(right.item.id),
    );
    if (offer.price <= 0 && requiredItems.length === 0) continue;
    const key = JSON.stringify([
      offer.price,
      requiredItems.map(({ count, item }) => [item.id, count]),
    ]);
    if (!unique.has(key)) unique.set(key, { ...offer, requiredItems });
  }
  return [...unique.values()];
};

export const itemSetWarCrestCost = (
  offers: readonly ItemSetVendorOffer[],
): { count: number; iconUrl: string } | undefined => {
  const costs = offers.flatMap((offer) =>
    offer.requiredItems
      .filter(
        ({ item }) =>
          !DEVELOPER_ONLY_CURRENCY_ITEM_IDS.has(item.id) &&
          item.name.trim().toLowerCase() === 'war crest',
      )
      .map(({ count, item }) => ({ count, iconUrl: item.iconUrl })),
  );
  return costs.toSorted((left, right) => left.count - right.count)[0];
};
