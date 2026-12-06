-- =====================================================================
-- Миграция 001: жеребьёвка с незанятыми карточками
-- Для базы, где schema.sql УЖЕ запущен. Запуск: SQL Editor -> New query -> Run.
-- Этот файл можно запускать повторно: он ничего не ломает.
-- (В новом проекте запускать не нужно: schema.sql уже содержит эту версию.)
-- =====================================================================

-- Старая версия функции (2 параметра). Без удаления обе версии существовали бы
-- одновременно, и вызов из приложения стал бы неоднозначным.
drop function if exists public.save_draw(uuid, jsonb);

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

-- Вызывать функцию могут только вошедшие пользователи
revoke execute on function public.save_draw(uuid, jsonb, boolean) from public, anon;
grant  execute on function public.save_draw(uuid, jsonb, boolean) to authenticated;
