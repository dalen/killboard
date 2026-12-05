import { type PerspectiveCamera, Vector3 } from 'three';

/** Vertical view offset that projects world ground onto the stage's platform. */
export const platformViewOffset = (
  camera: PerspectiveCamera,
  center: Vector3,
  distance: number,
  ground: number,
  viewportHeight: number,
) => {
  const fitted = camera.clone();
  fitted.clearViewOffset();
  const direction = camera.position.clone().sub(center).normalize();
  fitted.position.copy(center).addScaledVector(direction, distance);
  fitted.lookAt(center);
  fitted.updateMatrixWorld();

  const floorY = new Vector3().project(fitted).y;
  const platformY = 1 - 2 * ground;
  return ((platformY - floorY) * viewportHeight) / 2;
};
