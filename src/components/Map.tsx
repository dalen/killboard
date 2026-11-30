import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Marker } from 'react-leaflet';
import { ZoneLeafletMap } from '@/components/map/ZoneLeafletMap';
import { worldToLatLng } from '@/components/map/coordinates';
import { skullIcon } from '@/components/map/markerIcons';

export const Map = ({
  x,
  y,
  zoneId,
  nwCornerX,
  nwCornerY,
  seCornerX,
  seCornerY,
}: {
  x?: number;
  y?: number;
  zoneId?: number;
  nwCornerX: number;
  nwCornerY: number;
  seCornerX: number;
  seCornerY: number;
}): ReactElement => {
  const { t } = useTranslation('components');

  return (
    <>
      <div className="is-size-4 is-family-secondary is-uppercase ">
        {t('map.title')}
      </div>
      {zoneId != null && (
        <ZoneLeafletMap zoneId={zoneId} label={t('map.title')}>
          {x != null && y != null && (
            <Marker
              position={worldToLatLng(x, y, {
                nwCornerX,
                nwCornerY,
                seCornerX,
                seCornerY,
              })}
              icon={skullIcon}
              interactive={false}
            />
          )}
        </ZoneLeafletMap>
      )}
    </>
  );
};
