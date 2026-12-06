// Edge Function «notify-draw»: после жеребьёвки пишет в Telegram участникам,
// которые входили на сайт через Telegram: «Жеребьёвка проведена» + кнопка на вкладку «Мой подопечный».
//
// Вызывает сайт (организатор коробки) сразу после жеребьёвки: POST { box_id }.
// Секреты (Supabase → Edge Functions → Secrets):
//   TELEGRAM_BOT_TOKEN — токен бота из @BotFather (обязательно)
//   SITE_URL           — адрес сайта, по умолчанию https://ldudanova.github.io/secret-santa/
// SUPABASE_URL и служебный ключ (SUPABASE_SECRET_KEYS или старый SUPABASE_SERVICE_ROLE_KEY) Supabase подставляет сам.
//
// Повторный вызов безопасен: кому уже отправили (assignments.tg_notified_at), второй раз не пишем.

import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

/** Служебный ключ: новый формат (sb_secret_…) или старый service_role */
function secretKey(): string | undefined {
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (keys) {
    try {
      const parsed = JSON.parse(keys) as Record<string, string>;
      const k = parsed.default ?? Object.values(parsed)[0];
      if (k) return k;
    } catch {
      /* не JSON */
    }
  }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? undefined;
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

type Identity = { provider: string; identity_data?: Record<string, unknown> | null };

/** Числовой Telegram ID из данных входа (claim `id` из scope profile; `sub` у Telegram — другой номер) */
function telegramId(identities: Identity[] | undefined): number | null {
  const tg = identities?.find((i) => i.provider.includes('telegram'));
  if (!tg?.identity_data) return null;
  const d = tg.identity_data;
  const custom = (d.custom_claims ?? {}) as Record<string, unknown>;
  for (const v of [d.id, custom.id, d.telegram_id, custom.telegram_id]) {
    const n = typeof v === 'number' ? v : typeof v === 'string' && /^\d+$/.test(v) ? Number(v) : NaN;
    if (Number.isSafeInteger(n) && n > 0) return n;
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN');
  if (!botToken) return json({ error: 'Не задан секрет TELEGRAM_BOT_TOKEN' }, 500);
  const siteUrl = (Deno.env.get('SITE_URL') ?? 'https://ldudanova.github.io/secret-santa/').replace(/\/?$/, '/');

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = secretKey();
  if (!serviceKey) return json({ error: 'Не найден служебный ключ Supabase (SUPABASE_SECRET_KEYS / SUPABASE_SERVICE_ROLE_KEY)' }, 500);
  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  // Кто вызывает: спрашиваем Supabase Auth по токену входа из запроса
  const authHeader = req.headers.get('Authorization') ?? '';
  if (!/^Bearer\s+\S+/i.test(authHeader)) return json({ error: 'Нужно войти (нет токена входа)' }, 401);
  const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { Authorization: authHeader, apikey: req.headers.get('apikey') ?? serviceKey },
  });
  if (!userRes.ok) {
    const body = await userRes.json().catch(() => ({}));
    return json({ error: `Нужно войти (${body.msg ?? body.message ?? body.error_description ?? `HTTP ${userRes.status}`})` }, 401);
  }
  const caller = { user: (await userRes.json()) as { id: string } };

  let boxId: string | undefined;
  try {
    boxId = (await req.json())?.box_id;
  } catch {
    /* пустое тело */
  }
  if (!boxId) return json({ error: 'Не передан box_id' }, 400);

  const { data: box, error: boxError } = await admin.from('boxes').select('id, name, admin_id, status').eq('id', boxId).maybeSingle();
  if (boxError) return json({ error: boxError.message }, 500);
  if (!box || box.admin_id !== caller.user.id) return json({ error: 'Уведомления может отправить только организатор коробки' }, 403);
  if (box.status !== 'drawn') return json({ error: 'Жеребьёвка ещё не проведена' }, 400);

  // Санты, которым ещё не писали
  const { data: rows, error: rowsError } = await admin
    .from('assignments')
    .select('id, santa:participants!assignments_santa_id_fkey(user_id, name)')
    .eq('box_id', boxId)
    .is('tg_notified_at', null);
  if (rowsError) return json({ error: rowsError.message }, 500);

  const link = `${siteUrl}#/boxes/${boxId}/my`;
  const result = { sent: 0, no_telegram: 0, failed: [] as { name: string; reason: string }[] };

  for (const row of rows ?? []) {
    const santa = row.santa as unknown as { user_id: string | null; name: string } | null;
    if (!santa?.user_id) continue;

    const { data: u } = await admin.auth.admin.getUserById(santa.user_id);
    const chatId = telegramId(u?.user?.identities as Identity[] | undefined);
    if (!chatId) {
      result.no_telegram++;
      continue;
    }

    const text =
      `🎅 <b>Жеребьёвка проведена!</b>\n\n` +
      `${escapeHtml(santa.name)}, в коробке «${escapeHtml(box.name)}» уже известно, кому вы дарите подарок.`;
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        reply_markup: { inline_keyboard: [[{ text: '🎁 Узнать, кому я дарю', url: link }]] },
      }),
    });
    const tg = await res.json().catch(() => ({}));
    if (res.ok && tg.ok) {
      result.sent++;
      await admin.from('assignments').update({ tg_notified_at: new Date().toISOString() }).eq('id', row.id);
    } else {
      result.failed.push({ name: santa.name, reason: tg.description ?? `HTTP ${res.status}` });
    }
  }

  return json(result);
});
