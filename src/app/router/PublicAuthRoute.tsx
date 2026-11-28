import { useEffect } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import { useAuth } from '@/app/providers/auth/useAuth';
import { resolvePostAuthPath } from '@/app/router/resolvePostAuthPath';
import { cancelLogoutRedirect } from '@/features/logout/lib/logoutRedirect';
import { routes } from '@/shared/config/routes';

export const PublicAuthRoute = () => {
  const { isLoading, isAuthenticated, profile } = useAuth();
  const location = useLocation();

  useEffect(() => {
    if (!isLoading && !isAuthenticated && location.pathname === routes.home) {
      cancelLogoutRedirect();
    }
  }, [isAuthenticated, isLoading, location.pathname]);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-text-primary">
        Загрузка...
      </div>
    );
  }

  if (isAuthenticated) {
    return (
      <Navigate to={resolvePostAuthPath(location.state, profile?.role ?? null)} replace />
    );
  }

  return <Outlet />;
};
