import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { ReactElement } from 'react';
import type { GetSkirmishZoneMapQuery } from '@/__generated__/graphql';
import type { HeatmapPoint } from '@/components/map/HeatmapLayer';
import { ZoneHeatmap } from '@/components/ZoneHeatmap';
import { ZoneOverviewMap } from '@/components/zone/ZoneOverviewMap';
import { groupZonePoints, ZONE_MAP_POINTS } from '@/components/zone/zonePoints';
import type { ZoneLayerKey } from '@/components/zone/zonePoints';

const SKIRMISH_ZONE_MAP = gql`
  query GetSkirmishZoneMap($id: ID!) {
    zone(id: $id) {
      id
      mapSetup {
        nwCornerX
        nwCornerY
        seCornerX
        seCornerY
      }
      ...ZoneMapPoints
    }
  }
  ${ZONE_MAP_POINTS}
`;

// The places a skirmish is fought over.
const SKIRMISH_LAYERS: readonly ZoneLayerKey[] = [
  'chapters',
  'objectives',
  'keeps',
  'landmarks',
];

/**
 * A skirmish's kill heatmap over its zone's map, with the zone's chapters,
 * battlefield objectives, keeps and landmarks. Until those load, or for a zone
 * without a map setup, the heatmap alone.
 */
export const SkirmishMap = ({
  zoneId,
  heatmap,
  size,
}: {
  zoneId: string;
  heatmap: readonly HeatmapPoint[];
  /** Maximum width of the map in pixels. */
  size: number;
}): ReactElement => {
  const { t } = useTranslation('pages');
  const { data } = useQuery<GetSkirmishZoneMapQuery>(SKIRMISH_ZONE_MAP, {
    variables: { id: zoneId },
    skip: zoneId === '',
  });
  const zone = data?.zone;
  const points = useMemo(
    () => groupZonePoints(zone?.mapPoints ?? [], zone?.id ?? ''),
    [zone],
  );

  if (zone?.mapSetup == null) {
    return <ZoneHeatmap zoneId={zoneId} points={heatmap} size={size} />;
  }

  return (
    <div style={{ maxWidth: '100%', width: `${size}px` }}>
      <ZoneOverviewMap
        zoneId={zone.id}
        mapSetup={zone.mapSetup}
        points={points}
        heatmap={heatmap}
        heatmapShown
        heatmapLabel={t('zonePage.layers.kills')}
        layers={SKIRMISH_LAYERS}
        scrollWheelZoom={false}
      />
    </div>
  );
};
