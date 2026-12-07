// src/lib/draw.ts
// Круговая жеребьёвка: path[i] дарит path[i + 1], последний дарит первому.

import { supabase } from './supabase';

export interface Exclusion {
    giver_id: string;
    receiver_id: string;
    mutual: boolean;
}

const key = (from: string, to: string) => `${from}>${to}`;

/** Набор запрещённых направлений "кто > кому" */
export function buildForbidden(exclusions: Exclusion[]): Set<string> {
    const forbidden = new Set<string>();
    for (const e of exclusions) {
        forbidden.add(key(e.giver_id, e.receiver_id));
        if (e.mutual) forbidden.add(key(e.receiver_id, e.giver_id));
    }
    return forbidden;
}

function shuffle<T>(arr: T[]): T[] {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

/**
 * Случайный круг через всех участников с учётом запретов (поиск с возвратом).
 * Возвращает порядок участников или null, если круга нет
 * (или он не найден за maxSteps шагов, что для 30 человек почти всегда значит "исключения слишком жёсткие").
 */
export function drawCycle(
    ids: string[],
    forbidden: Set<string>,
    maxSteps = 200_000
): string[] | null {
    const n = ids.length;
    if (n < 3) return null;

    // Круг не зависит от того, с кого начинать, поэтому фиксируем первого
    const path: string[] = [ids[0]];
    const used = new Set<string>(path);
    let steps = 0;

    const dfs = (): boolean => {
        if (++steps > maxSteps) return false;
        const last = path[path.length - 1];

        if (path.length === n) return !forbidden.has(key(last, path[0]));

        for (const cand of shuffle(ids)) {
            if (used.has(cand) || forbidden.has(key(last, cand))) continue;
            path.push(cand);
            used.add(cand);
            if (dfs()) return true;
            path.pop();
            used.delete(cand);
            if (steps > maxSteps) return false;
        }
        return false;
    };

    return dfs() ? path : null;
}

/** Превращает порядок в пары santa -> giftee */
export function toPairs(path: string[]): { santa: string; giftee: string }[] {
    return path.map((santa, i) => ({ santa, giftee: path[(i + 1) % path.length] }));
}

export interface UnclaimedParticipant {
    id: string;
    name: string;
}

/**
 * Карточки, которые админ внёс, но никто ещё не занял по ссылке-приглашению.
 * Вызывайте перед жеребьёвкой: если список не пустой, покажите админу предупреждение
 * с выбором «Подождать» (ничего не делать) или «Продолжить» (runDraw с dropUnclaimed: true).
 */
export async function getUnclaimedParticipants(boxId: string): Promise<UnclaimedParticipant[]> {
    const { data, error } = await supabase
        .from('participants')
        .select('id, name')
        .eq('box_id', boxId)
        .is('user_id', null)
        .order('name');
    if (error) throw error;
    return data ?? [];
}

/**
 * Полный сценарий: прочитать участников и исключения, провести жеребьёвку, сохранить.
 * В круг попадают только занятые карточки.
 * dropUnclaimed: true — незанятые карточки удаляются на сервере в момент сохранения.
 * dropUnclaimed: false — если незанятые карточки есть, сервер вернёт ошибку.
 */
export async function runDraw(boxId: string, { dropUnclaimed = false } = {}): Promise<void> {
    const [participantsRes, exclusionsRes] = await Promise.all([
        supabase.from('participants').select('id').eq('box_id', boxId).not('user_id', 'is', null),
        supabase.from('exclusions').select('giver_id, receiver_id, mutual').eq('box_id', boxId),
    ]);
    if (participantsRes.error) throw participantsRes.error;
    if (exclusionsRes.error) throw exclusionsRes.error;

    const ids = (participantsRes.data ?? []).map((p) => p.id as string);
    if (ids.length < 3) {
        throw new Error('Для жеребьёвки нужно минимум 3 зарегистрированных участника');
    }
    const path = drawCycle(ids, buildForbidden(exclusionsRes.data ?? []));
    if (!path) {
        throw new Error('Не удалось провести жеребьёвку: уберите часть исключений или добавьте участников');
    }

    const { error } = await supabase.rpc('save_draw', {
        p_box: boxId,
        p_pairs: toPairs(path),
        p_drop_unclaimed: dropUnclaimed,
    });
    if (error) throw error;
}
export interface NotifyResult {
    sent: number;
    no_telegram: number;
    failed: { name: string; reason: string }[];
}

/**
 * Просит серверную функцию notify-draw написать в Telegram тем, кто входил через Telegram.
 * Повторный вызов безопасен: уже уведомлённым второй раз не пишет.
 */
export async function notifyDraw(boxId: string): Promise<NotifyResult> {
    const { data, error } = await supabase.functions.invoke('notify-draw', { body: { box_id: boxId } });
    if (error) {
        // Текст ошибки из функции лежит в теле ответа
        let msg = error.message;
        try {
            const body = await (error as { context?: Response }).context?.json();
            if (body?.error) msg = body.error;
        } catch {
            /* не JSON */
        }
        if (/Failed to send a request/i.test(msg)) {
            msg = 'функция notify-draw не отвечает. В Supabase откройте Edge Functions → notify-draw → Settings и выключите «Verify JWT»';
        } else if (/session/i.test(msg)) {
            msg = 'вход на сайт устарел. Нажмите «Выйти», войдите снова и повторите отправку';
        }
        throw new Error(msg);
    }
    return data as NotifyResult;
}
