import { Link } from 'react-router';
import type { ReactElement, ReactNode } from 'react';
import { isListedZone } from '@/components/zone/zoneList';

/**
 * A zone's name, linked to its zone page. Zones that aren't on the zones
 * index (dungeons, scenarios, unknown ids) are shown as plain text.
 */
export const ZoneLink = ({
  id,
  name,
  children,
  className,
}: {
  id: string | number | null | undefined;
  name: string | null | undefined;
  /** Rendered instead of the name, e.g. to add an area. */
  children?: ReactNode;
  className?: string;
}): ReactElement | null => {
  const label = children ?? name;
  if (label == null || label === '') {
    return null;
  }
  if (id == null || !isListedZone(id)) {
    return className ? (
      <span className={className}>{label}</span>
    ) : (
      <>{label}</>
    );
  }
  return (
    <Link to={`/zone/${id}`} className={className}>
      {label}
    </Link>
  );
};
