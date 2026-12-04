import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ItemRarity } from '@/__generated__/graphql';
import {
  type GearPreviewWeaponOption,
  GearPreviewWeaponSelector,
} from './GearPreviewWeaponSelector';

const weapon = (
  id: string,
  name: string,
  rarity: ItemRarity,
  itemSet?: { id: string; name: string },
): GearPreviewWeaponOption => ({
  id,
  name,
  rarity,
  iconUrl: `/items/${id}.png`,
  itemSet,
});

describe('GearPreviewWeaponSelector', () => {
  it('combines local name and game-rarity filters without changing selection', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const equipped = weapon('1', 'Adept’s Sword', ItemRarity.Rare);
    const options = [
      equipped,
      weapon('2', 'Adept’s Axe', ItemRarity.Uncommon),
      weapon('3', 'Sovereign Blade', ItemRarity.Mythic, {
        id: 'set-1',
        name: 'Sovereign',
      }),
      weapon('4', 'Common Dagger', ItemRarity.Common),
    ];
    render(
      <GearPreviewWeaponSelector
        id="test-main-hand"
        label="Main Hand"
        selectedItem={equipped}
        options={options}
        onSelect={onSelect}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Main Hand/ }));
    const listbox = screen.getByRole('listbox');
    expect(within(listbox).getAllByRole('option')).toHaveLength(4);
    expect(
      screen.getByRole('button', { name: 'All rarities' }),
    ).toHaveAttribute('aria-pressed', 'true');

    await user.type(
      screen.getByRole('combobox', { name: 'Search Main Hand weapons' }),
      'adept',
    );
    expect(within(listbox).getAllByRole('option')).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Uncommon' }));
    const filtered = within(listbox).getAllByRole('option');
    expect(filtered).toHaveLength(1);
    expect(filtered[0]).toHaveTextContent('Adept’s Axe');
    expect(screen.getByRole('button', { name: /Main Hand/ })).toHaveTextContent(
      'Adept’s Sword',
    );
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('uses real game rarity labels and colors without an Item Set filter', async () => {
    const user = userEvent.setup();
    const options = [
      weapon('1', 'Adept’s Sword', ItemRarity.Rare),
      weapon('2', 'Mythic Blade', ItemRarity.Mythic),
    ];
    render(
      <GearPreviewWeaponSelector
        id="test-off-hand"
        label="Off Hand"
        selectedItem={options[0]}
        options={options}
        onSelect={vi.fn()}
      />,
    );
    await user.click(screen.getByRole('button', { name: /Off Hand/ }));
    const listbox = screen.getByRole('listbox');
    expect(
      screen.queryByRole('button', { name: 'Item Set' }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mythic' }));
    const setOption = within(listbox).getByRole('option');
    expect(setOption).toHaveTextContent('Mythic Blade');
    expect(setOption.querySelector('span:last-child')).toHaveClass(
      'item-name-mythic',
    );
    expect(
      within(listbox).queryByRole('option', { name: /Adept’s Sword/ }),
    ).not.toBeInTheDocument();
  });

  it('filters Main Hand by authoritative handedness without changing equipped gear', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const oneHanded = {
      ...weapon('1', 'Sentry Longsword', ItemRarity.Rare),
      twoHanded: false,
    };
    const twoHanded = {
      ...weapon('2', 'Subjugator Greatsword', ItemRarity.Rare),
      twoHanded: true,
    };
    render(
      <GearPreviewWeaponSelector
        id="test-main-hand-size"
        label="Main Hand"
        selectedItem={oneHanded}
        options={[oneHanded, twoHanded]}
        getTwoHanded={(item) => item.twoHanded}
        onSelect={onSelect}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Main Hand/ }));
    const listbox = screen.getByRole('listbox');
    expect(within(listbox).getAllByRole('option')).toHaveLength(2);
    await user.click(
      screen.getByRole('button', { name: 'Two-handed weapons' }),
    );
    const twoHandedOptions = within(listbox).getAllByRole('option');
    expect(twoHandedOptions).toHaveLength(1);
    expect(twoHandedOptions[0]).toHaveTextContent('Subjugator Greatsword');
    expect(screen.getByRole('button', { name: /Main Hand/ })).toHaveTextContent(
      'Sentry Longsword',
    );
    expect(onSelect).not.toHaveBeenCalled();
  });
});
