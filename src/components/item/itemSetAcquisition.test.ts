import { describe, expect, it } from 'vitest';
import {
  itemSetWarCrestCost,
  uniquePlayerSetItemOffers,
} from './itemSetAcquisition';

const currency = (id: string, name: string) => ({
  id,
  name,
  iconUrl: `${id}.png`,
});

describe('item set acquisition offers', () => {
  it('preserves War Token, War Crest, and gold costs while collapsing identical sellers', () => {
    const warToken = {
      price: 0,
      requiredItems: [{ count: 170, item: currency('129838871', 'War Token') }],
    };
    const offers = uniquePlayerSetItemOffers([
      warToken,
      structuredClone(warToken),
      {
        price: 25,
        requiredItems: [{ count: 12, item: currency('1', 'War Crest') }],
      },
      { price: 500, requiredItems: [] },
    ]);

    expect(offers).toHaveLength(3);
    expect(offers[0].requiredItems[0]).toMatchObject({
      count: 170,
      item: { name: 'War Token' },
    });
    expect(offers[1]).toMatchObject({ price: 25 });
    expect(offers[2]).toMatchObject({ price: 500 });
    expect(itemSetWarCrestCost(offers)).toEqual({
      count: 12,
      iconUrl: '1.png',
    });
  });

  it('filters developer currency and does not present an empty zero-price row as free', () => {
    const offers = uniquePlayerSetItemOffers([
      { price: 0, requiredItems: [] },
      {
        price: 0,
        requiredItems: [
          { count: 1, item: currency('666666', "Dev's Doubloon") },
        ],
      },
    ]);
    expect(offers).toEqual([]);
    expect(itemSetWarCrestCost(offers)).toBeUndefined();
  });
});
