import { Bounds, OrbitControls, useBounds, useGLTF } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { MutableRefObject } from 'react';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { FallbackProps } from 'react-error-boundary';
import { ErrorBoundary } from 'react-error-boundary';
import type { AnimationAction, AnimationClip, Object3D, Texture } from 'three';
import {
  AnimationMixer,
  Bone,
  Mesh,
  MeshPhongMaterial,
  NoColorSpace,
  PerspectiveCamera,
  Skeleton,
  SkinnedMesh,
  Source,
} from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { FigureUse, TraitLook } from './characterArt';
import { EquipSlot } from '@/__generated__/graphql';
import { useHeraldryCloak } from './heraldry';
import type {
  CharacterPreparationHeraldry,
  CharacterPreparationSlot,
} from './characterPreparation';
import type { PartDyes } from './dyes';
import type { DyedTextures, FigureBody } from './figurePartDyes';
import {
  useDyedTextures,
  useFigureTextures,
  usePartTextures,
} from './figurePartDyes';
import { withGameMaterials } from './gameMaterial';
import { platformViewOffset } from './platformFraming';
import {
  TrophyModel,
  TrophySockets,
  resolveTrophies,
  useTrophyIndex,
} from './trophies';
import { type TrophyPoint, trophyPointKey } from '../trophyPlacement';
import type { ResolvedTrophy } from './trophies';
import type { MotionClipMetadata } from './motionClipMetadata';
import { fetchMotionClipMetadata } from './motionClipMetadata';
import { selectFigurePartGeometry, warMeshId } from './figurePartGeometry';
import type {
  FiguresIndex,
  HeldItem,
  NpcIndexEntry,
  WornItem,
} from './npcAssets';
import {
  type HeldMotionBaseline,
  type HeldMotionOrder,
  type MiscHeldMotionRow,
  captureHeldMotionBaseline,
  clipHeldMotionOrders,
  poseHeldMotionItems,
} from '../gearPreviewHeldMotion';
import {
  appearanceSlotByEquipSlot,
  equipmentUrl,
  figureBody,
  figurePartUrl,
  hasFigurePart,
  motionUrl,
  npcModelUrl,
  paintedPart,
  useFiguresIndex,
  useNpcIndex,
  wornPart,
  wornRank,
} from './npcAssets';

type ActiveHeldMotion = {
  action: AnimationAction;
  orders: HeldMotionOrder[];
  baseline: HeldMotionBaseline;
};

const getImageDimension = (
  image: unknown,
  dimension: 'width' | 'height',
): number | undefined => {
  if (typeof image !== 'object' || image === null || !(dimension in image))
    return undefined;
  const value = (image as { width?: unknown; height?: unknown })[dimension];
  return typeof value === 'number' ? value : undefined;
};

/** Plays `clip` and tracks the same action-specific held-item orders as the legacy viewer. */
const PlayClip = ({
  mixer,
  clip,
  body,
  heldMotionRows,
  clipMetadata,
  activeHeldMotionRef,
}: {
  mixer: AnimationMixer;
  clip: AnimationClip | undefined;
  body: Object3D;
  heldMotionRows: MiscHeldMotionRow[];
  clipMetadata?: MotionClipMetadata;
  activeHeldMotionRef: MutableRefObject<ActiveHeldMotion | null>;
}) => {
  useEffect(() => {
    const action = clip == null ? null : mixer.clipAction(clip);
    action?.reset().play();
    if (action != null && clip != null) {
      activeHeldMotionRef.current = {
        action,
        orders: clipHeldMotionOrders(clip, heldMotionRows, clipMetadata),
        baseline: captureHeldMotionBaseline(body),
      };
    }
    return () => {
      if (activeHeldMotionRef.current?.action === action)
        activeHeldMotionRef.current = null;
      action?.stop();
      if (clip != null) {
        mixer.uncacheAction(clip);
      }
    };
  }, [mixer, clip, body, heldMotionRows, clipMetadata, activeHeldMotionRef]);
  return null;
};

const MotionClip = ({
  mixer,
  motion,
  body,
  heldMotionRows,
  activeHeldMotionRef,
}: {
  mixer: AnimationMixer;
  motion: string;
  body: Object3D;
  heldMotionRows: MiscHeldMotionRow[];
  activeHeldMotionRef: MutableRefObject<ActiveHeldMotion | null>;
}) => {
  const { animations } = useGLTF(motionUrl(motion));
  const [metadata, setMetadata] = useState<MotionClipMetadata | null>(null);
  useEffect(() => {
    let active = true;
    setMetadata(null);
    void fetchMotionClipMetadata(motionUrl(motion))
      .then((value) => {
        if (active) setMetadata(value);
      })
      .catch(() => {
        if (active) setMetadata({});
      });
    return () => {
      active = false;
    };
  }, [motion]);
  if (metadata == null) return null;
  return (
    <PlayClip
      mixer={mixer}
      clip={animations[0]}
      body={body}
      heldMotionRows={heldMotionRows}
      clipMetadata={metadata}
      activeHeldMotionRef={activeHeldMotionRef}
    />
  );
};

/**
 * Which attach bone a held item hangs on, for the effects put on a hand's weapon, and its slot and
 * stowed node, for what motion events do to it
 */
const markHand = (root: Object3D, item: HeldItem) => {
  root.userData.heldBone = item.bone;
  root.userData.heldSlot = item.slot;
  root.userData.stowBone = item.stowBone;
};

/** An equipment model on one of the NPC's attach bones */
export const HeldModel = ({
  npc,
  item,
  scale = 1,
  onGeometryReady,
}: {
  npc: Object3D;
  item: HeldItem;
  onGeometryReady?: () => void;
  /** The holder's weapon scale (useWeaponScale) */
  scale?: number;
}) => {
  const { scene } = useGLTF(equipmentUrl(item.model));
  const root = useMemo(() => {
    const copy = scene.clone(true);
    // The model's Root turns WAR's z-up space into the viewer's y-up, which the NPC's bones
    // above the attach bone do already
    const zUp = copy.getObjectByName('Root') ?? copy;
    zUp.quaternion.identity();
    zUp.scale.multiplyScalar(scale);
    return withGameMaterials(zUp);
  }, [scene, scale]);
  useEffect(() => {
    const startBone = item.initiallyStowed
      ? (item.stowBone ?? item.bone)
      : item.bone;
    const bone = npc.getObjectByName(startBone);
    markHand(root, item);
    if (bone != null) {
      bone.add(root);
      onGeometryReady?.();
    }
    return () => {
      // Wherever a motion event has put it
      root.removeFromParent();
    };
  }, [
    npc,
    item.bone,
    item.slot,
    item.stowBone,
    item.initiallyStowed,
    root,
    onGeometryReady,
  ]);
  return null;
};

/**
 * A figure part on a body (`figure` its race and gender); `locations` limits it to those of its
 * meshes, and `dyes` dye it
 */
