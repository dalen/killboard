import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { ReactElement } from 'react';
import type {
  GetHubServiceNpcsQuery,
  GetStorylineEntryZoneMapQuery,
} from '@/__generated__/graphql';
import { ErrorMessage } from '@/components/global/ErrorMessage';
import { ZoneOverviewMap } from '@/components/zone/ZoneOverviewMap';
import {
  groupZonePoints,
  hasZonePoints,
  journalEntryPoints,
  ZONE_MAP_POINTS,
} from '@/components/zone/zonePoints';
import type { ZoneJournalEntry } from '@/components/zone/zonePoints';
import {
  creatureSpawnsInZone,
  hubNpcs,
  SERVICE_TITLES,
} from '@/components/zone/hubServices';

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

// The zone's service NPCs, and its quest giver by name. 50 is the API's
// largest page; the rest are fetched page by page.
const HUB_SERVICE_NPCS = gql`
  query GetHubServiceNpcs(
    $zoneId: ID!
    $titles: [CreatureTitle]
    $questGiver: String
    $after: String
  ) {
    creatures(
      first: 50
      after: $after
      where: {
        zones: { some: { eq: $zoneId } }
        or: [{ title: { in: $titles } }, { name: { eq: $questGiver } }]
      }
    ) {
      nodes {
        id
        name
        title
        realm
        spawns {
          position {
            zoneId
            x
            y
          }
        }
      }
      pageInfo {
        hasNextPage
        endCursor
      }
    }
  }
`;

/**
 * A war journal entry's zone map, with markers for the entry's chapter hub or
 * warcamp and the NPCs there, its quest giver, the public quests, objectives
 * and keeps in its activities, and the zone's landmarks. An entry with none of those on the
 * map (open RvR entries, say) shows the whole zone instead.
 */
export const StorylineEntryMap = ({
  zoneId,
  entry,
  questGiver,
}: {
  zoneId: string;
  entry: ZoneJournalEntry;
  /** The entry's NPC name, marked on the map when found in the zone. */
  questGiver?: string | null;
}): ReactElement => {
  const { t } = useTranslation(['common', 'pages']);
  const { loading, error, data } = useQuery<GetStorylineEntryZoneMapQuery>(
    STORYLINE_ENTRY_ZONE_MAP,
    { variables: { id: zoneId } },
  );
  const { data: npcData, fetchMore } = useQuery<GetHubServiceNpcsQuery>(
    HUB_SERVICE_NPCS,
    {
      variables: {
        zoneId,
        titles: SERVICE_TITLES,
        // Matches no one when the entry has no NPC name.
        questGiver: questGiver ?? '',
        after: null,
      },
    },
  );
  const zone = data?.zone;

  const pageInfo = npcData?.creatures?.pageInfo;
  useEffect(() => {
    if (!pageInfo?.hasNextPage) return;
    void fetchMore({
      variables: { after: pageInfo.endCursor },
      updateQuery: (previous, { fetchMoreResult }) => ({
        creatures: fetchMoreResult.creatures && {
          ...fetchMoreResult.creatures,
          nodes: [
            ...(previous.creatures?.nodes ?? []),
            ...(fetchMoreResult.creatures.nodes ?? []),
          ],
        },
      }),
    });
  }, [pageInfo, fetchMore]);

  const { points, npcs, isEntryOnly } = useMemo(() => {
    const all = groupZonePoints(zone?.mapPoints ?? [], zone?.id ?? zoneId);
    const own = journalEntryPoints(all, entry);
    const zoneNpcs = creatureSpawnsInZone(
      npcData?.creatures?.nodes ?? [],
      zoneId,
      questGiver,
    );
    const hubs = [...all.chapters, ...all.warcamps];
    const ownHubs = [...own.chapters, ...own.warcamps];
    const keys = new Set(
      ownHubs.flatMap((hub) =>
        hubNpcs(hub, hubs, zoneNpcs).map((npc) => npc.key),
      ),
    );
    const shownNpcs = zoneNpcs.filter(
      (npc) => npc.questGiver || keys.has(npc.key),
    );
    // The zone's landmarks help place the entry's own points.
    return hasZonePoints(own) || shownNpcs.length > 0
      ? {
          points: { ...own, landmarks: all.landmarks },
          npcs: shownNpcs,
          isEntryOnly: true,
        }
      : { points: all, npcs: [], isEntryOnly: false };
  }, [zone, zoneId, entry, npcData, questGiver]);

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
        npcs={npcs}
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
