import { describe, expect, it } from 'vitest';
import { EquipSlot } from '@/__generated__/graphql';
import { armoryEquipmentForPreparation } from './armoryPreparation';
import type { ArmoryPreparationEquipmentRecord } from './armoryPreparation';
import {
  effectiveEquipmentAppearance,
  prepareEquipmentDyes,
  prepareEquipmentSlot,
} from './wartool/equipmentPreparation';

const dye = (id: string, r: number, g: number, b: number, intensity = 255) => ({
  id,
  name: `Dye ${id}`,
  diffuse: { hex: '#000000', red: r, green: g, blue: b, intensity },
  specular: { hex: '#000000', red: 1, green: 2, blue: 3, intensity: 0 },
});

describe('Armory equipment normalization for the shared renderer', () => {
  it('matches preview and Armory slots for equivalent alternate appearances and dye channels', () => {
    const equipped = {
      id: '100',
      modelId: 200,
      dyeable: true,
      baseSecondaryDye: dye('3', 30, 40, 50),
    };
    const imported = { id: '101', modelId: 201 };
    const primary = dye('2', 10, 20, 30);
    const visibility = {
      showHelm: true,
      showCloak: true,
      showCloakHeraldry: false,
    };
    const [armory] = armoryEquipmentForPreparation(
      [
        {
          equipSlot: EquipSlot.Body,
          item: equipped,
          alternateAppearance: imported,
          primaryDye: primary,
        },
      ],
      visibility,
    );
    const alternate = effectiveEquipmentAppearance(undefined, imported);
    const preview = prepareEquipmentSlot(
      EquipSlot.Body,
      equipped,
      alternate,
      visibility,
      {
        visualItem: alternate ?? equipped,
        dyes: prepareEquipmentDyes(
          true,
          [undefined, { diffuse: [10, 20, 30, 255], specular: [1, 2, 3, 0] }],
          [
            undefined,
            undefined,
            { diffuse: [30, 40, 50, 255], specular: [1, 2, 3, 0] },
          ],
        ),
      },
    );
    expect(preview).toEqual(armory);
    expect(effectiveEquipmentAppearance(null, imported)).toBeNull();
    expect(effectiveEquipmentAppearance(undefined, imported, true)).toBeNull();
  });

  it('preserves applied appearance, dye channels, trophy placement, and visibility', () => {
    const applied = dye('7', 10, 20, 30);
    const record = {
      equipSlot: EquipSlot.Helm,
      item: {
        id: '100',
        modelId: 200,
        dyeable: true,
        basePrimaryDye: dye('1', 1, 2, 3),
        baseSecondaryDye: null,
      },
      alternateAppearance: { id: '101', modelId: 201 },
      primaryDye: applied,
      secondaryDye: null,
      trophyLocation: 2,
      trophyLocationIndex: 1,
    } as unknown as ArmoryPreparationEquipmentRecord;

    expect(
      armoryEquipmentForPreparation([record], {
        showHelm: false,
        showCloak: true,
        showCloakHeraldry: false,
      }),
    ).toEqual([
      {
        slot: EquipSlot.Helm,
        itemId: '100',
        modelId: 200,
        alternateAppearanceId: '101',
        alternateAppearanceModelId: 201,
        dyes: {
          diffuse: [10, 20, 30, 255, 0, 0, 0, 0],
          specular: [1, 2, 3, 0, 0, 0, 0, 0],
        },
        visible: false,
        trophyLocation: 2,
        trophyLocationIndex: 1,
      },
    ]);
  });

  it('uses item defaults for the rendered undyed model and omits dyes for non-dyeable items', () => {
    const base = dye('2', 12, 34, 56);
    const record = {
      equipSlot: EquipSlot.Body,
      item: {
        id: '300',
        modelId: 400,
        dyeable: true,
        basePrimaryDye: base,
        baseSecondaryDye: null,
      },
    } as unknown as ArmoryPreparationEquipmentRecord;
    const hidden = {
      equipSlot: EquipSlot.Back,
      item: {
        id: '500',
        modelId: 600,
        dyeable: false,
        basePrimaryDye: base,
        baseSecondaryDye: null,
      },
    } as unknown as ArmoryPreparationEquipmentRecord;
    const visibility = {
      showHelm: true,
      showCloak: true,
      showCloakHeraldry: true,
    };
    const [normalized, nonDyeable] = armoryEquipmentForPreparation(
      [record, hidden],
      visibility,
    );

    expect(normalized.dyes?.diffuse).toEqual([12, 34, 56, 255, 0, 0, 0, 0]);
    expect(normalized.visible).toBe(true);
    expect(nonDyeable.dyes).toBeUndefined();
    expect(nonDyeable.alternateAppearanceModelId).toBe(600);
  });
});
