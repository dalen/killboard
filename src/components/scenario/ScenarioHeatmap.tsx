import { gql } from '@apollo/client';
import { useQuery } from '@apollo/client/react';
import { useTranslation } from 'react-i18next';
import type { Query } from '@/__generated__/graphql';
import { ErrorMessage } from '@/components/global/ErrorMessage';
import { ZoneHeatmap } from '@/components/ZoneHeatmap';
import type { ReactElement } from 'react';

const SCENARIO_HEATMAP = gql`
  query GetScenarioHeatmap($id: ID) {
    killsHeatmap(instanceId: $id) {
      x
      y
      count
    }
  }
`;

export const ScenarioHeatmap = ({
  zoneId,
  id,
}: {
  zoneId: string;
  id: string;
}): ReactElement => {
  const { loading, error, data } = useQuery<Query>(SCENARIO_HEATMAP, {
    variables: {
      id,
    },
  });

  const { t } = useTranslation(['common', 'components']);

  const size = 500;

  if (loading) {
    return <progress className="progress" />;
  }
  if (error) {
    return <ErrorMessage name={error.name} message={error.message} />;
  }
  if (data?.killsHeatmap == null || data.killsHeatmap.length === 0) {
    return <ErrorMessage customText={t('common:notFound')} />;
  }

  return (
    <div>
      <p className="mb-2">{t('components:scenarioHeatmap.description')}</p>
      <ZoneHeatmap zoneId={zoneId} points={data.killsHeatmap} size={size} />
    </div>
  );
};
