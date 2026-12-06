import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import Avatar from '../../components/Avatar';
import { card } from '../../components/ui';
import { formatBudget, type ParticipantDetails } from '../../lib/types';
import { useBox } from './BoxLayout';

/** Вкладка «Мой обмен»: моя карточка и тот, кому я дарю */
export default function MyExchangePage() {
  const { box, participants, me } = useBox();
  const [gifteeId, setGifteeId] = useState<string | null | undefined>(undefined);
  const [details, setDetails] = useState<ParticipantDetails | null>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (!me || box.status !== 'drawn') return;
    (async () => {
      // RLS отдаёт участнику только строку, где он Санта
      const { data } = await supabase.from('assignments').select('giftee_id').eq('santa_id', me.id).maybeSingle();
      const gid = (data?.giftee_id as string | undefined) ?? null;
      setGifteeId(gid);
      if (gid) {
        const d = await supabase.from('participant_details').select('*').eq('participant_id', gid).maybeSingle();
        setDetails(d.data as ParticipantDetails | null);
      }
    })();
  }, [me, box.status]);

  if (!me) return <Navigate to={`/boxes/${box.id}`} replace />;

  const giftee = gifteeId ? participants.find((p) => p.id === gifteeId) : undefined;
  const budget = formatBudget(box);
  const panel = `${card} flex flex-col items-center text-center bg-gradient-to-b from-sky-50 to-white`;

  return (
    <div className="grid items-start gap-6 md:grid-cols-2">
      <section className={panel}>
        <h2 className="text-2xl font-bold text-indigo-950">{me.name}</h2>
        <p className="mb-4 text-sm text-slate-500">Ваши данные анкеты</p>
        <Avatar id={me.id} size="lg" />
        <Link to={`/boxes/${box.id}/p/${me.id}`} className="mt-6 w-full max-w-xs rounded-lg bg-indigo-700 px-4 py-2.5 font-medium text-white hover:bg-indigo-800">
          Моя карточка
        </Link>
      </section>

      <section className={panel}>
        {box.status !== 'drawn' ? (
          <>
            <h2 className="text-2xl font-bold text-indigo-950">???</h2>
            <p className="mb-4 text-sm text-slate-500">Тот, кому вы дарите подарок</p>
            <span className="inline-flex h-24 w-24 items-center justify-center rounded-full bg-slate-200 text-5xl">🎁</span>
            <p className="mt-6 text-slate-500">Жеребьёвка ещё не проведена. Загляните сюда позже!</p>
          </>
        ) : gifteeId === undefined ? (
          <p className="text-slate-500">Загрузка…</p>
        ) : !giftee ? (
          <p className="text-slate-500">Вы не попали в жеребьёвку. Спросите организатора.</p>
        ) : (
          <>
            <h2 className="text-2xl font-bold text-indigo-950">{shown ? giftee.name : '???'}</h2>
            <p className="mb-4 text-sm text-slate-500">Тот, кому вы дарите подарок</p>
            {shown ? <Avatar id={giftee.id} size="lg" /> : <span className="inline-flex h-24 w-24 items-center justify-center rounded-full bg-indigo-900 text-5xl">🎁</span>}
            {!shown ? (
              <button onClick={() => setShown(true)} className="mt-6 w-full max-w-xs rounded-lg bg-rose-500 px-4 py-2.5 font-medium text-white hover:bg-rose-600">
                Показать
              </button>
            ) : (
              <dl className="mt-6 w-full space-y-4 text-left">
                {budget && <Field label="Бюджет подарка" value={budget} />}
                <Field label="Пожелания" value={details?.wishes} />
                <Field label="Адрес" value={details?.address} />
                <Field label="Телефон" value={details?.phone} />
              </dl>
            )}
          </>
        )}
      </section>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div>
      <dt className="text-sm font-medium text-slate-500">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-wrap text-slate-800">{value || <span className="text-slate-400">не указано</span>}</dd>
    </div>
  );
}
