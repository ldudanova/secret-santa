import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import Avatar from '../../components/Avatar';
import { card } from '../../components/ui';
import { formatBudget, type ParticipantDetails } from '../../lib/types';
import { useBox } from './BoxLayout';

interface Assignment {
  giftee_id: string;
  seen_at: string | null;
}

/**
 * Вкладка «Мой обмен»: тот, кому я дарю.
 * До первого «Показать» подопечный спрятан, после — виден всегда (отметка хранится в базе).
 */
export default function MyExchangePage() {
  const { box, participants, me, reload } = useBox();
  const [assignment, setAssignment] = useState<Assignment | null | undefined>(undefined);
  const [details, setDetails] = useState<ParticipantDetails | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!me || box.status !== 'drawn') return;
    (async () => {
      // RLS отдаёт участнику только строку, где он Санта
      const { data, error } = await supabase.from('assignments').select('giftee_id, seen_at').eq('santa_id', me.id).maybeSingle();
      if (error) {
        setError(error.message);
        return;
      }
      const a = data as Assignment | null;
      setAssignment(a);
      if (a) {
        const d = await supabase.from('participant_details').select('*').eq('participant_id', a.giftee_id).maybeSingle();
        setDetails(d.data as ParticipantDetails | null);
      }
    })();
  }, [me, box.status]);

  if (!me) return <Navigate to={`/boxes/${box.id}`} replace />;

  async function reveal() {
    setBusy(true);
    const { error } = await supabase.rpc('mark_giftee_seen', { p_box: box.id });
    setBusy(false);
    if (error) {
      setError(error.message);
      return;
    }
    setAssignment((a) => (a ? { ...a, seen_at: new Date().toISOString() } : a));
    reload(); // чтобы у меня в списке участников появилось «знает, кому дарить»
  }

  const panel = `${card} mx-auto flex max-w-md flex-col items-center bg-gradient-to-b from-sky-50 to-white text-center`;

  if (box.status !== 'drawn') {
    return (
      <section className={panel}>
        <h2 className="text-2xl font-bold text-indigo-950">???</h2>
        <p className="mb-4 text-sm text-slate-500">Тот, кому вы дарите подарок</p>
        <span className="inline-flex h-24 w-24 items-center justify-center rounded-full bg-slate-200 text-5xl">🎁</span>
        <p className="mt-6 text-slate-500">Жеребьёвка ещё не проведена. Загляните сюда позже!</p>
      </section>
    );
  }
  if (error) return <p className={`${card} text-red-600`}>Не удалось загрузить подопечного: {error}</p>;
  if (assignment === undefined) return <p className="text-slate-500">Загрузка…</p>;

  const giftee = assignment ? participants.find((p) => p.id === assignment.giftee_id) : undefined;
  if (!giftee) return <p className={`${card} text-slate-500`}>Вы не попали в жеребьёвку. Спросите организатора.</p>;

  if (!assignment!.seen_at) {
    return (
      <section className={panel}>
        <h2 className="text-2xl font-bold text-indigo-950">???</h2>
        <p className="mb-4 text-sm text-slate-500">Тот, кому вы дарите подарок</p>
        <span className="inline-flex h-24 w-24 items-center justify-center rounded-full bg-indigo-900 text-5xl">🎁</span>
        <button
          onClick={reveal}
          disabled={busy}
          className="mt-6 w-full max-w-xs rounded-lg bg-rose-500 px-4 py-2.5 font-medium text-white hover:bg-rose-600 disabled:opacity-50"
        >
          Показать
        </button>
      </section>
    );
  }

  const budget = formatBudget(box);
  return (
    <section className={panel}>
      <h2 className="text-2xl font-bold text-indigo-950">{giftee.name}</h2>
      <p className="mb-4 text-sm text-slate-500">Тот, кому вы дарите подарок</p>
      <Avatar id={giftee.id} size="lg" />
      <dl className="mt-6 w-full space-y-4 text-left">
        {budget && <Field label="Бюджет подарка" value={budget} />}
        <Field label="Пожелания" value={details?.wishes} />
        <Field label="Адрес" value={details?.address} />
        <Field label="Телефон" value={details?.phone} />
      </dl>
    </section>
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
