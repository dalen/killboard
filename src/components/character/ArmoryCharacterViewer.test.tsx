import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ArmoryCharacterViewer } from './ArmoryCharacterViewer';
import type { ArmoryCharacterRenderData } from './ArmoryCharacterViewer';

vi.mock('./wartool/NpcModelView', () => ({
  NpcModelView: ({
    playerBaseBody,
    speed,
    rotate,
  }: {
    playerBaseBody?: string;
    speed?: number;
    rotate?: boolean;
  }) => (
    <div
      data-testid="shared-character-renderer"
      data-body={playerBaseBody}
      data-speed={speed}
      data-rotate={rotate}
    />
  ),
}));

const data = {
  playerBaseBody: 'cmm',
  appearance: { parts: {}, switches: {} },
  dyes: { tintSets: [] },
  strings: {},
} satisfies ArmoryCharacterRenderData;

describe('Armory character renderer wrapper', () => {
  it('lazy-loads the shared renderer in a stationary read-only configuration', async () => {
    render(<ArmoryCharacterViewer data={data} onReturnToBonuses={vi.fn()} />);

    const renderer = await screen.findByTestId('shared-character-renderer');
    expect(renderer).toHaveAttribute('data-body', 'cmm');
    expect(renderer).toHaveAttribute('data-speed', '0');
    expect(renderer).toHaveAttribute('data-rotate', 'false');
    expect(
      screen.queryByRole('button', { name: /equip|change|select/i }),
    ).not.toBeInTheDocument();
  });
});
