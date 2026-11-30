import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router';
import type { ReactElement, ReactNode } from 'react';
import { ErrorMessage } from '@/components/global/ErrorMessage';
import { ZoneOverviewMap } from '@/components/zone/ZoneOverviewMap';
import type { ZoneOverviewMapHandle } from '@/components/zone/ZoneOverviewMap';
import {
  activityJournalLinks,
  chapterJournalLink,
  formatRankRange,
  groupZonePoints,
  pointKey,
  splitObjectiveName,
  warcampJournalLink,
} from '@/components/zone/zonePoints';
import type { JournalLink, ZoneMapPoint } from '@/components/zone/zonePoints';
import { findZoneInCampaign } from '@/components/zone/zoneList';
import { Realm } from '@/__generated__/graphql';
import type {
  GetZoneHeatmapOverlayQuery,
  GetZoneQuery,
} from '@/__generated__/graphql';
import './Zone.scss';

const ZONE = gql`
  query GetZone($id: ID!) {
    zone(id: $id) {
      id
      name
      mapSetup {
        nwCornerX
        nwCornerY
        seCornerX
        seCornerY
      }
      warJournalEntries {
        id
        name
        title
        area {
          name
        }
        storyline {
          id
          name
        }
        activities {
          id
          name
          activityType
        }
      }
      mapPoints {
        __typename
        index
        name
        position {
          x
          y
        }
        ... on ChapterMapPoint {
          chapterNumber
          realm
          rankMin
          rankMax
          mapIcon
        }
        ... on WarcampMapPoint {
          realm
          mapIcon
        }
        ... on PublicQuestMapPoint {
          id
          realm
          difficulty
          rankMin
          rankMax
          playersMin
          playersMax
          liveEvent {
            name
            startTime
            endTime
          }
        }
        ... on BattlefieldObjectiveMapPoint {
          mapIcon
          objective {
            id
            name
          }
        }
        ... on KeepMapPoint {
          mapIcon
          keep {
            id
            name
          }
        }
        ... on LandmarkMapPoint {
          importance
          mapIcon
          liveEvent {
            name
            startTime
            endTime
          }
        }
        ... on ZoneTransitionMapPoint {
          toZone {
            id
            name
          }
        }
      }
    }
  }
`;

const ZONE_HEATMAP_OVERLAY = gql`
  query GetZoneHeatmapOverlay($id: ID, $from: Long) {
    killsHeatmap(zoneId: $id, from: $from) {
      x
      y
      count
    }
  }
`;

const HEATMAP_DAYS = 7;

const RealmTag = ({ realm }: { realm: Realm | null | undefined }): ReactElement | null => {
  const { t } = useTranslation('common');
  if (realm === Realm.Order) {
    return <span className="tag is-info is-light">{t('realmOrder')}</span>;
  }
  if (realm === Realm.Destruction) {
    return <span className="tag is-danger is-light">{t('realmDestruction')}</span>;
  }
  return null;
};

const JournalLinkList = ({ links }: { links: (JournalLink | undefined)[] }): ReactElement => {
  const present = links.filter((link) => link != null);
  return (
    <>
      {present.map((link, index) => (
        <span key={link.to}>
          {index > 0 && ', '}
          <Link to={link.to}>{link.storyline}</Link>
        </span>
      ))}
    </>
  );
};

const Section = ({
  id,
  title,
  count,
  children,
}: {
  id: string;
  title: string;
  count: number;
  children: ReactNode;
}): ReactElement | null =>
  count === 0 ? null : (
    <section className="card mb-5" aria-labelledby={id}>
      <div className="card-content">
        <h2 id={id} className="title is-5 is-family-secondary has-text-info">
          {title} <span className="has-text-grey is-size-6">({count})</span>
        </h2>
        {children}
      </div>
    </section>
  );

