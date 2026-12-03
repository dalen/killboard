import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ArmoryViewerFallback } from './ArmoryViewerFallback';

describe('Armory viewer fallback', () => {
  it('explains viewer availability and returns to Gear Bonuses', () => {
    const onReturnToBonuses = vi.fn();
    render(<ArmoryViewerFallback onReturnToBonuses={onReturnToBonuses} />);

    expect(
      screen.getByText(
        'The read-only character viewer is not available yet. Your recorded gear bonuses remain available.',
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'View Gear Bonuses' }));
    expect(onReturnToBonuses).toHaveBeenCalledOnce();
  });
});
