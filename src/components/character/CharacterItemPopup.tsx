import { useTranslation } from 'react-i18next';
import clsx from 'clsx';
import {
  EquipSlot,
  type EquippedCharacterItemFragment,
  ItemType,
  type TalismanFragment,
} from '@/__generated__/graphql';
import { isPercentage } from '@/utils';
import { itemFigureClass, itemNameClass, statMultiplier } from '@/itemUtils';
import type { ReactElement, Ref } from 'react';
import type { ItemListEntryFragment } from '@/__generated__/graphql';
import { GoldPrice } from '@/components/GoldPrice';
import { WarhammerScrollPane } from '@/components/global/WarhammerScrollPane';
import type { ArmoryTooltipDyeDetail } from '@/components/character/characterArmoryTooltip';
import { playerAccessibleItemOffers } from '@/utils/publicItemCosts';

type ItemVendorCost = {
  price: number;
  requiredItems: Array<{
    count: number;
    item: { id: string; name: string; iconUrl: string };
  }>;
};

const numEquippedInSet = (
  itemSet: ItemListEntryFragment['itemSet'],
  itemsEquipped: EquippedCharacterItemFragment[],
): number => {
  let numEquipped = 0;

  if (!itemSet) {
    return 0;
  }

  itemsEquipped.forEach((item) => {
    if (
      item.item.itemSet &&
      item.item.itemSet.id === itemSet.id &&
      item.equipSlot !== EquipSlot.None
    ) {
      numEquipped += 1;
    }
  });

  return numEquipped;
};

