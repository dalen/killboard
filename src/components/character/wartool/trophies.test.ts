import { EquipSlot } from '@/__generated__/graphql';
import { Bone, Group, Object3D, SkinnedMesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import type { CharacterPreparationSlot } from './characterPreparation';
import type { FiguresIndex } from './npcAssets';
import { TrophySockets, resolveTrophies } from './trophies';
import type { TrophyIndex } from './trophies';

const figures: FiguresIndex = {
  bodies: {},
  parts: {},
  items: {
    4258: { part: 'em_bit_wh_whip_01' },
    8603: { part: 'all_bit_beerstein_01' },
  },
};
const index: TrophyIndex = {
  format: 1,
  trophies: {
    em_bit_wh_whip_01: { dwf: 'em_bit_wh_whip_01/all.glb' },
    all_bit_beerstein_01: {
      dwf: 'all_bit_beerstein_01/dwf.glb',
      dwm: 'all_bit_beerstein_01/dwm.glb',
    },
  },
};
const whip: CharacterPreparationSlot = {
  slot: EquipSlot.Trophy1,
  itemId: '205040',
  modelId: 4258,
  visible: true,
  trophyLocation: 1,
  trophyLocationIndex: 0,
};
const stein: CharacterPreparationSlot = {
  ...whip,
  slot: EquipSlot.Trophy2,
  itemId: 'fixture',
  modelId: 8603,
  trophyLocationIndex: 4,
};

describe('native trophy files and attachment points', () => {
  it('uses both recorded points and the body-specific WarLib file', () => {
    const trophies = resolveTrophies(
      [whip, stein],
      figures,
      index,
      'dwf',
      undefined,
    );
    expect(trophies.map(({ socket }) => socket)).toEqual([
      'socket_0_0',
      'socket_0_4',
    ]);
    expect(trophies[0].url).toMatch(/em_bit_wh_whip_01\/all\.glb$/);
    expect(trophies[1].url).toMatch(/all_bit_beerstein_01\/dwf\.glb$/);
    expect(
      resolveTrophies([whip, stein], figures, index, 'dwm', undefined).map(
        ({ url }) => url,
      ),
    ).toEqual([
      'https://assets.warol.net/live/art/trophies/all_bit_beerstein_01/dwm.glb',
    ]);
  });

  it('skips absent native placements and out-of-range points', () => {
    const items = [
      { ...whip, trophyLocation: 0 },
      { ...whip, trophyLocationIndex: null },
      { ...whip, trophyLocationIndex: 5 },
    ];
    expect(resolveTrophies(items, figures, index, 'dwf', undefined)).toEqual(
      [],
    );
  });

  it('attaches the exported local transform to the animated bone of a visible mesh', () => {
    const rig = new Group();
    const animatedBone = new Bone();
    animatedBone.name = 'Bip01_Pelvis';
    animatedBone.position.set(0, 1, 0);
    rig.add(animatedBone);

    const source = new Group();
    const assetBone = new Bone();
    assetBone.name = animatedBone.name;
    const assetSocket = new Object3D();
    assetSocket.name = 'socket_0_4_renamed_by_gltf';
    assetSocket.position.set(0.1, 0.2, 0.3);
    assetSocket.rotateZ(0.4);
    assetSocket.userData.war_socket = { mesh: 'belt_0', mesh_id: 0, index: 4 };
    source.add(assetBone);
    assetBone.add(assetSocket);

    const mesh = new SkinnedMesh();
    mesh.name = 'belt_0';
    rig.add(mesh);
    const sockets = new TrophySockets();
    const model = new Object3D();
    const removeModel = sockets.attachModel(
      { key: 'fixture', socket: 'socket_0_4' },
      model,
    );
    expect(model.parent).toBeNull();

    const remove = sockets.bind(rig, source, [mesh]);
    const attached = sockets.visibleSocket('socket_0_4');
    expect(attached?.parent).toBe(animatedBone);
    expect(model.parent).toBe(attached);
    expect(attached?.quaternion.toArray()).toEqual(
      assetSocket.quaternion.toArray(),
    );
    expect(attached?.scale.toArray()).toEqual([1, 1, 1]);
    expect(attached?.getWorldPosition(new Vector3()).toArray()).toEqual([
      0.1, 1.2, 0.3,
    ]);
    expect(assetSocket.parent).toBe(assetBone);
    mesh.visible = false;
    sockets.updateModels();
    expect(sockets.visibleSocket('socket_0_4')).toBeUndefined();
    expect(model.parent).toBeNull();

    mesh.visible = true;
    sockets.updateModels();
    expect(model.parent).toBe(attached);

    // On a cold saved look, the armor can register before the base rig.
    // A later armor swap must not leave its cloned socket in the base registry.
    const removeBase = sockets.bind(rig, rig);
    remove();
    expect(sockets.visibleSocket('socket_0_4')).toBeUndefined();
    expect(model.parent).toBeNull();
    expect(animatedBone.children).toEqual([]);

    const restore = sockets.bind(rig, source, [mesh]);
    expect(model.parent?.parent).toBe(animatedBone);
    removeModel();
    expect(model.parent).toBeNull();
    restore();
    removeBase();
  });
});
