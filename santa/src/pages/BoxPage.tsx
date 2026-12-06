import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { displayName, useAuth } from '../auth/AuthProvider';
import { formatBudget, type Box, type Participant } from '../lib/types';
import ParticipantsList from '../components/ParticipantsList';
import InviteLink from '../components/InviteLink';
import { card, inputCls, primaryBtn } from '../components/ui';

export default function BoxPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [box, setBox] = useState<Box | null | undefined>(undefined);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [error, setError] = useState('');

  // Увеличиваем version, чтобы перечитать данные (после добавления участника и т.п.)
  const [version, setVersion] = useState(0);
  const load = useCallback(() => setVersion((v) => v + 1), []);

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

      {me && (
        <Link
          to={`/boxes/${box.id}/p/${me.id}`}
          className="flex items-center justify-between gap-3 rounded-2xl bg-sky-600 px-6 py-4 text-white shadow-sm hover:bg-sky-700"
        >
          <span>
            <span className="block font-semibold">Моя карточка</span>
            <span className="text-sm text-sky-100">Пожелания, адрес и телефон для вашего Санты</span>
          </span>
          <span className="text-2xl">→</span>
        </Link>
      )}

      <ParticipantsList
        box={box}
        participants={participants}
        isAdmin={isAdmin}
        myId={user?.id}
        onChange={load}
      />

      {isAdmin && box.status === 'draft' && <InviteLink code={box.invite_code} />}

      {isAdmin && !me && box.status === 'draft' && (
        <AdminJoin inviteCode={box.invite_code} defaultName={displayName(user)} onJoined={load} />
      )}
    </div>
  );
}

/** Админ, который сначала не участвовал, может присоединиться к игре до жеребьёвки */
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
