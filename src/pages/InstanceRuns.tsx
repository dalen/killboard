import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { InstanceRunsFilters } from '@/components/instance_run/InstanceRunsFilters';
import { InstanceRunsList } from '@/components/instance_run/InstanceRunsList';
import { type ReactElement, useState } from 'react';

export const InstanceRuns = (): ReactElement => {
  const { t } = useTranslation(['common', 'pages']);
  const [filterRevision, setFilterRevision] = useState(0);

  return (
    <div className="container is-max-widescreen mt-2">
      <nav className="breadcrumb" aria-label="breadcrumbs">
        <ul>
          <li>
            <Link to="/instances/">{t('common:instances')}</Link>
          </li>
          <li className="is-active">
            <Link to="/instance-runs">{t('pages:instanceRuns.title')}</Link>
          </li>
        </ul>
      </nav>
      <InstanceRunsFilters
        onApply={() => setFilterRevision((revision) => revision + 1)}
      />
      <InstanceRunsList key={filterRevision} />
    </div>
  );
};
