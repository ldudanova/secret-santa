import { createContext } from 'react';

// Весёлые аватарки-зверята (эмодзи). В v2 участник сможет выбрать зверька сам,
// и выбор будет храниться в participants.avatar_url.
export const ANIMALS = [
  '🦥', '🐧', '🐻', '🐱', '🦊', '🐼', '🐯', '🐵', '🦌', '🐰',
  '🐨', '🦁', '🐸', '🦉', '🐶', '🐹', '🐷', '🦝', '🐮', '🦔',
  '🐺', '🐴', '🦄', '🐔', '🐙', '🦒', '🦘', '🦫', '🐿️', '🦦',
  '🐳', '🦭', '🐢', '🦜', '🦩', '🐝',
];

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Зверёк «по умолчанию» для одного id (когда весь список участников неизвестен) */
export function animalFor(id: string): string {
  return ANIMALS[hash(id) % ANIMALS.length];
}

/**
 * Раздаёт зверят участникам коробки без повторов (пока участников не больше, чем зверят).
 * Участники идут в порядке добавления, поэтому у старых участников зверёк не меняется,
 * когда добавляются новые.
 */
export function assignAnimals(ids: string[]): Map<string, string> {
  const result = new Map<string, string>();
  const used = new Set<number>();
  for (const id of ids) {
    let i = hash(id) % ANIMALS.length;
    for (let step = 0; step < ANIMALS.length && used.has(i); step++) i = (i + 1) % ANIMALS.length;
    used.add(i);
    result.set(id, ANIMALS[i]);
  }
  return result;
}

/** Зверята участников текущей коробки (заполняет BoxLayout) */
export const AvatarContext = createContext<Map<string, string>>(new Map());
