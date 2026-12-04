import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import {
  LayerGroup,
  LayersControl,
  Marker,
  Tooltip,
  useMapEvent,
} from 'react-leaflet';
import type L from 'leaflet';
import type { TFunction } from 'i18next';
import type { ReactElement, ReactNode, Ref } from 'react';
import {
  OUTSIDE_TOOLTIP_PANE,
  ZoneLeafletMap,
  placeMarkerTooltip,
} from '@/components/map/ZoneLeafletMap';
import { HeatmapLayer } from '@/components/map/HeatmapLayer';
import type { HeatmapPoint } from '@/components/map/HeatmapLayer';
import { worldToLatLng } from '@/components/map/coordinates';
import type { MapSetupBounds } from '@/components/map/coordinates';
import {
  leafletIcon,
  leafletIconWithClass,
  mapIconDetails,
  neutralKeepIcon,
  zoneExitIcon,
} from '@/components/map/mapIcons';
import { pinIcon } from '@/components/map/markerIcons';
import {
  activityJournalLinks,
  chapterJournalLink,
  exitDirection,
  formatRankRange,
  pointKey,
  publicQuestLayerKey,
  splitObjectiveName,
  warcampJournalLink,
} from '@/components/zone/zonePoints';
import type {
  GroupedZonePoints,
  JournalLink,
  KeepPoint,
  PublicQuestLayerKey,
  ZoneJournalEntry,
  ZoneLayerKey,
  ZoneMapPoint,
} from '@/components/zone/zonePoints';
import { Realm } from '@/__generated__/graphql';
import { QUEST_GIVER_ICON, SERVICE_ICONS } from '@/components/zone/hubServices';
import type { HubNpc } from '@/components/zone/hubServices';
import { creatureTitleLabel } from '@/utils';
import { zoneMapLayerControlName } from '@/components/zone/zoneMapLayerControl';

export type ZoneOverviewMapHandle = {
  /** Pans to a point's marker and pins its tooltip open. */
  focus: (key: string) => void;
};

// Game map icon ids, see mapIcons.ts
const ICON = {
  publicQuest: 1313,
  objective: 90,
  // A keep is drawn with its holder's icon (map_keepicons.csv's safe icons).
  keepOrder: 103,
  keepDestruction: 104,
  // A keep pin's default: only the keep's outline, drawn in game over the
  // holder's icon. Without a holder, keeps use neutralKeepIcon instead.
  keepOutline: 1500,
  warcampOrder: 1051,
  warcampDestruction: 1050,
} as const;

const publicQuestMarkerIcons: Record<PublicQuestLayerKey, L.Icon> = {
  publicQuestsOrder: leafletIconWithClass(
    ICON.publicQuest,
    'zone-map-public-quest--order',
  ),
  publicQuestsDestruction: leafletIconWithClass(
    ICON.publicQuest,
    'zone-map-public-quest--destruction',
  ),
  publicQuestsNeutral: leafletIcon(ICON.publicQuest),
};

type LayerControlIcon = {
  url: string;
  className?: string;
};

const layerControlIcon = (
  icon: number | L.Icon,
  className?: string,
): LayerControlIcon | null => {
  const url =
    typeof icon === 'number' ? mapIconDetails(icon).url : icon.options.iconUrl;
  return url ? { url, className } : null;
};

const layerControlIconsFor = <T,>(
  points: readonly T[],
  getIcon: (point: T) => number | L.Icon,
  className?: string,
): LayerControlIcon[] => {
  const seen = new Set<string>();
  const icons: LayerControlIcon[] = [];
  for (const point of points) {
    const icon = layerControlIcon(getIcon(point), className);
    if (icon == null || seen.has(icon.url)) continue;
    seen.add(icon.url);
    icons.push(icon);
    if (icons.length === 2) break;
  }
  return icons;
};

