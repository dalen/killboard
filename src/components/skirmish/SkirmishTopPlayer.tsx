import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { Query, SkirmishScoreboardEntry } from '@/__generated__/graphql';
import { GuildHeraldry } from '@/components/guild/GuildHeraldry';
import { GuildLink } from '@/components/global/GuildLink';
import { careerIcon } from '@/utils';
import { WarhammerPanel } from '@/components/global/WarhammerPanel';
import type { ReactElement } from 'react';
import clsx from 'clsx';

const SKIRMISH_TOP_PLAYER = gql`
  query GetSkirmishTopPlayer(
    $id: ID!
    $order: [SkirmishScoreboardEntrySortInput!]
  ) {
    skirmish(id: $id) {
      id
      scoreboardEntries(first: 1, order: $order) {
        nodes {
          realm
          damage
          healing
          protection
          deathBlows
          level
          renownRank
          character {
            id
            name
            career
          }
          guild {
            id
            name
            realm
            heraldry {
              emblemDetails {
                id
              }
              patternDetails {
                id
              }
              primaryColor {
                id
              }
              secondaryColor {
                id
              }
              shape
            }
          }
        }
      }
    }
  }
`;

export const SkirmishTopPlayer = ({
  id,
  attribute,
  title,
  className,
}: {
  id: string;
  attribute: keyof SkirmishScoreboardEntry;
  title: string;
  className: string;
}): ReactElement => {
  const { t } = useTranslation(['pages']);
  const { loading, error, data } = useQuery<Query>(SKIRMISH_TOP_PLAYER, {
    variables: { id, order: [{ [attribute]: 'DESC' }] },
  });

  if (loading) {
    return (
      <WarhammerPanel
        heading={t(title)}
        headingLevel="h3"
        className={clsx('skirmish-top-player', className)}
      >
        <progress className="progress" />
      </WarhammerPanel>
    );
  }

  if (
    error ||
    data?.skirmish?.scoreboardEntries?.nodes == null ||
    data?.skirmish.scoreboardEntries.nodes.length === 0 ||
    data?.skirmish.scoreboardEntries.nodes[0][attribute] === 0
  ) {
    return (
      <WarhammerPanel
        heading={t(title)}
        headingLevel="h3"
        headingContent={<span className="has-text-grey">-</span>}
        className={clsx('skirmish-top-player', className)}
      >
        <small>
          Lvl -
          <br />
          RR -
        </small>
      </WarhammerPanel>
    );
  }

  const [player] = data.skirmish.scoreboardEntries.nodes;

  return (
    <WarhammerPanel
      heading={t(title)}
      headingLevel="h3"
      headingContent={
        <span className="has-text-grey">
          {Number(player[attribute]).toLocaleString()}
        </span>
      }
      className={clsx('skirmish-top-player', className)}
    >
      <div>
        <span className="icon-text">
          <span className="icon">
            <img
              src={careerIcon(player.character.career)}
              alt={t(`enums:career.${player.character.career}`) ?? ''}
            />
          </span>
          <div>
            <div>
              <Link to={`/character/${player.character.id}`}>
                {player.character.name}
              </Link>
            </div>
            <small>
              Lvl <strong>{player.level}</strong> / RR{' '}
              <strong>{player.renownRank}</strong>
            </small>
          </div>
        </span>
      </div>

      {player.guild?.id != null && player.guild.name && (
        <span className="icon-text">
          <span className="icon">
            <GuildHeraldry
              size="24"
              heraldry={player.guild.heraldry}
              realm={player.guild.realm}
            />
          </span>
          <GuildLink guild={player.guild} />
        </span>
      )}
    </WarhammerPanel>
  );
};
