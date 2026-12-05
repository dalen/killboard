import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { useTranslation } from 'react-i18next';
import {
  type ReactElement,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Link } from 'react-router';
import type { GetCharacterArmoryQuery } from '@/__generated__/graphql';
import { EquipSlot, Stat } from '@/__generated__/graphql';
import { ErrorMessage } from '@/components/global/ErrorMessage';
import { EQUIPPED_ITEM_FRAGMENT } from '@/components/character/CharacterItem';
import { CharacterItemPopup } from '@/components/character/CharacterItemPopup';
import { CharacterArmoryCenterTabs } from '@/components/character/CharacterArmoryCenterTabs';
import { ArmoryCharacterViewerPanel } from '@/components/character/ArmoryCharacterViewerPanel';
import { WarhammerScrollPane } from '@/components/global/WarhammerScrollPane';
import { itemNameClass } from '@/itemUtils';
import { aggregateEquipmentStats } from '@/components/item/equipmentStats';
import {
  getArmoryTooltipDyeDetails,
  getArmoryTooltipPosition,
} from '@/components/character/characterArmoryTooltip';
import { CHARACTER_CLOAK_HERALDRY_FRAGMENT } from './wartool/heraldryProfile';
import './CharacterArmory.scss';

type EquippedRecord = NonNullable<
  GetCharacterArmoryQuery['character']
>['items'][number];

const CORE_STAT_ROWS: [Stat, Stat][] = [
  [Stat.Strength, Stat.WeaponSkill],
  [Stat.BallisticSkill, Stat.Initiative],
  [Stat.Intelligence, Stat.Willpower],
  [Stat.Toughness, Stat.Wounds],
];
const CORE_STATS = new Set(CORE_STAT_ROWS.flat());

const formatGearStat = (total: { flat: number; percent: number }): string => {
  const flat = total.flat ? `${total.flat > 0 ? '+' : ''}${total.flat}` : '';
  const percent = total.percent
    ? `${total.percent > 0 ? '+' : ''}${total.percent}%`
    : '';
  return [flat, percent].filter(Boolean).join(' · ');
};

type ArmorySlotDefinition = { slot: EquipSlot; emptyIcon: string };
type ArmoryCenterView = 'character' | 'gearBonuses';

const EMPTY_SLOT_ICON: Partial<Record<EquipSlot, string>> = {
  [EquipSlot.Event]: 'ge_accessory',
  [EquipSlot.Helm]: 'ge_helm',
  [EquipSlot.Shoulder]: 'ge_shoulders',
  [EquipSlot.Back]: 'ge_back',
  [EquipSlot.Body]: 'ge_body',
  [EquipSlot.Gloves]: 'ge_gloves',
  [EquipSlot.Belt]: 'ge_belt',
  [EquipSlot.Boots]: 'ge_boots',
  [EquipSlot.Jewellery1]: 'ge_accessory',
  [EquipSlot.Jewellery2]: 'ge_accessory',
  [EquipSlot.Jewellery3]: 'ge_accessory',
  [EquipSlot.Jewellery4]: 'ge_accessory',
  [EquipSlot.Trophy1]: 'ge_trophy',
  [EquipSlot.Trophy2]: 'ge_trophy',
  [EquipSlot.Trophy3]: 'ge_trophy',
  [EquipSlot.Trophy4]: 'ge_trophy',
  [EquipSlot.Trophy5]: 'ge_trophy',
  [EquipSlot.Pocket1]: 'ge_pocket',
  [EquipSlot.Pocket2]: 'ge_pocket',
  [EquipSlot.MainHand]: 'ge_righthand',
  [EquipSlot.Standard]: 'ge_banner',
  [EquipSlot.OffHand]: 'ge_lefthand',
  [EquipSlot.RangedWeapon]: 'ge_range',
};
const slotDefinition = (slot: EquipSlot): ArmorySlotDefinition => ({
  slot,
  emptyIcon: EMPTY_SLOT_ICON[slot] ?? 'ge_accessory',
});

const LEFT_SLOT_GROUPS: { title: string; slots: ArmorySlotDefinition[] }[] = [
  { title: 'eventItem', slots: [slotDefinition(EquipSlot.Event)] },
  {
    title: 'armor',
    slots: [
      EquipSlot.Helm,
      EquipSlot.Shoulder,
      EquipSlot.Back,
      EquipSlot.Body,
      EquipSlot.Gloves,
      EquipSlot.Belt,
      EquipSlot.Boots,
    ].map(slotDefinition),
  },
];

