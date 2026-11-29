import type { Material, Object3D } from 'three';
import {
  Mesh,
  MeshPhongMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NoColorSpace,
  ShaderChunk,
} from 'three';

// The GLB exporter expresses WAR shininess as PBR roughness. Wartool's character
// renderer restores the game's masked Blinn-Phong response instead of applying
// that roughness as a uniform glossy highlight. Keep this implementation local
// to the Killboard renderer; it has no runtime or package dependency on Wartool.
const threeBlinnPhongSpecular = 'reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong( directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularShininess ) * material.specularStrength;';
const warSpecularSrgbToLinear = `vec3 warSpecularSrgbToLinear( vec3 value ) {
  vec3 high = pow( value * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) );
  vec3 low = value * 0.0773993808;
  return mix( high, low, lessThanEqual( value, vec3( 0.04045 ) ) );
}`;

class WarCharacterMaterial extends MeshPhongMaterial {
  override onBeforeCompile(shader: { fragmentShader: string }) {
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <lights_phong_pars_fragment>',
        `${warSpecularSrgbToLinear}
vec3 warSpecularTint;
float warSpecularPower;
${ShaderChunk.lights_phong_pars_fragment.replace(
  threeBlinnPhongSpecular,
  'reflectedLight.directSpecular += directLight.color * RECIPROCAL_PI * pow( saturate( dot( directLight.direction, reflect( - geometryViewDir, geometryNormal ) ) ), warSpecularPower ) * warSpecularTint;',
)}`,
      )
      .replace(
        '#include <specularmap_fragment>',
        `float specularStrength = 1.0;
warSpecularTint = vec3( 0.0 );
warSpecularPower = shininess;
#ifdef USE_SPECULARMAP
  // GLTFLoader correctly marks WarLib KHR_materials_specular color textures as sRGB.
  // The game shader samples this map directly, so decode once before using it as light data.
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

const convertedMaterials = new WeakMap<MeshStandardMaterial, WarCharacterMaterial>();

const toWarCharacterMaterial = (source: MeshStandardMaterial) => {
  let converted = convertedMaterials.get(source);
  if (converted) return converted;

  const sourceSpecularMap = source.userData.warSpecularMap
    ?? (source instanceof MeshPhysicalMaterial ? source.specularColorMap : null);
  const specularMap = sourceSpecularMap?.clone() ?? null;
  if (specularMap) specularMap.colorSpace = NoColorSpace;

  converted = new WarCharacterMaterial({
    name: source.name,
    color: source.color,
    map: source.map,
    lightMap: source.lightMap,
    lightMapIntensity: source.lightMapIntensity,
    aoMap: source.aoMap,
    aoMapIntensity: source.aoMapIntensity,
    emissive: source.emissive,
    emissiveMap: source.emissiveMap,
    emissiveIntensity: source.emissiveIntensity,
    normalMap: source.normalMap,
    normalMapType: source.normalMapType,
    normalScale: source.normalScale,
    bumpMap: source.bumpMap,
    bumpScale: source.bumpScale,
    displacementMap: source.displacementMap,
    displacementScale: source.displacementScale,
    displacementBias: source.displacementBias,
    alphaMap: source.alphaMap,
    alphaTest: source.alphaTest,
    opacity: source.opacity,
    transparent: source.transparent,
    side: source.side,
    vertexColors: source.vertexColors,
    flatShading: source.flatShading,
    fog: source.fog,
    depthWrite: source.depthWrite,
    depthTest: source.depthTest,
    specularMap,
    shininess: 2 / Math.max(source.roughness, 0.01) ** 2 - 2,
  });
  convertedMaterials.set(source, converted);
  return converted;
};

export const withWarCharacterMaterials = (object: Object3D) => {
  object.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    const convert = (material: Material) => material instanceof MeshStandardMaterial ? toWarCharacterMaterial(material) : material;
    child.material = Array.isArray(child.material) ? child.material.map(convert) : convert(child.material);
  });
  return object;
};
