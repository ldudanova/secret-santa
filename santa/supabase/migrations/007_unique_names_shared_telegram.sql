-- =====================================================================
-- Миграция 007:
--  1) В одной коробке не может быть двух участников с одинаковым именем.
--     «Юля» и «юля», «Алёна» и «Алена», «Юля  К.» и «Юля К.» считаются одинаковыми;
--     «Юля» и «Юля К.», «Юля» и «Юлия» — разными.
--  2) Функция box_shared_telegram: карточки одной коробки, подключённые к одному Telegram
--     (скорее всего, это один человек с двумя аккаунтами).
-- Запуск: SQL Editor -> New query -> вставить -> Run. Можно запускать повторно.
-- =====================================================================

-- Имя в «сравнимом» виде: без лишних пробелов, без регистра, ё = е
create or replace function public.name_key(p_name text) returns text
language sql immutable as $$
  select translate(lower(regexp_replace(btrim(p_name), '\s+', ' ', 'g')), 'ё', 'е');
$$;

-- Если одинаковые имена уже есть, индекс не создастся — сначала покажем, какие
do $$
declare
  v_list text;
begin
  select string_agg(format('коробка «%s»: %s', b.name, d.names), '; ')
  into v_list
  from (
    select box_id, string_agg(name, ', ') as names
    from participants
    group by box_id, public.name_key(name)
    having count(*) > 1
  ) d
  join boxes b on b.id = d.box_id;

  if v_list is not null then
    raise exception 'Сначала переименуйте или удалите повторяющихся участников (%), потом запустите миграцию ещё раз', v_list;
  end if;
end $$;

create unique index if not exists participants_box_name_uniq
  on public.participants (box_id, public.name_key(name));

-- Группы карточек с общим Telegram.
-- Организатор видит все группы коробки, участник — только группу, где есть его карточка.
-- Номер группы условный (1, 2, …), сам Telegram никому не раскрывается.
create or replace function public.box_shared_telegram(p_box uuid)
returns table (participant_id uuid, group_no int)
language sql stable security definer set search_path = public as $$
  with linked as (
    select p.id, p.user_id, l.chat_id
    from participants p
    join telegram_links l on l.user_id = p.user_id
    where p.box_id = p_box
  ),
  dup as (
    select chat_id, dense_rank() over (order by chat_id)::int as group_no
    from linked
    group by chat_id
    having count(*) > 1
  )
  select lk.id, d.group_no
  from linked lk
  join dup d on d.chat_id = lk.chat_id
  where public.is_box_admin(p_box)
     or exists (select 1 from linked me where me.chat_id = lk.chat_id and me.user_id = auth.uid());
$$;

revoke execute on function public.box_shared_telegram(uuid) from public, anon;
grant  execute on function public.box_shared_telegram(uuid) to authenticated;
