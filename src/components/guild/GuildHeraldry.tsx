import { Realm } from '../../__generated__/graphql';
import type { ReactElement } from 'react';
import clsx from 'clsx';

type HeraldryPart = { id: string } | null | undefined;

/** The heraldry fields the frame image needs. */
export interface GuildHeraldryData {
  emblemDetails?: HeraldryPart;
  patternDetails?: HeraldryPart;
  primaryColor?: HeraldryPart;
  secondaryColor?: HeraldryPart;
  shape: number;
}

// A part the game data doesn't have comes as null; the armory then draws none.
const partId = (part: HeraldryPart): string => part?.id ?? '0';

export const GuildHeraldry = ({
  size,
  heraldry,
  realm,
}: {
  size: '24' | '32' | '48' | '64' | '128';
  heraldry: GuildHeraldryData;
  realm: Realm;
}): ReactElement => {
  const realmNum = realm === Realm.Order ? 1 : 2;
  const parts = [
    heraldry.emblemDetails,
    heraldry.patternDetails,
    heraldry.primaryColor,
    heraldry.secondaryColor,
  ]
    .map(partId)
    .join('/');

  return (
    <figure className={clsx('image', `is-${size}x${size}`)}>
      <img
        src={`https://armory.returnofreckoning.com/heraldry/frame/${size}/${size}/${realmNum}/${parts}/${heraldry.shape}`}
        alt="Heraldry"
      />
    </figure>
  );
};
