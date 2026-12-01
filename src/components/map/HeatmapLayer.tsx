import { useMemo } from 'react';
import { ImageOverlay } from 'react-leaflet';
import SimpleHeat from 'simpleheat';
import type { ReactElement } from 'react';
import { HEATMAP_GRID_SIZE, MAP_BOUNDS } from '@/components/map/coordinates';

export type HeatmapPoint = { x: number; y: number; count: number };

const renderHeatmap = (
  points: readonly HeatmapPoint[],
  resolution: number,
  radius: number,
): string | null => {
  if (points.length === 0 || typeof document === 'undefined') {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = resolution;
  canvas.height = resolution;
  // jsdom and some privacy modes have no 2D canvas.
  if (canvas.getContext('2d') == null) {
    return null;
  }

  const cell = resolution / HEATMAP_GRID_SIZE;
  const max = points.reduce((acc, point) => Math.max(acc, point.count), 0) || 1;
  new SimpleHeat(canvas)
    .data(
      points.map((point): [number, number, number] => [
        point.x * cell + cell / 2,
        point.y * cell + cell / 2,
        point.count,
      ]),
    )
    .max(max)
    .radius(cell * radius, cell * 2)
    .draw();
  return canvas.toDataURL();
};

/**
 * Kill heatmap drawn over a zone map. Points are `killsHeatmap` grid cells
 * (0..63 on each axis); the heat is rendered once to an image and scales
 * with the map as it is zoomed.
 */
export const HeatmapLayer = ({
  points,
  radius = 2.4,
  resolution = 768,
}: {
  points: readonly HeatmapPoint[];
  /** Radius of each point, in grid cells. */
  radius?: number;
  resolution?: number;
}): ReactElement | null => {
  const url = useMemo(
    () => renderHeatmap(points, resolution, radius),
    [points, resolution, radius],
  );
  if (url == null) {
    return null;
  }
  return <ImageOverlay url={url} bounds={MAP_BOUNDS} interactive={false} />;
};
