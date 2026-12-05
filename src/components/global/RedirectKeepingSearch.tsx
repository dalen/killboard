import type { ReactElement } from 'react';
import { Navigate, useLocation } from 'react-router';

/**
 * Redirect to a new path, keeping the query string and hash so old links
 * (and the filters they carry) keep working.
 */
export const RedirectKeepingSearch = ({ to }: { to: string }): ReactElement => {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: to, search, hash }} replace />;
};
