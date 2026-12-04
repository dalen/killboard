import { EquipSlot } from '@/__generated__/graphql';
import type { ColorValue, Dye, Item } from '@/__generated__/graphql';
import type {
  CharacterPreparationSlot,
  CharacterPreparationVisibility,
} from './wartool/characterPreparation';
import { partDyes } from './wartool/dyes';

type ArmoryPreparationItem = Pick<
  Item,
  'id' | 'modelId' | 'dyeable' | 'basePrimaryDye' | 'baseSecondaryDye'
>;

export type ArmoryPreparationEquipmentRecord = {
  equipSlot: EquipSlot;
  item: ArmoryPreparationItem;
  alternateAppearance?: Pick<Item, 'id' | 'modelId'> | null;
  primaryDye?: Dye | null;
  secondaryDye?: Dye | null;
  trophyLocation?: number | null;
  trophyLocationIndex?: number | null;
};

const colorBytes = (color: ColorValue): number[] => [
  color.red,
  color.green,
  color.blue,
  color.intensity,
];

const rendererDyeColour = (dye: Dye | null | undefined) =>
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
    }) => {
      const visible =
        item.id !== '0' &&
        (equipSlot !== EquipSlot.Helm || visibility.showHelm) &&
        (equipSlot !== EquipSlot.Back || visibility.showCloak);
      const primary = rendererDyeColour(primaryDye ?? item.basePrimaryDye);
      const secondary = rendererDyeColour(
        secondaryDye ?? item.baseSecondaryDye,
      );
      const visualModelId = alternateAppearance?.modelId ?? item.modelId;

      return {
        slot: equipSlot,
        itemId: item.id,
        modelId: item.modelId,
        alternateAppearanceId: alternateAppearance?.id ?? null,
        alternateAppearanceModelId: visualModelId,
        dyes:
          item.dyeable && (primary || secondary)
            ? partDyes(primary, secondary)
            : undefined,
        visible,
        trophyLocation: trophyLocation ?? null,
        trophyLocationIndex: trophyLocationIndex ?? null,
      };
    },
  );
