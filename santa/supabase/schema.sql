-- =====================================================================
-- Тайный Санта: схема для Supabase
-- Запуск: Supabase Dashboard -> SQL Editor -> New query -> вставить -> Run
-- Запускать один раз целиком. Для повторного запуска сначала удалите таблицы.
-- =====================================================================

-- ---------- 1. ТАБЛИЦЫ ----------

create table public.boxes (
  id             uuid primary key default gen_random_uuid(),
  admin_id       uuid not null references auth.users(id) on delete cascade,
  name           text not null check (length(trim(name)) > 0),
  budget_enabled boolean not null default false,
  currency       text not null default 'EUR',
  budget_min     numeric check (budget_min >= 0),
  budget_max     numeric check (budget_max >= 0),
  invite_code    text not null unique
                 default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12),
  status         text not null default 'draft' check (status in ('draft', 'drawn')),
  created_at     timestamptz not null default now(),
  check (budget_min is null or budget_max is null or budget_min <= budget_max)
);

-- Участник коробки. Если админ не играет, у него НЕТ строки в этой таблице.
-- user_id пустой = "заготовка", которую админ внёс вручную и которую ещё никто не занял.
create table public.participants (
  id         uuid primary key default gen_random_uuid(),
  box_id     uuid not null references public.boxes(id) on delete cascade,
  user_id    uuid references auth.users(id) on delete set null,
  name       text not null check (length(trim(name)) > 0),
  avatar_url text,                               -- на будущее (v2)
  created_at timestamptz not null default now(),
  unique (box_id, user_id)
);
create index on public.participants (box_id);
create index on public.participants (user_id);

-- Приватные данные: видит только сам участник и его Санта (после жеребьёвки)
create table public.participant_details (
  participant_id uuid primary key references public.participants(id) on delete cascade,
  wishes         text,
  address        text,
  phone          text
);

-- "giver не дарит receiver"; mutual = то же самое в обратную сторону
create table public.exclusions (
  id          uuid primary key default gen_random_uuid(),
  box_id      uuid not null references public.boxes(id) on delete cascade,
  giver_id    uuid not null references public.participants(id) on delete cascade,
  receiver_id uuid not null references public.participants(id) on delete cascade,
  mutual      boolean not null default true,
  check (giver_id <> receiver_id)
);
create index on public.exclusions (box_id);

create table public.assignments (
  id        uuid primary key default gen_random_uuid(),
  box_id    uuid not null references public.boxes(id) on delete cascade,
  santa_id  uuid not null references public.participants(id) on delete cascade,
  giftee_id uuid not null references public.participants(id) on delete cascade,
  seen_at   timestamptz,                          -- когда Санта впервые открыл подопечного
  tg_notified_at timestamptz,                     -- когда Санте ушло уведомление в Telegram
  unique (box_id, santa_id),
  unique (box_id, giftee_id),
  check (santa_id <> giftee_id)
);

-- ---------- 2. ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ДЛЯ ПОЛИТИК ----------
-- security definer: выполняются в обход RLS, чтобы политики не зацикливались

create or replace function public.is_box_admin(p_box uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from boxes where id = p_box and admin_id = auth.uid());
$$;

