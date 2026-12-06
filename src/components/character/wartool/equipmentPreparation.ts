import { EquipSlot } from '@/__generated__/graphql';
import type {
  CharacterPreparationSlot,
  CharacterPreparationVisibility,
} from './characterPreparation';
import { type DyeColour, partDyes } from './dyes';

type EquipmentItem = Readonly<{ id: string; modelId?: number | null }>;
type SlotVisibility = Pick<
  CharacterPreparationVisibility,
  'showHelm' | 'showCloak'
>;

/** An explicit null override clears a saved appearance. */
export const effectiveEquipmentAppearance = <T>(
  override: T | null | undefined,
  imported: T | null | undefined,
  importedCleared = false,
) =>
  override === undefined
    ? importedCleared
      ? null
      : (imported ?? null)
    : override;

export const prepareEquipmentDyes = (
  dyeable: boolean,
  primary: readonly (DyeColour | null | undefined)[],
  secondary: readonly (DyeColour | null | undefined)[],
) => {
  if (!dyeable) return undefined;
  const a = primary.find((dye) => dye != null);
  const b = secondary.find((dye) => dye != null);
  return a || b ? partDyes(a ?? undefined, b ?? undefined) : undefined;
};

export const isEquipmentVisible = (
  slot: EquipSlot,
  itemId: string,
  visibility: SlotVisibility,
  enabled: boolean,
) =>
  enabled &&
  itemId !== '0' &&
  (slot !== EquipSlot.Helm || visibility.showHelm) &&
  (slot !== EquipSlot.Back || visibility.showCloak);

export const prepareEquipmentSlot = (
  slot: EquipSlot,
  equipped: EquipmentItem,
  alternate: EquipmentItem | null | undefined,
  visibility: SlotVisibility,
  options: {
    enabled?: boolean;
    dyes?: CharacterPreparationSlot['dyes'];
    trophyLocation?: number | null;
    trophyLocationIndex?: number | null;
    /** Gear Preview can retain appearance identity while the visual override loads. */
    visualItem?: EquipmentItem;
  } = {},
): CharacterPreparationSlot => ({
  slot,
  itemId: equipped.id,
  modelId: equipped.modelId,
  alternateAppearanceId: alternate?.id ?? null,
  alternateAppearanceModelId: options.visualItem
    ? options.visualItem.modelId
    : (alternate?.modelId ?? equipped.modelId),
  dyes: options.dyes,
  visible: isEquipmentVisible(
    slot,
    equipped.id,
    visibility,
    options.enabled ?? true,
  ),
  trophyLocation: options.trophyLocation ?? null,
  trophyLocationIndex: options.trophyLocationIndex ?? null,
});
