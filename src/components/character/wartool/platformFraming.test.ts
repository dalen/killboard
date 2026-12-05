import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { platformViewOffset } from './platformFraming';

describe('platformViewOffset', () => {
  it.each([
    [483, 544, 0.65, 3.1],
    [483, 544, 0.95, 3.1],
    [354, 424, 0.65, 3.8],
  ])(
    'aligns world ground with the platform at %i × %i',
    (width, height, centerY, distance) => {
      const camera = new PerspectiveCamera(35, width / height, 0.1, 100);
      camera.position.set(0, 0, 5);
      camera.setViewOffset(width, height, 0, -20, width, height);
      camera.updateMatrixWorld();
      const center = new Vector3(0, centerY, 0);
      const original = camera.clone();
      const ground = 0.86;

      const offset = platformViewOffset(
        camera,
        center,
        distance,
        ground,
        height,
      );

      expect(camera.position.toArray()).toEqual(original.position.toArray());
      expect(camera.projectionMatrix.toArray()).toEqual(
        original.projectionMatrix.toArray(),
      );

      const direction = camera.position.clone().sub(center).normalize();
      camera.position.copy(center).addScaledVector(direction, distance);
      camera.lookAt(center);
      camera.updateMatrixWorld();
      camera.setViewOffset(width, height, 0, offset, width, height);

      expect((1 - new Vector3().project(camera).y) / 2).toBeCloseTo(ground);
      expect(camera.position.distanceTo(center)).toBeCloseTo(distance);
    },
  );
});