create or replace function public.is_box_member(p_box uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_box_admin(p_box)
      or exists (select 1 from participants where box_id = p_box and user_id = auth.uid());
$$;

create or replace function public.box_is_draft(p_box uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from boxes where id = p_box and status = 'draft');
$$;

-- Детали участника видит он сам, организатор коробки и тот, кто ему дарит (его Санта)
create or replace function public.can_read_details(p_participant uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from participants where id = p_participant and user_id = auth.uid())
      or exists (
        select 1
        from participants p
        join boxes b on b.id = p.box_id
        where p.id = p_participant and b.admin_id = auth.uid()
      )
      or exists (
        select 1
        from assignments a
        join participants s on s.id = a.santa_id
        where a.giftee_id = p_participant and s.user_id = auth.uid()
      );
$$;

-- ---------- 3. RLS ----------

alter table public.boxes               enable row level security;
alter table public.participants        enable row level security;
alter table public.participant_details enable row level security;
alter table public.exclusions          enable row level security;
alter table public.assignments         enable row level security;

-- boxes: создание только через create_box(); менять можно только настройки
create policy boxes_select on public.boxes for select to authenticated
  using (public.is_box_member(id));
create policy boxes_update on public.boxes for update to authenticated
  using (admin_id = auth.uid()) with check (admin_id = auth.uid());
create policy boxes_delete on public.boxes for delete to authenticated
  using (admin_id = auth.uid());
revoke update on public.boxes from authenticated;
grant  update (name, budget_enabled, currency, budget_min, budget_max)
  on public.boxes to authenticated;

-- participants: видят все участники коробки; админ добавляет "заготовки" в черновике
create policy participants_select on public.participants for select to authenticated
  using (public.is_box_member(box_id));
create policy participants_insert on public.participants for insert to authenticated
  with check (public.is_box_admin(box_id) and user_id is null and public.box_is_draft(box_id));
create policy participants_update on public.participants for update to authenticated
  using (user_id = auth.uid() or public.is_box_admin(box_id))
  with check (user_id = auth.uid() or public.is_box_admin(box_id));
create policy participants_delete on public.participants for delete to authenticated
  using (public.is_box_admin(box_id) and public.box_is_draft(box_id));
revoke update on public.participants from authenticated;
grant  update (name, avatar_url) on public.participants to authenticated;

-- participant_details: читают владелец, организатор и Санта; пишут владелец и организатор
create policy details_select on public.participant_details for select to authenticated
  using (public.can_read_details(participant_id));
create policy details_write on public.participant_details for all to authenticated
  using (exists (select 1 from participants p
                 where p.id = participant_id
                   and (p.user_id = auth.uid() or public.is_box_admin(p.box_id))))
  with check (exists (select 1 from participants p
                      where p.id = participant_id
                        and (p.user_id = auth.uid() or public.is_box_admin(p.box_id))));

-- exclusions: только админ
create policy exclusions_admin on public.exclusions for all to authenticated
  using (public.is_box_admin(box_id))
  with check (public.is_box_admin(box_id) and public.box_is_draft(box_id));

-- assignments: админ видит все, участник видит только строку, где он Санта.
-- Записывать напрямую нельзя (нет insert/update/delete политик): только через save_draw().
create policy assignments_select on public.assignments for select to authenticated
  using (
    public.is_box_admin(box_id)
    or exists (select 1 from participants p
               where p.id = santa_id and p.user_id = auth.uid())
  );

-- ---------- 4. RPC-ФУНКЦИИ ----------

-- Создание коробки (до 3 на пользователя) + опционально сам админ как участник
create or replace function public.create_box(
  p_name text,
  p_budget_enabled boolean,
  p_currency text,
  p_min numeric,
  p_max numeric,
  p_admin_takes_part boolean,
  p_admin_name text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'Нужно войти'; end if;
  if (select count(*) from boxes where admin_id = auth.uid()) >= 3 then
    raise exception 'Можно создать не более 3 коробок';
  end if;

  insert into boxes (admin_id, name, budget_enabled, currency, budget_min, budget_max)
  values (auth.uid(), trim(p_name), p_budget_enabled, coalesce(p_currency, 'EUR'), p_min, p_max)
  returning id into v_id;

  if p_admin_takes_part then
    if coalesce(trim(p_admin_name), '') = '' then raise exception 'Укажите своё имя'; end if;
    insert into participants (box_id, user_id, name) values (v_id, auth.uid(), trim(p_admin_name));
  end if;

  return v_id;
end $$;

-- Экран по ссылке-приглашению: название коробки + свободные имена из списка админа
create or replace function public.get_box_by_invite(p_code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', b.id,
    'name', b.name,
    'status', b.status,
    'free_participants', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name) order by p.name)
      from participants p
      where p.box_id = b.id and p.user_id is null
    ), '[]'::jsonb)
  )
  from boxes b
  where b.invite_code = p_code;
$$;

