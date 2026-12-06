import { useCallback, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { getUnclaimedParticipants, runDraw, type UnclaimedParticipant } from '../../lib/draw';
import ExclusionsEditor, { type ExclusionRow } from '../../components/ExclusionsEditor';
import { card, primaryBtn, secondaryBtn } from '../../components/ui';
import { useBox } from './BoxLayout';

/** Вкладка «Жеребьёвка» (только организатор): исключения и запуск */
export default function DrawPage() {
  const { box, participants, isAdmin, reload } = useBox();
  const [exclusions, setExclusions] = useState<ExclusionRow[]>([]);
  const [version, setVersion] = useState(0);
  const reloadExclusions = useCallback(() => setVersion((v) => v + 1), []);
  const [error, setError] = useState('');

  useEffect(() => {
    supabase
      .from('exclusions')
      .select('id, giver_id, receiver_id, mutual')
      .eq('box_id', box.id)
      .then(({ data, error }) => {
        if (error) setError(error.message);
        else setExclusions((data ?? []) as ExclusionRow[]);
      });
  }, [box.id, version]);

  if (!isAdmin) return <Navigate to={`/boxes/${box.id}`} replace />;

  return (
    <div className="space-y-6">
      <DrawPanel boxId={box.id} drawn={box.status === 'drawn'} count={participants.length} onDone={reload} />
      <ExclusionsEditor
        boxId={box.id}
        participants={participants}
        exclusions={exclusions}
        editable={box.status === 'draft'}
        onChange={reloadExclusions}
        onError={setError}
      />
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  );
}

// ---------------------------------------------------------------------------

function DrawPanel({ boxId, drawn, count, onDone }: { boxId: string; drawn: boolean; count: number; onDone: () => void }) {
  const [unclaimed, setUnclaimed] = useState<UnclaimedParticipant[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function start() {
    setError('');
    setBusy(true);
    try {
      const list = await getUnclaimedParticipants(boxId);
      if (list.length > 0) {
        setUnclaimed(list); // покажем предупреждение и дождёмся решения
        return;
      }
      if (!window.confirm('Провести жеребьёвку? После неё нельзя будет добавлять участников и менять исключения (пока не отмените жеребьёвку).')) return;
      await runDraw(boxId);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function proceedDroppingUnclaimed() {
    setError('');
    setBusy(true);
    try {
      await runDraw(boxId, { dropUnclaimed: true });
      setUnclaimed(null);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function reset() {
    if (!window.confirm('Отменить жеребьёвку? Все пары удалятся, потом можно будет провести её заново.')) return;
    setError('');
    const { error } = await supabase.rpc('reset_draw', { p_box: boxId });
    if (error) setError(error.message);
    else onDone();
  }

  return (
    <section className={card}>
      <h2 className="mb-1 text-lg font-semibold text-slate-800">Жеребьёвка</h2>
      {drawn ? (
        <>
          <p className="mb-4 text-sm text-slate-500">✅ Жеребьёвка проведена. Участники уже видят, кому дарят подарок, на вкладке «Мой подопечный».</p>
          <button onClick={reset} className={secondaryBtn}>Отменить жеребьёвку</button>
        </>
      ) : unclaimed ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
          <p className="font-medium text-amber-900">Не все участники зарегистрировались</p>
          <p className="mt-1 text-sm text-amber-800">
            Ещё не заняли свои карточки: <b>{unclaimed.map((u) => u.name).join(', ')}</b>.
            Если продолжить, эти карточки будут удалены, и они не попадут в игру.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button onClick={() => setUnclaimed(null)} className={secondaryBtn}>Подождать</button>
            <button onClick={proceedDroppingUnclaimed} disabled={busy} className={primaryBtn}>
              {busy ? 'Проводим…' : 'Удалить их и провести жеребьёвку'}
            </button>
          </div>
        </div>
      ) : (
        <>
          <p className="mb-4 text-sm text-slate-500">
            Все участники встанут в один круг: каждый дарит следующему, с учётом исключений ниже. Нужно минимум 3 участника.
          </p>
          <button onClick={start} disabled={busy || count < 3} className={primaryBtn}>
            {busy ? 'Проводим…' : '🎲 Провести жеребьёвку'}
          </button>
        </>
      )}
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
    </section>
  );
}
