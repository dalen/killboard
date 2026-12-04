import clsx from 'clsx';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Career } from '@/__generated__/graphql';
import { careerIcon } from '@/utils';
import './CareerIconPicker.scss';

/** Careers per realm in mirror order, so each column pairs a career with its counterpart. */
const CAREER_ROWS: readonly {
  realm: 'order' | 'destruction';
  careers: readonly Career[];
}[] = [
  {
    realm: 'order',
    careers: [
      Career.IronBreaker,
      Career.Slayer,
      Career.RunePriest,
      Career.Engineer,
      Career.KnightOfTheBlazingSun,
      Career.WitchHunter,
      Career.WarriorPriest,
      Career.BrightWizard,
      Career.SwordMaster,
      Career.WhiteLion,
      Career.Archmage,
      Career.ShadowWarrior,
    ],
  },
  {
    realm: 'destruction',
    careers: [
      Career.BlackOrc,
      Career.Choppa,
      Career.Shaman,
      Career.SquigHerder,
      Career.Chosen,
      Career.Marauder,
      Career.Zealot,
      Career.Magus,
      Career.BlackGuard,
      Career.WitchElf,
      Career.DiscipleOfKhaine,
      Career.Sorcerer,
    ],
  },
];

/** Career icons for both realms, with an "All careers" choice. */
export const CareerIconPicker = ({
  selected,
  onChange,
  label,
  allLabel,
}: {
  selected: Career | undefined;
  onChange: (career: Career | undefined) => void;
  label: string;
  allLabel: string;
}): ReactElement => {
  const { t } = useTranslation('enums');
  return (
    <div className="career-icon-picker" role="group" aria-label={label}>
      <button
        type="button"
        className={clsx('career-icon-picker-all', {
          'is-selected': !selected,
        })}
        aria-pressed={!selected}
        onClick={() => onChange(undefined)}
      >
        {allLabel}
      </button>
      <div className="career-icon-picker-rows">
        {CAREER_ROWS.map(({ realm, careers }) => (
          <div key={realm} className="career-icon-picker-row">
            {careers.map((career) => (
              <button
                key={career}
                type="button"
                className={clsx('career-icon-picker-career', {
                  'is-selected': career === selected,
                })}
                aria-pressed={career === selected}
                title={t(`enums:career.${career}`)}
                onClick={() => onChange(career)}
              >
                <img
                  src={careerIcon(career)}
                  alt={t(`enums:career.${career}`)}
                />
              </button>
            ))}
          </div>
        ))}
      </div>
      <span className="career-icon-picker-current">
        {selected ? t(`enums:career.${selected}`) : allLabel}
      </span>
    </div>
  );
};
