import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { ReactElement } from 'react';
import type { GetStorylineEntryZoneMapQuery } from '@/__generated__/graphql';
import { ErrorMessage } from '@/components/global/ErrorMessage';
import { ZoneOverviewMap } from '@/components/zone/ZoneOverviewMap';
import {
  groupZonePoints,
  hasZonePoints,
  journalEntryPoints,
  ZONE_MAP_POINTS,
} from '@/components/zone/zonePoints';
import type { ZoneJournalEntry } from '@/components/zone/zonePoints';

const STORYLINE_ENTRY_ZONE_MAP = gql`
  query GetStorylineEntryZoneMap($id: ID!) {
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

/**
 * A war journal entry's zone map, with markers for the entry's chapter hub or
 * warcamp and the public quests, objectives and keeps in its activities. An
 * entry with none of those on the map (open RvR entries, say) shows the
 * whole zone instead.
 */
export const StorylineEntryMap = ({
  zoneId,
  entry,
}: {
  zoneId: string;
  entry: ZoneJournalEntry;
}): ReactElement => {
  const { t } = useTranslation(['common', 'pages']);
  const { loading, error, data } = useQuery<GetStorylineEntryZoneMapQuery>(
    STORYLINE_ENTRY_ZONE_MAP,
    { variables: { id: zoneId } },
  );
  const zone = data?.zone;

  const { points, isEntryOnly } = useMemo(() => {
    const all = groupZonePoints(zone?.mapPoints ?? [], zone?.id ?? zoneId);
    const own = journalEntryPoints(all, entry);
    return hasZonePoints(own)
      ? { points: own, isEntryOnly: true }
      : { points: all, isEntryOnly: false };
  }, [zone, zoneId, entry]);

  if (loading) {
    return <progress className="progress" aria-label={t('common:loading')} />;
  }
  if (error) {
    return <ErrorMessage name={error.name} message={error.message} />;
  }
  if (zone?.mapSetup == null) {
    return (
      <div className="notification is-dark mb-0">
        {t('pages:warJournalStoryline.mapUnavailable')}
      </div>
    );
  }

  return (
    <>
      <ZoneOverviewMap
        zoneId={zone.id}
        mapSetup={zone.mapSetup}
        points={points}
        journalEntries={[entry]}
      />
      <p className="help mt-2">
        {t(
          isEntryOnly
            ? 'pages:warJournalStoryline.mapShowsEntry'
            : 'pages:warJournalStoryline.mapShowsZone',
        )}
      </p>
    </>
  );
};
