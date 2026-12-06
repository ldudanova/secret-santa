-- =====================================================================
-- Миграция 006: подключение уведомлений в Telegram через бота
-- Человек нажимает на сайте «Получать уведомления в Telegram» → сайт создаёт
-- одноразовый код → открывается бот с этим кодом → человек жмёт Start →
-- функция telegram-webhook записывает пару «аккаунт ↔ номер чата» в telegram_links.
-- Запуск: SQL Editor -> New query -> вставить -> Run. Можно запускать повторно.
-- =====================================================================

-- Кому из пользователей сайта бот может писать
create table if not exists public.telegram_links (
  user_id   uuid primary key references auth.users(id) on delete cascade,
  chat_id   bigint not null,
  username  text,
  linked_at timestamptz not null default now()
);

-- Одноразовые коды для привязки (живут 1 час)
create table if not exists public.telegram_link_codes (
  code       text primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.telegram_links      enable row level security;
alter table public.telegram_link_codes enable row level security;

-- Пользователь видит и может удалить (отключить) только свою привязку.
-- Записывает привязку только функция telegram-webhook (служебным ключом, в обход RLS).
drop policy if exists telegram_links_select on public.telegram_links;
create policy telegram_links_select on public.telegram_links for select to authenticated
  using (user_id = auth.uid());
drop policy if exists telegram_links_delete on public.telegram_links;
create policy telegram_links_delete on public.telegram_links for delete to authenticated
  using (user_id = auth.uid());
-- К кодам у сайта прямого доступа нет — только через функцию ниже

-- Новый код привязки для текущего пользователя (старые коды удаляются)
create or replace function public.create_telegram_link_code() returns text
language plpgsql security definer set search_path = public as $$
declare
  v_code text := replace(gen_random_uuid()::text, '-', '');
begin
  if auth.uid() is null then raise exception 'Нужно войти'; end if;
  delete from telegram_link_codes where user_id = auth.uid() or created_at < now() - interval '1 hour';
  insert into telegram_link_codes (code, user_id) values (v_code, auth.uid());
  return v_code;
end $$;

revoke execute on function public.create_telegram_link_code() from public, anon;
grant  execute on function public.create_telegram_link_code() to authenticated;
