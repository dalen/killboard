import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { InstanceRunsFilters } from './InstanceRunsFilters';

const CurrentSearch = () => {
  const location = useLocation();
  return <output data-testid="current-search">{location.search}</output>;
};

describe('Instance Runs participant-count controls', () => {
  it('applies URL-backed bounds and resets them without dropping unrelated parameters', () => {
    const onApply = vi.fn();
    render(
      <MemoryRouter
        initialEntries={[
          '/instance-runs?period=30d&instance=altdorf-sewers&participantsMin=2&participantsMax=6&keep=stay',
        ]}
      >
        <InstanceRunsFilters onApply={onApply} />
        <CurrentSearch />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByLabelText('Maximum recorded participants'), {
      target: { value: '4' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));

    let search = new URLSearchParams(
      screen.getByTestId('current-search').textContent ?? '',
    );
    expect(search.get('participantsMin')).toBe('2');
    expect(search.get('participantsMax')).toBe('4');
    expect(search.get('period')).toBe('30d');
    expect(search.get('instance')).toBe('altdorf-sewers');
    expect(search.get('keep')).toBe('stay');
    expect(onApply).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /reset filters/i }));

    search = new URLSearchParams(
      screen.getByTestId('current-search').textContent ?? '',
    );
    expect(search.has('participantsMin')).toBe(false);
    expect(search.has('participantsMax')).toBe(false);
    expect(search.has('period')).toBe(false);
    expect(search.has('instance')).toBe(false);
    expect(search.get('keep')).toBe('stay');
    expect(onApply).toHaveBeenCalledTimes(2);
  });
});
