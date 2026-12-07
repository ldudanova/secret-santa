// src/lib/draw.ts
// Круговая жеребьёвка: path[i] дарит path[i + 1], последний дарит первому.

import { supabase } from './supabase';

import { buildForbidden, drawCycle, toPairs } from './drawCycle';

export { buildForbidden, drawCycle, toPairs, type Exclusion } from './drawCycle';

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