type WornPiece = {
  part: string;
  body: string;
  figure?: FigureBody;
  locations?: number[];
  dyes?: PartDyes;
  textureOverride?: DyedTextures;
};

/** Worn figure parts (by name, in the order the client paints them, with their dyes) on a body */
type WornFigure = {
  uses: { part: string; dyes?: PartDyes }[];
  body: FigureBody;
};

/** What draws a body location: the model's own meshes, the parts its traits choose, its armour */
const layers = { model: 0, traits: 1, armour: 2, heraldry: 3 };

type Cover = { layer: number; locations: Set<unknown> };

/**
 * Which meshes of the NPC show: a mesh of a body location (war_mesh_id) is hidden while a layer
 * above its own covers that location, as armour covers the body and the hair the traits choose.
 * Pieces come and go as they load, so each change looks at every mesh again.
 */
class Coverage {
  private readonly covers = new Set<Cover>();
  private readonly npc: Object3D;

  constructor(npc: Object3D) {
    this.npc = npc;
  }

  /** Covers the locations from `layer` up until the returned function is called */
  cover(layer: number, locations: Iterable<unknown>) {
    const cover = { layer, locations: new Set(locations) };
    this.covers.add(cover);
    this.update();
    return () => {
      this.covers.delete(cover);
      this.update();
    };
  }

  private update() {
    this.npc.traverse((child) => {
      const location: unknown = child.userData.war_mesh_id;
      if (typeof location === 'number') {
        const layer = Number(child.userData.warLayer ?? layers.model);
        child.visible = ![...this.covers].some(
          (cover) => cover.layer > layer && cover.locations.has(location),
        );
      }
    });
  }
}

/** Covers the model's own meshes of the locations its traits decide, while mounted */
const TraitLocations = ({
  coverage,
  locations,
}: {
  coverage: Coverage;
  locations: number[];
}) => {
  useEffect(
    () => coverage.cover(layers.traits, locations),
    [coverage, locations],
  );
  return null;
};

/** The texture location of a skin material's name (skin_N is N), -1 for another material */
const skinAtlas = (name: string) =>
  Number(/^skin_(?<atlas>\d+)$/.exec(name)?.groups?.atlas ?? -1);

type SkinTextureLayers = { diffuse?: Texture; specular?: Texture };
type SkinAtlasMap = Map<string, SkinTextureLayers> & {
  figureAtlases: ReadonlySet<number>;
  wornAtlases: ReadonlySet<number>;
  incompleteAtlases: ReadonlySet<number>;
};

const skinAtlasMap = (
  entries: Iterable<[string, SkinTextureLayers]>,
  figureAtlases: ReadonlySet<number> = new Set(),
  wornAtlases: ReadonlySet<number> = new Set(),
  incompleteAtlases: ReadonlySet<number> = new Set(),
): SkinAtlasMap =>
  Object.assign(new Map(entries), {
    figureAtlases,
    wornAtlases,
    incompleteAtlases,
  });

/** The NPC's skin textures by material name: skin_0 is body, skin_1 is head. */
const skinTextures = (npc: Object3D): SkinAtlasMap => {
  const skins = new Map<string, SkinTextureLayers>();
  npc.traverse((child) => {
    if (child instanceof Mesh && child.material instanceof MeshPhongMaterial) {
      const previous = skins.get(child.material.name) ?? {};
      const skinLayers = {
        diffuse: child.material.map ?? previous.diffuse,
        specular: child.material.specularMap ?? previous.specular,
      };
      if (skinLayers.diffuse != null || skinLayers.specular != null)
        skins.set(child.material.name, skinLayers);
    }
  });
  return skinAtlasMap(
    skins,
    new Set([...skins.keys()].map(skinAtlas).filter((atlas) => atlas >= 0)),
  );
};

/**
 * A texture image a canvas can draw: the loader gives image bitmaps, or images where it can't, and
 * dyed textures are canvases
 */
const isDrawable = (image: unknown) =>
  image instanceof ImageBitmap ||
  image instanceof HTMLImageElement ||
  image instanceof HTMLCanvasElement;

/**
 * A copy of `texture` showing `canvas`. It has its own source: a clone shares the original's, so
 * setting its image would show the canvas on the model's own texture too, after the copy is gone.
 */
const canvasTexture = (texture: Texture, canvas: HTMLCanvasElement) => {
  const copy = texture.clone();
  copy.source = new Source(canvas);
  copy.needsUpdate = true;
  return copy;
};

/**
 * The piece's texture drawn over the NPC's skin texture of the same atlas. A piece's texture only
 * has its own decals, which the game draws over the skin, so the skin shows where they leave
 * gaps: the neck above a tunic, the arm between a sleeve and a glove.
 */
const overSkin = (map: Texture, skin: Texture) => {
  const image: unknown = map.image;
  const skinImage: unknown = skin.image;
  if (!isDrawable(image) || !isDrawable(skinImage)) {
    return map;
  }
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d');
  context?.drawImage(skinImage, 0, 0, canvas.width, canvas.height);
  context?.drawImage(image, 0, 0);
  return canvasTexture(map, canvas);
};

/** The material with the piece's dyed textures of its texture location (material skin_N is N) */
const dyedMaterial = (
  material: MeshPhongMaterial,
  dyed: DyedTextures | undefined,
) => {
  const textures = dyed?.get(skinAtlas(material.name));
  if (textures == null) {
    return material;
  }
  const copy = material.clone();
  if (textures.diffuse != null && material.map != null) {
    copy.map = canvasTexture(material.map, textures.diffuse);
  }
  if (textures.specular != null && material.specularMap != null) {
    copy.specularMap = canvasTexture(material.specularMap, textures.specular);
  }
  return copy;
};

const textureTemplate = (skins: SkinAtlasMap) =>
  skins.get('skin_0')?.diffuse ??
  [...skins.values()].find((skinLayers) => skinLayers.diffuse != null)
    ?.diffuse ??
  [...skins.values()].find((skinLayers) => skinLayers.specular != null)
    ?.specular;

/** The skin textures showing the figure's diffuse and specular atlases everywhere used. */
const composedSkins = (
  skins: SkinAtlasMap,
  textures: DyedTextures,
): SkinAtlasMap => {
  const template = textureTemplate(skins);
  if (template == null) return skins;
  const atlases = new Set([
    ...[...skins.keys()].map(skinAtlas).filter((atlas) => atlas >= 0),
    ...textures.keys(),
  ]);
  const figureAtlases = new Set(skins.figureAtlases);
  const wornAtlases = new Set(skins.wornAtlases);
  const incompleteAtlases = new Set(skins.incompleteAtlases);
  for (const atlas of textures.incompleteAtlases) {
    figureAtlases.delete(atlas);
    wornAtlases.delete(atlas);
    incompleteAtlases.add(atlas);
  }
  for (const atlas of textures.keys())
    if (!incompleteAtlases.has(atlas)) figureAtlases.add(atlas);
  return skinAtlasMap(
    [...atlases].flatMap((atlas): [string, SkinTextureLayers][] => {
      const name = `skin_${atlas}`;
      const original = skins.get(name);
      const layer = textures.get(atlas);
      if (textures.incompleteAtlases.has(atlas))
        return original == null ? [] : [[name, original]];
      const diffuse =
        layer?.diffuse == null
          ? original?.diffuse
          : canvasTexture(template, layer.diffuse);
      const specular =
        layer?.specular == null
          ? original?.specular
          : canvasTexture(template, layer.specular);
      return diffuse == null && specular == null
        ? []
        : [[name, { diffuse, specular }]];
    }),
    figureAtlases,
    wornAtlases,
    incompleteAtlases,
  );
};

