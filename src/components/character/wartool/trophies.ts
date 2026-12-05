import { useGLTF } from '@react-three/drei';
import { useQuery } from '@tanstack/react-query';
import { useLayoutEffect, useMemo } from 'react';
import { Bone, type Object3D, SkinnedMesh } from 'three';
import {
  type TrophyPoint,
  trophyPoint,
  trophyPointKey,
} from '../trophyPlacement';
import type { CharacterPreparationSlot } from './characterPreparation';
import { withGameMaterials } from './gameMaterial';
import { type FiguresIndex, clientAssetsUrl, itemPart } from './npcAssets';

const trophyAssetsUrl = `${clientAssetsUrl}/art/trophies`;

export type TrophyIndex = {
  format: 1;
  trophies: Record<string, Record<string, string>>;
};

export type ResolvedTrophy = { key: string; socket: string; url: string };

export const useTrophyIndex = (enabled: boolean) =>
  useQuery({
    queryKey: ['client-assets', 'trophies'],
    queryFn: async ({ signal }) => {
      const response = await fetch(`${trophyAssetsUrl}/index.json`, { signal });
      if (!response.ok)
        throw new Error(`Trophy asset index: HTTP ${response.status}`);
      const index = (await response.json()) as TrophyIndex;
      if (index.format !== 1) throw new Error('Unsupported trophy asset index');
      return index;
    },
    enabled,
  });

export const resolveTrophies = (
  items: readonly CharacterPreparationSlot[],
  figures: FiguresIndex | undefined,
  index: TrophyIndex | undefined,
  body: string | undefined,
  careerId: string | undefined,
): ResolvedTrophy[] => {
  if (figures == null || index == null || body == null) return [];
  return items.flatMap((item) => {
    const { trophyLocation, trophyLocationIndex } = item;
    const modelId = item.alternateAppearanceModelId ?? item.modelId;
    if (
      modelId == null ||
      trophyLocation == null ||
      !Number.isInteger(trophyLocation) ||
      trophyLocation < 1 ||
      trophyLocation > 59 ||
      trophyLocationIndex == null ||
      !Number.isInteger(trophyLocationIndex) ||
      trophyLocationIndex < 0 ||
      trophyLocationIndex > 4
    )
      return [];

    const part = itemPart(figures, modelId, careerId);
    const file = part == null ? undefined : index.trophies[part]?.[body];
    return file == null
      ? []
      : [
          {
            key: [
              item.slot,
              item.itemId,
              trophyLocation,
              trophyLocationIndex,
              file,
            ].join(':'),
            socket: `socket_${trophyLocation - 1}_${trophyLocationIndex}`,
            url: `${trophyAssetsUrl}/${file}`,
          },
        ];
  });
};

type SocketBinding = { socket: Object3D; mesh: Object3D; layer: number };
type TrophyBinding = { root: Object3D; socket: string };

export class TrophySockets {
  private readonly bindings = new Map<string, Set<SocketBinding>>();
  private readonly models = new Map<string, TrophyBinding>();
  private readonly armorSockets = new WeakSet<Object3D>();

  attachModel(trophy: Pick<ResolvedTrophy, 'key' | 'socket'>, root: Object3D) {
    const model = { root, socket: trophy.socket };
    this.models.set(trophy.key, model);
    this.attachToVisibleSocket(model);
    return () => {
      if (this.models.get(trophy.key) === model) this.models.delete(trophy.key);
      root.removeFromParent();
    };
  }

  updateModels() {
    for (const model of this.models.values()) this.attachToVisibleSocket(model);
  }

  private attachToVisibleSocket({ root, socket }: TrophyBinding) {
    const visible = this.visibleSocket(socket);
    if (visible === root.parent) return;
    if (visible == null) root.removeFromParent();
    else visible.add(root);
  }

  modelLoadState(trophy: ResolvedTrophy) {
    const model = this.models.get(trophy.key);
    if (model == null) return undefined;
    return model.root.parent
      ? `GLB decoded; root on ${model.root.parent.name}`
      : 'GLB decoded; waiting for visible socket';
  }

  bind(
    rig: Object3D,
    source: Object3D,
    selectedMeshes?: readonly SkinnedMesh[],
  ) {
    const meshes = new Map<string, SkinnedMesh>();
    const rigBones = new Map<string, Bone>();
    rig.traverse((object) => {
      if (object instanceof Bone) rigBones.set(object.name, object);
      if (selectedMeshes == null && object instanceof SkinnedMesh)
        meshes.set(object.name, object);
    });
    for (const mesh of selectedMeshes ?? []) meshes.set(mesh.name, mesh);

    const bindings: Array<{ key: string; binding: SocketBinding }> = [];
    source.traverse((node) => {
      // Armor can mount before the base rig on a restored look. Its socket
      // copies remain owned by that armor binding when the base scans the rig.
      if (source === rig && this.armorSockets.has(node)) return;
      const socket = node.userData.war_socket as
        | { mesh: string; mesh_id: number; index: number }
        | undefined;
      if (socket == null || node.parent == null) return;
      const mesh = meshes.get(socket.mesh);
      const bone = rigBones.get(node.parent.name);
      if (mesh == null || bone == null) return;

      const key = `socket_${socket.mesh_id}_${socket.index}`;
      const binding = {
        socket: source === rig ? node : node.clone(false),
        mesh,
        layer: Number(mesh.userData.warLayer ?? 0),
      };
      let owners = this.bindings.get(key);
      if (owners == null) this.bindings.set(key, (owners = new Set()));
      owners.add(binding);
      bindings.push({ key, binding });
      if (source !== rig) {
        this.armorSockets.add(binding.socket);
        bone.add(binding.socket);
      }
    });
    this.updateModels();

    return () => {
      for (const { key, binding } of bindings) {
        const owners = this.bindings.get(key);
        owners?.delete(binding);
        if (owners?.size === 0) this.bindings.delete(key);
        if (source !== rig) binding.socket.removeFromParent();
      }
      this.updateModels();
    };
  }

  visiblePoints(): TrophyPoint[] {
    const result: TrophyPoint[] = [];
    for (const key of this.bindings.keys()) {
      if (!this.visibleSocket(key)) continue;
      const [, mesh, index] = key.split('_');
      const point = trophyPoint(Number(mesh) + 1, Number(index));
      if (point) result.push(point);
    }
    return result.sort((a, b) => trophyPointKey(a) - trophyPointKey(b));
  }

  visibleSocket(name: string) {
    let selected: SocketBinding | undefined;
    for (const binding of this.bindings.get(name) ?? []) {
      if (
        binding.socket.parent != null &&
        binding.mesh.visible &&
        (selected == null || binding.layer > selected.layer)
      ) {
        selected = binding;
      }
    }
    return selected?.socket;
  }
}

export const TrophyModel = ({
  trophy,
  sockets,
  onMissingRoot,
}: {
  trophy: ResolvedTrophy;
  sockets: TrophySockets;
  onMissingRoot?: () => void;
}) => {
  const { scene } = useGLTF(trophy.url);
  const root = useMemo(() => {
    const part = scene.clone(true).getObjectByName('Root');
    if (part == null) return;
    // The GLB Root's standalone Z-up conversion is already supplied by the player's rig.
    part.quaternion.identity();
    part.userData.trophyAsset = trophy.url;
    return withGameMaterials(part);
  }, [scene, trophy.url]);

  const { key, socket } = trophy;
  useLayoutEffect(() => {
    if (root == null) {
      onMissingRoot?.();
      return;
    }
    return sockets.attachModel({ key, socket }, root);
  }, [key, socket, root, sockets, onMissingRoot]);

  return null;
};
