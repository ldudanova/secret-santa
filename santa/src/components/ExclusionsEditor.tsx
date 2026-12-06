import { useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Participant } from '../lib/types';
import Avatar from './Avatar';
import Toggle from './Toggle';
import Checkbox from './Checkbox';
import { ChevronIcon, CloseIcon, PencilIcon } from './icons';
import { card, primaryBtn, secondaryBtn } from './ui';

export interface ExclusionRow {
  id: string;
  giver_id: string;
  receiver_id: string;
  mutual: boolean;
}

interface Props {
  boxId: string;
  participants: Participant[];
  exclusions: ExclusionRow[];
  editable: boolean;
  onChange: () => void;
  onError: (msg: string) => void;
}

/** Состояние строки в режиме редактирования: исключён ли участник и взаимно ли */
type Draft = Map<string, { checked: boolean; mutual: boolean }>;

type DbResult = PromiseLike<{ error: { message: string } | null }>;

/** Исключения: кто кому не дарит. Список участников-аккордеон, у каждого режим «Изменить → Сохранить». */
export default function ExclusionsEditor({ boxId, participants, exclusions, editable, onChange, onError }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ pid: string; draft: Draft } | null>(null);
  const [onlyWith, setOnlyWith] = useState(false);
  const [saving, setSaving] = useState(false);
  const byId = new Map(participants.map((p) => [p.id, p]));

  const own = (x: string, y: string) => exclusions.find((e) => e.giver_id === x && e.receiver_id === y);
  /** Правила, которые касаются участника: он не дарит кому-то (своё) или взаимное правило другого */
  const rowsFor = (pid: string) => exclusions.filter((e) => e.giver_id === pid || (e.mutual && e.receiver_id === pid));
  const withCount = participants.filter((p) => rowsFor(p.id).length > 0).length;
  const shown = onlyWith ? participants.filter((p) => rowsFor(p.id).length > 0) : participants;

  async function run(ops: DbResult[]) {
    for (const op of ops) {
      const { error } = await op;
      if (error) {
        onError(error.message);
        onChange();
        return false;
      }
    }
    onError('');
    onChange();
    return true;
  }

  function startEdit(pid: string) {
    const draft: Draft = new Map();
    for (const p of participants) {
      if (p.id === pid) continue;
      const o = own(pid, p.id);
      const r = own(p.id, pid);
      const viaReverse = !!r?.mutual;
      draft.set(p.id, { checked: !!o || viaReverse, mutual: o ? o.mutual : true });
    }
    setEditing({ pid, draft });
  }

  function updateDraft(other: string, patch: Partial<{ checked: boolean; mutual: boolean }>) {
    setEditing((e) => {
      if (!e) return e;
      const draft = new Map(e.draft);
      draft.set(other, { ...draft.get(other)!, ...patch });
      return { ...e, draft };
    });
  }

  /** Сравниваем черновик с базой и отправляем только изменения */
  async function save() {
    if (!editing) return;
    const x = editing.pid;
    const ops: DbResult[] = [];
    const table = () => supabase.from('exclusions');

    for (const [y, want] of editing.draft) {
      const o = own(x, y);
      const r = own(y, x);
      if (!want.checked) {
        if (o) ops.push(table().delete().eq('id', o.id));
        // Взаимное правило другого участника: он по-прежнему не дарит нам, но мы ему можем
        if (r?.mutual) ops.push(table().update({ mutual: false }).eq('id', r.id));
      } else if (o) {
        if (o.mutual !== want.mutual) ops.push(table().update({ mutual: want.mutual }).eq('id', o.id));
      } else if (r) {
        if (want.mutual) {
          if (!r.mutual) ops.push(table().update({ mutual: true }).eq('id', r.id));
        } else {
          if (r.mutual) ops.push(table().update({ mutual: false }).eq('id', r.id));
          ops.push(table().insert({ box_id: boxId, giver_id: x, receiver_id: y, mutual: false }));
        }
      } else {
        ops.push(table().insert({ box_id: boxId, giver_id: x, receiver_id: y, mutual: want.mutual }));
      }
    }

    setSaving(true);
    const ok = await run(ops);
    setSaving(false);
    if (ok) setEditing(null);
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
      <Checkbox checked={onlyWith} onChange={setOnlyWith} className="mb-2 text-sm text-slate-600">
        Показывать только с исключениями
      </Checkbox>

      <ul className="divide-y divide-slate-100">
        {shown.map((p) => {
          const rows = rowsFor(p.id);
          const isOpen = open === p.id;
          const isEditing = editing?.pid === p.id;
          return (
            <li key={p.id}>
              <button
                onClick={() => {
                  setOpen(isOpen ? null : p.id);
                  if (isEditing) setEditing(null);
                }}
                className="flex w-full items-center gap-2 py-3 text-left sm:gap-3"
              >
                <Avatar id={p.id} size="sm" />
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-medium text-slate-800">{p.name}</span>
                  <span className="text-xs text-slate-500">{rows.length ? `исключений: ${rows.length}` : 'нет исключений'}</span>
                </span>
                <ChevronIcon open={isOpen} className="shrink-0 text-lg text-indigo-950" />
              </button>

              {/* Плавное раскрытие: высота анимируется через grid-template-rows 0fr -> 1fr */}
              <div
                className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out ${isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}
                aria-hidden={!isOpen}
                inert={!isOpen}
              >
                <div className="overflow-hidden">
                <div className="mb-3 rounded-xl bg-sky-50 p-3 sm:p-4">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <p className="min-w-0 text-sm font-medium text-slate-600">Не будет дарить:</p>
                    {editable && !isEditing && (
                      <button onClick={() => startEdit(p.id)} className="flex shrink-0 items-center gap-1.5 text-sm font-medium text-indigo-950 hover:text-indigo-700">
                        <PencilIcon className="text-base" />
                        Изменить
                      </button>
                    )}
                  </div>

                  {isEditing ? (
                    <>
                      <ul className="divide-y divide-sky-200/60">
                        {participants
                          .filter((c) => c.id !== p.id)
                          .map((c) => {
                            const d = editing!.draft.get(c.id)!;
                            return (
                              <li key={c.id} className="flex min-h-11 items-center gap-2 py-1.5 sm:gap-3">
                                <Checkbox
                                  checked={d.checked}
                                  onChange={(v) => updateDraft(c.id, { checked: v })}
                                  className="min-w-0 flex-1 break-words text-sm text-indigo-950 sm:text-base"
                                >
                                  {c.name}
                                </Checkbox>
                                {d.checked && (
                                  <Toggle checked={d.mutual} onChange={(v) => updateDraft(c.id, { mutual: v })} label="Взаимно" />
                                )}
                              </li>
                            );
                          })}
                      </ul>
                      <div className="mt-4 flex gap-2">
                        <button onClick={save} disabled={saving} className={primaryBtn}>{saving ? 'Сохраняем…' : 'Сохранить'}</button>
                        <button onClick={() => setEditing(null)} disabled={saving} className={secondaryBtn}>Отмена</button>
                      </div>
                    </>
                  ) : rows.length === 0 ? (
                    <p className="text-sm text-slate-400">пока никому</p>
                  ) : (
                    <ul className="space-y-2">
                      {rows.map((x) => {
                        const isOwn = x.giver_id === p.id;
                        const other = byId.get(isOwn ? x.receiver_id : x.giver_id);
                        return (
                          <li key={x.id} className="flex items-center gap-2.5 sm:gap-3">
                            <Avatar id={other?.id ?? x.id} size="xs" />
                            <span className="min-w-0 flex-1 break-words text-sm text-slate-800 sm:text-base">
                              {other?.name ?? '—'}
                              {!isOwn && <span className="block text-xs text-slate-500">задано у {other?.name}</span>}
                            </span>
                            <Toggle
                              checked={x.mutual}
                              label="Взаимно"
                              onChange={editable && isOwn ? (v) => run([supabase.from('exclusions').update({ mutual: v }).eq('id', x.id)]) : undefined}
                            />
                            {editable && (
                              <button
                                onClick={() =>
                                  run([
                                    isOwn
                                      ? supabase.from('exclusions').delete().eq('id', x.id)
                                      : supabase.from('exclusions').update({ mutual: false }).eq('id', x.id),
                                  ])
                                }
                                className="shrink-0 rounded p-0.5 text-lg text-indigo-950 hover:bg-red-50 hover:text-red-600 sm:p-1.5"
                                title="Убрать исключение"
                              >
                                <CloseIcon />
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
                </div>
              </div>

            </li>
          );
        })}
      </ul>
    </section>
  );
}
