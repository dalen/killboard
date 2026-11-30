import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { ReactElement } from 'react';
import {
  CAPITAL_CITIES,
  OTHER_ZONES,
  ZONE_PAIRINGS,
} from '@/components/zone/zoneList';
import type { ZoneListEntry } from '@/components/zone/zoneList';
import './Zones.scss';

const ZoneLink = ({ zone }: { zone: ZoneListEntry }): ReactElement => (
  <Link to={`/zone/${zone.id}`} className="zones-zone-link">
    <img src={`/images/maps/${zone.id}.webp`} alt="" loading="lazy" />
    <span>{zone.name}</span>
  </Link>
);

export const Zones = (): ReactElement => {
  const { t } = useTranslation(['common', 'pages']);

  return (
    <div className="container is-max-widescreen mt-2 zones-page">
      <nav className="breadcrumb" aria-label="breadcrumbs">
        <ul>
          <li>
            <Link to="/">{t('common:home')}</Link>
          </li>
          <li className="is-active">
            <Link to="/zones">{t('pages:zonesPage.title')}</Link>
          </li>
        </ul>
      </nav>

      <h1 className="title is-3 is-family-secondary has-text-info">
        {t('pages:zonesPage.title')}
      </h1>
      <p className="mb-5">{t('pages:zonesPage.intro')}</p>

      <div className="columns is-multiline">
        {ZONE_PAIRINGS.map((pairing) => (
          <section
            key={pairing.key}
            className="column is-4-desktop is-12-tablet"
            aria-labelledby={`zones-${pairing.key}`}
          >
            <div className="card">
              <div className="card-content">
                <h2
                  id={`zones-${pairing.key}`}
                  className="title is-5 is-family-secondary has-text-info"
                >
                  {t(`pages:zonesPage.pairings.${pairing.key}`)}
                </h2>
                {pairing.tiers.toReversed().map(({ tier, zones }) => (
                  <div key={tier} className="mb-4">
                    <h3 className="heading has-text-grey">
                      {t('pages:zonesPage.tier', { tier })}
                    </h3>
                    <div className="zones-zone-grid">
                      {zones.map((zone) => (
                        <ZoneLink key={zone.id} zone={zone} />
                      ))}
                    </div>
                  </div>
                ))}
                <h3 className="heading has-text-grey">{t('pages:zonesPage.fortresses')}</h3>
                <div className="zones-zone-grid">
                  {pairing.fortresses.map((zone) => (
                    <ZoneLink key={zone.id} zone={zone} />
                  ))}
                </div>
              </div>
            </div>
          </section>
        ))}
      </div>

      <div className="columns">
        <section className="column" aria-labelledby="zones-capitals">
          <div className="card">
            <div className="card-content">
              <h2
                id="zones-capitals"
                className="title is-5 is-family-secondary has-text-info"
              >
                {t('pages:zonesPage.capitals')}
              </h2>
              <div className="zones-zone-grid">
                {CAPITAL_CITIES.map((zone) => (
                  <ZoneLink key={zone.id} zone={zone} />
                ))}
              </div>
            </div>
          </div>
        </section>
        <section className="column" aria-labelledby="zones-other">
          <div className="card">
            <div className="card-content">
              <h2 id="zones-other" className="title is-5 is-family-secondary has-text-info">
                {t('pages:zonesPage.other')}
              </h2>
              <div className="zones-zone-grid">
                {OTHER_ZONES.map((zone) => (
                  <ZoneLink key={zone.id} zone={zone} />
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
