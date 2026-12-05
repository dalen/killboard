import { gql } from '@apollo/client';
import type { CharacterPreparationHeraldry } from './characterPreparation';

export const CHARACTER_CLOAK_HERALDRY_FRAGMENT = gql`
  fragment CharacterCloakHeraldry on Character {
    guildMembership {
      guild {
        id
        heraldry {
          patternDetails {
            id
          }
          emblemDetails {
            id
          }
          primaryColor {
            id
          }
          secondaryColor {
            id
          }
        }
      }
    }
  }
`;

type HeraldryDetails = {
  patternDetails?: { id: string } | null;
  emblemDetails?: { id: string } | null;
  primaryColor?: { id: string } | null;
  secondaryColor?: { id: string } | null;
};

export const prepareHeraldry = (
  details: HeraldryDetails | null | undefined,
): CharacterPreparationHeraldry | null => {
  const patternId = Number(details?.patternDetails?.id);
  const emblemId = Number(details?.emblemDetails?.id);
  const primary = Number(details?.primaryColor?.id);
  const secondary = Number(details?.secondaryColor?.id);
  if (![patternId, emblemId, primary, secondary].every(Number.isInteger))
    return null;
  return {
    enabled: true,
    patternId,
    emblemId,
    colourIds: [primary, secondary],
  };
};
