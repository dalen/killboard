import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Suspense, lazy } from "react";
import type { MutableRefObject } from "react";
import type { TraitLook } from "./characterArt";
import type { HeldItem, WornItem } from "./npcAssets";
import type { MiscHeldMotionRow } from "../gearPreviewHeldMotion";
import { WartoolSourceDataProvider, type WartoolAppearanceSnapshot, type WartoolDyeSnapshot } from "./sourceData";

const NpcViewer = lazy(() => import("./NpcViewer"));
const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: 1 } } });

/** Player-facing adapter around Wartool's original NPC renderer and player-approved source records. */
export const NpcModelView = ({
  creatureModelId,
  playerBaseBody,
  playerBaseAnimationSet,
  careerId,
  heldItems,
  heldMotionRows,
  wornModels,
  look,
  height = 400,
  weaponScale = 1,
  motion,
  speed = 1,
  rotate = false,
  onCanvasReady,
  fitRef,
  fitKey,
  onAppearancePartError,
  appearance,
  dyes,
  strings,
}: {
  creatureModelId?: number;
  playerBaseBody?: string;
  playerBaseAnimationSet?: number;
  careerId?: string;
  heldItems?: HeldItem[];
  heldMotionRows?: MiscHeldMotionRow[];
  wornModels?: WornItem[];
  look?: TraitLook;
  height?: number | string;
  weaponScale?: number;
  motion?: string | null;
  speed?: number;
  rotate?: boolean;
  onCanvasReady?: (canvas: HTMLCanvasElement) => void;
  fitRef?: MutableRefObject<(() => void) | null>;
  fitKey?: string;
  onAppearancePartError?: (part: string, body: string) => void;
  appearance: WartoolAppearanceSnapshot;
  dyes: WartoolDyeSnapshot;
  strings: Record<string, string>;
}) => (
  <QueryClientProvider client={queryClient}>
    <WartoolSourceDataProvider appearance={appearance} dyes={dyes} strings={strings}>
      <Suspense fallback={<div style={{ height }}>Loading the Wartool model viewer…</div>}>
        <NpcViewer creatureModelId={creatureModelId} playerBaseBody={playerBaseBody} playerBaseAnimationSet={playerBaseAnimationSet} careerId={careerId} heldItems={heldItems} heldMotionRows={heldMotionRows} wornModels={wornModels} look={look} height={height} weaponScale={weaponScale} motion={motion} speed={speed} rotate={rotate} onCanvasReady={onCanvasReady} fitRef={fitRef} fitKey={fitKey} onAppearancePartError={onAppearancePartError} />
      </Suspense>
    </WartoolSourceDataProvider>
  </QueryClientProvider>
);
