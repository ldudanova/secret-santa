import { Navigate, useLocation } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useAuth } from './AuthProvider';
import { saveReturnTo } from './returnTo';

/** Пускает на страницу только вошедших; остальных отправляет на вход, запомнив адрес */
export default function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <p className="p-8 text-center text-slate-500">Загрузка…</p>;
  if (!user) {
    saveReturnTo(location.pathname + location.search);
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}
