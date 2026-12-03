import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import {
  type ArmoryCenterView,
  CharacterArmoryCenterTabs,
} from './CharacterArmoryCenterTabs';

const TabsHarness = () => {
  const [selected, setSelected] = useState<ArmoryCenterView>('gearBonuses');
  return (
    <CharacterArmoryCenterTabs selected={selected} onSelect={setSelected} />
  );
};

describe('Armory center tabs', () => {
  it('starts on Gear Bonuses and switches to the Character tab', () => {
    render(<TabsHarness />);
    const character = screen.getByRole('tab', { name: 'Character' });
    const bonuses = screen.getByRole('tab', { name: 'Gear Bonuses' });

    expect(character).toHaveAttribute('aria-selected', 'false');
    expect(bonuses).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(character);
    expect(character).toHaveAttribute('aria-selected', 'true');
    expect(bonuses).toHaveAttribute('aria-selected', 'false');
  });

  it('supports arrow key navigation between tabs', () => {
    render(<TabsHarness />);
    const character = screen.getByRole('tab', { name: 'Character' });
    const bonuses = screen.getByRole('tab', { name: 'Gear Bonuses' });

    fireEvent.click(character);
    fireEvent.keyDown(character, { key: 'ArrowRight' });
    expect(bonuses).toHaveAttribute('aria-selected', 'true');
  });
});
