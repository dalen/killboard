import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { ZoneLink } from '@/components/zone/ZoneLink';

describe('ZoneLink', () => {
  it('links listed zones to their zone page', () => {
    render(
      <MemoryRouter>
        <ZoneLink id={9} name="Kadrin Valley" />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Kadrin Valley' })).toHaveAttribute(
      'href',
      '/zone/9',
    );
  });

  it('shows other zones as plain text', () => {
    render(
      <MemoryRouter>
        <ZoneLink id="60" name="Mount Gunbad" />
      </MemoryRouter>,
    );
    expect(screen.getByText('Mount Gunbad')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('renders nothing without a name', () => {
    const { container } = render(
      <MemoryRouter>
        <ZoneLink id="9" name={null} />
      </MemoryRouter>,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