export const Zone = (): ReactElement => {
  const { t } = useTranslation(['common', 'pages']);
  const { id = '' } = useParams();
  const mapHandle = useRef<ZoneOverviewMapHandle>(null);

  const { loading, error, data } = useQuery<GetZoneQuery>(ZONE, {
    variables: { id },
  });
  const heatmapFrom = useMemo(
    () => Math.floor(Date.now() / 1000) - HEATMAP_DAYS * 24 * 60 * 60,
    [],
  );
  const { data: heatmapData } = useQuery<GetZoneHeatmapOverlayQuery>(
    ZONE_HEATMAP_OVERLAY,
    { variables: { id, from: heatmapFrom } },
  );

  const points = useMemo(
    () => groupZonePoints(data?.zone?.mapPoints ?? []),
    [data?.zone?.mapPoints],
  );

  if (loading) {
    return <progress className="progress" aria-label={t('common:loading')} />;
  }
  if (error) {
    return <ErrorMessage name={error.name} message={error.message} />;
  }
  const zone = data?.zone;
  if (zone == null) {
    return <ErrorMessage customText={t('common:notFound')} />;
  }

  const entries = zone.warJournalEntries;
  const campaign = findZoneInCampaign(zone.id);

  const focusButton = (point: ZoneMapPoint, label: ReactNode): ReactElement =>
    zone.mapSetup ? (
      <button
        type="button"
        className="zone-point-link"
        onClick={() => mapHandle.current?.focus(pointKey(point))}
        title={t('pages:zonePage.showOnMap')}
      >
        {label}
      </button>
    ) : (
      <span>{label}</span>
    );

  return (
    <div className="container is-max-widescreen mt-2 zone-page">
      <nav className="breadcrumb" aria-label="breadcrumbs">
        <ul>
          <li>
            <Link to="/">{t('common:home')}</Link>
          </li>
          <li>
            <Link to="/zones">{t('pages:zonesPage.title')}</Link>
          </li>
          <li className="is-active">
            <Link to={`/zone/${zone.id}`}>{zone.name}</Link>
          </li>
        </ul>
      </nav>

      <div className="zone-page-header mb-4">
        <div>
          <h1 className="title is-3 is-family-secondary has-text-info mb-1">
            {zone.name}
          </h1>
          {campaign?.pairing && (
            <p className="has-text-grey">
              {[
                t(`pages:zonesPage.pairings.${campaign.pairing}`),
                campaign.fortress
                  ? t('pages:zonesPage.fortress')
                  : t('pages:zonesPage.tier', { tier: campaign.tier }),
              ].join(' · ')}
            </p>
          )}
        </div>
        <div className="buttons are-small mb-0">
          <Link className="button is-small" to={`/zone_heatmap/${zone.id}`}>
            {t('pages:zonePage.killHeatmap')}
          </Link>
          <Link className="button is-small" to={`/kills?zoneId=${zone.id}`}>
            {t('pages:zonePage.recentKills')}
          </Link>
          <Link className="button is-small" to={`/zone-comparison?zoneA=${zone.id}`}>
            {t('pages:mapPage.compareZone')}
          </Link>
        </div>
      </div>

      <div className="columns">
        <div className="column is-7">
          {zone.mapSetup ? (
            <div className="card mb-5">
              <div className="card-content p-3">
                <ZoneOverviewMap
                  ref={mapHandle}
                  zoneId={zone.id}
                  mapSetup={zone.mapSetup}
                  points={points}
                  journalEntries={entries}
                  heatmap={heatmapData?.killsHeatmap ?? undefined}
                />
                <p className="help mt-2">{t('pages:zonePage.mapHelp')}</p>
              </div>
            </div>
          ) : (
            <div className="notification is-dark">
              {t('pages:zonePage.mapUnavailable')}
            </div>
          )}
        </div>
        <div className="column is-5">
          <Section
            id="zone-chapters"
            title={t('pages:zonePage.chaptersAndWarcamps')}
            count={points.chapters.length + points.warcamps.length}
          >
            <div className="table-container">
              <table className="table is-fullwidth is-narrow is-hoverable">
                <thead>
                  <tr>
                    <th>{t('pages:zonePage.name')}</th>
                    <th>{t('pages:zonePage.realm')}</th>
                    <th>{t('pages:zonePage.rank')}</th>
                    <th>{t('pages:zonePage.journal')}</th>
                  </tr>
                </thead>
                <tbody>
                  {points.chapters.map((point) => (
                    <tr key={pointKey(point)}>
                      <td>
                        {focusButton(
                          point,
                          <>
                            <span className="has-text-grey">
                              {t('pages:zonePage.chapterNumber', {
                                number: point.chapterNumber,
                              })}
                              :
                            </span>{' '}
                            {point.name}
                          </>,
                        )}
                      </td>
                      <td>
                        <RealmTag realm={point.realm} />
                      </td>
                      <td>{formatRankRange(point.rankMin, point.rankMax)}</td>
                      <td>
                        <JournalLinkList links={[chapterJournalLink(entries, point)]} />
                      </td>
                    </tr>
                  ))}
                  {points.warcamps.map((point) => (
                    <tr key={pointKey(point)}>
                      <td>
                        {focusButton(
                          point,
                          <>
                            <span className="has-text-grey">
                              {t('pages:zonePage.warcamp')}:
                            </span>{' '}
                            {point.name}
                          </>,
                        )}
                      </td>
                      <td>
                        <RealmTag realm={point.realm} />
                      </td>
                      <td />
                      <td>
                        <JournalLinkList links={[warcampJournalLink(entries, point)]} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>

          <Section
            id="zone-rvr"
            title={t('pages:zonePage.rvrObjectives')}
            count={points.keeps.length + points.objectives.length}
          >
            <div className="table-container">
              <table className="table is-fullwidth is-narrow is-hoverable">
                <thead>
                  <tr>
                    <th>{t('pages:zonePage.name')}</th>
                    <th>{t('pages:zonePage.bonus')}</th>
                    <th>{t('pages:zonePage.journal')}</th>
                  </tr>
                </thead>
                <tbody>
                  {points.keeps.map((point) => {
                    const name = point.keep?.name ?? point.name;
                    return (
                      <tr key={pointKey(point)}>
                        <td>
                          {focusButton(
                            point,
                            <>
                              <span className="has-text-grey">
                                {t('pages:zonePage.keep')}:
                              </span>{' '}
                              {name}
                            </>,
                          )}
                        </td>
                        <td />
                        <td>
                          <JournalLinkList
                            links={activityJournalLinks(entries, 'Objective', name)}
                          />
                        </td>
                      </tr>
                    );
                  })}
                  {points.objectives.map((point) => {
                    const { name, bonus } = splitObjectiveName(point);
                    return (
                      <tr key={pointKey(point)}>
                        <td>{focusButton(point, name)}</td>
                        <td>{bonus}</td>
                        <td>
                          <JournalLinkList
                            links={activityJournalLinks(entries, 'Objective', name)}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Section>

          <Section
            id="zone-exits"
            title={t('pages:zonePage.layers.zoneExits')}
            count={points.zoneExits.length}
          >
            <ul>
              {points.zoneExits.map(
                (point) =>
                  point.toZone && (
                    <li key={pointKey(point)}>
                      <Link to={`/zone/${point.toZone.id}`}>{point.toZone.name}</Link>
                    </li>
                  ),
              )}
            </ul>
          </Section>
        </div>
      </div>

      <Section
        id="zone-public-quests"
        title={t('pages:zonePage.layers.publicQuests')}
        count={points.publicQuests.length}
      >
        <div className="table-container">
          <table className="table is-fullwidth is-narrow is-hoverable is-striped">
            <thead>
              <tr>
                <th>{t('pages:zonePage.name')}</th>
                <th>{t('pages:zonePage.realm')}</th>
                <th>{t('pages:zonePage.difficultyLabel')}</th>
                <th>{t('pages:zonePage.rank')}</th>
                <th>{t('pages:zonePage.players')}</th>
                <th>{t('pages:zonePage.journal')}</th>
              </tr>
            </thead>
            <tbody>
              {points.publicQuests.map((point) => (
                <tr key={pointKey(point)}>
                  <td>
                    {focusButton(point, point.name)}
                    {point.liveEvent && (
                      <span className="tag is-warning is-light ml-2">
                        {point.liveEvent.name}
                      </span>
                    )}
                  </td>
                  <td>
                    <RealmTag realm={point.realm} />
                  </td>
                  <td>{t(`pages:zonePage.difficulty.${point.difficulty}`)}</td>
                  <td>{formatRankRange(point.rankMin, point.rankMax)}</td>
                  <td>
                    {point.playersMax && point.playersMax !== point.playersMin
                      ? `${point.playersMin}–${point.playersMax}`
                      : point.playersMin}
                  </td>
                  <td>
                    <JournalLinkList
                      links={activityJournalLinks(entries, 'Public Quest', point.name)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section
        id="zone-landmarks"
        title={t('pages:zonePage.layers.landmarks')}
        count={points.landmarks.length}
      >
        <ul className="zone-landmark-list">
          {points.landmarks.map((point) => (
            <li key={pointKey(point)}>
              {focusButton(point, point.name)}
              {point.importance === 'MAJOR' && (
                <span className="tag is-dark ml-2">{t('pages:zonePage.major')}</span>
              )}
              {point.liveEvent && (
                <span className="tag is-warning is-light ml-2">
                  {point.liveEvent.name}
                </span>
              )}
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
};