/**
 * The skin textures with the worn parts' decals painted over them: one texture an atlas, as the
 * client paints every part's decals on the skin all the meshes show
 */
const overlayTexture = (
  template: Texture,
  base: Texture | undefined,
  overlay: HTMLCanvasElement | undefined,
) => {
  if (overlay == null) return base;
  const image: unknown = base?.image;
  const baseWidth = base != null && isDrawable(image) ? image.width : 0;
  const baseHeight = base != null && isDrawable(image) ? image.height : 0;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(baseWidth, overlay.width);
  canvas.height = Math.max(baseHeight, overlay.height);
  const context = canvas.getContext('2d');
  if (base != null && isDrawable(image))
    context?.drawImage(image, 0, 0, canvas.width, canvas.height);
  context?.drawImage(overlay, 0, 0, canvas.width, canvas.height);
  return canvasTexture(base ?? template, canvas);
};

/** Apply only complete per-location decal sets; callers retain local maps on incomplete atlases. */
const paintedSkins = (
  skins: SkinAtlasMap,
  textures: DyedTextures,
  layer: 'figure' | 'worn',
): SkinAtlasMap => {
  const template = textureTemplate(skins);
  if (template == null) return skins;
  const atlases = new Set([
    ...[...skins.keys()].map(skinAtlas).filter((atlas) => atlas >= 0),
    ...textures.keys(),
  ]);
  const figureAtlases = new Set(skins.figureAtlases);
  const wornAtlases = new Set(skins.wornAtlases);
  const incompleteAtlases = new Set(skins.incompleteAtlases);
  for (const atlas of textures.incompleteAtlases) {
    incompleteAtlases.add(atlas);
    wornAtlases.delete(atlas);
    if (layer === 'figure') figureAtlases.delete(atlas);
  }
  for (const atlas of textures.keys()) {
    if (incompleteAtlases.has(atlas)) continue;
    if (layer === 'figure') figureAtlases.add(atlas);
    else wornAtlases.add(atlas);
  }
  return skinAtlasMap(
    [...atlases].flatMap((atlas): [string, SkinTextureLayers][] => {
      const name = `skin_${atlas}`;
      const base = skins.get(name);
      if (incompleteAtlases.has(atlas))
        return base == null ? [] : [[name, base]];
      const atlasTextures = textures.get(atlas);
      const diffuse = overlayTexture(
        template,
        base?.diffuse,
        atlasTextures?.diffuse,
      );
      const specular = overlayTexture(
        template,
        base?.specular,
        atlasTextures?.specularOverlay ?? atlasTextures?.specular,
      );
      return diffuse == null && specular == null
        ? []
        : [[name, { diffuse, specular }]];
    }),
    figureAtlases,
    wornAtlases,
    incompleteAtlases,
  );
};

/** The material showing `skin`, a painted skin texture of its atlas, when there is one */
const onPaintedSkin = (
  material: MeshPhongMaterial,
  original: MeshPhongMaterial,
  skin: SkinTextureLayers | undefined,
) => {
  if (skin == null) return material;
  const setDiffuse = skin.diffuse != null && material.map != null;
  const setSpecular = skin.specular != null && material.specularMap != null;
  if (!setDiffuse && !setSpecular) return material;
  const copy = material === original ? material.clone() : material;
  if (setDiffuse) copy.map = skin.diffuse!.clone();
  if (setSpecular) {
    const specularMap = skin.specular!.clone();
    // The game shader decodes these bytes. A composed atlas can inherit sRGB
    // from a diffuse template, which would make WebGL decode them first.
    specularMap.colorSpace = NoColorSpace;
    copy.specularMap = specularMap;
  }
  return copy;
};

/** Frees a material and the textures made for it from canvases */
const disposeMaterial = (material: unknown) => {
  if (material instanceof MeshPhongMaterial) {
    for (const texture of [material.map, material.specularMap]) {
      if (texture?.image instanceof HTMLCanvasElement) {
        texture.dispose();
      }
    }
    material.dispose();
  }
};

/**
 * Gives the NPC's own skin meshes the figure's textures, and the skins its worn parts' decals are
 * painted on, until the returned function is called
 */
const withSkinTextures = (
  npc: Object3D,
  textures: DyedTextures | undefined,
  painted: SkinAtlasMap | undefined,
) => {
  const replaced: [Mesh, MeshPhongMaterial][] = [];
  npc.traverse((child) => {
    // Not the pieces added to the NPC, which have a layer
    if (
      child instanceof Mesh &&
      child.material instanceof MeshPhongMaterial &&
      child.userData.warLayer == null
    ) {
      const atlas = skinAtlas(child.material.name);
      const shared = atlas >= 0 ? painted?.get(child.material.name) : undefined;
      const material = onPaintedSkin(
        dyedMaterial(child.material, textures),
        child.material,
        shared,
      );
      if (material !== child.material) {
        replaced.push([child, child.material]);
        child.material = material;
      }
    }
  });
  return () => {
    for (const [mesh, material] of replaced) {
      disposeMaterial(mesh.material);
      mesh.material = material;
    }
  };
};

/**
 * A figure part on the NPC, worn or chosen by its traits: its meshes move to the NPC's bones of
 * the same names, so they play the NPC's motions, and cover the body locations they draw for the
 * layers below theirs. A dyed piece shows its own textures until its dyed ones are made. A part
 * of the NPC's own figure takes the figure's textures (`figureTextures`), which have its decals.
 * Every piece shows the skins when they are `painted` with all the worn parts' decals.
 */
