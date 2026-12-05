import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { describe, expect, it } from 'vitest';
import { RedirectKeepingSearch } from './RedirectKeepingSearch';

const ShowLocation = () => {
  const { pathname, search, hash } = useLocation();
  return <p data-testid="location">{`${pathname}${search}${hash}`}</p>;
};

const renderAt = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route
          path="/equipment"
          element={<RedirectKeepingSearch to="/items" />}
        />
        <Route
          path="/equipment/armor-sets"
          element={<RedirectKeepingSearch to="/items/armor-sets" />}
        />
        <Route path="*" element={<ShowLocation />} />
      </Routes>
    </MemoryRouter>,
  );

describe('RedirectKeepingSearch', () => {
  it('redirects old equipment links to items, keeping filters', () => {
    renderAt('/equipment?career=ArchMage&slot=Body&view=sets#top');
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/items?career=ArchMage&slot=Body&view=sets#top',
    );
  });

  it('redirects the armor sets tab', () => {
    renderAt('/equipment/armor-sets?career=Slayer');
    expect(screen.getByTestId('location')).toHaveTextContent(
      '/items/armor-sets?career=Slayer',
    );
  });
});