export const CharacterItemPopup = ({
  item,
  talismans,
  itemsEquipped,
  appliedDyeNames = [],
  alternateAppearance,
  dyeDetails = [],
  showEquippedItemLabel = false,
  appearanceOnly = false,
  popupClassName = 'popup',
  popupRef,
  popupPosition,
  vendorCosts = [],
  onMouseEnter,
  onMouseLeave,
}: {
  item: ItemListEntryFragment;
  talismans: TalismanFragment[];
  itemsEquipped: EquippedCharacterItemFragment[];
  appliedDyeNames?: string[];
  alternateAppearance?: Pick<ItemListEntryFragment, 'name' | 'iconUrl'> | null;
  dyeDetails?: ArmoryTooltipDyeDetail[];
  showEquippedItemLabel?: boolean;
  appearanceOnly?: boolean;
  popupClassName?: string;
  popupRef?: Ref<HTMLDivElement>;
  popupPosition?: {
    left: number;
    top: number;
    width: number;
    maxHeight: number;
  };
  vendorCosts?: ItemVendorCost[];
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}): ReactElement => {
  const { t } = useTranslation(['enums', 'pages']);

  const uniqueVendorCosts = [
    ...new Map(
      playerAccessibleItemOffers(vendorCosts).map((vendorCost) => {
        const requiredItems = [...vendorCost.requiredItems].sort((a, b) =>
          a.item.id.localeCompare(b.item.id),
        );
        const costKey = JSON.stringify({
          price: vendorCost.price,
          requiredItems: requiredItems.map(({ count, item: requiredItem }) => [
            requiredItem.id,
            count,
          ]),
        });
        return [
          costKey,
          {
            ...vendorCost,
            requiredItems,
          },
        ] as const;
      }),
    ).values(),
  ];

  const numEquipped = item.itemSet
    ? numEquippedInSet(item.itemSet, itemsEquipped)
    : 0;

  if (appearanceOnly) {
    return (
      <div className={clsx(popupClassName, 'gear-preview__appearance-tooltip')}>
        <strong>Appearance</strong>
        <span
          className={`gear-preview__appearance-tooltip-icon item-figure ${itemFigureClass(item)}`}
        >
          <img src={item.iconUrl} alt="" />
        </span>
        <span className={itemNameClass(item)}>{item.name}</span>
      </div>
    );
  }

  return (
    <WarhammerScrollPane
      outerRef={popupRef}
      className={clsx(popupClassName, 'warhammer-equipment-tooltip')}
      ariaLabel={t('pages:itemPopup.scrollPaneLabel', { name: item.name })}
      scrollUpLabel={t('pages:characterPage.scrollUp')}
      scrollDownLabel={t('pages:characterPage.scrollDown')}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      style={
        popupPosition
          ? {
              boxSizing: 'border-box',
              left: popupPosition.left,
              top: popupPosition.top,
              width: popupPosition.width,
              minWidth: 0,
              maxHeight: popupPosition.maxHeight,
              position: 'fixed',
            }
          : undefined
      }
    >
      <div className="item-popup-header mb-4">
        <div className="is-flex item-popup-title">
          <figure className="image is-32x32 m-0">
            <img
              src={item.iconUrl}
              alt="Character"
              className={`character-item-icon ite-${item.rarity}`}
            />
          </figure>
          <div className="ml-2 is-size-6">
            {showEquippedItemLabel && (
              <div className="character-armory-tooltip-equipped-label">
                {t('pages:characterPage.armoryTooltip.equippedItem')}
              </div>
            )}
            <div className={itemNameClass(item)}>{item.name}</div>
          </div>
        </div>
        {uniqueVendorCosts.length > 0 && (
          <div
            className="item-popup-costs"
            aria-label={t('pages:itemPopup.vendorCosts')}
          >
            {uniqueVendorCosts.slice(0, 3).map((vendorCost, index) => (
              <div
                key={`${index}-${vendorCost.price}`}
                className="item-popup-cost-option"
              >
                {vendorCost.price > 0 && (
                  <span className="item-popup-gold-cost">
                    <GoldPrice price={vendorCost.price} />
                  </span>
                )}
                {vendorCost.requiredItems.length > 0 && (
                  <div className="item-popup-currency-list">
                    {vendorCost.requiredItems.map((requiredItem) => (
                      <span
                        key={`${requiredItem.item.id}-${requiredItem.count}`}
                        className="item-popup-currency-cost"
                        title={requiredItem.item.name}
                      >
                        <span className="item-popup-currency-detail">
                          <span className="item-popup-currency-icon-count">
                            <figure className="image is-16x16 m-0">
                              <img src={requiredItem.item.iconUrl} alt="" />
                            </figure>
                            <span>{requiredItem.count.toLocaleString()}</span>
                          </span>
                          <span className="item-popup-currency-name">
                            {requiredItem.item.name}
                          </span>
                        </span>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {uniqueVendorCosts.length > 3 && (
              <div className="item-popup-more-costs">
                {t('pages:itemPopup.moreOptions', {
                  count: uniqueVendorCosts.length - 3,
                })}
              </div>
            )}
          </div>
        )}
      </div>
      <div className="is-size-7">{t(`enums:itemSlot.${item.slot}`)}</div>
      {item.type !== ItemType.None && (
        <div className="is-size-7">{t(`enums:itemType.${item.type}`)}</div>
      )}
      {item.itemLevel > 0 && (
        <div className="is-size-7">Item Level {item.itemLevel}</div>
      )}
      {appliedDyeNames.length > 0 && (
        <div className="gear-preview__tooltip-dyes">
          The item has been dyed {appliedDyeNames.join(' and ')}
        </div>
      )}
      {dyeDetails.length > 0 && (
        <div className="character-armory-tooltip-dyes">
          {dyeDetails.map(({ channel, dye }) => (
            <div
              className="character-armory-tooltip-dye"
              key={channel}
              title={dye.name}
            >
              <span
                className="character-armory-tooltip-dye-swatch"
                style={{ backgroundColor: dye.diffuse.hex }}
                role="img"
                aria-label={dye.name}
              />
              <span>
                {t(`pages:characterPage.armoryTooltip.${channel}Dye`)}:{' '}
                {dye.name}
              </span>
            </div>
          ))}
        </div>
      )}
      {item.armor > 0 && item.type !== ItemType.Shield && (
        <div className="is-size-7 stats-text-highlight">{item.armor} Armor</div>
      )}
      {item.dps > 0 && item.type !== ItemType.Shield && (
        <div className="is-size-7 stats-text-highlight">
          {(item.dps / 10).toFixed(1)} DPS
        </div>
      )}
      {item.speed > 0 && (
        <div className="is-size-7 stats-text-highlight">
          {(item.speed / 100).toFixed(1)} Speed
        </div>
      )}
      {item.type === ItemType.Shield && (
        <div className="is-size-7 stats-text-highlight">
          {item.armor} Block Rating
        </div>
      )}
      <div className="is-size-7 stats-text-highlight">
        {item.stats.map((stat) => (
          <div key={stat.stat}>
            + {stat.value * statMultiplier(stat.stat)}
            {isPercentage(stat.stat)} {t(`enums:stat.${stat.stat}`)}
          </div>
        ))}
      </div>
      {talismans.map((talisman) => (
        <div key={talisman.id} className="is-flex is-flex-direction-row my-2">
          <figure className="image is-32x32 m-0 mr-1">
            <img src={talisman.iconUrl} alt={talisman.name} />
          </figure>
          <div>
            <div className="is-size-7 stats-text-highlight">
              {talisman.name}
            </div>
            {talisman.stats.map((stat, index) => (
              <div
                key={`${stat.stat}-${index}`}
                className="is-size-7 stats-text-highlight"
              >
                + {stat.value * statMultiplier(stat.stat)}
                {isPercentage(stat.stat)} {t(`enums:stat.${stat.stat}`)}
              </div>
            ))}
            {talisman.buffs.length > 0 &&
              talisman.buffs.map((buff) => (
                <div key={buff.id} className="is-size-7 item-text-buff">
                  {buff.description}
                </div>
              ))}
          </div>
        </div>
      ))}
      {item.talismanSlots > talismans.length && (
        <div className="is-size-7">Empty Talisman Slot</div>
      )}
      {item.buffs.length > 0 &&
        item.buffs.map((buff) => (
          <div key={buff.id} className="is-size-7 item-text-buff">
            + {buff.description}
          </div>
        ))}
      {item.levelRequirement > 0 && (
        <div className="is-size-7 has-text-white">
          Minumum Rank: {item.levelRequirement}
        </div>
      )}
      {item.renownRankRequirement > 0 && (
        <div className="is-size-7 has-text-white">
          Requires {item.renownRankRequirement} Renown
        </div>
      )}
      {item.careerRestriction.length > 0 && (
        <div className="is-size-7 has-text-white">
          Career:{' '}
          {item.careerRestriction.map((career, i) => {
            const seperator = i === 0 ? '' : ', ';
            return (
              <span key={career}>
                {seperator}
                {t(`enums:career.${career}`)}
              </span>
            );
          })}
        </div>
      )}
      {alternateAppearance && (
        <div
          className={clsx('gear-preview__tooltip-appearance-applied', {
            'character-armory-tooltip-appearance': showEquippedItemLabel,
          })}
        >
          <div>
            {showEquippedItemLabel
              ? t('pages:characterPage.armoryTooltip.alternateAppearance')
              : 'Alternate appearance applied'}
          </div>
          {showEquippedItemLabel ? (
            <div className="character-armory-tooltip-appearance-item">
              <img src={alternateAppearance.iconUrl} alt="" />
              <span>{alternateAppearance.name}</span>
            </div>
          ) : (
            <div>{alternateAppearance.name}</div>
          )}
        </div>
      )}
      {item.itemSet && (
        <div className="is-size-7 mb-3 item-text-set-bonus-enabled">
          {item.itemSet.name}
          {item.itemSet.bonuses.map((bonus) => (
            <div
              key={bonus.itemsRequired}
              className={clsx('ml-2', {
                'item-text-set-bonus-disabled':
                  numEquipped < bonus.itemsRequired,
                'item-text-set-bonus-enabled':
                  numEquipped >= bonus.itemsRequired,
              })}
            >
              ({bonus.itemsRequired} piece bonus):{' '}
              {bonus.bonus.__typename === 'Ability' && bonus.bonus.description}
              {bonus.bonus.__typename === 'ItemStat' &&
                `+ ${bonus.bonus.value * statMultiplier(bonus.bonus.stat)} ${isPercentage(bonus.bonus.stat)} ${t(`enums:stat.${bonus.bonus.stat}`)}`}
            </div>
          ))}
        </div>
      )}
    </WarhammerScrollPane>
  );
};