const WornModel = ({
  npc,
  coverage,
  layer,
  skins,
  painted = false,
  piece,
  trophySockets,
  figureTextures,
  playerBaseHost = false,
  variantRequests = [],
  onGeometryReady,
}: {
  npc: Object3D;
  onGeometryReady?: () => void;
  coverage: Coverage;
  layer: number;
  skins: SkinAtlasMap;
  painted?: boolean;
  piece: WornPiece;
  trophySockets?: TrophySockets;
  figureTextures?: DyedTextures;
  playerBaseHost?: boolean;
  variantRequests?: readonly number[];
}) => {
  const { scene } = useGLTF(figurePartUrl(piece.part, piece.body));
  // The painted skins have its dyes already
  const ownTextures = useDyedTextures(
    piece.part,
    piece.figure,
    piece.dyes,
    variantRequests,
  );
  const dyed = piece.textureOverride ?? figureTextures ?? ownTextures;
  const meshes = useMemo(() => {
    const bones = new Map<string, Bone>();
    npc.traverse((child) => {
      if (child instanceof Bone && !bones.has(child.name)) {
        bones.set(child.name, child);
      }
    });
    const skinned: SkinnedMesh[] = [];
    withGameMaterials(
      cloneSkinned(selectFigurePartGeometry(scene, piece.locations)),
    ).traverse((child) => {
      if (child instanceof SkinnedMesh) {
        const location = warMeshId(child);
        if (location != null) child.userData.war_mesh_id = location;
        skinned.push(child);
      }
    });
    for (const mesh of skinned) {
      const skeleton = new Skeleton(
        mesh.skeleton.bones.map((bone) => bones.get(bone.name) ?? bone),
        mesh.skeleton.boneInverses,
      );
      mesh.bind(skeleton, mesh.bindMatrix);
      mesh.userData.warLayer = layer;
      if (piece.textureOverride != null) mesh.userData.warHeraldry = piece.part;
      if (!(mesh.material instanceof MeshPhongMaterial)) continue;
      const material = dyedMaterial(mesh.material, dyed);
      if (piece.textureOverride != null) {
        mesh.material = material;
        continue;
      }
      const skin = skins.get(material.name);
      const atlas = skinAtlas(material.name);
      const canShareFigureTexture =
        figureTextures != null && skins.figureAtlases.has(atlas);
      const canShareWornTexture = painted && skins.wornAtlases.has(atlas);
      if (
        skin != null &&
        atlas >= 0 &&
        (canShareFigureTexture || canShareWornTexture)
      ) {
        // Shared atlases already contain the art and worn decals for this location.
        mesh.material = onPaintedSkin(material, mesh.material, skin);
        continue;
      }
      // Keep the FigurePart's own dye-composited material when its shared location is absent.
      const isFigureTexture =
        figureTextures != null && material !== mesh.material;
      let visible = material;
      if (material.map != null && skin?.diffuse != null && !isFigureTexture) {
        visible = material === mesh.material ? material.clone() : material;
        visible.map = overSkin(material.map, skin.diffuse);
      }
      if (
        material.specularMap != null &&
        skin?.specular != null &&
        !isFigureTexture
      ) {
        visible = visible === mesh.material ? material.clone() : visible;
        visible.specularMap = overSkin(material.specularMap, skin.specular);
      }
      mesh.material = visible;
    }
    return skinned;
  }, [
    npc,
    skins,
    painted,
    scene,
    piece.locations,
    piece.part,
    piece.textureOverride,
    layer,
    dyed,
    figureTextures,
    playerBaseHost,
    variantRequests,
  ]);
  useEffect(() => {
    npc.add(...meshes);
    const detachSockets = trophySockets?.bind(npc, scene, meshes);
    const uncover = coverage.cover(
      layer,
      meshes.map((mesh) => mesh.userData.war_mesh_id),
    );
    if (meshes.length > 0) onGeometryReady?.();
    return () => {
      detachSockets?.();
      npc.remove(...meshes);
      uncover();
      for (const mesh of meshes) {
        disposeMaterial(mesh.material);
      }
    };
  }, [npc, coverage, layer, meshes, scene, trophySockets, onGeometryReady]);
  return null;
};

