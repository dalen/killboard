import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import {
  type ArmoryCenterView,
  CharacterArmoryCenterTabs,
} from './CharacterArmoryCenterTabs';

const TabsHarness = () => {
  const [selected, setSelected] = useState<ArmoryCenterView>('character');
  return (
    <CharacterArmoryCenterTabs selected={selected} onSelect={setSelected} />
  );
};

describe('Armory center tabs', () => {
  it('starts on Character and switches to Gear Bonuses', () => {
    render(<TabsHarness />);
    const character = screen.getByRole('tab', { name: 'Character' });
    const bonuses = screen.getByRole('tab', { name: 'Gear Bonuses' });

    expect(character).toHaveAttribute('aria-selected', 'true');
    expect(bonuses).toHaveAttribute('aria-selected', 'false');
    fireEvent.click(bonuses);
    expect(character).toHaveAttribute('aria-selected', 'false');
    expect(bonuses).toHaveAttribute('aria-selected', 'true');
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