const RIGHT_SLOT_GROUPS: { title: string; slots: ArmorySlotDefinition[] }[] = [
  {
    title: 'jewellery',
    slots: [
      EquipSlot.Jewellery1,
      EquipSlot.Jewellery2,
      EquipSlot.Jewellery3,
      EquipSlot.Jewellery4,
    ].map(slotDefinition),
  },
  {
    title: 'trophies',
    slots: [
      EquipSlot.Trophy1,
      EquipSlot.Trophy2,
      EquipSlot.Trophy3,
      EquipSlot.Trophy4,
      EquipSlot.Trophy5,
    ].map(slotDefinition),
  },
];

const WEAPON_SLOTS: ArmorySlotDefinition[] = [
  EquipSlot.MainHand,
  EquipSlot.Standard,
  EquipSlot.OffHand,
  EquipSlot.RangedWeapon,
].map(slotDefinition);

const POCKET_SLOTS: ArmorySlotDefinition[] = [
  EquipSlot.Pocket1,
  EquipSlot.Pocket2,
].map(slotDefinition);

const ArmorySlot = ({
  definition,
  entry,
  label,
  items,
  side = 'left',
}: {
  definition: ArmorySlotDefinition;
  entry: EquippedRecord | undefined;
  label: string;
  items: EquippedRecord[];
  side?: 'left' | 'right' | 'bottom';
}): ReactElement => {
  const [popupOpen, setPopupOpen] = useState(false);
  const popupCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [popupPosition, setPopupPosition] = useState({
    left: 8,
    top: 8,
    width: 312,
    maxHeight: 480,
  });
  const iconRef = useRef<HTMLImageElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const itemName = entry?.item.name;
  const dyeDetails = entry ? getArmoryTooltipDyeDetails(entry) : [];
  const slotName = itemName ? `${label}: ${itemName}` : `${label} (empty)`;
  const icon =
    entry?.item.iconUrl ?? `/gear-preview/ui/empty/${definition.emptyIcon}.png`;
  const showPopup = (): void => {
    if (popupCloseTimer.current) clearTimeout(popupCloseTimer.current);
    popupCloseTimer.current = null;
    setPopupOpen(Boolean(entry));
  };
  const hidePopupSoon = (): void => {
    if (popupCloseTimer.current) clearTimeout(popupCloseTimer.current);
    popupCloseTimer.current = setTimeout(() => {
      setPopupOpen(false);
      popupCloseTimer.current = null;
    }, 180);
  };

  useEffect(
    () => () => {
      if (popupCloseTimer.current) clearTimeout(popupCloseTimer.current);
    },
    [],
  );

  useLayoutEffect(() => {
    if (!popupOpen || !iconRef.current || !popupRef.current) return;
    const updatePosition = (): void => {
      if (!iconRef.current || !popupRef.current) return;
      const slotRect = iconRef.current.getBoundingClientRect();
      const popupRect = popupRef.current.getBoundingClientRect();
      setPopupPosition(
        getArmoryTooltipPosition(slotRect, popupRect, {
          width: window.innerWidth,
          height: window.innerHeight,
        }),
      );
    };
    updatePosition();
    const resizeObserver = new ResizeObserver(updatePosition);
    resizeObserver.observe(popupRef.current);
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [popupOpen, popupPosition.width]);

  return (
    <div
      className={`character-armory-slot character-armory-slot-${side}`}
      onMouseEnter={showPopup}
      onMouseLeave={hidePopupSoon}
      onFocus={showPopup}
      onBlur={hidePopupSoon}
    >
      {entry ? (
        <Link
          className="character-armory-slot-frame is-equipped"
          to={`/item/${entry.item.id}`}
          aria-label={slotName}
        >
          <img
            ref={iconRef}
            src={icon}
            alt={slotName}
            loading="lazy"
            decoding="async"
          />
        </Link>
      ) : (
        <div
          className="character-armory-slot-frame is-empty"
          aria-label={slotName}
        >
          <img
            ref={iconRef}
            src={icon}
            alt={slotName}
            loading="lazy"
            decoding="async"
          />
        </div>
      )}
      <div className="character-armory-slot-copy">
        <span className="character-armory-slot-label">{label}</span>
        {entry && (
          <Link
            className={`character-armory-slot-name ${itemNameClass(entry.item)}`}
            to={`/item/${entry.item.id}`}
          >
            {entry.item.name}
          </Link>
        )}
      </div>
      {entry && popupOpen && (
        <CharacterItemPopup
          item={entry.item}
          talismans={entry.talismans}
          itemsEquipped={items}
          alternateAppearance={entry.alternateAppearance}
          dyeDetails={dyeDetails}
          showEquippedItemLabel
          popupClassName="popup character-armory-slot-popup"
          popupRef={popupRef}
          popupPosition={popupPosition}
          onMouseEnter={showPopup}
          onMouseLeave={hidePopupSoon}
        />
      )}
    </div>
  );
};

const CHARACTER_ARMORY = gql`
  query GetCharacterArmory($id: ID!) {
    character(id: $id) {
      id
      name
      career
      race
      gender
      modelId
      appearanceTraits
      showHelm
      showCloak
      showCloakHeraldry
      ...CharacterCloakHeraldry
      items {
        ...EquippedCharacterItem
        trophyLocation
        trophyLocationIndex
        alternateAppearance {
          id
          name
          iconUrl
          modelId
        }
        primaryDye {
          id
          name
          diffuse {
            hex
            red
            green
            blue
            intensity
          }
          specular {
            red
            green
            blue
            intensity
          }
        }
        secondaryDye {
          id
          name
          diffuse {
            hex
            red
            green
            blue
            intensity
          }
          specular {
            red
            green
            blue
            intensity
          }
        }
        item {
          modelId
          dyeable
          basePrimaryDye {
            id
            name
            diffuse {
              hex
              red
              green
              blue
              intensity
            }
            specular {
              red
              green
              blue
              intensity
            }
          }
          baseSecondaryDye {
            id
            name
            diffuse {
              hex
              red
              green
              blue
              intensity
            }
            specular {
              red
              green
              blue
              intensity
            }
          }
        }
      }
    }
  }

  ${EQUIPPED_ITEM_FRAGMENT}
  ${CHARACTER_CLOAK_HERALDRY_FRAGMENT}
`;

export const CharacterArmory = ({ id }: { id: number }): ReactElement => {
  const { t } = useTranslation(['components', 'pages', 'enums']);
  const [centerView, setCenterView] = useState<ArmoryCenterView>('character');
  const { loading, error, data } = useQuery<GetCharacterArmoryQuery>(
    CHARACTER_ARMORY,
    {
      variables: {
        id,
      },
    },
  );

  if (loading) {
    return <progress className="progress" />;
  }
  if (error) {
    return <ErrorMessage name={error.name} message={error.message} />;
  }

  if (data?.character === null) {
    return <ErrorMessage customText={t('common:notFound')} />;
  }

  const character = data && data.character;
  const items = character ? character.items : [];
  const gearStats = aggregateEquipmentStats(
    items.map(({ item, talismans }) => ({
      ...item,
      talismans,
    })),
  );
  const sortedGearStats = [...gearStats.entries()].sort(([a], [b]) =>
    a.localeCompare(b),
  );
  const otherGearStats = sortedGearStats.filter(
    ([stat]) => !CORE_STATS.has(stat),
  );
  const equippedBySlot = new Map(items.map((item) => [item.equipSlot, item]));

  const selectCenterView = (view: ArmoryCenterView): void => {
    setCenterView(view);
  };
  return (
    <section className="character-armory-paperdoll">
      <div className="character-armory-paperdoll-main">
        <aside className="character-armory-side character-armory-side-left">
          {LEFT_SLOT_GROUPS.map((group) => (
            <section className="character-armory-slot-group" key={group.title}>
              <h3>{t(`pages:characterPage.armorySection.${group.title}`)}</h3>
              <div className="character-armory-slot-stack">
                {group.slots.map((definition) => (
                  <ArmorySlot
                    key={definition.slot}
                    definition={definition}
                    entry={equippedBySlot.get(definition.slot)}
                    label={
                      definition.slot === EquipSlot.Event
                        ? t('pages:characterPage.armorySlot.event')
                        : t(`enums:itemSlot.${definition.slot}`)
                    }
                    items={items}
                    side="left"
                  />
                ))}
              </div>
            </section>
          ))}
        </aside>

        <div className="character-armory-center">
          <CharacterArmoryCenterTabs
            selected={centerView}
            onSelect={selectCenterView}
          />
          <div
            id="character-armory-character-panel"
            className="character-armory-character-panel"
            role="tabpanel"
            aria-labelledby="character-armory-character-tab"
            hidden={centerView !== 'character'}
          >
            {centerView === 'character' && (
              <div className="character-armory-character-panel-content">
                {character && (
                  <ArmoryCharacterViewerPanel
                    character={character}
                    onReturnToBonuses={() => selectCenterView('gearBonuses')}
                  />
                )}
              </div>
            )}
          </div>
          <div
            id="character-armory-bonuses-panel"
            role="tabpanel"
            aria-labelledby="character-armory-bonuses-tab"
            hidden={centerView !== 'gearBonuses'}
          >
            {centerView === 'gearBonuses' && (
              <WarhammerScrollPane
                className="character-armory-stats-window"
                viewportClassName="character-armory-stats-screen"
                ariaLabel={t('pages:characterPage.equippedGearBonuses')}
                scrollUpLabel={t('pages:characterPage.scrollUp')}
                scrollDownLabel={t('pages:characterPage.scrollDown')}
              >
                <h2>{t('pages:characterPage.equippedGearBonuses')}</h2>
                <p className="character-armory-stats-note">
                  {t('pages:characterPage.gearBonusesNote')}
                </p>
                <div className="character-armory-primary-gear-stats">
                  {CORE_STAT_ROWS.map(([left, right]) => (
                    <div
                      className="character-armory-primary-stat-row"
                      key={`${left}-${right}`}
                    >
                      {[left, right].map((stat) => (
                        <div className="character-armory-gear-stat" key={stat}>
                          <span>{t(`enums:stat.${stat}`)}</span>
                          <span>
                            {formatGearStat(
                              gearStats.get(stat) ?? { flat: 0, percent: 0 },
                            ) || '—'}
                          </span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
                {otherGearStats.length > 0 && (
                  <div className="character-armory-other-gear-stats">
                    <h3>
                      {t('pages:characterPage.otherGearBonuses', {
                        count: otherGearStats.length,
                      })}
                    </h3>
                    <div className="character-armory-gear-stat-list">
                      {otherGearStats.map(([stat, total]) => (
                        <div className="character-armory-gear-stat" key={stat}>
                          <span>{t(`enums:stat.${stat}`)}</span>
                          <span>{formatGearStat(total)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </WarhammerScrollPane>
            )}
          </div>
        </div>

        <aside className="character-armory-side character-armory-side-right">
          {RIGHT_SLOT_GROUPS.map((group) => (
            <section className="character-armory-slot-group" key={group.title}>
              <h3>{t(`pages:characterPage.armorySection.${group.title}`)}</h3>
              <div className="character-armory-slot-stack">
                {group.slots.map((definition) => (
                  <ArmorySlot
                    key={definition.slot}
                    definition={definition}
                    entry={equippedBySlot.get(definition.slot)}
                    label={t(`enums:itemSlot.${definition.slot}`)}
                    items={items}
                    side="right"
                  />
                ))}
              </div>
            </section>
          ))}
        </aside>
      </div>

      <div className="character-armory-bottom">
        <section className="character-armory-bottom-group">
          <h3>{t('pages:characterPage.armorySection.pocket')}</h3>
          <div className="character-armory-bottom-slots">
            {POCKET_SLOTS.map((definition) => (
              <ArmorySlot
                key={definition.slot}
                definition={definition}
                entry={equippedBySlot.get(definition.slot)}
                label={t('pages:characterPage.armorySlot.pocket')}
                items={items}
                side="bottom"
              />
            ))}
          </div>
        </section>
        <section className="character-armory-bottom-group">
          <h3>{t('pages:characterPage.armorySection.weapons')}</h3>
          <div className="character-armory-bottom-slots">
            {WEAPON_SLOTS.map((definition) => (
              <ArmorySlot
                key={definition.slot}
                definition={definition}
                entry={equippedBySlot.get(definition.slot)}
                label={t(`enums:itemSlot.${definition.slot}`)}
                items={items}
                side="bottom"
              />
            ))}
          </div>
        </section>
      </div>
    </section>
  );
};
