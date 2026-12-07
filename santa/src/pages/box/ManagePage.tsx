import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { duplicateNameText, friendlyError, isDuplicateName } from '../../lib/errors';
import { useAuth } from '../../auth/AuthProvider';
import Avatar from '../../components/Avatar';
import Checkbox from '../../components/Checkbox';
import InviteLink from '../../components/InviteLink';
import { ChevronIcon, CloseIcon } from '../../components/icons';
import { card, inputCls, primaryBtn } from '../../components/ui';
import type { Participant } from '../../lib/types';
import { useBox } from './BoxLayout';

/** Фильтр «Да / Нет / не важно» */
type YesNo = boolean | null;
type FilterKey = 'joined' | 'filled' | 'seen';

const FILTERS: { key: FilterKey; label: string; icon: string }[] = [
  { key: 'joined', label: 'Присоединились', icon: '👥' },
  { key: 'filled', label: 'Анкета заполнена', icon: '🪪' },
  { key: 'seen', label: 'Подопечный просмотрен', icon: '👁' },
];

const PAGE_SIZES = [0, 10, 25, 50, 100]; // 0 = «Авто»
const AUTO_PAGE_SIZE = 8;

/** Вкладка «Управление» (только организатор): приглашение, добавление участников, таблица */
export default function ManagePage() {
  const { box, participants, isAdmin, seen, reload, sharedTelegram } = useBox();
  const sharedIds = new Set(sharedTelegram.flat());
  const { user } = useAuth();
  const [filled, setFilled] = useState<Set<string>>(new Set());
  const [giftees, setGiftees] = useState<Map<string, string>>(new Map());
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  const [query, setQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState<Record<FilterKey, YesNo>>({ joined: null, filled: null, seen: null });
  const [pageSize, setPageSize] = useState(0);
  const [page, setPage] = useState(1);
  const [compact, setCompact] = useState(false);

  const editable = box.status === 'draft';

  useEffect(() => {
    if (!isAdmin) return;
    const ids = participants.map((p) => p.id);
    Promise.all([
      supabase.from('participant_details').select('participant_id, wishes').in('participant_id', ids),
      supabase.from('assignments').select('santa_id, giftee_id').eq('box_id', box.id),
    ]).then(([d, a]) => {
      setFilled(new Set((d.data ?? []).filter((r) => r.wishes).map((r) => r.participant_id as string)));
      setGiftees(new Map((a.data ?? []).map((r) => [r.santa_id as string, r.giftee_id as string])));
    });
  }, [isAdmin, participants, box.id]);

  if (!isAdmin) return <Navigate to={`/boxes/${box.id}`} replace />;

  const byId = new Map(participants.map((p) => [p.id, p]));
  const numberOf = new Map(participants.map((p, i) => [p.id, i + 1]));
  const flags = (p: Participant): Record<FilterKey, boolean> => ({
    joined: !!p.user_id,
    filled: filled.has(p.id),
    seen: seen.has(p.id),
  });

  // Поиск + фильтры
  const q = query.trim().toLowerCase();
  const visible = participants.filter((p) => {
    if (q && !p.name.toLowerCase().includes(q)) return false;
    const f = flags(p);
    return FILTERS.every(({ key }) => filters[key] === null || f[key] === filters[key]);
  });
  const activeFilters = FILTERS.filter(({ key }) => filters[key] !== null).length;

  // Пагинация
  const size = pageSize || AUTO_PAGE_SIZE;
  const pages = Math.max(1, Math.ceil(visible.length / size));
  const current = Math.min(page, pages);
  const from = (current - 1) * size;
  const rows = visible.slice(from, from + size);

  function setFilter(key: FilterKey, value: YesNo) {
    setFilters((f) => ({ ...f, [key]: f[key] === value ? null : value }));
    setPage(1);
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    if (isDuplicateName(trimmed, participants)) {
      setError(duplicateNameText);
      return;
    }
    setError('');
    const { error } = await supabase.from('participants').insert({ box_id: box.id, name: trimmed });
    if (error) setError(friendlyError(error));
    else {
      setName('');
      reload();
    }
  }

  async function remove(p: Participant) {
    const text = p.user_id === user?.id
      ? 'Удалить твою карточку? Ты перестанешь участвовать в игре (но останешься организатором).'
      : p.user_id
        ? `${p.name} уже зарегистрировался. Удалить его из коробки?`
        : `Удалить «${p.name}»?`;
    if (!window.confirm(text)) return;
    const { error } = await supabase.from('participants').delete().eq('id', p.id);
    if (error) setError(error.message);
    else reload();
  }

  function toggleReveal(id: string) {
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function exportCsv() {
    const yes = (v: boolean) => (v ? 'да' : 'нет');
    const lines = [
      ['№', 'Участник', 'Присоединился', 'Анкета заполнена', 'Подопечный просмотрен'],
      ...visible.map((p) => {
        const f = flags(p);
        return [String(numberOf.get(p.id)), p.name, yes(f.joined), yes(f.filled), yes(f.seen)];
      }),
    ];
    const csv = lines.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(';')).join('\r\n');
    // BOM, чтобы Excel правильно открыл кириллицу
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${box.name} — участники.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const th = 'px-3 py-2.5 text-left text-xs font-medium text-slate-500';
  const td = `px-3 ${compact ? 'py-1.5' : 'py-3'} align-middle`;

  return (
    <div className="space-y-6">
      {editable && <InviteLink code={box.invite_code} />}

      <section className={card}>
        <h2 className="mb-1 text-lg font-semibold text-slate-800">Участники ({participants.length})</h2>
        {editable && (
          <form onSubmit={add} className="my-4 flex gap-2">
            <input className={inputCls} placeholder="Имя нового участника" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
            <button disabled={!name.trim()} className={`${primaryBtn} shrink-0`}>Добавить</button>
          </form>
        )}
        {error && <p className="mb-3 text-sm text-red-600">{error}</p>}

        {/* Поиск и кнопка фильтров */}
        <div className="mt-4 flex flex-wrap gap-2">
          <label className="relative min-w-56 flex-1 sm:flex-none">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">🔍</span>
            <input
              className="w-full rounded-xl border border-sky-200 bg-sky-50 py-2 pl-9 pr-3 text-sm placeholder:text-slate-400 focus:border-sky-400 focus:outline-none"
              placeholder="Поиск по участникам"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <button
            onClick={() => setShowFilters((v) => !v)}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium ${showFilters || activeFilters ? 'bg-indigo-100 text-indigo-900' : 'bg-sky-50 text-indigo-950 hover:bg-sky-100'}`}
          >
            ☰ Фильтры{activeFilters > 0 && <span className="rounded-full bg-[#2c5698] px-1.5 text-xs text-white">{activeFilters}</span>}
          </button>
        </div>

        {/* Панель фильтров (плавно раскрывается) */}
        <div className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out ${showFilters ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`} inert={!showFilters}>
          <div className="overflow-hidden">
            <div className="flex flex-wrap gap-2 pt-3">
              {FILTERS.map(({ key, label, icon }) => (
                <div key={key} className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white py-1 pl-3 pr-1 text-sm">
                  <span className="mr-2 font-medium text-indigo-950">{icon} {label}</span>
                  {([true, false] as const).map((v) => (
                    <button
                      key={String(v)}
                      onClick={() => setFilter(key, v)}
                      className={`rounded-lg px-2.5 py-1 ${filters[key] === v ? 'bg-[#2c5698] text-white' : 'text-slate-600 hover:bg-sky-50'}`}
                    >
                      {v ? 'Да' : 'Нет'}
                    </button>
                  ))}
                </div>
              ))}
              {activeFilters > 0 && (
                <button onClick={() => setFilters({ joined: null, filled: null, seen: null })} className="flex items-center gap-1 px-2 text-sm text-slate-500 hover:text-red-600">
                  <CloseIcon /> Сбросить
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Количество, счётчик, CSV, компактно, страницы */}
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <PageSizeSelect value={pageSize} onChange={(v) => { setPageSize(v); setPage(1); }} />
          <span className="text-slate-600">
            {visible.length === 0 ? 'Никого не найдено' : `Показано ${from + 1}–${from + rows.length} из ${visible.length}`}
          </span>
          <span className="flex-1" />
          <button onClick={exportCsv} disabled={visible.length === 0} className="text-indigo-950 hover:underline">Выгрузить в CSV</button>
          <Checkbox checked={compact} onChange={setCompact} className="text-indigo-950">Компактно</Checkbox>
          <Pagination page={current} pages={pages} onChange={setPage} />
        </div>

        <div className="-mx-4 mt-3 overflow-x-auto sm:-mx-6">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-y border-slate-100 bg-slate-50">
              <tr>
                <th className={`${th} pl-4 sm:pl-6`}>#</th>
                <th className={th}>Участник</th>
                <th className={th}>Регистрация</th>
                <th className={th}>Карточка</th>
                <th className={th}>Подопечный</th>
                <th className={th}>Просмотрен</th>
                <th className={`${th} pr-4 text-right sm:pr-6`}>Действия</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((p) => {
                const gifteeId = giftees.get(p.id);
                const giftee = gifteeId ? byId.get(gifteeId) : undefined;
                return (
                  <tr key={p.id}>
                    <td className={`${td} pl-4 text-slate-400 sm:pl-6`}>{numberOf.get(p.id)}</td>
                    <td className={td}>
                      <div className="flex items-center gap-3">
                        {!compact && <Avatar id={p.id} size="sm" />}
                        <span className="font-medium text-slate-800">
                          {p.name}
                          {p.user_id === user?.id && <span className="ml-1 text-xs font-normal text-slate-400">(Я)</span>}
                          {sharedIds.has(p.id) && (
                            <span className="ml-1 cursor-help" title="Подключена к тому же Telegram, что и другая карточка — возможно, это один человек">⚠️</span>
                          )}
                        </span>
                      </div>
                    </td>
                    <td className={td}>{p.user_id ? <Yes>да</Yes> : <span className="text-amber-700">ещё нет</span>}</td>
                    <td className={td}>{filled.has(p.id) ? <Yes>Заполнена</Yes> : <span className="text-slate-400">Пустая</span>}</td>
                    <td className={td}>
                      {!giftee ? (
                        <span className="text-slate-400">—</span>
                      ) : (
                        <button onClick={() => toggleReveal(p.id)} className="flex items-center gap-2 text-slate-700 hover:text-sky-700" title="Показать / скрыть">
                          {revealed.has(p.id) ? (
                            <>{!compact && <Avatar id={giftee.id} size="sm" />} {giftee.name} <span className="text-slate-400">🙈</span></>
                          ) : (
                            <span className="text-slate-500">скрыт 👁</span>
                          )}
                        </button>
                      )}
                    </td>
                    <td className={td}>{!giftee ? <span className="text-slate-400">—</span> : seen.has(p.id) ? <Yes>да</Yes> : <span className="text-slate-400">нет</span>}</td>
                    <td className={`${td} whitespace-nowrap pr-4 text-right sm:pr-6`}>
                      <Link to={`/boxes/${box.id}/p/${p.id}`} className="rounded px-2 py-1 text-sky-700 hover:bg-sky-50">Карточка</Link>
                      {editable && (
                        <button onClick={() => remove(p)} className="ml-1 rounded p-1.5 align-middle text-slate-400 hover:bg-red-50 hover:text-red-600" title="Удалить">
                          <CloseIcon />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {box.status === 'drawn' && (
          <p className="mt-3 text-xs text-slate-500">Подопечные скрыты, чтобы ты случайно не узнал(а) своего Санту. Нажми, чтобы показать.</p>
        )}
      </section>
    </div>
  );
}

function Yes({ children }: { children: ReactNode }) {
  return <span className="text-emerald-700">✓ {children}</span>;
}

/** «Количество: Авто ▾» — выпадающий список размера страницы */
function PageSizeSelect({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const label = (v: number) => (v === 0 ? 'Авто' : String(v));

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-1 text-indigo-950 underline underline-offset-2" aria-haspopup="listbox" aria-expanded={open}>
        Количество: {label(value)} <ChevronIcon open={open} />
      </button>
      {open && (
        <ul role="listbox" className="absolute left-0 top-full z-10 mt-1 w-36 rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
          {PAGE_SIZES.map((v) => (
            <li key={v}>
              <button
                role="option"
                aria-selected={v === value}
                onClick={() => {
                  onChange(v);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left ${v === value ? 'bg-[#2c5698] font-medium text-white' : 'text-indigo-950 hover:bg-sky-50'}`}
              >
                {label(v)} {v === value && '✓'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** ‹ 1 2 3 › */
function Pagination({ page, pages, onChange }: { page: number; pages: number; onChange: (p: number) => void }) {
  if (pages <= 1) return null;
  const btn = 'flex h-8 min-w-8 items-center justify-center rounded-full px-2';
  return (
    <nav className="flex items-center gap-1" aria-label="Страницы">
      <button onClick={() => onChange(page - 1)} disabled={page === 1} className={`${btn} text-indigo-950 hover:bg-sky-50 disabled:opacity-30`} aria-label="Назад">
        <ChevronIcon className="rotate-90" />
      </button>
      {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
        <button
          key={n}
          onClick={() => onChange(n)}
          aria-current={n === page ? 'page' : undefined}
          className={`${btn} ${n === page ? 'bg-sky-100 font-semibold text-indigo-950' : 'text-indigo-950 hover:bg-sky-50'}`}
        >
          {n}
        </button>
      ))}
      <button onClick={() => onChange(page + 1)} disabled={page === pages} className={`${btn} text-indigo-950 hover:bg-sky-50 disabled:opacity-30`} aria-label="Вперёд">
        <ChevronIcon className="-rotate-90" />
      </button>
    </nav>
  );
}
