import { supabase } from './supabase';

export interface TelegramLink {
    chat_id: number;
    username: string | null;
}

/** Текст ошибки: у Supabase ошибки бывают простыми объектами, а не Error */
export function errorText(e: unknown): string {
    const msg = (e as { message?: string } | null)?.message ?? String(e);
    if (/not found|404|Failed to send a request/i.test(msg) || /create_telegram_link_code/.test(msg)) {
        return 'Уведомления в Telegram пока не настроены (обратитесь к организатору).';
    }
    return msg;
}

let botUsername: Promise<string> | null = null;

/** Имя бота (без @) — спрашиваем у функции telegram-webhook один раз */
export function getBotUsername(): Promise<string> {
    botUsername ??= supabase.functions
        .invoke('telegram-webhook', { method: 'GET' })
        .then(({ data, error }) => {
            if (error || !data?.username) throw new Error(error?.message ?? data?.error ?? 'not found');
            return data.username as string;
        })
        .catch((e) => {
            botUsername = null; // попробуем ещё раз в следующий раз
            throw e;
        });
    return botUsername;
}

/** Ссылка, открыв которую и нажав Start, человек подключит уведомления */
export async function createConnectUrl(): Promise<string> {
    const [username, code] = await Promise.all([
        getBotUsername(),
        supabase.rpc('create_telegram_link_code').then(({ data, error }) => {
            if (error) throw error;
            return data as string;
        }),
    ]);
    return `https://t.me/${username}?start=${code}`;
}

/** Моя привязка (или null, если уведомления не подключены) */
export async function getMyTelegramLink(userId: string): Promise<TelegramLink | null> {
    const { data, error } = await supabase.from('telegram_links').select('chat_id, username').eq('user_id', userId).maybeSingle();
    if (error) throw error;
    return data as TelegramLink | null;
}

export async function unlinkTelegram(userId: string): Promise<void> {
    const { error } = await supabase.from('telegram_links').delete().eq('user_id', userId);
    if (error) throw error;
}
