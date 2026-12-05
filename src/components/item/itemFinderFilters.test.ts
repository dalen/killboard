import { describe, expect, it } from 'vitest';
import { EquipSlot, Stat } from '@/__generated__/graphql';
import {
  EQUIPMENT_SLOT_PRESETS,
  itemFinderFilters,
  itemFinderSlots,
  itemFinderStats,
} from './itemFinderFilters';

describe('native item finder filters', () => {
  it('searches a numeric term by item name or exact ID', () => {
    expect(itemFinderFilters(new URLSearchParams('query=3425'))).toEqual({
      or: [{ id: { eq: '3425' } }, { name: { contains: '3425' } }],
    });
  });

  it('combines type, rarity, slot, rank and item-level filters with the ID/name search', () => {
    const search = new URLSearchParams(
      'query=3425&type=HAMMER&rarity=MYTHIC&slot=MAIN_HAND&renownMin=40&itemLevelMax=70',
    );

    expect(itemFinderFilters(search)).toMatchObject({
      or: [{ id: { eq: '3425' } }, { name: { contains: '3425' } }],
      type: { eq: 'HAMMER' },
      rarity: { eq: 'MYTHIC' },
      slot: { eq: EquipSlot.MainHand },
      renownRankRequirement: { gte: 40 },
      itemLevel: { lte: 70 },
    });
  });

  it('supports slot presets and one or several selected stats', () => {
    const search = new URLSearchParams(
      'slotPreset=weapons&stat=STRENGTH,WOUNDS',
    );
    expect(itemFinderSlots(search)).toEqual([
      ...EQUIPMENT_SLOT_PRESETS.weapons,
    ]);
    expect(itemFinderFilters(search).slot).toEqual({
      in: [...EQUIPMENT_SLOT_PRESETS.weapons],
    });
    expect(itemFinderStats(search)).toEqual([Stat.Strength, Stat.Wounds]);
  });

  it('limits an item-set match to IDs returned from the set search', () => {
    expect(
      itemFinderFilters(new URLSearchParams('set=Bloodlord'), ['3425', '2']),
    ).toMatchObject({ id: { in: ['3425', '2'] } });
    expect(itemFinderFilters(new URLSearchParams('set=No+match'), [])).toEqual({
      id: { in: [] },
    });
  });
});
