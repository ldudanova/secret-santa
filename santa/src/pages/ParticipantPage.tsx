import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../auth/AuthProvider';
import type { Box, Participant, ParticipantDetails } from '../lib/types';
import MyCard from '../components/MyCard';
import { card } from '../components/ui';

/**
 * Карточка участника. Свою карточку участник редактирует,
 * организатор может посмотреть (только чтение) карточку любого участника коробки.
 */
export default function ParticipantPage() {
  const { id, pid } = useParams();
  const { user } = useAuth();
  const [box, setBox] = useState<Box | null | undefined>(undefined);
  const [participant, setParticipant] = useState<Participant | null>(null);
  const [details, setDetails] = useState<ParticipantDetails | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      supabase.from('boxes').select('*').eq('id', id!).maybeSingle(),
      supabase.from('participants').select('*').eq('id', pid!).eq('box_id', id!).maybeSingle(),
      // RLS вернёт строку, только если смотреть можно (сам участник, организатор, Санта)
      supabase.from('participant_details').select('*').eq('participant_id', pid!).maybeSingle(),
    ]).then(([b, p, d]) => {
      if (cancelled) return;
      setBox((b.data as Box | null) ?? null);
      setParticipant(p.data as Participant | null);
      setDetails(d.data as ParticipantDetails | null);
    });
    return () => {
      cancelled = true;
    };
  }, [id, pid, version]);

  const back = <Link to={`/boxes/${id}`} className="text-sm text-sky-700 hover:underline">← {box?.name ?? 'Коробка'}</Link>;

  if (box === undefined) return <p className="text-slate-500">Загрузка…</p>;
  if (!box || !participant) {
    return <div className="space-y-4">{back}<p className="text-slate-500">Участник не найден.</p></div>;
  }

  const isMe = participant.user_id === user?.id;
  const isAdmin = box.admin_id === user?.id;

  if (isMe) {
    return (
      <div className="space-y-4">
        {back}
        <MyCard me={participant} onNameChange={() => setVersion((v) => v + 1)} />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="space-y-4">
        {back}
        <p className={`${card} text-slate-500`}>Карточку участника может посмотреть только он сам и организатор.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {back}
      <section className={card}>
        <div className="mb-4 flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-sky-100 font-semibold text-sky-800">
            {participant.name.slice(0, 1).toUpperCase()}
          </span>
          <div>
            <h1 className="text-xl font-semibold text-slate-800">{participant.name}</h1>
            {!participant.user_id && <p className="text-sm text-slate-500">Ещё не зарегистрировался — карточка пока пустая.</p>}
          </div>
        </div>
        <dl className="space-y-4">
          <Field label="Пожелания" value={details?.wishes} multiline />
          <Field label="Адрес" value={details?.address} multiline />
          <Field label="Телефон" value={details?.phone} />
        </dl>
        <p className="mt-6 text-xs text-slate-400">Вы видите эту карточку как организатор. Изменить её может только сам участник.</p>
      </section>
    </div>
  );
}

function Field({ label, value, multiline }: { label: string; value: string | null | undefined; multiline?: boolean }) {
  return (
    <div>
      <dt className="text-sm font-medium text-slate-500">{label}</dt>
      <dd className={`mt-0.5 text-slate-800 ${multiline ? 'whitespace-pre-wrap' : ''}`}>
        {value || <span className="text-slate-400">не указано</span>}
      </dd>
    </div>
  );
}
