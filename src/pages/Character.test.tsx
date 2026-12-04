import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { Character } from './Character';

vi.mock('@/components/character/CharacterInfo', () => ({
  CharacterIdentityHeader: () => null,
}));
vi.mock('@/components/character/CharacterRecentDeaths', () => ({
  CharacterRecentDeaths: () => null,
}));
vi.mock('@/components/character/CharacterRecentKills', () => ({
  CharacterRecentKills: () => null,
}));
vi.mock('@/components/kill/KillsFilters', () => ({ KillsFilters: () => null }));
vi.mock('@/components/scenario/ScenarioList', () => ({
  ScenarioList: () => null,
}));
vi.mock('@/components/scenario/CharacterScenarioSummary', () => ({
  CharacterScenarioSummary: () => null,
}));
vi.mock('@/components/scenario/ScenarioFilters', () => ({
  ScenarioFilters: () => null,
}));
vi.mock('@/components/character/CharacterArmory', () => ({
  CharacterArmory: () => null,
}));
vi.mock('@/components/character/CharacterLatestSkirmishes', () => ({
  CharacterLatestSkirmishes: () => null,
}));

describe('character section navigation', () => {
  it('places Armory before Kills, Scenarios and Skirmishes', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/character/1655455/armory']}>
        <Routes>
          <Route
            path="/character/:id/armory"
            element={<Character tab="armory" />}
          />
        </Routes>
      </MemoryRouter>,
    );

    const links = [...container.querySelectorAll('.character-tabs a')];
    expect(links.map((link) => link.textContent?.trim())).toEqual([
      'Armory',
      'Kills',
      'Scenarios',
      'Skirmishes',
    ]);
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/character/1655455/armory',
      '/character/1655455/kills',
      '/character/1655455/scenarios',
      '/character/1655455/skirmishes',
    ]);
  });
});
