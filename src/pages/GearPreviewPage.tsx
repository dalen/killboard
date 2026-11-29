import { GearPreview } from '@/components/character/GearPreview';
import type { ReactElement } from 'react';
import { useParams } from 'react-router';

export const GearPreviewPage = (): ReactElement => {
  const { id } = useParams();

  return (
    <main className="character-page--gear-preview">
      <GearPreview id={Number(id)} />
    </main>
  );
};
