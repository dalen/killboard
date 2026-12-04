import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Career, Gender, Race } from '@/__generated__/graphql';
import { ArmoryViewerFallback } from './ArmoryViewerFallback';

describe('Armory viewer fallback', () => {
  it('explains viewer availability and returns to Gear Bonuses', () => {
    const onReturnToBonuses = vi.fn();
    render(
      <ArmoryViewerFallback
        character={{
          career: Career.KnightOfTheBlazingSun,
          race: Race.Empire,
          gender: Gender.Female,
          showHelm: true,
          showCloak: false,
          showCloakHeraldry: false,
        }}
        onReturnToBonuses={onReturnToBonuses}
      />,
    );

    expect(
      screen.getByText(
        'The read-only character viewer is not available yet. Your recorded gear bonuses remain available.',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('Knight of the Blazing Sun')).toBeInTheDocument();
    expect(screen.getByText('Empire')).toBeInTheDocument();
    expect(screen.getByText('Female')).toBeInTheDocument();
    expect(screen.getByText('Cloak')).toBeInTheDocument();
    expect(screen.getAllByText('Hidden')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'View Gear Bonuses' }));
    expect(onReturnToBonuses).toHaveBeenCalledOnce();
  });
});
