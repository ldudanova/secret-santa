import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { friendlyError } from '../lib/errors';

/** «Выйти из коробки»: участник сам удаляет свою карточку (только до жеребьёвки) */
export default function LeaveBox({
  boxId,
  drawn,
  isAdmin,
  onLeft,
}: {
  boxId: string;
  drawn: boolean;
  isAdmin: boolean;
  /** Организатор остаётся в коробке — нужно перечитать участников */
  onLeft: () => void;
}) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (drawn) {
    return (
      <p className="px-1 text-sm text-slate-400">
        Жеребьёвка уже проведена, поэтому выйти из коробки самостоятельно нельзя. Попроси организатора отменить жеребьёвку.
      </p>
    );
  }

  async function leave() {
    const text = isAdmin
      ? 'Выйти из игры? Твоя карточка с пожеланиями удалится, но ты останешься организатором коробки.'
      : 'Выйти из коробки? Твоя карточка с пожеланиями удалится, а коробка пропадёт из твоего списка. Вернуться можно по ссылке-приглашению, пока не прошла жеребьёвка.';
    if (!window.confirm(text)) return;
    setBusy(true);
    setError('');
    const { error } = await supabase.rpc('leave_box', { p_box: boxId });
    setBusy(false);
    if (error) {
      setError(friendlyError(error));
      return;
    }
    if (isAdmin) {
      navigate(`/boxes/${boxId}`, { replace: true });
      onLeft();
    } else {
      navigate('/', { replace: true });
    }
  }

  return (
    <div className="px-1">
      <button onClick={leave} disabled={busy} className="text-sm text-red-600 hover:underline disabled:opacity-50">
        {busy ? 'Выходим…' : isAdmin ? 'Выйти из игры (остаться организатором)' : 'Выйти из коробки'}
      </button>
      {error && <p className="mt-1 text-sm text-red-600">{error}</p>}
    </div>
  );
}
