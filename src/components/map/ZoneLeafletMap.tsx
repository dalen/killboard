import 'leaflet/dist/leaflet.css';
import './ZoneLeafletMap.scss';
import { CRS, DomUtil } from 'leaflet';
import type L from 'leaflet';
import clsx from 'clsx';
import { useEffect, useState } from 'react';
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
 * Panes for tooltips and popups that aren't cut off at the map's edges: they
 * sit outside the map's container, which hides whatever leaves it, and follow
 * the map as it pans and zooms. Give their names as a Tooltip's or Popup's
 * `pane`.
 */
export const OUTSIDE_TOOLTIP_PANE = 'outsideTooltipPane';
export const OUTSIDE_POPUP_PANE = 'outsidePopupPane';

const OutsidePanes = ({ layer }: { layer: HTMLDivElement }): null => {
  const map = useMap();

  useEffect(() => {
    const panes = [
      map.createPane(OUTSIDE_TOOLTIP_PANE, layer),
      map.createPane(OUTSIDE_POPUP_PANE, layer),
    ];
    // Above the map's own panes, as Leaflet's tooltip and popup panes are.
    panes[0].style.zIndex = '650';
    panes[1].style.zIndex = '700';

    // The panes take the map pane's place: layer points are relative to it.
    const follow = (): void => {
      const container = map.getContainer();
      layer.style.left = `${container.offsetLeft}px`;
      layer.style.top = `${container.offsetTop}px`;
      const origin = map.containerPointToLayerPoint([0, 0]).multiplyBy(-1);
      for (const pane of panes) {
        DomUtil.setPosition(pane, origin);
      }
    };
    follow();
    map.on('move zoom viewreset resize', follow);
    return () => {
      map.off('move zoom viewreset resize', follow);
      for (const pane of panes) {
        pane.remove();
      }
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
    [number, number] | undefined) ?? [0, 0];
  const [anchorX, anchorY] = (options?.iconAnchor as
    [number, number] | undefined) ?? [width / 2, height / 2];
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
        scrollWheelZoom={scrollWheelZoom}
        attributionControl={false}
        className={clsx('zone-leaflet-map', className)}
        aria-label={label}
      >
        <FitZone />
        {outsideLayer && <OutsidePanes layer={outsideLayer} />}
        <ImageOverlay url={`/images/maps/${zoneId}.webp`} bounds={MAP_BOUNDS} />
        {children}
      </MapContainer>
      <div ref={setOutsideLayer} className="zone-leaflet-map-outside" />
    </div>
  );
};
