import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useOutletContext, useParams } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../auth/AuthProvider';
import { formatBudget, type Box, type Participant } from '../../lib/types';
import { AvatarContext, assignAnimals } from '../../lib/avatars';

export interface BoxContext {
  box: Box;
  participants: Participant[];
  /** Моя карточка в этой коробке (нет, если я организатор и не играю) */
  me: Participant | undefined;
  isAdmin: boolean;
  /** id участников, которые уже открыли своего подопечного */
  seen: Set<string>;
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
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      supabase.from('boxes').select('*').eq('id', id!).maybeSingle(),
      supabase.from('participants').select('*').eq('box_id', id!).order('created_at'),
      supabase.rpc('box_seen_status', { p_box: id }),
    ]).then(([boxRes, partRes, seenRes]) => {
      if (cancelled) return;
      if (boxRes.error || partRes.error) {
        setError((boxRes.error ?? partRes.error)!.message);
        return;
      }
      setBox(boxRes.data as Box | null);
      setParticipants((partRes.data ?? []) as Participant[]);
      const rows = (seenRes.data ?? []) as { participant_id: string; seen: boolean }[];
      setSeen(new Set(rows.filter((r) => r.seen).map((r) => r.participant_id)));
    });
    return () => {
      cancelled = true;
    };
  }, [id, version]);

  const animals = useMemo(() => assignAnimals(participants.map((p) => p.id)), [participants]);

  if (error) return <p className="text-red-600">Ошибка загрузки: {error}</p>;
  if (box === undefined) return <p className="text-slate-500">Загрузка…</p>;
  if (box === null)
    return (
      <p className="text-slate-500">
        Коробка не найдена или у вас нет к ней доступа. Если вас пригласили — откройте ссылку-приглашение ещё раз.{' '}
        <Link to="/" className="text-sky-700 underline">Мои коробки</Link>
      </p>
    );

  const isAdmin = box.admin_id === user?.id;
  const me = participants.find((p) => p.user_id === user?.id);
  const budget = formatBudget(box);

  const tabs = [
    { to: '', label: 'Участники', show: true },
    { to: 'me', label: 'Моя карточка', show: !!me },
    { to: 'my', label: 'Мой подопечный', show: !!me },
    { to: 'manage', label: 'Управление', show: isAdmin },
    { to: 'draw', label: 'Жеребьёвка', show: isAdmin },
  ].filter((t) => t.show);

  const ctx: BoxContext = { box, participants, me, isAdmin, seen, reload };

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

      <AvatarContext.Provider value={animals}>
        <Outlet context={ctx} />
      </AvatarContext.Provider>
    </div>
  );
}
