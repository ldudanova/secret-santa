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
  /** Группы карточек с общим Telegram (скорее всего, один человек с двумя аккаунтами) */
  sharedTelegram: string[][];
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
  const [sharedTelegram, setSharedTelegram] = useState<string[][]>([]);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      supabase.from('boxes').select('*').eq('id', id!).maybeSingle(),
      supabase.from('participants').select('*').eq('box_id', id!).order('created_at'),
      supabase.rpc('box_seen_status', { p_box: id }),
      supabase.rpc('box_shared_telegram', { p_box: id }),
    ]).then(([boxRes, partRes, seenRes, sharedRes]) => {
      if (cancelled) return;
      if (boxRes.error || partRes.error) {
        setError((boxRes.error ?? partRes.error)!.message);
        return;
      }
      setBox(boxRes.data as Box | null);
      setParticipants((partRes.data ?? []) as Participant[]);
      const rows = (seenRes.data ?? []) as { participant_id: string; seen: boolean }[];
      setSeen(new Set(rows.filter((r) => r.seen).map((r) => r.participant_id)));
      // Ошибку не показываем: если миграция 007 ещё не запущена, просто нет предупреждений
      const groups = new Map<number, string[]>();
      for (const r of (sharedRes.data ?? []) as { participant_id: string; group_no: number }[]) {
        groups.set(r.group_no, [...(groups.get(r.group_no) ?? []), r.participant_id]);
      }
      setSharedTelegram([...groups.values()]);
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

  const ctx: BoxContext = { box, participants, me, isAdmin, seen, reload, sharedTelegram };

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

      <SharedTelegramWarning groups={sharedTelegram} participants={participants} me={me} isAdmin={isAdmin} />

      <AvatarContext.Provider value={animals}>
        <Outlet context={ctx} />
      </AvatarContext.Provider>
    </div>
  );
}

/**
 * Две карточки одной коробки подключены к одному Telegram — почти наверняка это один человек
 * с двумя аккаунтами (например, вошёл через почту и через Telegram). Ему достанутся два подопечных.
 */
function SharedTelegramWarning({
  groups,
  participants,
  me,
  isAdmin,
}: {
  groups: string[][];
  participants: Participant[];
  me: Participant | undefined;
  isAdmin: boolean;
}) {
  if (groups.length === 0) return null;
  const nameOf = (id: string) => participants.find((p) => p.id === id)?.name ?? '?';
  const list = (ids: string[]) => ids.map((id) => `«${nameOf(id)}»`).join(' и ');

  return (
    <div className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 sm:px-6">
      {groups.map((ids) => {
        const mine = !!me && ids.includes(me.id);
        return (
          <p key={ids.join()}>
            ⚠️{' '}
            {mine ? (
              <>
                Похоже, вы участвуете в этой коробке дважды: {list(ids)} подключены к вашему Telegram (вторая карточка — с
                другого вашего аккаунта). Так вам достанутся два подопечных.{' '}
                {isAdmin ? 'Удалите лишнюю карточку на вкладке «Управление».' : 'Попросите организатора удалить лишнюю карточку.'}
              </>
            ) : (
              <>
                Похоже, {list(ids)} — один и тот же человек: эти карточки подключены к одному Telegram. Если это так, удалите
                лишнюю на вкладке «Управление», иначе ему достанутся два подопечных.
              </>
            )}
          </p>
        );
      })}
    </div>
  );
}