-- Вход в коробку: занять имя из списка (p_participant_id) или создать новую карточку (p_name)
create or replace function public.join_box(
  p_code text,
  p_participant_id uuid default null,
  p_name text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_box boxes%rowtype;
  v_id  uuid;
begin
  if auth.uid() is null then raise exception 'Нужно войти'; end if;

  select * into v_box from boxes where invite_code = p_code;
  if not found then raise exception 'Коробка не найдена'; end if;

  -- уже участник: просто вернуть свою карточку
  select id into v_id from participants where box_id = v_box.id and user_id = auth.uid();
  if v_id is not null then return v_id; end if;

  if v_box.status <> 'draft' then raise exception 'Жеребьёвка уже проведена'; end if;

  if p_participant_id is not null then
    update participants set user_id = auth.uid()
    where id = p_participant_id and box_id = v_box.id and user_id is null
    returning id into v_id;
    if v_id is null then raise exception 'Это имя уже занято'; end if;
  else
    if coalesce(trim(p_name), '') = '' then raise exception 'Укажите имя'; end if;
    insert into participants (box_id, user_id, name)
    values (v_box.id, auth.uid(), trim(p_name))
    returning id into v_id;
  end if;

  return v_id;
end $$;

-- Сохранение жеребьёвки. Круг строит клиент админа (см. draw.ts),
-- а здесь всё проверяется: админ, состав, исключения, ровно один круг.
-- Любая ошибка откатывает всю функцию целиком (в том числе удаление карточек).
-- Незанятые карточки (user_id is null) в жеребьёвке не участвуют:
--   p_drop_unclaimed = false -> ошибка, если такие карточки есть;
--   p_drop_unclaimed = true  -> они удаляются вместе со своими исключениями.
create or replace function public.save_draw(
  p_box uuid,
  p_pairs jsonb,
  p_drop_unclaimed boolean default false
) returns void
language plpgsql security definer set search_path = public as $$
declare
  n       int;
  cnt     int;
  v_start uuid;
  v_cur   uuid;
  v_steps int := 0;
begin
  if not public.is_box_admin(p_box) then raise exception 'Только админ может проводить жеребьёвку'; end if;
  if not public.box_is_draft(p_box) then raise exception 'Жеребьёвка уже проведена'; end if;

  if exists (select 1 from participants where box_id = p_box and user_id is null) then
    if not p_drop_unclaimed then
      raise exception 'Не все участники заняли свои карточки';
    end if;
    delete from participants where box_id = p_box and user_id is null;
  end if;

  select count(*) into n from participants where box_id = p_box;
  if n < 3 then raise exception 'Нужно минимум 3 участника'; end if;

  insert into assignments (box_id, santa_id, giftee_id)
  select p_box, (e->>'santa')::uuid, (e->>'giftee')::uuid
  from jsonb_array_elements(p_pairs) e;

  -- все пары относятся к участникам этой коробки, и их ровно n
  select count(*) into cnt
  from assignments a
  join participants s on s.id = a.santa_id  and s.box_id = p_box
  join participants g on g.id = a.giftee_id and g.box_id = p_box
  where a.box_id = p_box;
  if cnt <> n or (select count(*) from assignments where box_id = p_box) <> n then
    raise exception 'Некорректный набор пар';
  end if;

  -- исключения
  if exists (
    select 1
    from assignments a
    join exclusions x on x.box_id = a.box_id
    where a.box_id = p_box
      and ((x.giver_id = a.santa_id and x.receiver_id = a.giftee_id)
        or (x.mutual and x.giver_id = a.giftee_id and x.receiver_id = a.santa_id))
  ) then
    raise exception 'Нарушено правило исключений';
  end if;

  -- ровно один круг: от любого Санты за n шагов возвращаемся в него
  select santa_id into v_start from assignments where box_id = p_box limit 1;
  v_cur := v_start;
  loop
    select giftee_id into v_cur from assignments where box_id = p_box and santa_id = v_cur;
    v_steps := v_steps + 1;
    exit when v_cur = v_start or v_steps > n;
  end loop;
  if v_steps <> n then raise exception 'Жеребьёвка должна быть одним кругом'; end if;

  update boxes set status = 'drawn' where id = p_box;
end $$;

-- Отмена жеребьёвки (вернуть коробку в черновик)
create or replace function public.reset_draw(p_box uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_box_admin(p_box) then raise exception 'Только админ'; end if;
  delete from assignments where box_id = p_box;
  update boxes set status = 'draft' where id = p_box;
end $$;

-- Санта открыл своего подопечного: запоминаем время (только первый раз)
create or replace function public.mark_giftee_seen(p_box uuid) returns void
language sql security definer set search_path = public as $$
  update assignments a
  set seen_at = now()
  from participants s
  where a.box_id = p_box and a.seen_at is null
    and s.id = a.santa_id and s.user_id = auth.uid();
$$;

-- Кто из участников коробки уже посмотрел своего подопечного.
-- Видно всем участникам коробки; сами пары НЕ раскрываются.
create or replace function public.box_seen_status(p_box uuid)
returns table (participant_id uuid, seen boolean)
language sql stable security definer set search_path = public as $$
  select a.santa_id, a.seen_at is not null
  from assignments a
  where a.box_id = p_box and public.is_box_member(p_box);
$$;

-- ---------- TELEGRAM: кому бот может писать (см. миграцию 006) ----------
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

-- ---------- УНИКАЛЬНЫЕ ИМЕНА И ОБЩИЙ TELEGRAM (см. миграцию 007) ----------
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

-- ---------- ВЫХОД ИЗ КОРОБКИ (см. миграцию 008) ----------
create or replace function public.leave_box(p_box uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then raise exception 'Нужно войти'; end if;

  select id into v_id from participants where box_id = p_box and user_id = auth.uid();
  if v_id is null then raise exception 'Вы не участвуете в этой коробке'; end if;

  if not public.box_is_draft(p_box) then
    raise exception 'Жеребьёвка уже проведена. Чтобы выйти, попросите организатора отменить её';
  end if;

  delete from participants where id = v_id;
end $$;

revoke execute on function public.leave_box(uuid) from public, anon;
grant  execute on function public.leave_box(uuid) to authenticated;

-- ---------- 5. ПРАВА НА ВЫЗОВ ФУНКЦИЙ ----------
-- Только для вошедших пользователей
revoke execute on all functions in schema public from public, anon;
grant  execute on all functions in schema public to authenticated;
