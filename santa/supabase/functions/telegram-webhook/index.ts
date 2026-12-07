// Edge Function «telegram-webhook»: сюда Telegram присылает сообщения, которые люди пишут боту.
//
//   /start <код>  — привязать Telegram к аккаунту на сайте (код создаёт сайт, кнопка «Получать уведомления»)
//   /stop         — отключить уведомления
//   GET-запрос    — отдаёт имя бота, чтобы сайт мог построить ссылку t.me/<бот>?start=<код>
//
// Секреты (Supabase → Edge Functions → Secrets):
//   TELEGRAM_BOT_TOKEN      — токен бота из @BotFather
//   TELEGRAM_WEBHOOK_SECRET — любая придуманная строка (латиница, цифры, _ и -); та же строка
//                             передаётся в setWebhook, и Telegram присылает её в каждом запросе
// У этой функции нужно ВЫКЛЮЧИТЬ «Verify JWT»: Telegram не умеет входить на сайт,
// вместо этого запрос проверяется по TELEGRAM_WEBHOOK_SECRET.

import { createClient } from 'npm:@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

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

const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN') ?? '';
const tgApi = (method: string, body?: unknown) =>
  fetch(`https://api.telegram.org/bot${botToken}/${method}`, {
    method: body ? 'POST' : 'GET',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  }).then((r) => r.json());

const reply = (chatId: number, text: string) => tgApi('sendMessage', { chat_id: chatId, text, parse_mode: 'HTML' });

let cachedUsername: string | null = null;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (!botToken) return json({ error: 'Не задан секрет TELEGRAM_BOT_TOKEN' }, 500);

  // Сайт спрашивает имя бота
  if (req.method === 'GET') {
    if (!cachedUsername) {
      const me = await tgApi('getMe');
      if (!me.ok) return json({ error: `Telegram: ${me.description ?? 'getMe не удался'}` }, 500);
      cachedUsername = me.result.username as string;
    }
    return json({ username: cachedUsername });
  }

  // Дальше — только запросы от Telegram
  const secret = Deno.env.get('TELEGRAM_WEBHOOK_SECRET');
  if (!secret || req.headers.get('X-Telegram-Bot-Api-Secret-Token') !== secret) {
    return json({ error: 'forbidden' }, 403);
  }

  const update = await req.json().catch(() => null);
  const msg = update?.message;
  const text: string = msg?.text ?? '';
  const chatId: number | undefined = msg?.chat?.id;
  // Отвечаем Telegram 200 всегда, иначе он будет повторять запрос
  if (!chatId || msg?.chat?.type !== 'private') return json({ ok: true });

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, secretKey()!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const [command, arg] = text.trim().split(/\s+/, 2);

  if (command === '/start' || command.startsWith('/start@')) {
    if (!arg) {
      await reply(
        chatId,
        '👋 Я бот Тайного Санты. Чтобы получать уведомления о жеребьёвке, откройте сайт, ' +
          'зайдите в свою карточку и отметьте галочку «Получить уведомление в Telegram, когда будет проведена жеребьёвка».',
      );
      return json({ ok: true });
    }

    const { data: code } = await admin
      .from('telegram_link_codes')
      .select('user_id, created_at')
      .eq('code', arg)
      .maybeSingle();
    const fresh = code && Date.now() - new Date(code.created_at).getTime() < 60 * 60 * 1000;
    if (!fresh) {
      // Повторное нажатие той же ссылки: код уже потрачен, но этот Telegram уже подключён — не пугаем «устарела»
      const { count } = await admin
        .from('telegram_links')
        .select('user_id', { count: 'exact', head: true })
        .eq('chat_id', chatId);
      await reply(
        chatId,
        count
          ? '✅ Уведомления уже подключены. Я напишу сюда, когда в ваших коробках пройдёт жеребьёвка.'
          : '⏰ Ссылка устарела. Снимите и снова отметьте галочку уведомлений в своей карточке на сайте.',
      );
      return json({ ok: true });
    }

    // Один Telegram можно привязать к нескольким аккаунтам сайта (например, вход через почту и через Telegram):
    // тогда бот напишет по каждой коробке каждого аккаунта
    const { error } = await admin.from('telegram_links').upsert({
      user_id: code.user_id,
      chat_id: chatId,
      username: msg.from?.username ?? null,
      linked_at: new Date().toISOString(),
    });
    await admin.from('telegram_link_codes').delete().eq('code', arg);

    await reply(
      chatId,
      error
        ? '😕 Не получилось подключить уведомления. Попробуйте ещё раз чуть позже.'
        : '✅ Готово! Я напишу сюда, когда в ваших коробках пройдёт жеребьёвка.\n\nЧтобы отключить уведомления, отправьте /stop.',
    );
    return json({ ok: true });
  }

  if (command === '/stop') {
    await admin.from('telegram_links').delete().eq('chat_id', chatId);
    await reply(chatId, '🔕 Уведомления отключены для всех ваших аккаунтов на сайте. Включить снова можно в своей карточке.');
    return json({ ok: true });
  }

  await reply(chatId, 'Я умею только присылать уведомления о жеребьёвке 🎅 Чтобы отключить их, отправьте /stop.');
  return json({ ok: true });
});
