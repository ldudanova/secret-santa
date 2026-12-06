import { useEffect } from 'react';
import { Link, Outlet, Route, Routes, useLocation, useMatch, useNavigate } from 'react-router-dom';
import { supabase } from './lib/supabase';
import { displayName, useAuth } from './auth/AuthProvider';
import { clearReturnTo, takeReturnTo } from './auth/returnTo';
import RequireAuth from './auth/RequireAuth';
import LoginPage from './auth/LoginPage';
import BoxesPage from './pages/BoxesPage';
import CreateBoxPage from './pages/CreateBoxPage';
import JoinPage from './pages/JoinPage';
import BoxLayout from './pages/box/BoxLayout';
import BoxHome from './pages/box/BoxHome';
import MyExchangePage from './pages/box/MyExchangePage';
import ManagePage from './pages/box/ManagePage';
import DrawPage from './pages/box/DrawPage';
import ParticipantPage from './pages/box/ParticipantPage';

function Layout() {
  const { user } = useAuth();
  const navigate = useNavigate();
  // Внутри коробки имя в шапке ведёт на мою карточку в этой коробке
  const boxMatch = useMatch('/boxes/:id/*');
  const boxId = boxMatch?.params.id !== 'new' ? boxMatch?.params.id : undefined;

  // Вернуть пользователя туда, куда он шёл до входа (например, по ссылке-приглашению)
  const { pathname } = useLocation();
  useEffect(() => {
    if (!user) return;
    const path = takeReturnTo();
    if (path) navigate(path, { replace: true });
    else if (pathname === '/login') navigate('/', { replace: true });
  }, [user, pathname, navigate]);

  async function signOut() {
    // Сначала уходим на главную, иначе страница коробки запомнится как «куда вернуть после входа»
    // и следующий вошедший (другой аккаунт) попадёт в чужую коробку
    navigate('/', { replace: true });
    // Только на этом устройстве: иначе выход в одном браузере закрывает вход и во всех остальных
    await supabase.auth.signOut({ scope: 'local' });
    clearReturnTo();
  }

  return (
    <div className="min-h-screen bg-sky-50">
      <header className="border-b border-sky-100 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 px-4 py-3">
          <Link to="/" className="text-lg font-bold text-sky-800">🎅 Тайный Санта</Link>
          {user && (
            <div className="flex items-center gap-3 text-sm">
              {boxId ? (
                <Link to={`/boxes/${boxId}/me`} className="hidden text-slate-600 hover:text-sky-700 hover:underline sm:inline" title="Моя карточка">
                  {displayName(user)}
                </Link>
              ) : (
                <span className="hidden text-slate-600 sm:inline">{displayName(user)}</span>
              )}
              <button
                onClick={signOut}
                className="rounded-lg border border-slate-300 px-3 py-1 text-slate-700 hover:bg-slate-50"
              >
                Выйти
              </button>
            </div>
          )}
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-3 py-6 sm:px-4 sm:py-8">
        <Outlet />
      </main>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<RequireAuth><BoxesPage /></RequireAuth>} />
        <Route path="/boxes/new" element={<RequireAuth><CreateBoxPage /></RequireAuth>} />
        <Route path="/boxes/:id" element={<RequireAuth><BoxLayout /></RequireAuth>}>
          <Route index element={<BoxHome />} />
          <Route path="me" element={<ParticipantPage self />} />
          <Route path="my" element={<MyExchangePage />} />
          <Route path="manage" element={<ManagePage />} />
          <Route path="draw" element={<DrawPage />} />
          <Route path="p/:pid" element={<ParticipantPage />} />
        </Route>
        <Route path="/join/:code" element={<RequireAuth><JoinPage /></RequireAuth>} />
        <Route path="*" element={<p className="text-slate-500">Страница не найдена. <Link to="/" className="text-sky-700 underline">На главную</Link></p>} />
      </Route>
    </Routes>
  );
}