const NpcModel = ({
  modelUrl,
  motion,
  heldItems,
  heldMotionRows,
  weaponScale,
  worn,
  trophies,
  heraldryCloak,
  traitParts,
  traitLocations,
  figure,
  wornFigure,
  variantRequests = [],
  playerBaseHost,
  speed,
  onMotionError,
  onAppearancePartError,
  onTrophyPointsChange,
  onGeometryReady,
}: {
  modelUrl: string;
  motion: string | null;
  heldItems: HeldItem[];
  heldMotionRows: MiscHeldMotionRow[];
  weaponScale: number;
  worn: WornPiece[];
  trophies: readonly ResolvedTrophy[];
  heraldryCloak?: WornPiece;
  /** The parts the traits draw, on the locations they decide */
  traitParts: WornPiece[];
  /** The locations the traits decide, which the model's own meshes leave */
  traitLocations: number[];
  /** Every part the traits draw, with their colours: their decals make the NPC's skin */
  figure?: { uses: FigureUse[]; body: FigureBody };
  /**
   * The worn parts in the order their decals are painted, when one of them is decals only: the
   * decals of them all are painted on the skin every mesh shows
   */
  wornFigure?: WornFigure;
  variantRequests?: readonly number[];
  /** A player base FigurePart already has its skin texture; creator decals overlay it. */
  playerBaseHost: boolean;
  /** How fast the animation plays, 1 = as in the game */
  speed: number;
  onMotionError: (error: unknown) => void;
  onAppearancePartError?: (part: string, body: string) => void;
  onTrophyPointsChange?: (points: TrophyPoint[]) => void;
  onGeometryReady?: () => void;
}) => {
  const npc = useGLTF(modelUrl);
  // The loader caches the scene, and a skinned scene needs a deep copy to be shown twice
  const scene = useMemo(
    () => withGameMaterials(cloneSkinned(npc.scene)),
    [npc.scene],
  );
  const mixer = useMemo(() => new AnimationMixer(scene), [scene]);
  const trophySockets = useMemo(() => new TrophySockets(), [scene]);
  const trophyLoadStates = useRef(new Map<string, string>());
  const inspectTrophies = new URLSearchParams(window.location.search).has(
    'gpInspectTrophies',
  );
  const hasTrophies = trophies.length > 0 || onTrophyPointsChange != null;
  const lastTrophyPoints = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (hasTrophies) return trophySockets.bind(scene, scene);
  }, [hasTrophies, scene, trophySockets]);
  const activeHeldMotionRef = useRef<ActiveHeldMotion | null>(null);
  // Until the figure's textures are made the model shows its own, the art's default colours
  const figureTextures = useFigureTextures(
    figure?.uses,
    figure?.body,
    variantRequests,
  );
  const wornTextures = usePartTextures(
    wornFigure?.uses,
    wornFigure?.body,
    variantRequests,
  );
  // Read before any of the meshes' textures are replaced
  const ownSkins = useMemo(() => skinTextures(scene), [scene]);
  const skins = useMemo(() => {
    // A player base FigurePart is the skin host; preserve it beneath creator decals as the
    // former layer-0 WornPart path did. For an NPC host, retain Wartool's composed Figure atlas.
    const figured =
      figureTextures == null
        ? ownSkins
        : playerBaseHost
          ? paintedSkins(ownSkins, figureTextures, 'figure')
          : composedSkins(ownSkins, figureTextures);
    return wornTextures == null
      ? figured
      : paintedSkins(figured, wornTextures, 'worn');
  }, [ownSkins, figureTextures, wornTextures, playerBaseHost]);
  // A resolved-but-empty (or specular-only) map has no diffuse decal atlas to paint.
  // Do not let that incomplete source data replace every worn FigurePart's own map.
  const painted =
    wornTextures != null &&
    [...wornTextures.values()].some((textures) => textures.diffuse != null);
  useEffect(() => {
    if (
      !new URLSearchParams(window.location.search).has(
        'gpInspectWartoolMaterials',
      )
    )
      return;
    const inspect = () => {
      const meshes: Array<Record<string, unknown>> = [];
      const baseSkinMaterials: Array<Record<string, unknown>> = [];
      const baseFigureMeshes: Array<Record<string, unknown>> = [];
      scene.traverse((child) => {
        if (!(child instanceof Mesh)) return;
        if (child.userData.warLayer == null) {
          baseFigureMeshes.push({
            name: child.name,
            location: warMeshId(child),
            metadataLocation: child.userData.war_mesh_id ?? null,
            visible: child.visible,
          });
        }
        const materials = Array.isArray(child.material)
          ? child.material
          : [child.material];
        if (child.userData.warLayer == null) {
          for (const material of materials) {
            if (
              material instanceof MeshPhongMaterial &&
              /^skin_\d+$/.test(material.name)
            ) {
              baseSkinMaterials.push({
                mesh: child.name,
                material: material.name,
                mapSourceUuid: material.map?.source.uuid,
                mapImageType: material.map?.image?.constructor?.name,
                mapWidth: getImageDimension(material.map?.image, 'width'),
                mapHeight: getImageDimension(material.map?.image, 'height'),
              });
            }
          }
          return;
        }
        meshes.push({
          name: child.name,
          layer: child.userData.warLayer,
          location: child.userData.war_mesh_id ?? null,
          visible: child.visible,
          materials: materials.map((material) => ({
            name: material.name,
            mapName: (material as MeshPhongMaterial).map?.name,
            mapUuid: (material as MeshPhongMaterial).map?.uuid,
            mapSourceUuid: (material as MeshPhongMaterial).map?.source.uuid,
            sharesComposedSkinSource:
              (material as MeshPhongMaterial).map?.source ===
              skins.get(material.name)?.diffuse?.source,
            mapImageType: (material as MeshPhongMaterial).map?.image
              ?.constructor?.name,
            mapWidth: getImageDimension(
              (material as MeshPhongMaterial).map?.image,
              'width',
            ),
            mapHeight: getImageDimension(
              (material as MeshPhongMaterial).map?.image,
              'height',
            ),
          })),
        });
      });
      const inspection = {
        modelUrl,
        playerBaseHost,
        figureBody: figure?.body ?? null,
        figureUses: figure?.uses.map((use) => use.figurePart) ?? [],
        figureTextureAtlases:
          figureTextures == null
            ? null
            : [...figureTextures].map(([atlas, textures]) => ({
                atlas,
                diffuse:
                  textures.diffuse == null
                    ? null
                    : [textures.diffuse.width, textures.diffuse.height],
                specular:
                  textures.specular == null
                    ? null
                    : [textures.specular.width, textures.specular.height],
                diffusePixels:
                  textures.diffuse == null
                    ? null
                    : (() => {
                        const context = textures.diffuse.getContext('2d');
                        if (context == null) return null;
                        const pixels = context.getImageData(
                          0,
                          0,
                          textures.diffuse.width,
                          textures.diffuse.height,
                        ).data;
                        let count = 0;
                        let red = 0;
                        let green = 0;
                        let blue = 0;
                        for (let i = 0; i < pixels.length; i += 4) {
                          if (pixels[i + 3] === 0) continue;
                          count += 1;
                          red += pixels[i];
                          green += pixels[i + 1];
                          blue += pixels[i + 2];
                        }
                        return {
                          count,
                          rgb: count
                            ? [red / count, green / count, blue / count]
                            : null,
                        };
                      })(),
                diffuseDataUrl: textures.diffuse?.toDataURL(),
              })),
        wornParts: worn.map((piece) => piece.part),
        traitParts: traitParts.map((piece) => ({
          part: piece.part,
          locations: piece.locations ?? null,
        })),
        traitLocations,
        painted,
        skinAtlases: [...skins].map(([name, texture]) => ({
          name,
          sourceUuid: texture.diffuse?.source.uuid,
        })),
        wornTextureMap:
          wornTextures == null
            ? null
            : {
                size: wornTextures.size,
                atlases: [...wornTextures].map(([atlas, textures]) => ({
                  atlas,
                  diffuse:
                    textures.diffuse == null
                      ? null
                      : [textures.diffuse.width, textures.diffuse.height],
                  specular:
                    textures.specular == null
                      ? null
                      : [textures.specular.width, textures.specular.height],
                })),
              },
        wornFigureUses: wornFigure?.uses.map((use) => use.part) ?? [],
        meshes,
        baseFigureMeshes,
        baseSkinMaterials,
      };
      const target = window as Window & {
        __gearPreviewWartoolMaterials?: Record<string, unknown>;
      };
      target.__gearPreviewWartoolMaterials ??= {};
      target.__gearPreviewWartoolMaterials[modelUrl] = inspection;
    };
    inspect();
    const interval = window.setInterval(inspect, 250);
    return () => window.clearInterval(interval);
  }, [
    scene,
    painted,
    figure,
    figureTextures,
    playerBaseHost,
    wornFigure,
    wornTextures,
    traitParts,
    traitLocations,
  ]);
  useEffect(
    () =>
      figureTextures == null && !painted
        ? undefined
        : withSkinTextures(
            scene,
            playerBaseHost ? undefined : figureTextures,
            painted || playerBaseHost ? skins : undefined,
          ),
    [scene, figureTextures, painted, playerBaseHost, skins],
  );
  const coverage = useMemo(() => new Coverage(scene), [scene]);
  useFrame(({ gl }, delta) => {
    if (onTrophyPointsChange) {
      const points = trophySockets.visiblePoints();
      const signature = points.map(trophyPointKey).join(',');
      if (signature !== lastTrophyPoints.current) {
        lastTrophyPoints.current = signature;
        onTrophyPointsChange(points);
      }
    }
    mixer.update(delta * speed);
    trophySockets.updateModels();
    const active = activeHeldMotionRef.current;
    if (active != null)
      poseHeldMotionItems(
        scene,
        active.orders,
        active.action.time,
        active.baseline,
      );
    if (new URLSearchParams(window.location.search).has('gpInspectHeraldry')) {
      const visible: Array<{ mesh: string; part: unknown }> = [];
      scene.traverse((object) => {
        if (
          object instanceof Mesh &&
          object.visible &&
          warMeshId(object) === 39
        ) {
          visible.push({
            mesh: object.name,
            part: object.userData.warHeraldry ?? null,
          });
        }
      });
      gl.domElement.dataset.cloaks = JSON.stringify(visible);
    }
    if (inspectTrophies) {
      const attachments: Array<{
        model: string;
        socket: string;
        bone: string;
      }> = [];
      scene.traverse((object) => {
        const model: unknown = object.userData.trophyAsset;
        if (typeof model === 'string' && object.parent?.parent != null) {
          attachments.push({
            model,
            socket: object.parent.name,
            bone: object.parent.parent.name,
          });
        }
      });
      gl.domElement.dataset.trophyAttachments = JSON.stringify(attachments);
      gl.domElement.dataset.trophyCandidates = JSON.stringify(trophies);
      const points = trophySockets
        .visiblePoints()
        .map(({ location, index }) => `socket_${location - 1}_${index}`);
      const loadStates = trophies.map(({ key, socket, url }) => ({
        url,
        socket,
        socketActive: points.includes(socket),
        state:
          trophySockets.modelLoadState({ key, socket, url }) ??
          trophyLoadStates.current.get(key) ??
          'GLB loader pending',
      }));
      const diagnostic = JSON.stringify(loadStates);
      if (gl.domElement.dataset.trophyLoadStates !== diagnostic)
        gl.domElement.dataset.trophyLoadStates = diagnostic;
    }
    if (
      new URLSearchParams(window.location.search).has('gpInspectHeldMotion')
    ) {
      const attachments: Array<{
        slot: number;
        parent: string | null;
        heldBone: string | undefined;
        stowBone: string | undefined;
        visible: boolean;
      }> = [];
      scene.traverse((object) => {
        if (typeof object.userData.heldSlot !== 'number') return;
        attachments.push({
          slot: object.userData.heldSlot,
          parent: object.parent?.name ?? null,
          heldBone: object.userData.heldBone,
          stowBone: object.userData.stowBone,
          visible: object.visible,
        });
      });
      gl.domElement.dataset.heldAttachments = JSON.stringify(attachments);
      gl.domElement.dataset.heldMotionTime = String(active?.action.time ?? 0);
    }
  });

  return (
    <>
      <primitive object={scene} />
      <TraitLocations coverage={coverage} locations={traitLocations} />
      {traitParts.map((piece) => (
        <ErrorBoundary
          key={`${piece.part}:${piece.locations?.join(',')}`}
          fallback={null}
          onError={() => onAppearancePartError?.(piece.part, piece.body)}
        >
          <Suspense fallback={null}>
            <WornModel
              npc={scene}
              coverage={coverage}
              layer={layers.traits}
              skins={skins}
              painted={painted}
              piece={piece}
              trophySockets={hasTrophies ? trophySockets : undefined}
              figureTextures={figureTextures}
              playerBaseHost={playerBaseHost}
              variantRequests={variantRequests}
              onGeometryReady={onGeometryReady}
            />
          </Suspense>
        </ErrorBoundary>
      ))}
      {worn.map((piece) => (
        // A piece that fails to load leaves the NPC's own body showing there
        <ErrorBoundary
          key={`${piece.part}:${piece.dyes?.diffuse.join(',')}`}
          fallback={null}
        >
          <Suspense fallback={null}>
            <WornModel
              npc={scene}
              coverage={coverage}
              layer={layers.armour}
              skins={skins}
              painted={painted}
              piece={piece}
              trophySockets={hasTrophies ? trophySockets : undefined}
              variantRequests={variantRequests}
              onGeometryReady={onGeometryReady}
            />
          </Suspense>
        </ErrorBoundary>
      ))}
      {heraldryCloak != null && (
        <ErrorBoundary key={heraldryCloak.body} fallback={null}>
          <Suspense fallback={null}>
            <WornModel
              npc={scene}
              coverage={coverage}
              layer={layers.heraldry}
              skins={skins}
              piece={heraldryCloak}
            />
          </Suspense>
        </ErrorBoundary>
      )}
      {trophies.map((trophy) => (
        <ErrorBoundary
          key={trophy.key}
          fallback={null}
          onError={
            inspectTrophies
              ? (error) =>
                  trophyLoadStates.current.set(
                    trophy.key,
                    `GLB loader error: ${String(error)}`,
                  )
              : undefined
          }
        >
          <Suspense fallback={null}>
            <TrophyModel
              trophy={trophy}
              sockets={trophySockets}
              onMissingRoot={
                inspectTrophies
                  ? () =>
                      trophyLoadStates.current.set(
                        trophy.key,
                        'GLB loaded without a Root node',
                      )
                  : undefined
              }
            />
          </Suspense>
        </ErrorBoundary>
      ))}
      {heldItems.map((item) => (
        // A missing equipment model leaves the hand empty rather than losing the NPC
        <ErrorBoundary key={`${item.bone}-${item.model}`} fallback={null}>
          <Suspense fallback={null}>
            <HeldModel
              npc={scene}
              item={item}
              scale={weaponScale}
              onGeometryReady={onGeometryReady}
            />
          </Suspense>
        </ErrorBoundary>
      ))}
      {motion == null ? (
        <PlayClip
          mixer={mixer}
          clip={npc.animations[0]}
          body={scene}
          heldMotionRows={heldMotionRows}
          activeHeldMotionRef={activeHeldMotionRef}
        />
      ) : (
        <ErrorBoundary
          fallback={null}
          onError={onMotionError}
          resetKeys={[motion]}
        >
          <Suspense
            fallback={
              <PlayClip
                mixer={mixer}
                clip={npc.animations[0]}
                body={scene}
                heldMotionRows={heldMotionRows}
                activeHeldMotionRef={activeHeldMotionRef}
              />
            }
          >
            <MotionClip
              mixer={mixer}
              motion={motion}
              body={scene}
              heldMotionRows={heldMotionRows}
              activeHeldMotionRef={activeHeldMotionRef}
            />
          </Suspense>
        </ErrorBoundary>
      )}
    </>
  );
};

