import { describe, expect, it } from 'vitest';
import {
  DEVELOPER_ONLY_CURRENCY_ITEM_IDS,
  playerAccessibleItemOffers,
  requiresDeveloperOnlyCurrency,
} from './publicItemCosts';

describe('public item acquisition costs', () => {
  it('filters Dev Doubloon offers by authoritative currency ID', () => {
    const devOffer = {
      price: 0,
      requiredItems: [
        { count: 1, item: { id: '666666', name: 'Test Voucher' } },
      ],
    };
    expect(DEVELOPER_ONLY_CURRENCY_ITEM_IDS.has('666666')).toBe(true);
    expect(requiresDeveloperOnlyCurrency(devOffer)).toBe(true);
    expect(playerAccessibleItemOffers([devOffer])).toEqual([]);
  });

  it('retains player currencies and gold offers while preserving original records', () => {
    const devOffer = {
      price: 0,
      requiredItems: [
        { count: 1, item: { id: '666666', name: 'Dev’s Doubloon' } },
      ],
    };
    const playerOffer = {
      price: 125,
      requiredItems: [{ count: 4, item: { id: '1001', name: 'War Crest' } }],
    };
    const raw = [devOffer, playerOffer] as const;

    expect(playerAccessibleItemOffers(raw)).toEqual([playerOffer]);
    expect(raw).toEqual([devOffer, playerOffer]);
    expect(requiresDeveloperOnlyCurrency(null)).toBe(false);
  });

  it('retains free offers that have no developer-only currency requirement', () => {
    const freeOffer = { price: 0, requiredItems: [] };
    expect(playerAccessibleItemOffers([freeOffer])).toEqual([freeOffer]);
  });
});
