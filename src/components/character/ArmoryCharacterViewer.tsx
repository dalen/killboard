import { Component, Suspense, lazy } from 'react';
import type { ComponentProps, ReactElement, ReactNode } from 'react';
import type { NpcModelView as NpcModelViewComponent } from './wartool/NpcModelView';
import { ArmoryViewerFallback } from './ArmoryViewerFallback';

const LazyNpcModelView = lazy(() =>
  import('./wartool/NpcModelView').then(({ NpcModelView }) => ({
    default: NpcModelView,
  })),
);

type NpcModelViewProps = ComponentProps<typeof NpcModelViewComponent>;

/** The resolved, read-only render inputs prepared by the shared Gear Preview adapter. */
export type ArmoryCharacterRenderData = Pick<
  NpcModelViewProps,
  | 'playerBaseBody'
  | 'playerBaseAnimationSet'
  | 'careerId'
  | 'heldItems'
  | 'wornModels'
  | 'look'
  | 'appearance'
  | 'dyes'
  | 'strings'
>;

class RendererErrorBoundary extends Component<
  { children: ReactNode; onReturnToBonuses: () => void },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  render(): ReactNode {
    if (this.state.failed) {
      return (
        <ArmoryViewerFallback
          onReturnToBonuses={this.props.onReturnToBonuses}
        />
      );
    }
    return this.props.children;
  }
}

/** Armory-owned lazy mount; Gear Preview remains the owner of render-data preparation. */
export const ArmoryCharacterViewer = ({
  data,
  onReturnToBonuses,
}: {
  data: ArmoryCharacterRenderData;
  onReturnToBonuses: () => void;
}): ReactElement => (
  <RendererErrorBoundary onReturnToBonuses={onReturnToBonuses}>
    <Suspense
      fallback={
        <div className="character-armory-viewer-loading" role="status">
          Loading the recorded character…
        </div>
      }
    >
      <LazyNpcModelView {...data} height="100%" speed={0} rotate={false} />
    </Suspense>
  </RendererErrorBoundary>
);
