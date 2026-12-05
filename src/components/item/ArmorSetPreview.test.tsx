import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Career } from '@/__generated__/graphql';
import { ArmorSetPreview } from './ArmorSetOverview';

const renderPreview = (image?: string) =>
  render(
    <ArmorSetPreview
      career={Career.IronBreaker}
      set={{ name: 'Carnage' }}
      image={image}
      pending={false}
      onPreview={vi.fn()}
    />,
  );

describe('ArmorSetPreview image state', () => {
  it('shows a loading indicator until the rendered image loads, then enlarges it', () => {
    renderPreview('/armor-set-previews/iron-breaker/4099.png');

    expect(screen.getByRole('status')).toHaveTextContent(
      'Loading armor preview',
    );
    expect(screen.queryByText('Rendered preview unavailable')).toBeNull();

    fireEvent.load(
      screen.getByAltText('Carnage armor preview for Ironbreaker'),
    );

    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.click(
      screen.getByRole('button', { name: 'Enlarge rendered armor preview' }),
    );
    expect(screen.getByRole('dialog')).toBeVisible();
  });

  it('shows unavailable only when there is no image or the image request fails', () => {
    const { rerender } = renderPreview(undefined);
    expect(
      screen.getByRole('img', {
        name: 'Carnage armor preview for Ironbreaker',
      }),
    ).toHaveTextContent('Rendered preview unavailable');
    expect(screen.queryByRole('status')).toBeNull();

    rerender(
      <ArmorSetPreview
        career={Career.IronBreaker}
        set={{ name: 'Carnage' }}
        image="/armor-set-previews/iron-breaker/4099.png"
        pending={false}
        onPreview={vi.fn()}
      />,
    );
    fireEvent.error(
      screen.getByAltText('Carnage armor preview for Ironbreaker'),
    );
    expect(
      screen.getByRole('img', {
        name: 'Carnage armor preview for Ironbreaker',
      }),
    ).toHaveTextContent('Rendered preview unavailable');
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('keeps the Gear Preview action hidden until public release is approved', () => {
    renderPreview('/armor-set-previews/iron-breaker/4099.png');
    expect(screen.queryByRole('button', { name: 'Preview Set' })).toBeNull();
  });
});
