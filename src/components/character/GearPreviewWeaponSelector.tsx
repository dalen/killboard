import type { ReactNode } from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ItemRarity } from '@/__generated__/graphql';
import type { ItemListEntryFragment } from '@/__generated__/graphql';
import type { Instance as TippyInstance } from 'tippy.js';
import { useTranslation } from 'react-i18next';
import Tippy from '@tippyjs/react';
import { itemFigureClass, itemNameClass } from '@/itemUtils';

export type GearPreviewWeaponOption = {
  id: string;
  name: string;
  iconUrl: string;
  rarity: string;
  itemSet?: unknown;
  twoHanded?: boolean;
};

type RarityFilter = 'ALL' | ItemRarity;
type HandednessFilter = 'ALL' | 'ONE_HANDED' | 'TWO_HANDED';

type GearPreviewWeaponSelectorProps<T extends GearPreviewWeaponOption> = {
  id: string;
  label: string;
  selectedItem: T;
  options: readonly T[];
  disabled?: boolean;
  disabledReason?: string;
  getTwoHanded?: (item: T) => boolean | undefined;
  renderTooltip?: (item: T) => ReactNode;
  onSelect: (item: T) => void;
};

const rarityFilters: Array<{
  value: RarityFilter;
  label: string;
  colorClass: string;
}> = [
  { value: 'ALL', label: 'All', colorClass: '' },
  {
    value: ItemRarity.Utility,
    label: 'Utility',
    colorClass: 'item-name-utility',
  },
  {
    value: ItemRarity.Common,
    label: 'Common',
    colorClass: 'item-name-common',
  },
  {
    value: ItemRarity.Uncommon,
    label: 'Uncommon',
    colorClass: 'item-name-uncommon',
  },
  {
    value: ItemRarity.Rare,
    label: 'Rare',
    colorClass: 'item-name-rare',
  },
  {
    value: ItemRarity.VeryRare,
    label: 'Very Rare',
    colorClass: 'item-name-very-rare',
  },
  {
    value: ItemRarity.Mythic,
    label: 'Mythic',
    colorClass: 'item-name-mythic',
  },
];

const itemRarityFilter = (item: GearPreviewWeaponOption): RarityFilter =>
  item.rarity as ItemRarity;
const itemDisplayClass = (item: GearPreviewWeaponOption) =>
  item as unknown as ItemListEntryFragment;

