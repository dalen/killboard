import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ArmoryCharacterViewer } from './ArmoryCharacterViewer';
import type { ArmoryCharacterRenderData } from './ArmoryCharacterViewer';

vi.mock('./wartool/NpcModelView', () => ({
  NpcModelView: ({ snapshot }: { snapshot: ArmoryCharacterRenderData }) => (
    <div
      data-testid="shared-character-renderer"
      data-body={snapshot.renderer.playerBaseBody}
      data-speed={snapshot.renderer.speed}
      data-rotate={snapshot.renderer.rotate}
    />
  ),
}));

const data = {
  identity: { playerBaseBody: 'cmm' },
  renderer: {
    playerBaseBody: 'cmm',
    speed: 0.5,
    rotate: true,
  },
  appearance: { parts: {}, switches: {} },
  dyes: { tintSets: [] },
  strings: {},
} as unknown as ArmoryCharacterRenderData;

describe('Armory character renderer wrapper', () => {
  it('lazy-loads the shared renderer with a continuous idle and no auto-rotation', async () => {
    const { rerender } = render(
      <ArmoryCharacterViewer data={data} onReturnToBonuses={vi.fn()} />,
    );

    const renderer = await screen.findByTestId('shared-character-renderer');
    expect(renderer).toHaveAttribute('data-body', 'cmm');
    expect(renderer).toHaveAttribute('data-speed', '0.5');
    expect(renderer).toHaveAttribute('data-rotate', 'false');
    const model = renderer.closest('.character-armory-viewer-model');
    expect(model).toHaveAttribute('data-interaction-locked', 'true');
    expect(model).toHaveClass('is-locked');
    expect(model).toHaveAttribute('inert');
    rerender(
      <ArmoryCharacterViewer
        data={data}
        locked={false}
        onReturnToBonuses={vi.fn()}
      />,
    );
    expect(model).toHaveAttribute('data-interaction-locked', 'false');
    expect(model).not.toHaveClass('is-locked');
    expect(model).not.toHaveAttribute('inert');
    expect(
      screen.queryByRole('button', { name: /equip|change|select/i }),
    ).not.toBeInTheDocument();
  });
});
