import 'leaflet/dist/leaflet.css';
import './ZoneLeafletMap.scss';
import { CRS, DomUtil, point } from 'leaflet';
import type L from 'leaflet';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
import { ImageOverlay, MapContainer, useMap } from 'react-leaflet';
import type { CSSProperties, ReactElement, ReactNode, Ref } from 'react';
import { MAP_BOUNDS, MAP_SIZE } from '@/components/map/coordinates';

/**
 * Height in pixels of the strip above the zone image that holds the map's
 * controls, so they never cover a marker near the image's top edge. The map
 * is this much taller than wide; see ZoneLeafletMap.scss.
 */
export const CONTROL_STRIP = 56;

const FIT_PADDING = { paddingTopLeft: point(0, CONTROL_STRIP), animate: false };

/**
 * Keeps the whole zone in view below the control strip: the map can't be
 * zoomed out past the image, may be panned down to show the strip above it,
 * and re-measures itself when its container changes size.
 */
const FitZone = (): null => {
  const map = useMap();

  useEffect(() => {
    const updateMinZoom = (): void => {
      map.setMinZoom(
        map.getBoundsZoom(MAP_BOUNDS, false, point(0, CONTROL_STRIP)),
      );
    };
    // The image may be pulled down by the strip's height, at any zoom
    // (CRS.Simple: one map unit is 2^zoom pixels).
    const updateMaxBounds = (zoom: number): void => {
      map.setMaxBounds([
        [-MAP_SIZE, 0],
        [CONTROL_STRIP / 2 ** zoom, MAP_SIZE],
      ]);
    };
    // Before Leaflet keeps the view inside the bounds, on moveend.
    const onZoomEnd = (): void => updateMaxBounds(map.getZoom());
    updateMinZoom();
    updateMaxBounds(map.getMinZoom());
    map.fitBounds(MAP_BOUNDS, FIT_PADDING);
    map.on('zoomend', onZoomEnd);

    const container = map.getContainer();
    if (typeof ResizeObserver === 'undefined') {
      return () => map.off('zoomend', onZoomEnd);
    }
    const observer = new ResizeObserver(() => {
      const wasFitted = map.getZoom() <= map.getMinZoom();
      map.invalidateSize({ animate: false });
      updateMinZoom();
      if (wasFitted) {
        updateMaxBounds(map.getMinZoom());
        map.fitBounds(MAP_BOUNDS, FIT_PADDING);
      }
    });
    observer.observe(container);
    return () => {
      observer.disconnect();
      map.off('zoomend', onZoomEnd);
    };
  }, [map]);

  return null;
};

/**
 * A pane for tooltips that aren't cut off at the map's edges: it sits outside
 * the map's container, which hides whatever leaves it, and follows the map as
 * it pans and zooms. Give its name as a Tooltip's `pane`.
 */
export const OUTSIDE_TOOLTIP_PANE = 'outsideTooltipPane';

const OutsidePane = ({ layer }: { layer: HTMLDivElement }): null => {
  const map = useMap();

  useEffect(() => {
    const pane = map.createPane(OUTSIDE_TOOLTIP_PANE, layer);
    // Above the map's own panes, as Leaflet's tooltip pane is.
    pane.style.zIndex = '650';

    // The pane takes the map pane's place: layer points are relative to it.
    const follow = (): void => {
      const container = map.getContainer();
      layer.style.left = `${container.offsetLeft}px`;
      layer.style.top = `${container.offsetTop}px`;
      const origin = map.containerPointToLayerPoint([0, 0]).multiplyBy(-1);
      DomUtil.setPosition(pane, origin);
    };
    follow();
    map.on('move zoom viewreset resize', follow);
    return () => {
      map.off('move zoom viewreset resize', follow);
      pane.remove();
    };
  }, [map, layer]);

  return null;
};

/**
 * Where a marker's tooltip goes: above its icon, or below it when there's no
 * room above in the window (below the site's fixed navbar). Call it when the tooltip opens.
 */
export const placeMarkerTooltip = (
  marker: L.Marker,
  tooltip: L.Tooltip,
): void => {
  const options = marker.options.icon?.options;
  const [width, height] = (options?.iconSize as
    | [number, number]
    | undefined) ?? [0, 0];
  const [anchorX, anchorY] = (options?.iconAnchor as
    | [number, number]
    | undefined) ?? [width / 2, height / 2];
  const place = (direction: 'top' | 'bottom'): void => {
    tooltip.options.direction = direction;
    tooltip.options.offset = [
      width / 2 - anchorX,
      direction === 'top' ? -anchorY : height - anchorY,
    ];
    tooltip.update();
  };
  place('top');
  // The site's fixed navbar covers the top of the window.
  const windowTop =
    document.querySelector('.navbar.is-fixed-top')?.getBoundingClientRect()
      .bottom ?? 0;
  const element = tooltip.getElement();
  if (element != null && element.getBoundingClientRect().top < windowTop) {
    place('bottom');
  }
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
  label,
  mapRef,
}: {
  zoneId: string | number;
  children?: ReactNode;
  className?: string;
  label?: string;
  mapRef?: Ref<L.Map>;
}): ReactElement => {
  const [outsideLayer, setOutsideLayer] = useState<HTMLDivElement | null>(null);

  return (
    <div className="zone-leaflet-map-frame">
      <MapContainer
        ref={mapRef}
        crs={CRS.Simple}
        bounds={MAP_BOUNDS}
        maxBounds={MAP_BOUNDS}
        maxBoundsViscosity={1}
        // Below 0 for maps narrower than the image's 256 pixels at zoom 0:
        // getBoundsZoom never goes below the minimum, which FitZone then sets.
        minZoom={-4}
        maxZoom={4}
        zoomSnap={0}
        zoomDelta={0.5}
        wheelPxPerZoomLevel={120}
        attributionControl={false}
        className={clsx('zone-leaflet-map', className)}
        style={{ '--map-control-strip': `${CONTROL_STRIP}px` } as CSSProperties}
        aria-label={label}
      >
        <FitZone />
        {outsideLayer && <OutsidePane layer={outsideLayer} />}
        <ImageOverlay url={`/images/maps/${zoneId}.webp`} bounds={MAP_BOUNDS} />
        {children}
      </MapContainer>
      <div ref={setOutsideLayer} className="zone-leaflet-map-outside" />
    </div>
  );
};
