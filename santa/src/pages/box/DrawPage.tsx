import { useCallback, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { getUnclaimedParticipants, runDraw, type UnclaimedParticipant } from '../../lib/draw';
import Avatar from '../../components/Avatar';
import { card, primaryBtn, secondaryBtn } from '../../components/ui';
import type { Participant } from '../../lib/types';
import { useBox } from './BoxLayout';

interface ExclusionRow {
  id: string;
  giver_id: string;
  receiver_id: string;
  mutual: boolean;
}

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
          <p className="mb-4 text-sm text-slate-500">✅ Жеребьёвка проведена. Участники уже видят, кому дарят подарок, на вкладке «Мой обмен».</p>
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

// ---------------------------------------------------------------------------

interface EditorProps {
  boxId: string;
  participants: Participant[];
  exclusions: ExclusionRow[];
  editable: boolean;
  onChange: () => void;
  onError: (msg: string) => void;
}

function ExclusionsEditor({ boxId, participants, exclusions, editable, onChange, onError }: EditorProps) {
  const [open, setOpen] = useState<string | null>(null);
  const [onlyWith, setOnlyWith] = useState(false);
  const byId = new Map(participants.map((p) => [p.id, p]));

  /** Исключения, которые касаются участника: он не дарит кому-то (или взаимно) */
  const rowsFor = (pid: string) =>
    exclusions.filter((x) => x.giver_id === pid || (x.mutual && x.receiver_id === pid));
  const withCount = participants.filter((p) => rowsFor(p.id).length > 0).length;
  const shown = onlyWith ? participants.filter((p) => rowsFor(p.id).length > 0) : participants;

  async function run(promise: PromiseLike<{ error: { message: string } | null }>) {
    const { error } = await promise;
    if (error) onError(error.message);
    else {
      onError('');
      onChange();
    }
  }

  function add(giver: string, receiver: string) {
    const reverse = exclusions.find((x) => x.giver_id === receiver && x.receiver_id === giver);
    if (reverse) {
      // Обратное правило уже есть — просто делаем его взаимным
      if (!reverse.mutual) run(supabase.from('exclusions').update({ mutual: true }).eq('id', reverse.id));
      return;
    }
    run(supabase.from('exclusions').insert({ box_id: boxId, giver_id: giver, receiver_id: receiver, mutual: true }));
  }

  return (
    <section className={card}>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold text-slate-800">Исключения</h2>
        <span className="text-xs text-slate-500">Заданы для {withCount} из {participants.length}</span>
      </div>
      <p className="mb-4 rounded-lg bg-sky-50 p-3 text-sm text-slate-600">
        ℹ️ Укажите, кто кому не должен дарить подарок, например пары или соседи. «Взаимно» значит, что и второй не дарит первому.
        {!editable && ' После жеребьёвки исключения менять нельзя.'}
      </p>
      <label className="mb-2 flex items-center gap-2 text-sm text-slate-600">
        <input type="checkbox" checked={onlyWith} onChange={(e) => setOnlyWith(e.target.checked)} />
        Показывать только с исключениями
      </label>

      <ul className="divide-y divide-slate-100">
        {shown.map((p) => {
          const rows = rowsFor(p.id);
          const isOpen = open === p.id;
          const taken = new Set(rows.map((x) => (x.giver_id === p.id ? x.receiver_id : x.giver_id)));
          const candidates = participants.filter((c) => c.id !== p.id && !taken.has(c.id));
          return (
            <li key={p.id}>
              <button onClick={() => setOpen(isOpen ? null : p.id)} className="flex w-full items-center gap-3 py-3 text-left">
                <Avatar id={p.id} size="sm" />
                <span className="flex-1">
                  <span className="block font-medium text-slate-800">{p.name}</span>
                  <span className="text-xs text-slate-500">{rows.length ? `исключений: ${rows.length}` : 'нет исключений'}</span>
                </span>
                <span className="text-slate-400">{isOpen ? '▲' : '▼'}</span>
              </button>

              {isOpen && (
                <div className="mb-3 space-y-2 rounded-xl bg-sky-50 p-4">
                  <p className="text-sm font-medium text-slate-600">Не будет дарить:</p>
                  {rows.length === 0 && <p className="text-sm text-slate-400">пока никому</p>}
                  {rows.map((x) => {
                    const own = x.giver_id === p.id;
                    const other = byId.get(own ? x.receiver_id : x.giver_id);
                    return (
                      <div key={x.id} className="flex items-center gap-3">
                        <Avatar id={other?.id ?? x.id} size="sm" />
                        <span className="flex-1 text-slate-800">{other?.name ?? '—'}</span>
                        {own ? (
                          <label className="flex items-center gap-2 text-sm text-slate-600">
                            <input
                              type="checkbox"
                              disabled={!editable}
                              checked={x.mutual}
                              onChange={(e) => run(supabase.from('exclusions').update({ mutual: e.target.checked }).eq('id', x.id))}
                            />
                            Взаимно
                          </label>
                        ) : (
                          <span className="text-xs text-slate-500">взаимно (задано у {other?.name})</span>
                        )}
                        {editable && (
                          <button
                            onClick={() => run(supabase.from('exclusions').delete().eq('id', x.id))}
                            className="rounded px-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                            title="Удалить исключение"
                          >
                            ✕
                          </button>
                        )}
                      </div>
                    );
                  })}
                  {editable && candidates.length > 0 && (
                    <select
                      value=""
                      onChange={(e) => e.target.value && add(p.id, e.target.value)}
                      className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="">+ Добавить: кому {p.name} не дарит…</option>
                      {candidates.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
