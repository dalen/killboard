import type { KeyboardEvent, ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

export type ArmoryCenterView = 'character' | 'gearBonuses';

export const CharacterArmoryCenterTabs = ({
  selected,
  onSelect,
}: {
  selected: ArmoryCenterView;
  onSelect: (view: ArmoryCenterView) => void;
}): ReactElement => {
  const { t } = useTranslation('pages');
  const tabs: { id: ArmoryCenterView; label: string }[] = [
    { id: 'character', label: t('characterPage.armoryCharacterView') },
    { id: 'gearBonuses', label: t('characterPage.armoryGearBonusesView') },
  ];

  const handleKeyDown = (
    event: KeyboardEvent<HTMLAnchorElement>,
    current: ArmoryCenterView,
  ): void => {
    const currentIndex = tabs.findIndex((tab) => tab.id === current);
    const nextIndex =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? (currentIndex + 1) % tabs.length
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? (currentIndex - 1 + tabs.length) % tabs.length
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? tabs.length - 1
              : -1;
    if (nextIndex < 0) return;
    event.preventDefault();
    onSelect(tabs[nextIndex].id);
    const tabElements = event.currentTarget
      .closest('[role="tablist"]')
      ?.querySelectorAll<HTMLAnchorElement>('[role="tab"]');
    requestAnimationFrame(() => tabElements?.[nextIndex]?.focus());
  };

  return (
    <nav
      className="tabs is-boxed warhammer-profile-tabs character-armory-center-tabs"
      role="tablist"
      aria-label={t('characterPage.armoryViewNavigation')}
    >
      <ul>
        {tabs.map(({ id, label }) => (
          <li className={selected === id ? 'is-active' : ''} key={id}>
            <a
              id={`character-armory-${id}-tab`}
              href={`#character-armory-${id}`}
              role="tab"
              aria-selected={selected === id}
              aria-controls={`character-armory-${id}-panel`}
              tabIndex={selected === id ? 0 : -1}
              onClick={(event) => {
                event.preventDefault();
                onSelect(id);
              }}
              onKeyDown={(event) => handleKeyDown(event, id)}
            >
              <span className="warhammer-tab-label">{label}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
};
