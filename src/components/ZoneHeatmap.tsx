import type { ReactElement } from 'react';
import { ZoneLeafletMap } from '@/components/map/ZoneLeafletMap';
import { HeatmapLayer } from '@/components/map/HeatmapLayer';
import type { HeatmapPoint } from '@/components/map/HeatmapLayer';

/**
 * Kill heatmap for a zone. `points` are `killsHeatmap` grid cells as returned
 * by the API.
 */
export const ZoneHeatmap = ({
  zoneId,
  points,
  size = 640,
  scrollWheelZoom,
}: {
  zoneId: string;
  points: readonly HeatmapPoint[];
  /** Maximum width of the map in pixels; it shrinks to fit narrower containers. */
  size?: number;
  scrollWheelZoom?: boolean;
}): ReactElement => (
  <div style={{ maxWidth: '100%', width: `${size}px` }}>
    <ZoneLeafletMap
      zoneId={zoneId}
      label="Zone kills heatmap"
      scrollWheelZoom={scrollWheelZoom}
    >
      <HeatmapLayer points={points} />
    </ZoneLeafletMap>
  </div>
);