export const GearPreviewWeaponSelector = <T extends GearPreviewWeaponOption>({
  id,
  label,
  selectedItem,
  options,
  disabled = false,
  disabledReason,
  getTwoHanded,
  renderTooltip,
  onSelect,
}: GearPreviewWeaponSelectorProps<T>) => {
  const { t } = useTranslation(['enums']);
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [rarity, setRarity] = useState<RarityFilter>('ALL');
  const [handedness, setHandedness] = useState<HandednessFilter>('ALL');
  const rootRef = useRef<HTMLDivElement | null>(null);
  const activeTooltipRef = useRef<TippyInstance | null>(null);
  const suppressTooltipsUntilRef = useRef(0);
  const listboxId = `${id}-listbox`;
  const labelId = `${id}-label`;
  const selectedNameId = `${id}-selected-name`;

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && rootRef.current?.contains(target)) return;
      setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside, true);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside, true);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  const visibleOptions = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase();
    return options.filter(
      (item) =>
        (!normalizedSearch ||
          item.name.toLocaleLowerCase().includes(normalizedSearch)) &&
        (rarity === 'ALL' || itemRarityFilter(item) === rarity) &&
        (!getTwoHanded ||
          handedness === 'ALL' ||
          getTwoHanded(item) === (handedness === 'TWO_HANDED')),
    );
  }, [getTwoHanded, handedness, options, rarity, search]);

  const renderOption = (item: T) => {
    const option = (
      <button
        className="gear-preview__weapon-option"
        type="button"
        role="option"
        aria-selected={item.id === selectedItem.id}
        key={item.id}
        onClick={() => {
          onSelect(item);
          setOpen(false);
        }}
      >
        <span
          className={`gear-preview__weapon-option-icon item-figure ${itemFigureClass(itemDisplayClass(item))}`}
        >
          <img src={item.iconUrl} alt="" />
        </span>
        <span className={itemNameClass(itemDisplayClass(item))}>
          {item.name}
        </span>
      </button>
    );
    const tooltip = renderTooltip?.(item);
    return tooltip ? (
      <Tippy
        key={item.id}
        duration={0}
        delay={0}
        hideOnClick
        interactive={false}
        placement="auto"
        appendTo={() => document.body}
        maxWidth="none"
        theme="gear-preview-item"
        arrow={false}
        onShow={(instance) => {
          if (Date.now() < suppressTooltipsUntilRef.current) return false;
          activeTooltipRef.current = instance;
        }}
        onHide={(instance) => {
          if (activeTooltipRef.current === instance)
            activeTooltipRef.current = null;
        }}
        content={tooltip}
      >
        {option}
      </Tippy>
    ) : (
      option
    );
  };

  return (
    <div className="gear-preview__weapon-selector" ref={rootRef}>
      <label id={labelId}>{label}</label>
      <button
        className="gear-preview__weapon-selector-trigger"
        type="button"
        disabled={disabled}
        title={disabledReason}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-labelledby={`${labelId} ${selectedNameId}`}
        onClick={() => {
          setOpen((current) => !current);
          setSearch('');
        }}
      >
        <span
          className={`gear-preview__weapon-selector-icon ${selectedItem.id === '0' ? '' : `item-figure ${itemFigureClass(itemDisplayClass(selectedItem))}`}`}
        >
          <img src={selectedItem.iconUrl} alt="" />
        </span>
        <span
          className={`gear-preview__weapon-selector-name ${selectedItem.id === '0' ? '' : itemNameClass(itemDisplayClass(selectedItem))}`}
          id={selectedNameId}
        >
          {selectedItem.name}
        </span>
        <span
          className="gear-preview__weapon-selector-caret"
          aria-hidden="true"
        />
      </button>
      {open && !disabled && (
        <div className="gear-preview__weapon-selector-menu">
          <input
            className="input is-small"
            type="search"
            role="combobox"
            aria-label={`Search ${label} weapons`}
            aria-autocomplete="list"
            aria-expanded="true"
            aria-controls={listboxId}
            autoFocus
            placeholder={`Search ${label.toLowerCase()} weapons`}
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
          <small className="gear-preview__weapon-rarity-label">
            Filter by rarity
          </small>
          <div
            className="gear-preview__weapon-rarity-filters"
            role="group"
            aria-label={`Filter ${label} weapons by rarity`}
          >
            {rarityFilters.map((filter) => (
              <button
                className={`gear-preview__weapon-rarity-filter ${filter.colorClass}`}
                key={filter.value}
                type="button"
                aria-label={
                  filter.value === 'ALL' ? 'All rarities' : filter.label
                }
                aria-pressed={rarity === filter.value}
                title={filter.value === 'ALL' ? 'All rarities' : filter.label}
                onClick={() => setRarity(filter.value)}
              >
                {filter.value === 'ALL'
                  ? filter.label
                  : t(`itemRarity.${filter.value}`, {
                      defaultValue: filter.label,
                    })}
              </button>
            ))}
          </div>
          {getTwoHanded && (
            <>
              <small className="gear-preview__weapon-rarity-label">
                Filter by hand
              </small>
              <div
                className="gear-preview__weapon-rarity-filters"
                role="group"
                aria-label="Filter Main Hand weapons by handedness"
              >
                {(
                  [
                    ['ALL', 'All', 'All hand sizes'],
                    ['ONE_HANDED', '1H', 'One-handed weapons'],
                    ['TWO_HANDED', '2H', 'Two-handed weapons'],
                  ] as const
                ).map(([value, chipLabel, accessibleName]) => (
                  <button
                    className="gear-preview__weapon-rarity-filter"
                    key={value}
                    type="button"
                    aria-label={accessibleName}
                    aria-pressed={handedness === value}
                    title={accessibleName}
                    onClick={() => setHandedness(value)}
                  >
                    {chipLabel}
                  </button>
                ))}
              </div>
            </>
          )}
          <div
            className="gear-preview__weapon-selector-options"
            id={listboxId}
            role="listbox"
            aria-labelledby={labelId}
            onScroll={() => {
              suppressTooltipsUntilRef.current = Date.now() + 300;
              activeTooltipRef.current?.hide();
              activeTooltipRef.current = null;
            }}
          >
            {visibleOptions.length ? (
              visibleOptions.map(renderOption)
            ) : (
              <small className="gear-preview__weapon-no-results">
                No eligible weapons match these filters.
              </small>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
