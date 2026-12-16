import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { FullPageLoader } from '../components/FullPageLoader';
import { useAuth } from '../context/AuthContext';

interface GuestRouteLocationState {
  from?: unknown;
}

function getSafeRedirectPath(state: unknown): string {
  if (typeof state !== 'object' || state === null) {
    return '/profile';
  }

  const { from } = state as GuestRouteLocationState;

  if (typeof from === 'string' && from.startsWith('/') && !from.startsWith('//')) {
    return from;
  }

  return '/profile';
}

export function GuestRoute() {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return <FullPageLoader message="Checking your session…" />;
  }

  if (status === 'authenticated') {
    return <Navigate to={getSafeRedirectPath(location.state)} replace />;
  }

  return <Outlet />;
}
