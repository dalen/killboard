import type { Object3D } from 'three';
import {
  Mesh,
  MeshPhongMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NoColorSpace,
  ShaderChunk,
} from 'three';

/** three.js's Blinn-Phong highlight, which the game material replaces */
const blinnPhongSpecular =
  'reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong( directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularShininess ) * material.specularStrength;';
const warSpecularSrgbToLinear = `vec3 warSpecularSrgbToLinear( vec3 value ) {
  vec3 high = pow( value * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) );
  vec3 low = value * 0.0773993808;
  return mix( high, low, lessThanEqual( value, vec3( 0.04045 ) ) );
}`;

/**
 * Phong as the game's GenericShader draws a character (SPECULAR_TYPE 3, WarClient2's
 * generic_lit.slang): the highlight is pow(L.R, power) with no N.L, where the specular mask's mean
 * m scales both the power, 1 + (shininess - 1) m, and the strength, the mask times m. Without a
 * mask there is no highlight.
 */
class GameMaterial extends MeshPhongMaterial {
  override onBeforeCompile(shader: { fragmentShader: string }) {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <lights_phong_pars_fragment>',
        `${warSpecularSrgbToLinear}
vec3 warSpecularTint;
float warSpecularPower;
${ShaderChunk.lights_phong_pars_fragment.replace(
  blinnPhongSpecular,
  'reflectedLight.directSpecular += directLight.color * RECIPROCAL_PI * pow( saturate( dot( directLight.direction, reflect( - geometryViewDir, geometryNormal ) ) ), warSpecularPower ) * warSpecularTint;',
)}`,
      )
      .replace(
        '#include <specularmap_fragment>',
        `float specularStrength = 1.0;
warSpecularTint = vec3( 0.0 );
warSpecularPower = shininess;
#ifdef USE_SPECULARMAP
  // GLTFLoader's KHR_materials_specular color maps are sRGB; this replacement
  // shader handles the transfer itself after the cloned map becomes NoColorSpace.
  vec3 warMask = warSpecularSrgbToLinear( texture2D( specularMap, vSpecularMapUv ).rgb );
  float warPowerScale = dot( warMask, vec3( 0.333 ) );
  warSpecularPower = 1.0 + ( shininess - 1.0 ) * warPowerScale;
  warSpecularTint = warMask * warPowerScale;
#endif`,
      );
  }

  override customProgramCacheKey() {
    return 'war-character';
  }
}

const gameMaterials = new WeakMap<MeshStandardMaterial, GameMaterial>();

/**
 * The material as the game shades it. The exporter turns the game's shininess into a PBR
 * roughness (shininess 20 is roughness 0.3), which three.js draws as a glossy finish everywhere,
 * the skin too.
 */
const gameMaterial = (material: MeshStandardMaterial) => {
  let game = gameMaterials.get(material);
  if (game == null) {
    const specularColorMap =
      material.userData.warSpecularMap ??
      (material instanceof MeshPhysicalMaterial
        ? material.specularColorMap
        : null);
    // The game reads the mask's bytes as they are, not as sRGB colours
    const specularMap = specularColorMap?.clone() ?? null;
    if (specularMap != null) {
      specularMap.colorSpace = NoColorSpace;
    }
    game = new GameMaterial({
      name: material.name,
      color: material.color,
      map: material.map,
      lightMap: material.lightMap,
      lightMapIntensity: material.lightMapIntensity,
      aoMap: material.aoMap,
      aoMapIntensity: material.aoMapIntensity,
      emissive: material.emissive,
      emissiveMap: material.emissiveMap,
      emissiveIntensity: material.emissiveIntensity,
      normalMap: material.normalMap,
      normalMapType: material.normalMapType,
      normalScale: material.normalScale,
      bumpMap: material.bumpMap,
      bumpScale: material.bumpScale,
      displacementMap: material.displacementMap,
      displacementScale: material.displacementScale,
      displacementBias: material.displacementBias,
      alphaMap: material.alphaMap,
      alphaTest: material.alphaTest,
      opacity: material.opacity,
      transparent: material.transparent,
      side: material.side,
      vertexColors: material.vertexColors,
      flatShading: material.flatShading,
      fog: material.fog,
      depthWrite: material.depthWrite,
      depthTest: material.depthTest,
      specularMap,
      shininess: 2 / Math.max(material.roughness, 0.01) ** 2 - 2,
    });
    gameMaterials.set(material, game);
  }
  return game;
};

/** Gives every mesh in `object` its game material */
export const withGameMaterials = (object: Object3D) => {
  object.traverse((child) => {
    if (
      child instanceof Mesh &&
      child.material instanceof MeshStandardMaterial
    ) {
      child.material = gameMaterial(child.material);
    }
  });
  return object;
};