const publicQuestRealmName = (
  realm: Realm | null | undefined,
  t: TFunction<readonly ['common', 'pages']>,
): string => {
  if (realm === Realm.Neutral) return t('common:realmNeutral');
  return realmName(realm, t) ?? t('pages:zonePage.unknownRealm');
};

const JournalLinks = ({
  links,
}: {
  links: JournalLink[];
}): ReactElement | null => {
  const { t } = useTranslation('pages');
  if (links.length === 0) return null;
  return (
    <div className="mt-1">
      {links.map((link) => (
        <div key={link.to}>
          <Link to={link.to}>
            {t('zonePage.inJournal', { storyline: link.storyline })}
          </Link>
        </div>
      ))}
    </div>
  );
};

const realmName = (
  realm: Realm | null | undefined,
  t: (key: string) => string,
): string | null => {
  if (realm === Realm.Order) return t('common:realmOrder');
  if (realm === Realm.Destruction) return t('common:realmDestruction');
  return null;
};

const keepIcon = (point: KeepPoint): number | L.Icon => {
  if (point.keep?.currentRealm === Realm.Order) return ICON.keepOrder;
  if (point.keep?.currentRealm === Realm.Destruction)
    return ICON.keepDestruction;
  return point.mapIcon != null && point.mapIcon !== ICON.keepOutline
    ? point.mapIcon
    : neutralKeepIcon;
};

// "Order keep", or "Order keep · Held by Destruction" once the other realm has taken it.
const keepRealms = (
  point: KeepPoint,
  t: TFunction<readonly ['common', 'pages']>,
): string => {
  const own = realmName(point.keep?.realm, t);
  const holder = realmName(point.keep?.currentRealm, t);
  return [
    own
      ? t('pages:zonePage.realmKeep', { realm: own })
      : t('pages:zonePage.keep'),
    holder && point.keep?.currentRealm !== point.keep?.realm
      ? t('pages:zonePage.heldBy', { realm: holder })
      : null,
  ]
    .filter(Boolean)
    .join(' · ');
};

/** Something other than a zone map point to put on the map. */
type MarkerTarget = {
  key: string;
  name: string;
  position: { x: number; y: number };
};

// A click on the map, off the markers, lets go of a pinned tooltip.
const UnpinOnMapClick = ({ unpin }: { unpin: () => void }): null => {
  useMapEvent('click', unpin);
  return null;
};

