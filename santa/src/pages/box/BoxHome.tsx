import { useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { displayName, useAuth } from '../../auth/AuthProvider';
import Avatar from '../../components/Avatar';
import TelegramConnect from '../../components/TelegramConnect';
import { card, inputCls, primaryBtn } from '../../components/ui';
import type { Participant } from '../../lib/types';
import { useBox } from './BoxLayout';

/** Вкладка «Участники»: сетка карточек */
export default function BoxHome() {
  const { box, participants, me, isAdmin, seen, reload } = useBox();
  const { user } = useAuth();

  function subtitle(p: Participant) {
    if (!p.user_id) return 'ещё не зарегистрировался';
    if (box.status === 'drawn') return seen.has(p.id) ? 'знает, кому дарить' : 'ещё не посмотрел подопечного';
    return 'ждёт жеребьёвки';
  }

  return (
    <div className="space-y-6">
      {me && (
        <Link
          to={box.status === 'drawn' ? 'my' : 'me'}
          className="flex items-center justify-between gap-3 rounded-2xl bg-sky-600 px-6 py-4 text-white shadow-sm hover:bg-sky-700"
        >
          <span>
            <span className="block font-semibold">
              {box.status === 'drawn' ? 'Узнать, кому я дарю' : 'Заполнить мою карточку'}
            </span>
            <span className="text-sm text-sky-100">
              {box.status === 'drawn' ? 'Жеребьёвка проведена — ваш подопечный ждёт' : 'Пожелания, адрес и телефон для вашего Санты'}
            </span>
          </span>
          <span className="text-2xl">→</span>
        </Link>
      )}

      {me && <TelegramConnect compact />}

      {isAdmin && !me && box.status === 'draft' && (
        <AdminJoin inviteCode={box.invite_code} defaultName={displayName(user)} onJoined={reload} />
      )}

      <section>
        <h2 className="mb-3 text-lg font-semibold text-slate-800">Участники ({participants.length})</h2>
        {participants.length === 0 ? (
          <p className={`${card} text-slate-500`}>
            Пока никого нет.{isAdmin && ' Добавьте участников или отправьте ссылку-приглашение на вкладке «Управление».'}
          </p>
        ) : (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {participants.map((p) => {
              const canOpen = isAdmin || p.user_id === user?.id;
              const inner = (
                <>
                  <Avatar id={p.id} />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-indigo-950">
                      {p.name}
                      {p.user_id === user?.id && <span className="ml-1 font-normal text-slate-400">(вы)</span>}
                    </span>
                    <span className={`block text-sm ${p.user_id ? 'text-slate-500' : 'text-amber-700'}`}>{subtitle(p)}</span>
                  </span>
                  {box.status === 'drawn' && seen.has(p.id) && (
                    <span className="pointer-events-none absolute bottom-2 right-3 text-xl opacity-30" title="Знает, кому дарить">🎁</span>
                  )}
                </>
              );
              const cls = 'relative flex items-center gap-4 rounded-2xl bg-white p-5 shadow-sm';
              return (
                <li key={p.id}>
                  {canOpen ? (
                    <Link to={`p/${p.id}`} className={`${cls} transition hover:-translate-y-0.5 hover:shadow-md`}>{inner}</Link>
                  ) : (
                    <div className={cls}>{inner}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

/** Организатор, который сначала не участвовал, может присоединиться к игре до жеребьёвки */
function AdminJoin({ inviteCode, defaultName, onJoined }: { inviteCode: string; defaultName: string; onJoined: () => void }) {
  const [name, setName] = useState(defaultName);
  const [error, setError] = useState('');

  async function join() {
    setError('');
    const { error } = await supabase.rpc('join_box', { p_code: inviteCode, p_name: name });
    if (error) setError(error.message);
    else onJoined();
  }

  return (
    <section className={card}>
      <h2 className="mb-1 text-lg font-semibold text-slate-800">Вы не участвуете в игре</h2>
      <p className="mb-3 text-sm text-slate-500">Передумали? Можно присоединиться до жеребьёвки.</p>
      <div className="flex gap-2">
        <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ваше имя" />
        <button onClick={join} disabled={!name.trim()} className={`${primaryBtn} shrink-0`}>Участвовать</button>
      </div>
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </section>
  );
}
