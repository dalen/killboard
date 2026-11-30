import { Link } from 'react-router';
import { sum } from 'lodash';
import { CareerIcon } from '@/components/CareerIcon';
import { GuildLink } from '@/components/global/GuildLink';
import { GuildHeraldry } from '@/components/guild/GuildHeraldry';
import type { ReactElement } from 'react';
import type {
  AbilityKillDamageFragment,
  AttackerFragment,
} from '@/__generated__/graphql';
import { gql } from '@apollo/client';

export const KILL_ATTACKER_FRAGMENT = gql`
  fragment Attacker on Attacker {
    damagePercent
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
`;

// An attacker's damage with one ability; no ability is auto attack damage.
export const ABILITY_KILL_DAMAGE_FRAGMENT = gql`
  fragment AbilityKillDamage on AbilityKillDamage {
    ability {
      id
      name
      iconUrl
    }
    damageAmount
  }
`;

const abilityDamageText = (damage: AbilityKillDamageFragment): string =>
  damage.ability ? damage.ability.name || 'Unknown' : 'Auto Attack';

export const Attacker = ({
  title,
  attacker,
  killDamage,
  showKillDamage,
  deathblow,
}: {
  title: string;
  attacker: AttackerFragment;
  killDamage: AbilityKillDamageFragment[];
  showKillDamage: boolean;
  deathblow: boolean;
}): ReactElement => {
  // Group killdamage by ability name and icon
  const killDamageGrouped = killDamage.reduce<AbilityKillDamageFragment[]>(
    (acc, curr) => {
      const existing = acc.find(
        (e) =>
          abilityDamageText(e) === abilityDamageText(curr) &&
          e.ability?.iconUrl === curr.ability?.iconUrl,
      );
      if (existing) {
        existing.damageAmount += curr.damageAmount;
      } else {
        acc.push({ ...curr });
      }
      return acc;
    },
    [],
  );

  const killDamageSum = sum(killDamage.map((d) => d.damageAmount));

  return (
    <div className="card mb-2">
      <header className="card-header has-background-info-dark">
        <div className="card-header-icon">
          <CareerIcon career={attacker.character.career} />
        </div>
        <p className="card-header-title has-text-white">
          <strong className="mr-1">{title}:</strong>
          <Link to={`/character/${attacker.character.id}`}>
            {attacker.character.name}
          </Link>
        </p>
        {deathblow && (
          <div className="card-header-icon">
            <img
              src="/images/icons/kills.png"
              alt="Deathblow"
              title="Deathblow"
              width={19}
              height={31}
            />
          </div>
        )}
        <div className="m-3">
          <span className="tag  is-medium is-rounded is-info mr-2">
            {sum(killDamage.map((d) => d.damageAmount))}
          </span>
          <span className="tag  is-medium is-rounded">
            {attacker.damagePercent}%
          </span>
        </div>
      </header>
      <div className="card-content py-2">
        <article className="media">
          <figure className="media-left">
            <small>
              Lvl {attacker.level}
              <br />
              RR {attacker.renownRank}
            </small>
          </figure>
          {attacker.guild?.id != null && attacker.guild.name && (
            <>
              <figure className="media-left">
                <GuildHeraldry
                  size="48"
                  heraldry={attacker.guild.heraldry}
                  realm={attacker.guild.realm}
                />
              </figure>
              <div className="media-content">
                <GuildLink guild={attacker.guild} />
              </div>
            </>
          )}
        </article>
        {showKillDamage && killDamage.length > 0 && (
          <table className="table is-striped is-narrow" width="100%">
            <tbody>
              {killDamageGrouped
                .toSorted((e1, e2) => e2.damageAmount - e1.damageAmount)
                .map((damage, index) => (
                  <tr key={`${damage.ability?.id ?? 'auto'}-${index}`}>
                    <td style={{ verticalAlign: 'middle' }}>
                      {damage.ability && (
                        <figure className="image is-24x24">
                          <img src={damage.ability.iconUrl} alt="Heraldry" />
                        </figure>
                      )}
                    </td>
                    <td>{abilityDamageText(damage)}</td>
                    <td align="right">{damage.damageAmount}</td>
                    <td align="right">
                      {((damage.damageAmount / killDamageSum) * 100).toFixed(1)}
                      %
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};
