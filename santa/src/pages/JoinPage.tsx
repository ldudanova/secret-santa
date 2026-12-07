import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { friendlyError } from '../lib/errors';
import { displayName, useAuth } from '../auth/AuthProvider';
import type { InviteInfo } from '../lib/types';
import { card, inputCls, primaryBtn } from '../components/ui';

const NEW = 'new';

export default function JoinPage() {
  const { code } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [info, setInfo] = useState<InviteInfo | null | undefined>(undefined);
  const [alreadyIn, setAlreadyIn] = useState(false);
  const [choice, setChoice] = useState<string>('');
  const [name, setName] = useState(displayName(user));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.rpc('get_box_by_invite', { p_code: code });
      if (error) {
        setError(error.message);
        setInfo(null);
        return;
      }
      const box = data as InviteInfo | null;
      if (box) {
        // Уже участник или организатор этой коробки? Тогда сразу на её страницу
        const { data: mine } = await supabase.from('boxes').select('id').eq('id', box.id).maybeSingle();
        if (mine) setAlreadyIn(true);
        setChoice(box.free_participants.length > 0 ? '' : NEW);
      }
      setInfo(box);
    })();
  }, [code]);

  async function join(e: FormEvent) {
    e.preventDefault();
    if (!info) return;
    setBusy(true);
    setError('');
    const { error } = await supabase.rpc(
      'join_box',
      choice === NEW ? { p_code: code, p_name: name } : { p_code: code, p_participant_id: choice },
    );
    setBusy(false);
    if (error) setError(friendlyError(error));
    // Первый вход в коробку — сразу на свою карточку, чтобы заполнить пожелания
    else navigate(`/boxes/${info.id}/me`, { replace: true });
  }

  if (info === undefined) return <p className="text-slate-500">Загрузка…</p>;
  if (alreadyIn && info) return <Navigate to={`/boxes/${info.id}`} replace />;

  if (info === null) {
    return (
      <div className={`${card} mx-auto max-w-lg text-center`}>
        <p className="mb-2 text-4xl">🤔</p>
        <p className="text-slate-700">Приглашение не найдено. Проверьте ссылку или попросите организатора прислать её ещё раз.</p>
        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        <Link to="/" className="mt-4 inline-block text-sky-700 hover:underline">На главную</Link>
      </div>
    );
  }

  if (info.status === 'drawn') {
    return (
      <div className={`${card} mx-auto max-w-lg text-center`}>
        <p className="mb-2 text-4xl">🎁</p>
        <p className="text-slate-700">В коробке «{info.name}» жеребьёвка уже проведена, присоединиться нельзя.</p>
        <Link to="/" className="mt-4 inline-block text-sky-700 hover:underline">На главную</Link>
      </div>
    );
  }

  const free = info.free_participants;

  return (
    <div className={`${card} mx-auto max-w-lg`}>
      <p className="mb-1 text-sm text-slate-500">Вас пригласили в коробку</p>
      <h1 className="mb-6 text-2xl font-bold text-slate-800">🎁 {info.name}</h1>

      <form onSubmit={join} className="space-y-4">
        {free.length > 0 && (
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium text-slate-700">Найдите себя в списке</legend>
            {free.map((p) => (
              <label
                key={p.id}
                className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 ${choice === p.id ? 'border-sky-500 bg-sky-50' : 'border-slate-200 hover:bg-slate-50'}`}
              >
                <input type="radio" name="who" checked={choice === p.id} onChange={() => setChoice(p.id)} />
                {p.name}
              </label>
            ))}
            <label
              className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 ${choice === NEW ? 'border-sky-500 bg-sky-50' : 'border-slate-200 hover:bg-slate-50'}`}
            >
              <input type="radio" name="who" checked={choice === NEW} onChange={() => setChoice(NEW)} />
              Меня нет в списке
            </label>
          </fieldset>
        )}

        {choice === NEW && (
          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">Ваше имя</span>
            <input required maxLength={60} className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
        )}

        {error && <p className="text-sm text-red-600">{error}</p>}

        <button disabled={busy || !choice || (choice === NEW && !name.trim())} className={`${primaryBtn} w-full`}>
          {busy ? 'Присоединяемся…' : 'Присоединиться'}
        </button>
      </form>
    </div>
  );
}
