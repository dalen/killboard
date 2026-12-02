import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { useMemo } from 'react';
import { Marker } from 'react-leaflet';
import type { ReactElement } from 'react';
import type { GetCreatureZoneMapQuery } from '@/__generated__/graphql';
import { worldToLatLng } from '@/components/map/coordinates';
import type { MapSetupBounds } from '@/components/map/coordinates';
import { pinIcon } from '@/components/map/markerIcons';
import { ZoneOverviewMap } from '@/components/zone/ZoneOverviewMap';
import { ZONE_MAP_POINTS, groupZonePoints } from '@/components/zone/zonePoints';
import type { ZoneLayerKey } from '@/components/zone/zonePoints';

const CREATURE_ZONE_MAP = gql`
  query GetCreatureZoneMap($id: ID!) {
    zone(id: $id) {
      id
      ...ZoneMapPoints
    }
  }
  ${ZONE_MAP_POINTS}
`;

// The places that help find a spawn: the zone's hubs, public quests,
// battlefield objectives, keeps and landmarks.
const CREATURE_LAYERS: readonly ZoneLayerKey[] = [
  'chapters',
  'warcamps',
  'publicQuests',
  'objectives',
  'keeps',
  'landmarks',
];

/**
 * A creature's spawn points over its zone's map, with the zone's chapters,
 * warcamps, public quests, objectives, keeps and landmarks. Until those load,
 * the spawn points alone.
 */
export const CreatureSpawnMap = ({
  zoneId,
  mapSetup,
  positions,
}: {
  zoneId: string;
  mapSetup: MapSetupBounds;
  positions: readonly { x: number; y: number }[];
}): ReactElement => {
  const { data } = useQuery<GetCreatureZoneMapQuery>(CREATURE_ZONE_MAP, {
    variables: { id: zoneId },
  });
  const zone = data?.zone;
  const points = useMemo(
    () => groupZonePoints(zone?.mapPoints ?? [], zone?.id ?? zoneId),
    [zone, zoneId],
  );

  return (
    <ZoneOverviewMap
      zoneId={zoneId}
      mapSetup={mapSetup}
      points={points}
      layers={CREATURE_LAYERS}
    >
      {positions.map((position, index) => (
        <Marker
          // Positions have no id of their own and may repeat.
          // eslint-disable-next-line react/no-array-index-key
          key={`${position.x}-${position.y}-${index}`}
          position={worldToLatLng(position.x, position.y, mapSetup)}
          icon={pinIcon}
          interactive={false}
          // Over the zone's points, which shouldn't hide where it spawns.
          zIndexOffset={1000}
        />
      ))}
    </ZoneOverviewMap>
  );
};
