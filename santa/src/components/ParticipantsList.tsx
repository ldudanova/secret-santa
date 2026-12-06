import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import type { Box, Participant } from '../lib/types';
import { card, inputCls, primaryBtn } from './ui';

interface Props {
  box: Box;
  participants: Participant[];
  isAdmin: boolean;
  myId: string | undefined;
  onChange: () => void;
}

export default function ParticipantsList({ box, participants, isAdmin, myId, onChange }: Props) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const editable = isAdmin && box.status === 'draft';
  const unclaimed = participants.filter((p) => !p.user_id).length;

  async function add(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    if (participants.some((p) => p.name.toLowerCase() === trimmed.toLowerCase())) {
      setError('Участник с таким именем уже есть');
      return;
    }
    setBusy(true);
    setError('');
    const { error } = await supabase.from('participants').insert({ box_id: box.id, name: trimmed });
    setBusy(false);
    if (error) setError(error.message);
    else {
      setName('');
      onChange();
    }
  }

  async function remove(p: Participant) {
    const text = p.user_id === myId
      ? 'Удалить вашу карточку? Вы перестанете участвовать в игре (но останетесь организатором).'
      : p.user_id
        ? `${p.name} уже зарегистрировался. Удалить его из коробки?`
        : `Удалить «${p.name}»?`;
    if (!window.confirm(text)) return;
    setError('');
    const { error } = await supabase.from('participants').delete().eq('id', p.id);
    if (error) setError(error.message);
    else onChange();
  }

  return (
    <section className={card}>
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-slate-800">Участники ({participants.length})</h2>
        {unclaimed > 0 && (
          <span className="text-xs text-slate-500">не зарегистрировались: {unclaimed}</span>
        )}
      </div>

      {participants.length === 0 ? (
        <p className="text-sm text-slate-500">Пока никого нет.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {participants.map((p) => {
            // Свою карточку открывает каждый, чужие — только организатор
            const canOpen = isAdmin || p.user_id === myId;
            const content = (
              <>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sky-100 text-sm font-semibold text-sky-800">
                  {p.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="text-slate-800">
                  {p.name}
                  {p.user_id === myId && <span className="ml-1 text-slate-400">(вы)</span>}
                  {p.user_id === box.admin_id && (
                    <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">организатор</span>
                  )}
                </span>
                {!p.user_id && (
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500">
                    ещё не зарегистрировался
                  </span>
                )}
                {canOpen && <span className="ml-auto pl-2 text-slate-300 group-hover:text-sky-600">›</span>}
              </>
            );
            return (
            <li key={p.id} className="flex items-center justify-between gap-2">
              {canOpen ? (
                <Link
                  to={`/boxes/${box.id}/p/${p.id}`}
                  className="group -mx-2 flex flex-1 items-center gap-3 rounded-lg px-2 py-2 hover:bg-sky-50"
                >
                  {content}
                </Link>
              ) : (
                <div className="flex flex-1 items-center gap-3 py-2">{content}</div>
              )}
              {editable && (
                <button
                  onClick={() => remove(p)}
                  title="Удалить"
                  className="rounded px-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                >
                  ✕
                </button>
              )}
            </li>
            );
          })}
        </ul>
      )}

      {editable && (
        <form onSubmit={add} className="mt-4 flex gap-2">
          <input
            className={inputCls}
            placeholder="Имя участника"
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <button disabled={busy || !name.trim()} className={`${primaryBtn} shrink-0`}>
            Добавить
          </button>
        </form>
      )}
      {editable && (
        <p className="mt-2 text-xs text-slate-500">
          Добавьте имена заранее: по ссылке-приглашению человек выберет себя из списка.
        </p>
      )}
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </section>
  );
}
