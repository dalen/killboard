import { Bone, type Object3D, SkinnedMesh } from 'three';

/** Resolve a WAR mesh location from converter metadata, or the region suffix used by WAR GLBs. */
export const warMeshId = (
  mesh: Pick<SkinnedMesh, 'name' | 'userData'>,
): number | undefined => {
  const metadata = mesh.userData.war_mesh_id;
  if (typeof metadata === 'number' && Number.isInteger(metadata))
    return metadata;
  const suffix = /_(\d+)$/.exec(mesh.name)?.[1];
  return suffix == null ? undefined : Number(suffix);
};

/**
 * Clone a FigurePart hierarchy with only its FigurePart-selected mesh locations retained.
 * Prune before SkeletonUtils.clone so unselected geometry and its skeleton bindings cannot enter
 * the rendered rig. Missing location IDs are deliberately excluded from selected FigureParts.
 */
export const selectFigurePartGeometry = (
  source: Object3D,
  locations?: readonly number[],
): Object3D => {
  if (locations == null) return source;

  const selectedLocations = new Set(locations);
  const selected = source.clone(true);
  const sourceToClone = new Map<Object3D, Object3D>();
  const pairs: Array<[Object3D, Object3D]> = [];
  const mapTree = (original: Object3D, copy: Object3D) => {
    sourceToClone.set(original, copy);
    pairs.push([original, copy]);
    original.children.forEach((child, index) => {
      const childCopy = copy.children[index];
      if (childCopy != null) mapTree(child, childCopy);
    });
  };
  mapTree(source, selected);

  const removed: Object3D[] = [];
  for (const [original, copy] of pairs) {
    if (!(original instanceof SkinnedMesh) || !(copy instanceof SkinnedMesh))
      continue;
    const location = warMeshId(original);
    if (location == null || !selectedLocations.has(location)) {
      removed.push(copy);
      continue;
    }

    copy.userData.war_mesh_id = location;
    const bones = original.skeleton.bones.map((bone) =>
      sourceToClone.get(bone),
    );
    if (bones.some((bone) => !(bone instanceof Bone))) {
      throw new Error(
        `Selected FigurePart mesh ${original.name} references a bone outside its GLB scene.`,
      );
    }
    copy.skeleton = original.skeleton.clone();
    copy.skeleton.bones = bones as Bone[];
    copy.bindMatrix.copy(original.bindMatrix);
  }
  for (const mesh of removed) mesh.removeFromParent();
  return selected;
};
