import type { LatLngTuple } from 'leaflet';

/** Corners of the area the zone map image covers, in world coordinates. */
export type MapSetupBounds = {
  nwCornerX: number;
  nwCornerY: number;
  seCornerX: number;
  seCornerY: number;
};

/**
 * Leaflet map space. Every zone map image is square, so it is laid out as
 * MAP_SIZE x MAP_SIZE units in `CRS.Simple`, with the north-west corner at
 * [0, 0] and the south-east corner at [-MAP_SIZE, MAP_SIZE].
 */
export const MAP_SIZE = 256;

/** `killsHeatmap` returns points on a grid of this many cells per side. */
export const HEATMAP_GRID_SIZE = 64;

export const MAP_BOUNDS: [LatLngTuple, LatLngTuple] = [
  [-MAP_SIZE, 0],
  [0, MAP_SIZE],
];

/** Converts a world position to a point on the zone map image. */
export const worldToLatLng = (
  x: number,
  y: number,
  mapSetup: MapSetupBounds,
): LatLngTuple => {
  // Or 1 here to avoid any division by zero
  const width = mapSetup.seCornerX - mapSetup.nwCornerX || 1;
  const height = mapSetup.seCornerY - mapSetup.nwCornerY || 1;
  return [
    -((y - mapSetup.nwCornerY) / height) * MAP_SIZE,
    ((x - mapSetup.nwCornerX) / width) * MAP_SIZE,
  ];
};

/** Converts a `killsHeatmap` grid cell to the centre of that cell on the map. */
export const heatmapCellToLatLng = (x: number, y: number): LatLngTuple => {
  const cell = MAP_SIZE / HEATMAP_GRID_SIZE;
  return [-(y + 0.5) * cell, (x + 0.5) * cell];
};
