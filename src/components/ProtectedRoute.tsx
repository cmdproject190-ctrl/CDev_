import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { ErrorState, LoadingState } from './ui/States';
import { t } from '../i18n';

export function ProtectedRoute() {
  const { session, profile, loading, profileError, refreshProfile, signOut } = useAuth();
  const location = useLocation();
  if (session && !profile && profileError) {
    return (
      <div className="vh-100 d-grid align-content-center">
        <ErrorState error={profileError} onRetry={() => void refreshProfile()} />
        <div className="text-center"><button type="button" className="btn btn-link" onClick={() => void signOut()}>{t('ອອກຈາກລະບົບ')}</button></div>
      </div>
    );
  }
  if (loading || (session && !profile)) return <div className="vh-100 d-grid"><LoadingState label={t('ກຳລັງກວດສອບການເຂົ້າສູ່ລະບົບ...')} /></div>;
  if (!session || !profile) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return <Outlet />;
}

export function AdminRoute() {
  const { isAdmin } = useAuth();
  if (!isAdmin) return <Navigate to="/" replace />;
  return <Outlet />;
}
