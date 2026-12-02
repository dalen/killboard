import { Bounds, OrbitControls, useBounds, useGLTF } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import type { FallbackProps } from 'react-error-boundary';
import { ErrorBoundary } from 'react-error-boundary';
import type { AnimationAction, AnimationClip, Object3D, Texture } from 'three';
import {
  AnimationMixer,
  Bone,
  Color,
  Mesh,
  MeshPhongMaterial,
  Skeleton,
  SkinnedMesh,
  Source,
} from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { FigureUse, TraitLook } from './characterArt';
import type { PartDyes } from './dyes';
import type { DyedTextures, FigureBody } from './figurePartDyes';
import {
  useDyedTextures,
  useFigureTextures,
  usePartTextures,
} from './figurePartDyes';
import { withGameMaterials } from './gameMaterial';
import { selectFigurePartGeometry, warMeshId } from './figurePartGeometry';
import type {
  FiguresIndex,
  HeldItem,
  NpcIndexEntry,
  WornItem,
} from './npcAssets';
import {
  clipHeldMotionOrders,
  poseHeldMotionItems,
} from '../gearPreviewHeldMotion';
import type {
  HeldMotionOrder,
  MiscHeldMotionRow,
} from '../gearPreviewHeldMotion';
import {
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

type ActiveHeldMotion = { action: AnimationAction; orders: HeldMotionOrder[] };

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
  heldMotionRows,
  activeHeldMotionRef,
}: {
  mixer: AnimationMixer;
  clip: AnimationClip | undefined;
  heldMotionRows: MiscHeldMotionRow[];
  activeHeldMotionRef: MutableRefObject<ActiveHeldMotion | null>;
}) => {
  useEffect(() => {
    const action = clip == null ? null : mixer.clipAction(clip);
    action?.reset().play();
    if (action != null && clip != null) {
      activeHeldMotionRef.current = {
        action,
        orders: clipHeldMotionOrders(clip, heldMotionRows),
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
  }, [mixer, clip, heldMotionRows, activeHeldMotionRef]);
  return null;
};

const MotionClip = ({
  mixer,
  motion,
  heldMotionRows,
  activeHeldMotionRef,
}: {
  mixer: AnimationMixer;
  motion: string;
  heldMotionRows: MiscHeldMotionRow[];
  activeHeldMotionRef: MutableRefObject<ActiveHeldMotion | null>;
}) => {
  const { animations } = useGLTF(motionUrl(motion));
  return (
    <PlayClip
      mixer={mixer}
      clip={animations[0]}
      heldMotionRows={heldMotionRows}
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
}: {
  npc: Object3D;
  item: HeldItem;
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
    const bone = npc.getObjectByName(item.bone);
    markHand(root, item);
    bone?.add(root);
    return () => {
      // Wherever a motion event has put it
      root.removeFromParent();
    };
  }, [npc, item, root]);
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
};

/** Worn figure parts (by name, in the order the client paints them, with their dyes) on a body */
type WornFigure = {
  uses: { part: string; dyes?: PartDyes }[];
  body: FigureBody;
};

/** What draws a body location: the model's own meshes, the parts its traits choose, its armour */
const layers = { model: 0, traits: 1, armour: 2 };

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

/** The NPC's skin textures by material name: skin_0 is the body's atlas, skin_1 the head's */
const skinTextures = (npc: Object3D) => {
  const skins = new Map<string, Texture>();
  npc.traverse((child) => {
    if (
      child instanceof Mesh &&
      child.material instanceof MeshPhongMaterial &&
      child.material.map != null
    ) {
      skins.set(child.material.name, child.material.map);
    }
  });
  return skins;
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

/** The skin textures showing the figure's textures where it has them */
const composedSkins = (skins: Map<string, Texture>, textures: DyedTextures) =>
  new Map(
    [...skins].map(([name, texture]) => {
      const canvas = textures.get(skinAtlas(name))?.diffuse;
      return [name, canvas == null ? texture : canvasTexture(texture, canvas)];
    }),
  );

/**
 * The skin textures with the worn parts' decals painted over them: one texture an atlas, as the
 * client paints every part's decals on the skin all the meshes show
 */
const paintedSkins = (skins: Map<string, Texture>, textures: DyedTextures) =>
  new Map(
    [...skins].map(([name, texture]): [string, Texture] => {
      const decals = textures.get(skinAtlas(name))?.diffuse;
      const image: unknown = texture.image;
      if (decals == null || !isDrawable(image)) {
        return [name, texture];
      }
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(image.width, decals.width);
      canvas.height = Math.max(image.height, decals.height);
      const context = canvas.getContext('2d');
      context?.drawImage(image, 0, 0, canvas.width, canvas.height);
      context?.drawImage(decals, 0, 0, canvas.width, canvas.height);
      return [name, canvasTexture(texture, canvas)];
    }),
  );

/** The material showing `skin`, a painted skin texture of its atlas, when there is one */
const onPaintedSkin = (
  material: MeshPhongMaterial,
  original: MeshPhongMaterial,
  skin: Texture | undefined,
) => {
  if (skin == null || material.map == null) {
    return material;
  }
  const copy = material === original ? material.clone() : material;
  // Its own copy, which the material frees with itself
  copy.map = skin.clone();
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
  painted: Map<string, Texture> | undefined,
) => {
  const replaced: [Mesh, MeshPhongMaterial][] = [];
  npc.traverse((child) => {
    // Not the pieces added to the NPC, which have a layer
    if (
      child instanceof Mesh &&
      child.material instanceof MeshPhongMaterial &&
      child.userData.warLayer == null
    ) {
      const material = onPaintedSkin(
        dyedMaterial(child.material, textures),
        child.material,
        painted?.get(child.material.name),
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
  figureTextures,
  playerBaseHost = false,
  variantRequests = [],
}: {
  npc: Object3D;
  coverage: Coverage;
  layer: number;
  skins: Map<string, Texture>;
  painted?: boolean;
  piece: WornPiece;
  figureTextures?: DyedTextures;
  playerBaseHost?: boolean;
  variantRequests?: readonly number[];
}) => {
  const { scene } = useGLTF(figurePartUrl(piece.part, piece.body));
  // The painted skins have its dyes already
  const ownTextures = useDyedTextures(
    piece.part,
    piece.figure,
    painted ? undefined : piece.dyes,
    variantRequests,
  );
  const dyed = figureTextures ?? ownTextures;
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
      if (painted && mesh.material instanceof MeshPhongMaterial) {
        mesh.material = onPaintedSkin(
          mesh.material,
          mesh.material,
          skins.get(mesh.material.name),
        );
      } else if (mesh.material instanceof MeshPhongMaterial) {
        const material = dyedMaterial(mesh.material, dyed);
        const skin = skins.get(material.name);
        if (
          playerBaseHost &&
          skin != null &&
          /^skin_\d+$/.test(material.name)
        ) {
          // A player FigurePart atlas is sparse: use the final clean-base composition so
          // unpainted face/body texels retain the underlying player skin.
          const copy = material === mesh.material ? material.clone() : material;
          copy.map = skin.clone();
          mesh.material = copy;
          continue;
        }
        // The NPC figure's textures are the skin already
        const isSkin = figureTextures != null && material !== mesh.material;
        if (material.map != null && skin && !isSkin) {
          const copy = material === mesh.material ? material.clone() : material;
          copy.map = overSkin(material.map, skin);
          mesh.material = copy;
        } else {
          mesh.material = material;
        }
      }
    }
    return skinned;
  }, [
    npc,
    skins,
    painted,
    scene,
    piece.locations,
    layer,
    dyed,
    figureTextures,
    playerBaseHost,
    variantRequests,
  ]);
  useEffect(() => {
    npc.add(...meshes);
    const uncover = coverage.cover(
      layer,
      meshes.map((mesh) => mesh.userData.war_mesh_id),
    );
    return () => {
      npc.remove(...meshes);
      uncover();
      for (const mesh of meshes) {
        disposeMaterial(mesh.material);
      }
    };
  }, [npc, coverage, layer, meshes]);
  return null;
};

const NpcModel = ({
  modelUrl,
  motion,
  heldItems,
  heldMotionRows,
  weaponScale,
  worn,
  traitParts,
  traitLocations,
  figure,
  wornFigure,
  variantRequests = [],
  skinPaletteTints,
  playerBaseHost,
  speed,
  onMotionError,
  onAppearancePartError,
}: {
  modelUrl: string;
  motion: string | null;
  heldItems: HeldItem[];
  heldMotionRows: MiscHeldMotionRow[];
  weaponScale: number;
  worn: WornPiece[];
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
  skinPaletteTints?: TraitLook['skinPaletteTints'];
  /** A player base FigurePart already has its skin texture; creator decals overlay it. */
  playerBaseHost: boolean;
  /** How fast the animation plays, 1 = as in the game */
  speed: number;
  onMotionError: (error: unknown) => void;
  onAppearancePartError?: (part: string, body: string) => void;
}) => {
  const npc = useGLTF(modelUrl);
  // The loader caches the scene, and a skinned scene needs a deep copy to be shown twice
  const scene = useMemo(() => {
    const clone = withGameMaterials(cloneSkinned(npc.scene));
    const tintMaterials = (material: MeshPhongMaterial) => {
      const atlas = /^skin_\d+$/.test(material.name)
        ? material.name
        : undefined;
      const tint = atlas ? skinPaletteTints?.[atlas] : undefined;
      if (!tint) return material;
      const copy = material.clone();
      copy.color.multiply(new Color().setRGB(tint[0], tint[1], tint[2]));
      return copy;
    };
    if (playerBaseHost && skinPaletteTints) {
      clone.traverse((child) => {
        if (!(child instanceof Mesh)) return;
        child.material = Array.isArray(child.material)
          ? child.material.map((material) =>
              material instanceof MeshPhongMaterial
                ? tintMaterials(material)
                : material,
            )
          : child.material instanceof MeshPhongMaterial
            ? tintMaterials(child.material)
            : child.material;
      });
    }
    return clone;
  }, [npc.scene, playerBaseHost, skinPaletteTints]);
  const mixer = useMemo(() => new AnimationMixer(scene), [scene]);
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
          ? paintedSkins(ownSkins, figureTextures)
          : composedSkins(ownSkins, figureTextures);
    return wornTextures == null ? figured : paintedSkins(figured, wornTextures);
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
              skins.get(material.name)?.source,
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
          sourceUuid: texture.source.uuid,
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
  useFrame((_, delta) => {
    mixer.update(delta * speed);
    const active = activeHeldMotionRef.current;
    if (active != null)
      poseHeldMotionItems(scene, active.orders, active.action.time);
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
              figureTextures={figureTextures}
              playerBaseHost={playerBaseHost}
              variantRequests={variantRequests}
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
              variantRequests={variantRequests}
            />
          </Suspense>
        </ErrorBoundary>
      ))}
      {heldItems.map((item) => (
        // A missing equipment model leaves the hand empty rather than losing the NPC
        <ErrorBoundary key={`${item.bone}-${item.model}`} fallback={null}>
          <Suspense fallback={null}>
            <HeldModel npc={scene} item={item} scale={weaponScale} />
          </Suspense>
        </ErrorBoundary>
      ))}
      {motion == null ? (
        <PlayClip
          mixer={mixer}
          clip={npc.animations[0]}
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
                heldMotionRows={heldMotionRows}
                activeHeldMotionRef={activeHeldMotionRef}
              />
            }
          >
            <MotionClip
              mixer={mixer}
              motion={motion}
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
const noHeldMotionRows: MiscHeldMotionRow[] = [];
const noWornModels: WornItem[] = [];

const FitCurrentCharacter = ({
  fitRef,
  fitKey,
}: {
  fitRef?: MutableRefObject<(() => void) | null>;
  fitKey?: string;
}) => {
  const bounds = useBounds();
  const controls = useThree((state) => state.controls) as
    | { reset?: () => void; update?: () => void }
    | undefined;
  const previousFitKey = useRef(fitKey);
  useEffect(() => {
    if (fitRef == null) return;
    const fit = () => {
      controls?.reset?.();
      bounds.refresh().fit().clip();
      controls?.update?.();
    };
    fitRef.current = fit;
    if (previousFitKey.current !== fitKey) {
      const frame = requestAnimationFrame(fit);
      previousFitKey.current = fitKey;
      return () => {
        cancelAnimationFrame(frame);
        if (fitRef.current === fit) fitRef.current = null;
      };
    }
    previousFitKey.current = fitKey;
    return () => {
      if (fitRef.current === fit) fitRef.current = null;
    };
  }, [bounds, controls, fitKey, fitRef]);
  return null;
};

const NpcViewer = ({
  creatureModelId,
  playerBaseBody,
  playerBaseAnimationSet,
  careerId,
  heldItems = noHeldItems,
  heldMotionRows = noHeldMotionRows,
  wornModels = noWornModels,
  look,
  height = 400,
  weaponScale = 1,
  motion: requestedMotion = null,
  speed: viewerSpeed = 1,
  rotate = false,
  onCanvasReady,
  fitRef,
  fitKey,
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
  onAppearancePartError?: (part: string, body: string) => void;
  modelPreloadRef?: MutableRefObject<
    ((urls: readonly string[]) => Promise<void>) | null
  >;
  npcIndex?: Record<string, NpcIndexEntry>;
  figuresIndex?: FiguresIndex;
}) => {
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
      decalsOnly && body != null ? { uses, body } : undefined;
    return { pieces, missing, figure };
  }, [figures.data, entry, bodyName, wornModels, careerId]);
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
              <Bounds fit clip observe margin={1.2}>
                <NpcModel
                  modelUrl={modelUrl}
                  motion={requestedMotion}
                  heldItems={heldItems}
                  heldMotionRows={heldMotionRows}
                  weaponScale={weaponScale}
                  worn={worn.pieces}
                  traitParts={traits.pieces}
                  traitLocations={traits.locations}
                  figure={traits.figure}
                  wornFigure={worn.figure}
                  variantRequests={look?.variantRequests}
                  skinPaletteTints={look?.skinPaletteTints}
                  playerBaseHost={playerBaseBody != null}
                  speed={viewerSpeed}
                  onMotionError={(error) => setMotionError(String(error))}
                  onAppearancePartError={onAppearancePartError}
                />
                <FitCurrentCharacter fitRef={fitRef} fitKey={fitKey} />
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
