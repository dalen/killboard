import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SearchBox } from './SearchBox';

const Location = () => {
  const location = useLocation();
  return (
    <output data-testid="location">{`${location.pathname}${location.search}`}</output>
  );
};

describe('SearchBox explicit submission', () => {
  afterEach(() => vi.useRealTimers());

  it('does not execute a search when typing, even after a long pause', async () => {
    vi.useFakeTimers();
    render(
      <MemoryRouter initialEntries={['/']}>
        <Location />
        <SearchBox scope="players" />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByRole('searchbox'), {
      target: { value: 'e' },
    });
    await act(async () => vi.advanceTimersByTimeAsync(60_000));

    expect(screen.getByTestId('location')).toHaveTextContent('/');
  });

  it('submits the player search when the search icon is clicked', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Location />
        <SearchBox scope="players" />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByRole('searchbox'), {
      target: { value: 'Bright Wizard' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));

    expect(screen.getByTestId('location')).toHaveTextContent(
      '/search/Bright%20Wizard?scope=players',
    );
  });

  it('submits all-content search on Enter', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={['/']}>
        <Location />
        <SearchBox scope="all" />
      </MemoryRouter>,
    );
    await user.type(screen.getByRole('searchbox'), 'Sacellum');
    await user.keyboard('{Enter}');
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/search/Sacellum',
    );
  });

  it('submits guild searches to the guild results route', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <Location />
        <SearchBox scope="guilds" />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByRole('searchbox'), {
      target: { value: 'Goblin Workers Union' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/search/guild/Goblin%20Workers%20Union',
    );
  });
});
