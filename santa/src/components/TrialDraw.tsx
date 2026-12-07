import { useState } from 'react';
import { buildForbidden, drawCycle, toPairs, type Exclusion } from '../lib/drawCycle';
import type { Participant } from '../lib/types';
import { card, secondaryBtn } from './ui';

const RUNS = 1000;
/** Больше стольких разных вариантов — считаем, что их «очень много» (точно посчитать нельзя) */
const MANY = 100;

interface Result {
  ok: boolean;
  /** Сколько разных кругов выпало за RUNS попыток */
  variants: number;
  /** Пары, которые выпали в каждой попытке: исключения не оставили выбора */
  fixed: { santa: string; giftee: string }[];
  /** Кому нельзя дарить никому (или некому дарить ему) — из-за них круга нет */
  stuck: string[];
}

/** Круг с любого участника записываем одинаково, чтобы считать разные варианты */
function canonical(path: string[]): string {
  const min = [...path].sort()[0];
  const i = path.indexOf(min);
  return [...path.slice(i), ...path.slice(0, i)].join(',');
}

function simulate(ids: string[], exclusions: Exclusion[]): Result {
  const forbidden = buildForbidden(exclusions);
  const can = (a: string, b: string) => a !== b && !forbidden.has(`${a}>${b}`);
  const stuck = ids.filter((a) => !ids.some((b) => can(a, b)) || !ids.some((b) => can(b, a)));

  const first = drawCycle(ids, forbidden);
  if (!first) return { ok: false, variants: 0, fixed: [], stuck };

  const variants = new Set<string>();
  // Сколько раз каждая пара «кто → кому» выпала
  const pairCount = new Map<string, number>();
  for (let i = 0; i < RUNS; i++) {
    const path = i === 0 ? first : drawCycle(ids, forbidden);
    if (!path) continue; // крайне редко: поиск не уложился в лимит шагов
    variants.add(canonical(path));
    for (const { santa, giftee } of toPairs(path)) {
      const key = `${santa}>${giftee}`;
      pairCount.set(key, (pairCount.get(key) ?? 0) + 1);
    }
  }
  const fixed = [...pairCount]
    .filter(([, n]) => n === RUNS)
    .map(([key]) => {
      const [santa, giftee] = key.split('>');
      return { santa, giftee };
    });
  return { ok: true, variants: variants.size, fixed, stuck };
}

/**
 * «Пробная жеребьёвка»: прогоняем жеребьёвку много раз по текущим карточкам и исключениям, ничего не сохраняя.
 * Пары не показываем (чтобы организатор не узнал результат заранее) — только то, что видно и так:
 * получается ли круг, сколько вариантов и какие пары исключения сделали неизбежными.
 */
export default function TrialDraw({ participants, exclusions }: { participants: Participant[]; exclusions: Exclusion[] }) {
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const nameOf = (id: string) => participants.find((p) => p.id === id)?.name ?? '?';
  const unclaimed = participants.filter((p) => !p.user_id).length;

  function run() {
    setBusy(true);
    setResult(null);
    // Даём браузеру показать «Проверяем…», потом считаем
    setTimeout(() => {
      setResult(simulate(participants.map((p) => p.id), exclusions));
      setBusy(false);
    }, 30);
  }

  return (
    <section className={card}>
      <h2 className="mb-1 text-lg font-semibold text-slate-800">Пробная жеребьёвка</h2>
      <p className="mb-4 text-sm text-slate-500">
        Проверьте исключения до настоящей жеребьёвки: сайт проведёт её {RUNS} раз и ничего не сохранит. Пары не показываются.
        {unclaimed > 0 && ' Учитываются все карточки, в том числе ещё не зарегистрированные.'}
      </p>
      <button onClick={run} disabled={busy || participants.length < 3} className={secondaryBtn}>
        {busy ? 'Проверяем…' : '🧪 Проверить'}
      </button>
      {participants.length < 3 && <p className="mt-2 text-sm text-slate-500">Нужно минимум 3 участника.</p>}

      {result && (
        <div className="mt-4 space-y-2 text-sm">
          {!result.ok ? (
            <div className="rounded-lg bg-red-50 p-3 text-red-800">
              <p className="font-medium">❌ С такими исключениями жеребьёвка не получится.</p>
              {result.stuck.length > 0 ? (
                <p className="mt-1">
                  Слишком много исключений у: <b>{result.stuck.map(nameOf).join(', ')}</b> — им некому дарить или некому дарить им.
                </p>
              ) : (
                <p className="mt-1">Нельзя выстроить всех в один круг. Уберите часть исключений.</p>
              )}
            </div>
          ) : (
            <>
              <p className="rounded-lg bg-emerald-50 p-3 text-emerald-800">
                ✅ Жеребьёвка получается.{' '}
                {result.variants > MANY
                  ? 'Вариантов очень много — результат будет непредсказуемым.'
                  : `Возможных вариантов: ${result.variants}.`}
              </p>
              {result.variants <= 5 && (
                <p className="rounded-lg bg-amber-50 p-3 text-amber-800">
                  ⚠️ Вариантов мало: участники могут догадаться, кто кому дарит. Если это важно, уберите часть исключений.
                </p>
              )}
              {result.fixed.length > 0 && (
                <div className="rounded-lg bg-amber-50 p-3 text-amber-800">
                  <p>⚠️ Исключения не оставили выбора — эти пары будут в любом случае (и вы их уже знаете):</p>
                  <ul className="mt-1 list-disc pl-5">
                    {result.fixed.map((f) => (
                      <li key={`${f.santa}>${f.giftee}`}>
                        {nameOf(f.santa)} → {nameOf(f.giftee)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
