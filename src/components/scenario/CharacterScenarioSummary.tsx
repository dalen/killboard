import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import type {
  ScenarioRecordFilterInput,
  ScenarioScoreboardEntryFilterInput,
} from '@/__generated__/graphql';
import { ErrorMessage } from '@/components/global/ErrorMessage';
import { WarhammerFilterPanel } from '@/components/global/WarhammerFormControls';
import { getScenarioFilters } from '@/components/scenario/ScenarioFilters';
import './CharacterScenarioSummary.scss';

const CHARACTER_SCENARIO_SUMMARY = gql`
  query GetCharacterScenarioSummary(
    $played: ScenarioRecordFilterInput!
    $wins: ScenarioRecordFilterInput!
    $losses: ScenarioRecordFilterInput!
    $solo: ScenarioRecordFilterInput!
    $grouped: ScenarioRecordFilterInput!
  ) {
    played: scenarios(where: $played, first: 0) {
      totalCount
    }
    wins: scenarios(where: $wins, first: 0) {
      totalCount
    }
    losses: scenarios(where: $losses, first: 0) {
      totalCount
    }
    solo: scenarios(where: $solo, first: 0) {
      totalCount
    }
    grouped: scenarios(where: $grouped, first: 0) {
      totalCount
    }
  }
`;

interface ScenarioCount {
  totalCount: number;
}

interface CharacterScenarioSummaryQuery {
  played: ScenarioCount | null;
  wins: ScenarioCount | null;
  losses: ScenarioCount | null;
  solo: ScenarioCount | null;
  grouped: ScenarioCount | null;
}

const withEntryFilter = (
  where: ScenarioRecordFilterInput,
  extra: ScenarioScoreboardEntryFilterInput,
  requireKnownWinner = false,
): ScenarioRecordFilterInput => ({
  ...where,
  ...(requireKnownWinner ? { winner: { in: [0, 1] } } : {}),
  scoreboardEntries: {
    some: {
      ...where.scoreboardEntries?.some,
      ...extra,
    },
  },
});

const formatCount = (value: number): string =>
  new Intl.NumberFormat().format(value);

export const CharacterScenarioSummary = ({
  characterId,
}: {
  characterId: string;
}): React.ReactElement | null => {
  const { t } = useTranslation(['common', 'components']);
  const [search] = useSearchParams();
  const baseWhere = getScenarioFilters(search, { characterId });
  const groupSize = search.get('groupSize');
  const groupSizeIsSelected =
    groupSize === 'solo' ||
    groupSize === 'duo' ||
    groupSize === 'small' ||
    groupSize === 'full' ||
    groupSize === 'warband' ||
    groupSize === 'large';

  const { loading, error, data } = useQuery<CharacterScenarioSummaryQuery>(
    CHARACTER_SCENARIO_SUMMARY,
    {
      variables: {
        played: baseWhere,
        wins: withEntryFilter(baseWhere, { isWinner: { eq: true } }, true),
        losses: withEntryFilter(baseWhere, { isWinner: { eq: false } }, true),
        solo: groupSizeIsSelected
          ? baseWhere
          : withEntryFilter(baseWhere, { premadeSize: { eq: 1 } }),
        grouped: groupSizeIsSelected
          ? baseWhere
          : withEntryFilter(baseWhere, { premadeSize: { gte: 2 } }),
      },
    },
  );

  if (loading) {
    return <progress className="progress" />;
  }
  if (error) {
    return <ErrorMessage name={error.name} message={error.message} />;
  }
  if (
    data?.played?.totalCount == null ||
    data.wins?.totalCount == null ||
    data.losses?.totalCount == null ||
    data.solo?.totalCount == null ||
    data.grouped?.totalCount == null
  ) {
    return <ErrorMessage customText={t('common:notFound')} />;
  }

  const played = data.played.totalCount;
  const wins = data.wins.totalCount;
  const losses = data.losses.totalCount;
  const solo =
    groupSizeIsSelected && groupSize !== 'solo' ? 0 : data.solo.totalCount;
  const grouped = groupSize === 'solo' ? 0 : data.grouped.totalCount;
  const knownOutcomes = wins + losses;
  const winRate = knownOutcomes
    ? Math.round((wins / knownOutcomes) * 100)
    : null;
  const groupDataUnavailable = Math.max(0, played - solo - grouped);

  return (
    <WarhammerFilterPanel className="character-scenario-summary">
      <h2 className="character-scenario-summary-title is-family-secondary">
        {t('components:characterScenarioSummary.title')}
      </h2>
      <div className="character-scenario-summary-grid">
        <div className="character-scenario-summary-stat">
          <span>{t('components:characterScenarioSummary.record')}</span>
          <strong>
            {formatCount(wins)}–{formatCount(losses)}
          </strong>
        </div>
        <div className="character-scenario-summary-stat">
          <span>{t('components:characterScenarioSummary.winRate')}</span>
          <strong>{winRate == null ? '—' : `${winRate}%`}</strong>
        </div>
        <div className="character-scenario-summary-queue">
          <span>
            {t('components:characterScenarioSummary.queueBreakdown', {
              solo: formatCount(solo),
              group: formatCount(grouped),
            })}
          </span>
          {groupDataUnavailable > 0 && (
            <small>
              {t('components:characterScenarioSummary.groupDataUnavailable', {
                count: groupDataUnavailable,
                formattedCount: formatCount(groupDataUnavailable),
              })}
            </small>
          )}
        </div>
      </div>
      <p className="character-scenario-summary-note">
        {t('components:characterScenarioSummary.coverage')}
      </p>
    </WarhammerFilterPanel>
  );
};
