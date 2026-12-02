export type AnimationStateMotion = {
  list: string;
  slot: number;
  phase: 'in' | 'inloop' | 'active' | 'out';
  loops: number;
};

export type AnimationStateIndex = {
  schema: 'emissaryx/gear-preview/animation-states/1';
  poses: Array<{ id: number; name: string }>;
  posesByWield: Record<string, number[]>;
  lookups: Record<
    string,
    Array<{
      moveTypeId: number | null;
      wieldId: number | null;
      stateId: number;
    }>
  >;
  states: Record<string, AnimationStateMotion[]>;
};

export type AnimationSetLists = {
  lists: Record<string, Record<string, string | null>>;
};

export type ResolvedAnimationLayer = AnimationStateMotion & { file: string };
export type ResolvedPoseMotions = {
  poseId: number;
  name: string;
  stateId: number;
  motions: ResolvedAnimationLayer[];
};

const lookupForPose = (
  index: AnimationStateIndex,
  poseId: number,
  moveTypeId: number,
  wieldId: number,
) =>
  index.lookups[poseId]?.find(
    (lookup) => lookup.moveTypeId === moveTypeId && lookup.wieldId === wieldId,
  ) ??
  index.lookups[poseId]?.find(
    (lookup) => lookup.moveTypeId === moveTypeId && lookup.wieldId == null,
  ) ??
  index.lookups[poseId]?.find(
    (lookup) => lookup.moveTypeId == null && lookup.wieldId == null,
  );

export const resolvePoseMotions = (
  index: AnimationStateIndex,
  animSet: AnimationSetLists,
  poseId: number,
  moveTypeId: number,
  wieldId: number,
): ResolvedPoseMotions | null => {
  if (!index.posesByWield[String(wieldId)]?.includes(poseId)) return null;
  const pose = index.poses.find(({ id }) => id === poseId);
  const lookup = lookupForPose(index, poseId, moveTypeId, wieldId);
  if (!pose || !lookup) return null;
  const stateMotions = index.states[String(lookup.stateId)] ?? [];
  const lists = new Map(
    Object.entries(animSet.lists).map(([name, slots]) => [
      name.toLowerCase(),
      slots,
    ]),
  );
  const motions = stateMotions.flatMap((motion) => {
    const file = lists.get(motion.list.toLowerCase())
      ? Object.values(lists.get(motion.list.toLowerCase())!)[motion.slot - 1]
      : undefined;
    return file ? [{ ...motion, file }] : [];
  });
  return motions.length
    ? { poseId, name: pose.name, stateId: lookup.stateId, motions }
    : null;
};

/** Resolve old anim-set keys to source poses so existing shared links remain usable. */
export const legacyPoseForAnimation = (
  index: AnimationStateIndex,
  animation: string,
) => {
  const normalized = animation
    .toLowerCase()
    .replace(/^(?:cor|pre|react)[_-]/, '')
    .replace(/[_-]+/g, '')
    .replace(/[^a-z0-9]/g, '');
  const poses = index.poses.filter(
    (pose) =>
      pose.name
        .toLowerCase()
        .replace(/[_ -]+/g, '')
        .replace(/[^a-z0-9]/g, '') === normalized,
  );
  return poses.length === 1 ? poses[0].id : undefined;
};

export const motionPhaseForPose = (
  motions: readonly ResolvedAnimationLayer[],
) => {
  for (const phase of ['active', 'inloop', 'in', 'out'] as const) {
    const layers = motions.filter((motion) => motion.phase === phase);
    if (layers.length) return layers;
  }
  return [];
};
