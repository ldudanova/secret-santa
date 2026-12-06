// Edge Function «notify-draw»: после жеребьёвки пишет в Telegram участникам,
// которые входили на сайт через Telegram: «Жеребьёвка проведена» + кнопка на вкладку «Мой подопечный».
//
// Вызывает сайт (организатор коробки) сразу после жеребьёвки: POST { box_id }.
// Секреты (Supabase → Edge Functions → Secrets):
//   TELEGRAM_BOT_TOKEN — токен бота из @BotFather (обязательно)
//   SITE_URL           — адрес сайта, по умолчанию https://ldudanova.github.io/secret-santa/
// SUPABASE_URL и SUPABASE_SERVICE_ROLE_KEY Supabase подставляет сам.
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

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });

  // Кто вызывает: проверяем токен входа
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  const { data: caller, error: authError } = await admin.auth.getUser(jwt);
  if (authError || !caller.user) return json({ error: 'Нужно войти' }, 401);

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