export const ZoneOverviewMap = ({
  zoneId,
  mapSetup,
  points,
  journalEntries = [],
  heatmap,
  layers: shownLayers,
  heatmapShown = false,
  heatmapLabel,
  npcs = [],
  spawnPoints = [],
  children,
  ref,
}: {
  zoneId: string;
  mapSetup: MapSetupBounds;
  points: GroupedZonePoints;
  journalEntries?: readonly ZoneJournalEntry[];
  heatmap?: readonly HeatmapPoint[];
  /** The point layers to offer; all of them when left out. */
  layers?: readonly ZoneLayerKey[];
  /** Whether the heatmap layer starts on. */
  heatmapShown?: boolean;
  /** The heatmap layer's name; the zone page's last 7 days of kills by default. */
  heatmapLabel?: string;
  /** Service NPCs and quest givers, shown in their own layer. */
  npcs?: readonly HubNpc[];
  /** Creature spawn markers, shown in a default-enabled map layer. */
  spawnPoints?: readonly { x: number; y: number }[];
  /** More react-leaflet layers, drawn over the points and outside the layer control. */
  children?: ReactNode;
  ref?: Ref<ZoneOverviewMapHandle>;
}): ReactElement => {
  const { t } = useTranslation(['common', 'pages']);
  const mapRef = useRef<L.Map>(null);
  const markers = useRef(new Map<string, L.Marker>());
  const navigate = useNavigate();
  // The point whose tooltip a click (or focus) pinned open.
  const [pinned, setPinned] = useState<string | null>(null);
  const unpin = useCallback(() => setPinned(null), []);

  useEffect(() => {
    if (pinned == null) return undefined;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') unpin();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [pinned, unpin]);

  useImperativeHandle(
    ref,
    () => ({
      focus: (key: string) => {
        const map = mapRef.current;
        const marker = markers.current.get(key);
        if (map == null || marker == null) return;
        map
          .getContainer()
          .scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        map.setView(
          marker.getLatLng(),
          Math.max(map.getZoom(), map.getMinZoom() + 1),
        );
        if (map.hasLayer(marker)) {
          setPinned(key);
        }
      },
    }),
    [],
  );

  const registerMarker = useCallback(
    (key: string) => (marker: L.Marker | null) => {
      if (marker) markers.current.set(key, marker);
      else markers.current.delete(key);
    },
    [],
  );

  const position = useCallback(
    (point: { position: { x: number; y: number } }) =>
      worldToLatLng(point.position.x, point.position.y, mapSetup),
    [mapSetup],
  );

  // A point's details show in a tooltip on hover, which may reach past the
  // map's edges. A click pins it open, the same tooltip, so its links can be
  // followed; a point with onClick does that on a click instead.
  const pointMarker = (
    point: ZoneMapPoint | MarkerTarget,
    icon: number | L.Icon,
    details: ReactNode,
    {
      zIndexOffset = 0,
      hoverIcon,
      onClick,
    }: { zIndexOffset?: number; hoverIcon?: L.Icon; onClick?: () => void } = {},
  ): ReactElement => {
    const key = 'key' in point ? point.key : pointKey(point);
    const isPinned = pinned === key;
    return (
      <Marker
        key={key}
        ref={registerMarker(key)}
        position={position(point)}
        icon={typeof icon === 'number' ? leafletIcon(icon) : icon}
        alt={point.name}
        zIndexOffset={zIndexOffset}
        eventHandlers={{
          ...(hoverIcon && {
            mouseover: (event) => (event.target as L.Marker).setIcon(hoverIcon),
            mouseout: (event) =>
              (event.target as L.Marker).setIcon(
                typeof icon === 'number' ? leafletIcon(icon) : icon,
              ),
          }),
          click: onClick ?? (() => setPinned(isPinned ? null : key)),
          tooltipopen: (event) =>
            placeMarkerTooltip(event.target as L.Marker, event.tooltip),
        }}
      >
        {/* Leaflet takes permanent and interactive when the tooltip is bound, so
          pinning it binds a new one. */}
        <Tooltip
          key={isPinned ? 'pinned' : 'hover'}
          pane={OUTSIDE_TOOLTIP_PANE}
          direction="top"
          permanent={isPinned}
          interactive={isPinned}
          className={isPinned ? 'is-pinned' : undefined}
        >
          {/* The close button's place is kept while hovering too, so the
            tooltip doesn't change size when it's pinned. A point with onClick
            isn't pinned. */}
          {onClick != null ? null : isPinned ? (
            <button
              type="button"
              className="zone-map-tooltip-close"
              aria-label={t('pages:zonePage.closeDetails')}
              onClick={unpin}
            >
              ×
            </button>
          ) : (
            <span className="zone-map-tooltip-close" aria-hidden />
          )}
          {details}
        </Tooltip>
      </Marker>
    );
  };

  const spawnMarkers = spawnPoints.map((spawn, index) => (
    <Marker
      key={`${spawn.x}-${spawn.y}-${index}`}
      position={worldToLatLng(spawn.x, spawn.y, mapSetup)}
      icon={pinIcon}
      interactive={false}
      zIndexOffset={1000}
    />
  ));

  const publicQuestsByLayer: Record<
    PublicQuestLayerKey,
    typeof points.publicQuests
  > = {
    publicQuestsOrder: [],
    publicQuestsDestruction: [],
    publicQuestsNeutral: [],
  };
  for (const point of points.publicQuests) {
    publicQuestsByLayer[publicQuestLayerKey(point.realm)].push(point);
  }

  const publicQuestLayer = (key: PublicQuestLayerKey): ReactElement[] =>
    publicQuestsByLayer[key].map((point) =>
      pointMarker(
        point,
        publicQuestMarkerIcons[key],
        <>
          <strong>{point.name}</strong>
          <div>
            {[
              publicQuestRealmName(point.realm, t),
              t(`pages:zonePage.difficulty.${point.difficulty}`),
              t('pages:zonePage.rankLabel', {
                range: formatRankRange(point.rankMin, point.rankMax),
              }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </div>
          <JournalLinks
            links={activityJournalLinks(
              journalEntries,
              'Public Quest',
              point.name,
            )}
          />
        </>,
        { zIndexOffset: 100 },
      ),
    );

  const layers: {
    key: ZoneLayerKey;
    markers: ReactElement[];
    icons: LayerControlIcon[];
  }[] = [
    {
      key: 'creatureSpawns',
      markers: spawnMarkers,
      icons: layerControlIconsFor(spawnPoints, () => pinIcon),
    },
    {
      key: 'chapters',
      icons: layerControlIconsFor(
        points.chapters,
        (point) => point.mapIcon ?? 1003,
      ),
      markers: points.chapters.map((point) =>
        pointMarker(
          point,
          point.mapIcon ?? 1003,
          <>
            <strong>
              {t('pages:zonePage.chapterNumber', {
                number: point.chapterNumber,
              })}
              : {point.name}
            </strong>
            <div>
              {[
                realmName(point.realm, t),
                t('pages:zonePage.rankLabel', {
                  range: formatRankRange(point.rankMin, point.rankMax),
                }),
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
            <JournalLinks
              links={[chapterJournalLink(journalEntries, point)].filter(
                (link) => link != null,
              )}
            />
          </>,
          { zIndexOffset: 200 },
        ),
      ),
    },
    {
      key: 'warcamps',
      icons: layerControlIconsFor(
        points.warcamps,
        (point) =>
          point.mapIcon ??
          (point.realm === Realm.Order
            ? ICON.warcampOrder
            : ICON.warcampDestruction),
      ),
      markers: points.warcamps.map((point) => {
        const link = warcampJournalLink(journalEntries, point);
        return pointMarker(
          point,
          point.mapIcon ??
            (point.realm === Realm.Order
              ? ICON.warcampOrder
              : ICON.warcampDestruction),
          <>
            <strong>{point.name}</strong>
            <div>{t('pages:zonePage.warcamp')}</div>
            <JournalLinks links={link ? [link] : []} />
          </>,
          { zIndexOffset: 200 },
        );
      }),
    },
    {
      key: 'publicQuestsOrder',
      icons: layerControlIconsFor(
        publicQuestsByLayer.publicQuestsOrder,
        () => ICON.publicQuest,
        'zone-map-layer-control-icon--order',
      ),
      markers: publicQuestLayer('publicQuestsOrder'),
    },
    {
      key: 'publicQuestsDestruction',
      icons: layerControlIconsFor(
        publicQuestsByLayer.publicQuestsDestruction,
        () => ICON.publicQuest,
        'zone-map-layer-control-icon--destruction',
      ),
      markers: publicQuestLayer('publicQuestsDestruction'),
    },
    {
      key: 'publicQuestsNeutral',
      icons: layerControlIconsFor(
        publicQuestsByLayer.publicQuestsNeutral,
        () => ICON.publicQuest,
      ),
      markers: publicQuestLayer('publicQuestsNeutral'),
    },
    {
      key: 'objectives',
      icons: layerControlIconsFor(
        points.objectives,
        (point) => point.mapIcon ?? ICON.objective,
      ),
      markers: points.objectives.map((point) => {
        const { name } = splitObjectiveName(point);
        return pointMarker(
          point,
          point.mapIcon ?? ICON.objective,
          <>
            <strong>{name}</strong>
            <JournalLinks
              links={activityJournalLinks(journalEntries, 'Objective', name)}
            />
          </>,
          { zIndexOffset: 300 },
        );
      }),
    },
    {
      key: 'keeps',
      icons: layerControlIconsFor(points.keeps, keepIcon),
      markers: points.keeps.map((point) =>
        pointMarker(
          point,
          keepIcon(point),
          <>
            <strong>{point.keep?.name ?? point.name}</strong>
            <div>{keepRealms(point, t)}</div>
            <JournalLinks
              links={activityJournalLinks(
                journalEntries,
                'Objective',
                point.keep?.name ?? point.name,
              )}
            />
          </>,
          { zIndexOffset: 300 },
        ),
      ),
    },
    {
      key: 'landmarks',
      icons: layerControlIconsFor(
        points.landmarks,
        (point) => point.mapIcon ?? 0,
      ),
      markers: points.landmarks.map((point) =>
        pointMarker(
          point,
          point.mapIcon ?? 0,
          <>
            <strong>{point.name}</strong>
            {point.liveEvent && <div>{point.liveEvent.name}</div>}
          </>,
        ),
      ),
    },
    {
      key: 'services',
      icons: layerControlIconsFor(npcs, (npc) =>
        npc.questGiver
          ? QUEST_GIVER_ICON
          : ((npc.title != null ? SERVICE_ICONS[npc.title] : undefined) ?? 19),
      ),
      markers: npcs.map((npc) =>
        pointMarker(
          npc,
          npc.questGiver
            ? QUEST_GIVER_ICON
            : ((npc.title != null ? SERVICE_ICONS[npc.title] : undefined) ??
                19),
          <>
            <strong>
              <Link to={`/creature/${npc.creatureId}`}>{npc.name}</Link>
            </strong>
            <div>
              {[
                npc.questGiver ? t('pages:zonePage.questGiver') : null,
                creatureTitleLabel(npc.title) || null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </div>
          </>,
          // Over the hub's own icon, which they stand around.
          { zIndexOffset: npc.questGiver ? 500 : 400 },
        ),
      ),
    },
    {
      key: 'zoneExits',
      icons: layerControlIconsFor(points.zoneExits, (point) =>
        zoneExitIcon(exitDirection(point.position), false),
      ),
      // A click goes to the zone, as in the game's world map.
      markers: points.zoneExits.map((point) => {
        const direction = exitDirection(point.position);
        const { toZone } = point;
        return pointMarker(
          point,
          zoneExitIcon(direction, false),
          toZone
            ? t('pages:zonePage.toZone', { zone: toZone.name })
            : point.name,
          {
            zIndexOffset: 300,
            hoverIcon: zoneExitIcon(direction, true),
            onClick: toZone ? () => navigate(`/zone/${toZone.id}`) : undefined,
          },
        );
      }),
    },
  ];

  return (
    <ZoneLeafletMap
      zoneId={zoneId}
      mapRef={mapRef}
      className="zone-overview-map"
    >
      <UnpinOnMapClick unpin={unpin} />
      <LayersControl position="topright">
        {layers
          .filter(
            (layer) =>
              layer.markers.length > 0 &&
              (shownLayers == null || shownLayers.includes(layer.key)),
          )
          .map((layer) => (
            <LayersControl.Overlay
              key={layer.key}
              name={zoneMapLayerControlName(
                t(`pages:zonePage.layers.${layer.key}`),
                layer.icons,
              )}
              checked
            >
              <LayerGroup>{layer.markers}</LayerGroup>
            </LayersControl.Overlay>
          ))}
        {heatmap && heatmap.length > 0 && (
          <LayersControl.Overlay
            name={heatmapLabel ?? t('pages:zonePage.layers.heatmap')}
            checked={heatmapShown}
          >
            <HeatmapLayer points={heatmap} />
          </LayersControl.Overlay>
        )}
      </LayersControl>
      {children}
    </ZoneLeafletMap>
  );
};
