import type { ColorValue, EquipSlot, Item } from '@/__generated__/graphql';
import type {
  CharacterPreparationSlot,
  CharacterPreparationVisibility,
} from './wartool/characterPreparation';
import {
  prepareEquipmentDyes,
  prepareEquipmentSlot,
} from './wartool/equipmentPreparation';

type ArmoryRenderDye = {
  diffuse: Pick<ColorValue, 'red' | 'green' | 'blue' | 'intensity'>;
  specular: Pick<ColorValue, 'red' | 'green' | 'blue' | 'intensity'>;
};

type ArmoryPreparationItem = Pick<Item, 'id' | 'modelId' | 'dyeable'> & {
  basePrimaryDye?: ArmoryRenderDye | null;
  baseSecondaryDye?: ArmoryRenderDye | null;
};

export type ArmoryPreparationEquipmentRecord = {
  equipSlot: EquipSlot;
  item: ArmoryPreparationItem;
  alternateAppearance?: Pick<Item, 'id' | 'modelId'> | null;
  primaryDye?: ArmoryRenderDye | null;
  secondaryDye?: ArmoryRenderDye | null;
  trophyLocation?: number | null;
  trophyLocationIndex?: number | null;
};

const colorBytes = (
  color: Pick<ColorValue, 'red' | 'green' | 'blue' | 'intensity'>,
): number[] => [color.red, color.green, color.blue, color.intensity];

const rendererDyeColour = (dye: ArmoryRenderDye | null | undefined) =>
  dye
    ? {
        diffuse: colorBytes(dye.diffuse),
        specular: colorBytes(dye.specular),
      }
    : undefined;

/** Normalize Armory's authoritative equipment/dye fields for the shared renderer preparation. */
export const armoryEquipmentForPreparation = (
  records: readonly ArmoryPreparationEquipmentRecord[],
  visibility: CharacterPreparationVisibility,
): CharacterPreparationSlot[] =>
  records.map(
    ({
      equipSlot,
      item,
      alternateAppearance,
      primaryDye,
      secondaryDye,
      trophyLocation,
      trophyLocationIndex,
    }) =>
      prepareEquipmentSlot(equipSlot, item, alternateAppearance, visibility, {
        dyes: prepareEquipmentDyes(
          item.dyeable,
          [
            rendererDyeColour(primaryDye),
            rendererDyeColour(item.basePrimaryDye),
          ],
          [
            rendererDyeColour(secondaryDye),
            rendererDyeColour(item.baseSecondaryDye),
          ],
        ),
        trophyLocation,
        trophyLocationIndex,
      }),
  );
