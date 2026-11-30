import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KillActivity } from './KillActivity';

const { mockUseQuery } = vi.hoisted(() => ({ mockUseQuery: vi.fn() }));

vi.mock('@apollo/client/react', () => ({ useQuery: mockUseQuery }));

const samplePoints = [
  {
    hour: '2026-11-30T12:00:00.000Z',
    order: 1,
    destruction: 2,
    total: 9,
  },
];

const renderActivity = (entry: string) => {
  mockUseQuery.mockReturnValue({
    loading: false,
    error: null,
    data: { activeCharactersSeries: samplePoints },
  });

  return render(
    <MemoryRouter initialEntries={[entry]}>
      <KillActivity />
    </MemoryRouter>,
  );
};

describe('Kill Activity chart presentation and filters', () => {
  beforeEach(() => mockUseQuery.mockReset());

  it('labels daily peak participant data accessibly and retains the selected hour values', () => {
    const { container } = renderActivity('/kills?period=all');

    expect(
      screen.getByRole('img', {
        name: 'Daily peak hourly unique kill participants for Order and Destruction',
      }),
    ).toBeInTheDocument();
    expect(container.querySelectorAll('circle[aria-label]')).toHaveLength(2);
    expect(container.querySelector('circle[aria-label]')).toHaveAttribute(
      'aria-label',
      expect.stringContaining(
        'Daily peak hour; Order: 1; Destruction: 2; Total: 9',
      ),
    );
  });

  it('keeps the 24-hour chart hourly and sends only supported chart filters', () => {
    renderActivity(
      '/kills?period=last24h&activityCareer=ARCHMAGE&activityRealm=ORDER&timeZone=local&soloOnly=true&zoneId=7',
    );

    expect(
      screen.getByRole('img', {
        name: 'Hourly unique kill participants for Order and Destruction',
      }),
    ).toBeInTheDocument();

    const [, options] = mockUseQuery.mock.calls[0] as [
      unknown,
      { variables: Record<string, string> },
    ];
    expect(Object.keys(options.variables).sort()).toEqual([
      'career',
      'from',
      'realm',
      'to',
    ]);
    expect(options.variables.career).toBe('ARCHMAGE');
    expect(options.variables.realm).toBe('ORDER');
    expect(
      Date.parse(options.variables.to) - Date.parse(options.variables.from),
    ).toBe(24 * 60 * 60 * 1000);
  });
});