const ModelError = ({ error }: FallbackProps) => (
  <div role="alert">Failed to load the 3D model ({String(error)})</div>
);

/**
 * The creature model's NPC from the client assets, which can be turned and zoomed, playing its
 * own animation or any of its animation set's.
 */
const noHeldItems: HeldItem[] = [];
const noTrophies: readonly CharacterPreparationSlot[] = [];
const noHeldMotionRows: MiscHeldMotionRow[] = [];
const noWornModels: WornItem[] = [];

const FitCurrentCharacter = ({
  fitRef,
  fitKey,
  platformGround,
  platformVisible,
  geometryFitRef,
}: {
  fitRef?: MutableRefObject<(() => void) | null>;
  fitKey?: string;
  platformGround?: number;
  platformVisible?: boolean;
  geometryFitRef?: MutableRefObject<(() => void) | null>;
}) => {
  const bounds = useBounds();
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const platform = useRef({ visible: false, offset: 0 });
  const controls = useThree(
    (state) => state.controls,
  ) as unknown as OrbitControlsImpl | null;
  const previousFitKey = useRef(fitKey);
  const wasMoved = useRef(false);
  useEffect(() => {
    if (platformGround == null || !(camera instanceof PerspectiveCamera))
      return;
    platform.current.visible = platformVisible === true;
    if (platform.current.visible && size.width > 0 && size.height > 0)
      camera.setViewOffset(
        size.width,
        size.height,
        0,
        platform.current.offset,
        size.width,
        size.height,
      );
    else camera.clearViewOffset();
  }, [camera, platformGround, platformVisible, size]);

  useEffect(() => {
    if (fitRef == null) return;
    const fit = (resetControls: boolean) => {
      if (resetControls) controls?.reset?.();
      bounds.refresh().fit().clip();
      controls?.update?.();
      if (
        platformGround == null ||
        !(camera instanceof PerspectiveCamera) ||
        size.width <= 0 ||
        size.height <= 0
      )
        return;

      // Match the perspective Bounds fit, then shift its projection so the
      // character's ground plane meets the painted platform. Camera distance,
      // orbit target and the model's world transform are independent of this.
      const { center, distance } = bounds.getSize();
      platform.current.offset = platformViewOffset(
        camera,
        center,
        distance,
        platformGround,
        size.height,
      );
      if (platform.current.visible)
        camera.setViewOffset(
          size.width,
          size.height,
          0,
          platform.current.offset,
          size.width,
          size.height,
        );
    };

    const reset = () => fit(true);
    fitRef.current = reset;
    const identityChanged = previousFitKey.current !== fitKey;
    previousFitKey.current = fitKey;
    if (identityChanged) wasMoved.current = false;
    let frame =
      identityChanged || platformGround != null
        ? requestAnimationFrame(() => {
            frame = undefined;
            fit(identityChanged);
          })
        : undefined;
    // Armory equips a recorded look as its models arrive. Include late
    // geometry in the initial fit until the user starts moving the camera.
    const fitGeometry = () => {
      if (wasMoved.current || frame != null) return;
      frame = requestAnimationFrame(() => {
        frame = undefined;
        if (!wasMoved.current) fit(false);
      });
    };
    const onCameraStart = () => {
      wasMoved.current = true;
    };
    if (geometryFitRef != null) {
      geometryFitRef.current = fitGeometry;
      controls?.addEventListener('start', onCameraStart);
    }
    return () => {
      if (frame != null) cancelAnimationFrame(frame);
      if (fitRef.current === reset) fitRef.current = null;
      if (geometryFitRef?.current === fitGeometry) {
        geometryFitRef.current = null;
        controls?.removeEventListener('start', onCameraStart);
      }
    };
  }, [
    bounds,
    camera,
    controls,
    fitKey,
    fitRef,
    geometryFitRef,
    platformGround,
    size,
  ]);
  return null;
};

