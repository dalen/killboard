import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EquipSlot, ItemRarity, ItemType } from '@/__generated__/graphql';
import type { ItemListEntryFragment } from '@/__generated__/graphql';
import { CharacterItemPopup } from './CharacterItemPopup';
import type { ArmoryTooltipDyeDetail } from './characterArmoryTooltip';

class TestResizeObserver {
  observe(): void {}

  unobserve(): void {}

  disconnect(): void {}
}

beforeEach(() => vi.stubGlobal('ResizeObserver', TestResizeObserver));
afterEach(() => vi.unstubAllGlobals());

const item = {
  id: '101',
  iconUrl: '/images/items/equipped.webp',
  name: 'Equipped Helm',
  slot: EquipSlot.Helm,
  type: ItemType.HeavyArmor,
  rarity: ItemRarity.Rare,
  itemLevel: 40,
  armor: 120,
  dps: 0,
  speed: 0,
  stats: [],
  talismanSlots: 0,
  buffs: [],
  levelRequirement: 30,
  renownRankRequirement: 0,
  careerRestriction: [],
  itemSet: null,
} as unknown as ItemListEntryFragment;

describe('Armory item tooltip appearance and dye data', () => {
  it('distinguishes equipped gear and shows appearance icon and real dye swatches', () => {
    const dyeDetails: ArmoryTooltipDyeDetail[] = [
      {
        channel: 'primary',
        dye: { name: 'Ruby Red', diffuse: { hex: '#b32b34' } },
      },
      {
        channel: 'secondary',
        dye: { name: 'Storm Blue', diffuse: { hex: '#335e91' } },
      },
    ];
    const { container } = render(
      <CharacterItemPopup
        item={item}
        talismans={[]}
        itemsEquipped={[]}
        alternateAppearance={{
          name: 'Cosmetic Plate',
          iconUrl: '/images/items/cosmetic.webp',
        }}
        dyeDetails={dyeDetails}
        showEquippedItemLabel
      />,
    );

    expect(screen.getByText('Equipped item')).toBeInTheDocument();
    expect(screen.getByText('Equipped Helm')).toBeInTheDocument();
    expect(
      screen.getByText('Alternate appearance (cosmetic)'),
    ).toBeInTheDocument();
    expect(screen.getByText('Cosmetic Plate')).toBeInTheDocument();
    expect(
      container.querySelector('img[src="/images/items/cosmetic.webp"]'),
    ).toBeInTheDocument();
    expect(screen.getByText('Primary dye: Ruby Red')).toBeInTheDocument();
    expect(screen.getByText('Secondary dye: Storm Blue')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Ruby Red' })).toHaveStyle({
      backgroundColor: '#b32b34',
    });
    expect(screen.getByRole('img', { name: 'Storm Blue' })).toHaveStyle({
      backgroundColor: '#335e91',
    });
  });

  it('does not render a dye section when no dye is applied', () => {
    const { container } = render(
      <CharacterItemPopup
        item={item}
        talismans={[]}
        itemsEquipped={[]}
        dyeDetails={[]}
        showEquippedItemLabel
      />,
    );

    expect(
      container.querySelector('.character-armory-tooltip-dyes'),
    ).not.toBeInTheDocument();
    expect(
      container.querySelector('.character-armory-tooltip-appearance'),
    ).not.toBeInTheDocument();
  });
});
