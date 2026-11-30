import 'leaflet/dist/leaflet.css';
import './ZoneLeafletMap.scss';
import { CRS } from 'leaflet';
import type L from 'leaflet';
import clsx from 'clsx';
import { useEffect } from 'react';
import { ImageOverlay, MapContainer, useMap } from 'react-leaflet';
import type { ReactElement, ReactNode, Ref } from 'react';
import { MAP_BOUNDS } from '@/components/map/coordinates';

/**
 * Keeps the whole zone in view: the map can't be zoomed out past the image,
 * and it re-measures itself when its container changes size.
 */
const FitZone = (): null => {
  const map = useMap();

  useEffect(() => {
    const updateMinZoom = (): void => {
      map.setMinZoom(map.getBoundsZoom(MAP_BOUNDS, false));
    };
    updateMinZoom();
    map.fitBounds(MAP_BOUNDS, { animate: false });

    const container = map.getContainer();
    if (typeof ResizeObserver === 'undefined') {
      return undefined;
    }
    const observer = new ResizeObserver(() => {
      const wasFitted = map.getZoom() <= map.getMinZoom();
      map.invalidateSize({ animate: false });
      updateMinZoom();
      if (wasFitted) {
        map.fitBounds(MAP_BOUNDS, { animate: false });
      }
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [map]);

  return null;
};

/**
 * A pannable, zoomable map of a zone. Children are react-leaflet layers
 * (markers, heatmaps, layer controls) positioned with the helpers in
 * `@/components/map/coordinates`.
 */
export const ZoneLeafletMap = ({
  zoneId,
  children,
  className,
  scrollWheelZoom = false,
  label,
  mapRef,
}: {
  zoneId: string | number;
  children?: ReactNode;
  className?: string;
  /** Off by default so embedded maps don't capture page scrolling. */
  scrollWheelZoom?: boolean;
  label?: string;
  mapRef?: Ref<L.Map>;
}): ReactElement => (
  <MapContainer
    ref={mapRef}
    crs={CRS.Simple}
    bounds={MAP_BOUNDS}
    maxBounds={MAP_BOUNDS}
    maxBoundsViscosity={1}
    maxZoom={4}
    zoomSnap={0}
    zoomDelta={0.5}
    wheelPxPerZoomLevel={120}
    scrollWheelZoom={scrollWheelZoom}
    attributionControl={false}
    className={clsx('zone-leaflet-map', className)}
    aria-label={label}
  >
    <FitZone />
    <ImageOverlay url={`/images/maps/${zoneId}.webp`} bounds={MAP_BOUNDS} />
    {children}
  </MapContainer>
);
