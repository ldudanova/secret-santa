// Проверки жеребьёвки. Запуск: npm test
import { describe, expect, it } from 'vitest';
import { buildForbidden, drawCycle, toPairs, type Exclusion } from './drawCycle';

const people = (n: number) => Array.from({ length: n }, (_, i) => `p${i}`);
const k = (a: string, b: string) => `${a}>${b}`;

/** Результат — правильный круг: каждый ровно один раз, никто не дарит себе, запреты соблюдены */
function expectValidCycle(path: string[] | null, ids: string[], forbidden: Set<string>) {
  expect(path).not.toBeNull();
  const p = path!;
  expect(p.length).toBe(ids.length);
  expect(new Set(p)).toEqual(new Set(ids));
  for (const { santa, giftee } of toPairs(p)) {
    expect(santa).not.toBe(giftee);
    expect(forbidden.has(k(santa, giftee))).toBe(false);
  }
  // Один круг на всех: от первого через «кому дарит» обходим всех и возвращаемся
  const next = new Map(toPairs(p).map(({ santa, giftee }) => [santa, giftee]));
  let cur = p[0];
  for (let i = 0; i < p.length; i++) cur = next.get(cur)!;
  expect(cur).toBe(p[0]);
}

/** Все возможные круги перебором — эталон для маленьких коробок */
function allCycles(ids: string[], forbidden: Set<string>): string[] {
  const res: string[] = [];
  const [first, ...rest] = ids;
  const permute = (path: string[], left: string[]) => {
    if (left.length === 0) {
      if (!forbidden.has(k(path[path.length - 1], first))) res.push(canonical(path));
      return;
    }
    for (const c of left) {
      if (forbidden.has(k(path[path.length - 1], c))) continue;
      permute([...path, c], left.filter((x) => x !== c));
    }
  };
  permute([first], rest);
  return res;
}

/** Один и тот же круг, записанный с любого участника, приводим к одному виду */
function canonical(path: string[]): string {
  const sorted = [...path].sort();
  const start = path.indexOf(sorted[0]);
  return [...path.slice(start), ...path.slice(0, start)].join(',');
}

/** Простой генератор случайных чисел с seed, чтобы тесты были повторяемыми */
function rng(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
}

describe('buildForbidden', () => {
  it('взаимное исключение запрещает оба направления, обычное — одно', () => {
    const f = buildForbidden([
      { giver_id: 'a', receiver_id: 'b', mutual: true },
      { giver_id: 'c', receiver_id: 'd', mutual: false },
    ]);
    expect(f.has(k('a', 'b'))).toBe(true);
    expect(f.has(k('b', 'a'))).toBe(true);
    expect(f.has(k('c', 'd'))).toBe(true);
    expect(f.has(k('d', 'c'))).toBe(false);
  });
});

describe('drawCycle без исключений', () => {
  it('меньше 3 участников — жеребьёвки нет', () => {
    expect(drawCycle([], new Set())).toBeNull();
    expect(drawCycle(['a', 'b'], new Set())).toBeNull();
  });

  it('от 3 до 60 участников всегда получается один правильный круг', () => {
    for (let n = 3; n <= 60; n++) {
      for (let run = 0; run < 20; run++) expectValidCycle(drawCycle(people(n), new Set()), people(n), new Set());
    }
  });

  it('все 24 возможных круга из 5 человек выпадают примерно одинаково часто', () => {
    const ids = people(5);
    const counts = new Map<string, number>();
    const runs = 24_000;
    for (let i = 0; i < runs; i++) {
      const c = canonical(drawCycle(ids, new Set())!);
      counts.set(c, (counts.get(c) ?? 0) + 1);
    }
    expect(counts.size).toBe(24);
    for (const n of counts.values()) {
      expect(n).toBeGreaterThan((runs / 24) * 0.8);
      expect(n).toBeLessThan((runs / 24) * 1.2);
    }
  });
});

describe('drawCycle с исключениями', () => {
  // Коробка «Моя коробка» из теста 07.12.2026
  const [L, O, H, S, G, T] = ['Любовь', 'Олег', 'Хурма', 'Шипицин', 'gekesi4084', 'Thurman'];
  const box: Exclusion[] = [
    { giver_id: L, receiver_id: O, mutual: true },
    { giver_id: L, receiver_id: H, mutual: true },
    { giver_id: L, receiver_id: S, mutual: true },
    { giver_id: O, receiver_id: S, mutual: true },
    { giver_id: H, receiver_id: T, mutual: false },
    { giver_id: T, receiver_id: L, mutual: false },
  ];

  it('коробка из 6 человек: ровно 2 варианта, оба выпадают примерно поровну', () => {
    const ids = [L, O, H, S, G, T];
    const forbidden = buildForbidden(box);
    const expected = allCycles(ids, forbidden).sort();
    expect(expected).toHaveLength(2);

    const counts = new Map<string, number>();
    for (let i = 0; i < 4000; i++) {
      const path = drawCycle(ids, forbidden);
      expectValidCycle(path, ids, forbidden);
      const c = canonical(path!);
      counts.set(c, (counts.get(c) ?? 0) + 1);
    }
    expect([...counts.keys()].sort()).toEqual(expected);
    for (const n of counts.values()) expect(n).toBeGreaterThan(1500);
  });

  it('если круга нет — честно говорит «нет» (а не выдаёт неправильные пары)', () => {
    const ids = people(4);
    // p0 никому не может дарить
    const forbidden = buildForbidden(ids.slice(1).map((r) => ({ giver_id: 'p0', receiver_id: r, mutual: false })));
    expect(drawCycle(ids, forbidden)).toBeNull();
  });

  it('случайные коробки до 8 человек: результат совпадает с полным перебором', () => {
    const rand = rng(42);
    for (let t = 0; t < 400; t++) {
      const n = 3 + Math.floor(rand() * 6);
      const ids = people(n);
      const ex: Exclusion[] = [];
      for (const a of ids) for (const b of ids) if (a !== b && rand() < 0.3) ex.push({ giver_id: a, receiver_id: b, mutual: rand() < 0.5 });
      const forbidden = buildForbidden(ex);
      const possible = allCycles(ids, forbidden);
      const path = drawCycle(ids, forbidden);
      if (possible.length === 0) {
        expect(path).toBeNull();
      } else {
        expectValidCycle(path, ids, forbidden);
        expect(possible).toContain(canonical(path!));
      }
    }
  });

  it('30 человек, у каждого по 5 исключений: круг находится быстро и без нарушений', () => {
    const rand = rng(7);
    const ids = people(30);
    const ex: Exclusion[] = [];
    for (const a of ids) {
      for (let j = 0; j < 5; j++) {
        const b = ids[Math.floor(rand() * ids.length)];
        if (a !== b) ex.push({ giver_id: a, receiver_id: b, mutual: rand() < 0.5 });
      }
    }
    const forbidden = buildForbidden(ex);
    const t0 = Date.now();
    for (let i = 0; i < 50; i++) expectValidCycle(drawCycle(ids, forbidden), ids, forbidden);
    expect(Date.now() - t0).toBeLessThan(5000);
  });
});
