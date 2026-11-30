import type { ReactElement } from 'react';
import { Marker } from 'react-leaflet';
import { ZoneLeafletMap } from '@/components/map/ZoneLeafletMap';
import { worldToLatLng } from '@/components/map/coordinates';
import { pinIcon } from '@/components/map/markerIcons';

export const MapPositions = ({
  positions,
  zoneId,
  nwCornerX,
  nwCornerY,
  seCornerX,
  seCornerY,
}: {
  positions: { x: number; y: number }[];
  zoneId?: number;
  nwCornerX: number;
  nwCornerY: number;
  seCornerX: number;
  seCornerY: number;
}): ReactElement | null => {
  if (zoneId == null) {
    return null;
  }
  const mapSetup = { nwCornerX, nwCornerY, seCornerX, seCornerY };

  return (
    <ZoneLeafletMap zoneId={zoneId}>
      {positions.map((position, index) => (
        <Marker
          // Positions have no id of their own and may repeat.
          // eslint-disable-next-line react/no-array-index-key
          key={`${position.x}-${position.y}-${index}`}
          position={worldToLatLng(position.x, position.y, mapSetup)}
          icon={pinIcon}
          interactive={false}
        />
      ))}
    </ZoneLeafletMap>
  );
};
