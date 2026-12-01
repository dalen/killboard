import { describe, expect, it } from 'vitest';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { Bone, Group, MeshBasicMaterial, Skeleton, SkinnedMesh } from 'three';
import { selectFigurePartGeometry, warMeshId } from './figurePartGeometry';

const makeSkinnedMesh = (name: string, bone: Bone, region?: number) => {
  const mesh = new SkinnedMesh(undefined, new MeshBasicMaterial());
  mesh.name = name;
  if (region != null) mesh.userData.war_mesh_id = region;
  mesh.bind(new Skeleton([bone]));
  return mesh;
};

describe('FigurePart geometry ownership', () => {
  it('keeps only the selected region and never sends an unselected bad bone into skeleton cloning', () => {
    const figure = new Group();
    figure.name = 'dwarf_figure';
    const dwarfRoot = new Bone();
    dwarfRoot.name = 'Dwarf_Root';
    figure.add(dwarfRoot);

    const crest = makeSkinnedMesh('dwm_base_hair_sl_c_01_23', dwarfRoot);
    const orphanMeshBone = new Bone();
    orphanMeshBone.name = 'dwm_base_hair_sl_c_01';
    const unselectedRegion = makeSkinnedMesh(
      'dwm_base_hair_sl_c_01_98',
      orphanMeshBone,
    );
    figure.add(crest, unselectedRegion);

    const selected = selectFigurePartGeometry(figure, [23]);
    const cloned = cloneSkinned(selected);
    const rendered: SkinnedMesh[] = [];
    cloned.traverse((object) => {
      if (object instanceof SkinnedMesh) rendered.push(object);
    });

    expect(rendered.map((mesh) => mesh.name)).toEqual([
      'dwm_base_hair_sl_c_01_23',
    ]);
    expect(rendered.map(warMeshId)).toEqual([23]);
    expect(rendered[0].skeleton.bones.map((bone) => bone.name)).toEqual([
      'Dwarf_Root',
    ]);
    expect(
      selected.getObjectByName('dwm_base_hair_sl_c_01_98'),
    ).toBeUndefined();
  });

  it('prefers explicit region metadata when it disagrees with a mesh-name suffix', () => {
    const root = new Group();
    const bone = new Bone();
    root.add(bone);
    const mesh = makeSkinnedMesh('hair_mesh_98', bone);
    mesh.userData.war_mesh_id = 23;
    expect(warMeshId(mesh)).toBe(23);
    root.add(mesh);
    expect(
      selectFigurePartGeometry(root, [23]).getObjectByName('hair_mesh_98'),
    ).toBeDefined();
  });

  it('excludes a FigurePart mesh whose region cannot be resolved', () => {
    const figure = new Group();
    const unknown = makeSkinnedMesh('hair_mesh', new Bone());
    figure.add(unknown);
    expect(selectFigurePartGeometry(figure, [23]).children).toHaveLength(0);
  });
});
