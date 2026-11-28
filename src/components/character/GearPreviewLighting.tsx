import { useThree } from '@react-three/fiber';
import { createContext, useContext, useLayoutEffect } from 'react';
import { ACESFilmicToneMapping, PMREMGenerator, SRGBColorSpace } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type GearPreviewRenderMode = 'legacy' | 'studio' | 'studio-pbr';
export const GearPreviewRenderContext = createContext<GearPreviewRenderMode>('legacy');
export const useGearPreviewRenderMode = () => useContext(GearPreviewRenderContext);

// Local diagnostic only. Do not persist into character identity, shares or imports.
export function gearPreviewRenderMode(search: string): GearPreviewRenderMode {
  const mode = new URLSearchParams(search).get('gpRenderer');
  return mode === 'studio' || mode === 'studio-pbr' ? mode : 'legacy';
}

// Independent React Three Fiber implementation of a neutral studio lighting rig.
// Reference measurements recorded in GEAR_PREVIEW_RENDERER_PARITY_REVIEW.md.
// Uses existing Three.js dependencies; no remote HDR, private repository or new assets.
export function GearPreviewLighting({ mode }: { mode: GearPreviewRenderMode }) {
  const { gl, scene, invalidate } = useThree();
  const studio = mode !== 'legacy';

  useLayoutEffect(() => {
    if (!studio) return;
    const previous = {
      environment: scene.environment,
      intensity: scene.environmentIntensity,
      toneMapping: gl.toneMapping,
      exposure: gl.toneMappingExposure,
      colorSpace: gl.outputColorSpace,
    };

    // The render target owns the generated texture. The temporary environment
    // scene and generator have independent resources and must also be released.
    const generator = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const target = (() => {
      try {
        return generator.fromScene(room, 0.04);
      } finally {
        room.dispose();
        generator.dispose();
      }
    })();

    scene.environment = target.texture;
    scene.environmentIntensity = 0.6;
    gl.toneMapping = ACESFilmicToneMapping;
    gl.toneMappingExposure = 1;
    gl.outputColorSpace = SRGBColorSpace;
    invalidate();

    return () => {
      // Restore the existing canvas settings before disposing the texture.
      if (scene.environment === target.texture) {
        scene.environment = previous.environment;
        scene.environmentIntensity = previous.intensity;
      }
      gl.toneMapping = previous.toneMapping;
      gl.toneMappingExposure = previous.exposure;
      gl.outputColorSpace = previous.colorSpace;
      target.dispose();
      invalidate();
    };
  }, [gl, scene, invalidate, studio]);

  if (!studio) return <>
    <hemisphereLight args={['#ffffff', '#666666', 2.2]} />
    <directionalLight position={[5, 10, 7]} intensity={2.4} />
    <directionalLight position={[-5, 4, -6]} intensity={1.1} />
  </>;

  // Deliberately no shadow receiver/camera changes yet. Current CSS platform
  // remains intact, and shadow bias depends on the actual exporter world scale.
  return <>
    <directionalLight color="#fff4e6" position={[0.75, 7, 1.25]} intensity={2.2} />
    <directionalLight color="#dfe8ff" position={[-3, 2, -2]} intensity={0.5} />
    <directionalLight color="#cfe0ff" position={[-1.5, 3, -4]} intensity={1.1} />
    <hemisphereLight args={['#fff1dc', '#2a2622', 0.4]} />
  </>;
}
