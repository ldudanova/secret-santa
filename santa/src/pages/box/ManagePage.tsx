import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../auth/AuthProvider';
import Avatar from '../../components/Avatar';
import InviteLink from '../../components/InviteLink';
import { card, inputCls, primaryBtn } from '../../components/ui';
import type { Participant } from '../../lib/types';
import { useBox } from './BoxLayout';

/** Вкладка «Управление» (только организатор): приглашение, добавление участников, таблица */
export default function ManagePage() {
  const { box, participants, isAdmin, seen, reload } = useBox();
  const { user } = useAuth();
  const [filled, setFilled] = useState<Set<string>>(new Set());
  const [giftees, setGiftees] = useState<Map<string, string>>(new Map());
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const editable = box.status === 'draft';

  useEffect(() => {
    if (!isAdmin) return;
    const ids = participants.map((p) => p.id);
    Promise.all([
      supabase.from('participant_details').select('participant_id, wishes').in('participant_id', ids),
      supabase.from('assignments').select('santa_id, giftee_id').eq('box_id', box.id),
    ]).then(([d, a]) => {
      setFilled(new Set((d.data ?? []).filter((r) => r.wishes).map((r) => r.participant_id as string)));
      setGiftees(new Map((a.data ?? []).map((r) => [r.santa_id as string, r.giftee_id as string])));
    });
  }, [isAdmin, participants, box.id]);

  if (!isAdmin) return <Navigate to=".." relative="path" replace />;

  const byId = new Map(participants.map((p) => [p.id, p]));

  async function add(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    if (participants.some((p) => p.name.toLowerCase() === trimmed.toLowerCase())) {
      setError('Участник с таким именем уже есть');
      return;
    }
    setError('');
    const { error } = await supabase.from('participants').insert({ box_id: box.id, name: trimmed });
    if (error) setError(error.message);
    else {
      setName('');
      reload();
    }
  }

  async function remove(p: Participant) {
    const text = p.user_id === user?.id
      ? 'Удалить вашу карточку? Вы перестанете участвовать в игре (но останетесь организатором).'
      : p.user_id
        ? `${p.name} уже зарегистрировался. Удалить его из коробки?`
        : `Удалить «${p.name}»?`;
    if (!window.confirm(text)) return;
    const { error } = await supabase.from('participants').delete().eq('id', p.id);
    if (error) setError(error.message);
    else reload();
  }

  function toggleReveal(id: string) {
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const th = 'px-3 py-2 text-left text-xs font-medium uppercase tracking-wide text-slate-500';
  const td = 'px-3 py-3 align-middle';

  return (
    <div className="space-y-6">
      {editable && <InviteLink code={box.invite_code} />}

      <section className={card}>
        <h2 className="mb-1 text-lg font-semibold text-slate-800">Участники ({participants.length})</h2>
        {editable && (
          <form onSubmit={add} className="my-4 flex gap-2">
            <input className={inputCls} placeholder="Имя нового участника" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
            <button disabled={!name.trim()} className={`${primaryBtn} shrink-0`}>Добавить</button>
          </form>
        )}
        {error && <p className="mb-3 text-sm text-red-600">{error}</p>}

        <div className="-mx-6 overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-y border-slate-100 bg-slate-50">
              <tr>
                <th className={`${th} pl-6`}>#</th>
                <th className={th}>Участник</th>
                <th className={th}>Регистрация</th>
                <th className={th}>Карточка</th>
                <th className={th}>Подопечный</th>
                <th className={th}>Просмотрен</th>
                <th className={`${th} pr-6 text-right`}>Действия</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {participants.map((p, i) => {
                const gifteeId = giftees.get(p.id);
                const giftee = gifteeId ? byId.get(gifteeId) : undefined;
                return (
                  <tr key={p.id}>
                    <td className={`${td} pl-6 text-slate-400`}>{i + 1}</td>
                    <td className={td}>
                      <div className="flex items-center gap-3">
                        <Avatar id={p.id} size="sm" />
                        <span className="font-medium text-slate-800">
                          {p.name}
                          {p.user_id === user?.id && <span className="ml-1 text-xs font-normal text-slate-400">это вы</span>}
                        </span>
                      </div>
                    </td>
                    <td className={td}>
                      {p.user_id ? <span className="text-emerald-700">✓ да</span> : <span className="text-amber-700">ещё нет</span>}
                    </td>
                    <td className={td}>
                      {filled.has(p.id) ? <span className="text-emerald-700">Заполнена</span> : <span className="text-slate-400">Пустая</span>}
                    </td>
                    <td className={td}>
                      {!giftee ? (
                        <span className="text-slate-400">—</span>
                      ) : (
                        <button onClick={() => toggleReveal(p.id)} className="flex items-center gap-2 text-slate-700 hover:text-sky-700" title="Показать / скрыть">
                          {revealed.has(p.id) ? (
                            <><Avatar id={giftee.id} size="sm" /> {giftee.name} <span className="text-slate-400">🙈</span></>
                          ) : (
                            <span className="text-slate-500">скрыт 👁</span>
                          )}
                        </button>
                      )}
                    </td>
                    <td className={td}>
                      {!giftee ? <span className="text-slate-400">—</span> : seen.has(p.id) ? <span className="text-emerald-700">✓ да</span> : <span className="text-slate-400">нет</span>}
                    </td>
                    <td className={`${td} pr-6 text-right whitespace-nowrap`}>
                      <Link to={`../p/${p.id}`} relative="path" className="rounded px-2 py-1 text-sky-700 hover:bg-sky-50">Карточка</Link>
                      {editable && (
                        <button onClick={() => remove(p)} className="ml-1 rounded px-2 py-1 text-slate-400 hover:bg-red-50 hover:text-red-600" title="Удалить">✕</button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {box.status === 'drawn' && (
          <p className="mt-3 text-xs text-slate-500">Подопечные скрыты, чтобы вы случайно не узнали своего Санту. Нажмите, чтобы показать.</p>
        )}
      </section>
    </div>
  );
}
