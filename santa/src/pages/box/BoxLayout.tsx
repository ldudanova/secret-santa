import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useOutletContext, useParams } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../auth/AuthProvider';
import { formatBudget, type Box, type Participant } from '../../lib/types';

export interface BoxContext {
  box: Box;
  participants: Participant[];
  /** Моя карточка в этой коробке (нет, если я организатор и не играю) */
  me: Participant | undefined;
  isAdmin: boolean;
  /** Перечитать коробку и участников */
  reload: () => void;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useBox() {
  return useOutletContext<BoxContext>();
}

/** Общая часть всех страниц коробки: загрузка данных, заголовок и вкладки */
export default function BoxLayout() {
  const { id } = useParams();
  const { user } = useAuth();
  const [box, setBox] = useState<Box | null | undefined>(undefined);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      supabase.from('boxes').select('*').eq('id', id!).maybeSingle(),
      supabase.from('participants').select('*').eq('box_id', id!).order('created_at'),
    ]).then(([boxRes, partRes]) => {
      if (cancelled) return;
      if (boxRes.error || partRes.error) {
        setError((boxRes.error ?? partRes.error)!.message);
        return;
      }
      setBox(boxRes.data as Box | null);
      setParticipants((partRes.data ?? []) as Participant[]);
    });
    return () => {
      cancelled = true;
    };
  }, [id, version]);

  if (error) return <p className="text-red-600">Ошибка загрузки: {error}</p>;
  if (box === undefined) return <p className="text-slate-500">Загрузка…</p>;
  if (box === null) return <p className="text-slate-500">Коробка не найдена или у вас нет к ней доступа.</p>;

  const isAdmin = box.admin_id === user?.id;
  const me = participants.find((p) => p.user_id === user?.id);
  const budget = formatBudget(box);

  const tabs = [
    { to: '', label: 'Участники', show: true },
    { to: 'my', label: 'Мой обмен', show: !!me },
    { to: 'manage', label: 'Управление', show: isAdmin },
    { to: 'draw', label: 'Жеребьёвка', show: isAdmin },
  ].filter((t) => t.show);

  const ctx: BoxContext = { box, participants, me, isAdmin, reload };

  return (
    <div className="space-y-6">
      <div>
        <Link to="/" className="text-sm text-sky-700 hover:underline">← Мои коробки</Link>
        <h1 className="mt-2 text-2xl font-bold text-slate-800">{box.name}</h1>
        <p className="mt-1 text-sm text-slate-500">
          {box.status === 'drawn' ? '✅ Жеребьёвка проведена' : '⏳ Ждёт жеребьёвки'}
          {budget && <> · Бюджет: {budget}</>}
          {isAdmin && <> · вы организатор</>}
        </p>
      </div>

      {tabs.length > 1 && (
        <nav className="flex flex-wrap gap-1 rounded-xl bg-white p-1 shadow-sm">
          {tabs.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              end
              className={({ isActive }) =>
                `rounded-lg px-4 py-2 text-sm font-medium ${isActive ? 'bg-sky-600 text-white' : 'text-slate-600 hover:bg-sky-50'}`
              }
            >
              {t.label}
            </NavLink>
          ))}
        </nav>
      )}

      <Outlet context={ctx} />
    </div>
  );
}