const NpcViewer = ({
  creatureModelId,
  playerBaseBody,
  playerBaseAnimationSet,
  careerId,
  heldItems = noHeldItems,
  trophies = noTrophies,
  heraldry = null,
  heldMotionRows = noHeldMotionRows,
  wornModels = noWornModels,
  look,
  height = 400,
  weaponScale = 1,
  motion: requestedMotion = null,
  speed: viewerSpeed = 1,
  rotate = false,
  onCanvasReady,
  onTrophyPointsChange,
  fitRef,
  fitKey,
  platformGround,
  platformVisible,
  fitOnGeometryReady,
  onAppearancePartError,
  modelPreloadRef,
  npcIndex,
  figuresIndex,
}: {
  creatureModelId?: number;
  /** A source-mapped player base FigurePart; bypasses NPC body geometry. */
  playerBaseBody?: string;
  /** CharacterArt animation set paired with the player base skeleton. */
  playerBaseAnimationSet?: number;
  /** Figleaf career id used by career-switched item FigurePart mappings. */
  careerId?: string;
  /** Equipment to put in the NPC's hands */
  heldItems?: HeldItem[];
  trophies?: readonly CharacterPreparationSlot[];
  heraldry?: CharacterPreparationHeraldry | null;
  /** Original client misc-motion rows for action-specific held-item transitions. */
  heldMotionRows?: MiscHeldMotionRow[];
  /** The armour and other items the NPC wears */
  wornModels?: WornItem[];
  /** The head, hair, beard... its traits choose, instead of the ones the model's file has */
  look?: TraitLook;
  /** Pixels, or any CSS height */
  height?: number | string;
  weaponScale?: number;
  motion?: string | null;
  speed?: number;
  rotate?: boolean;
  onCanvasReady?: (canvas: HTMLCanvasElement) => void;
  fitRef?: MutableRefObject<(() => void) | null>;
  fitKey?: string;
  platformGround?: number;
  platformVisible?: boolean;
  fitOnGeometryReady?: boolean;
  onAppearancePartError?: (part: string, body: string) => void;
  onTrophyPointsChange?: (points: TrophyPoint[]) => void;
  modelPreloadRef?: MutableRefObject<
    ((urls: readonly string[]) => Promise<void>) | null
  >;
  npcIndex?: Record<string, NpcIndexEntry>;
  figuresIndex?: FiguresIndex;
}) => {
  const geometryFitRef = useRef<(() => void) | null>(null);
  const onGeometryReady = useCallback(() => geometryFitRef.current?.(), []);
  useEffect(() => {
    if (!modelPreloadRef) return;
    const preload = async (urls: readonly string[]) => {
      await Promise.all(
        urls.map(async (url) => {
          try {
            const response = await fetch(url, {
              cache: 'force-cache',
              signal: AbortSignal.timeout(2500),
            });
            if (!response.ok) return;
            await response.arrayBuffer();
            useGLTF.preload(url);
          } catch {
            // Leave the currently rendered appearance in place for up to 2.5 seconds;
            // failed/unavailable choices can still proceed to the existing fallback.
          }
        }),
      );
    };
    modelPreloadRef.current = preload;
    return () => {
      if (modelPreloadRef.current === preload) modelPreloadRef.current = null;
    };
  }, [modelPreloadRef]);
  const index = useNpcIndex(npcIndex);
  const figures = useFiguresIndex(figuresIndex);
  const baseSkeleton =
    playerBaseBody == null
      ? undefined
      : figures.data?.bodies[playerBaseBody]?.skeleton;
  const entry = useMemo(() => {
    if (baseSkeleton != null && playerBaseAnimationSet != null) {
      return { skeleton: baseSkeleton, set: playerBaseAnimationSet };
    }
    return creatureModelId == null ? undefined : index.data?.[creatureModelId];
  }, [baseSkeleton, playerBaseAnimationSet, creatureModelId, index.data]);
  const bodyName =
    playerBaseBody ??
    (entry == null || figures.data == null
      ? undefined
      : figureBody(figures.data, entry.skeleton));
  const heraldryAppearance = useHeraldryCloak(
    heraldry,
    wornModels.some(
      (item) => item.slot === appearanceSlotByEquipSlot[EquipSlot.Back],
    ),
  );
  const heraldryCloak =
    heraldryAppearance != null &&
    bodyName != null &&
    figures.data != null &&
    hasFigurePart(figures.data, heraldryAppearance.part, bodyName)
      ? {
          part: heraldryAppearance.part,
          body: bodyName,
          textureOverride: heraldryAppearance.atlas,
        }
      : undefined;
  const trophyIndex = useTrophyIndex(trophies.length > 0 && bodyName != null);
  const resolvedTrophies = resolveTrophies(
    trophies,
    figures.data,
    trophyIndex.data,
    bodyName,
    careerId,
  );
  const modelUrl =
    playerBaseBody != null
      ? figurePartUrl('base_body_01', playerBaseBody)
      : creatureModelId == null
        ? undefined
        : npcModelUrl(creatureModelId);
  const worn = useMemo(() => {
    const pieces: WornPiece[] = [];
    const missing: number[] = [];
    // Every worn part, meshes or decals only, in the order the client paints their decals
    const uses: WornFigure['uses'] = [];
    let decalsOnly = false;
    const bodyRow =
      bodyName == null ? undefined : figures.data?.bodies[bodyName];
    const body =
      bodyRow && bodyName ? { ...bodyRow, name: bodyName } : undefined;
    if (figures.data != null && entry != null) {
      const ordered = wornModels.toSorted(
        (a, b) => wornRank(a.slot) - wornRank(b.slot),
      );
      for (const { modelId, dyes } of ordered) {
        const piece = wornPart(figures.data, modelId, entry.skeleton, careerId);
        const paint =
          piece == null
            ? paintedPart(figures.data, modelId, entry.skeleton, careerId)
            : null;
        const drawn = piece ?? paint;
        if (drawn == null) {
          missing.push(modelId);
          continue;
        }
        decalsOnly ||= paint != null;
        uses.push({ part: drawn.part, dyes });
        if (
          piece != null &&
          !pieces.some((other) => other.part === piece.part)
        ) {
          pieces.push({ ...piece, figure: body, dyes });
        }
      }
    }
    const figure: WornFigure | undefined =
      body != null && (decalsOnly || playerBaseBody != null)
        ? { uses, body }
        : undefined;
    return { pieces, missing, figure };
  }, [figures.data, entry, bodyName, wornModels, careerId, playerBaseBody]);
  const traits = useMemo(() => {
    const skeletonBody =
      figures.data == null || entry == null
        ? undefined
        : figureBody(figures.data, entry.skeleton);
    if (look == null || figures.data == null) {
      return {
        locations: [],
        pieces: [],
        missing: [],
        figure: undefined,
        noParts: false,
      };
    }
    const figure = { uses: look.figure, body: look.body };
    if (skeletonBody == null || figures.data.bodies[skeletonBody] == null) {
      // No parts are published on the skeleton: the model keeps its own, in the look's colours
      return { locations: [], pieces: [], missing: [], figure, noParts: true };
    }
    const publishedFigures = figures.data;
    return {
      locations: look.decided,
      pieces: look.parts
        .filter((part) =>
          hasFigurePart(publishedFigures, part.part, skeletonBody),
        )
        .map((part) => ({
          part: part.part,
          body: skeletonBody,
          locations: part.locations,
        })),
      missing: look.parts
        .filter(
          (part) =>
            !hasFigurePart(publishedFigures, part.part, skeletonBody) &&
            !look.decalOnlyParts?.includes(part.part),
        )
        .map((part) => part.part),
      figure,
      noParts: false,
    };
  }, [figures.data, entry, look]);
  const [motionError, setMotionError] = useState<string | null>(null);

  if (playerBaseBody != null && figures.isPending)
    return <div style={{ height }}>Loading character assets…</div>;
  if (
    playerBaseBody != null &&
    (baseSkeleton == null || playerBaseAnimationSet == null)
  ) {
    return (
      <div role="alert">
        The player base FigurePart has no matching body skeleton or animation
        set.
      </div>
    );
  }
  if (index.error && playerBaseBody == null)
    return (
      <div role="alert">
        Failed to load the NPC index ({String(index.error)})
      </div>
    );
  if (index.isPending && playerBaseBody == null)
    return <div style={{ height }}>Loading character assets…</div>;
  if (entry == null || modelUrl == null)
    return (
      <div role="status">
        The client assets have no 3D model for creature model {creatureModelId}
      </div>
    );

  return (
    <div
      style={{ width: '100%' }}
      data-renderer="wartool"
      data-renderer-model={modelUrl}
    >
      {worn.missing.length > 0 && (
        <small>
          Not in client assets for this body: {worn.missing.join(', ')}
        </small>
      )}
      {traits.noParts && (
        <small>
          The model has no published figure parts for {entry.skeleton}; its own
          parts remain visible.
        </small>
      )}
      {traits.missing.length > 0 && (
        <small>
          Trait parts not in client assets for this body:{' '}
          {traits.missing.join(', ')}
        </small>
      )}
      {motionError != null && (
        <div role="status">
          Could not load {requestedMotion}: {motionError}
        </div>
      )}
      <ErrorBoundary
        resetKeys={[creatureModelId, playerBaseBody]}
        FallbackComponent={ModelError}
      >
        <div style={{ height }}>
          <Canvas
            camera={{ fov: 35 }}
            gl={{ preserveDrawingBuffer: true }}
            onCreated={({ gl }) => onCanvasReady?.(gl.domElement)}
          >
            <hemisphereLight args={['#ffffff', '#666666', 3]} />
            <directionalLight position={[5, 10, 7]} intensity={3} />
            <directionalLight position={[-5, 4, -6]} intensity={1.5} />
            <Suspense fallback={null}>
              <Bounds
                fit={platformGround == null}
                clip
                observe={platformGround == null}
                margin={1.2}
              >
                <NpcModel
                  modelUrl={modelUrl}
                  motion={requestedMotion}
                  heldItems={heldItems}
                  trophies={resolvedTrophies}
                  onTrophyPointsChange={onTrophyPointsChange}
                  onGeometryReady={
                    fitOnGeometryReady ? onGeometryReady : undefined
                  }
                  heraldryCloak={heraldryCloak}
                  heldMotionRows={heldMotionRows}
                  weaponScale={weaponScale}
                  worn={worn.pieces}
                  traitParts={traits.pieces}
                  traitLocations={traits.locations}
                  figure={traits.figure}
                  wornFigure={worn.figure}
                  variantRequests={look?.variantRequests}
                  playerBaseHost={playerBaseBody != null}
                  speed={viewerSpeed}
                  onMotionError={(error) => setMotionError(String(error))}
                  onAppearancePartError={onAppearancePartError}
                />
                <FitCurrentCharacter
                  fitRef={fitRef}
                  fitKey={fitKey}
                  platformGround={platformGround}
                  platformVisible={platformVisible}
                  geometryFitRef={
                    fitOnGeometryReady ? geometryFitRef : undefined
                  }
                />
              </Bounds>
            </Suspense>
            <OrbitControls
              makeDefault
              autoRotate={rotate}
              autoRotateSpeed={1.2}
              enableDamping
              dampingFactor={0.1}
            />
          </Canvas>
        </div>
      </ErrorBoundary>
    </div>
  );
};

export default NpcViewer;
