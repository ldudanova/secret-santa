-- =====================================================================
-- Миграция 008: участник может сам выйти из коробки (удалить свою карточку).
-- Только до жеребьёвки. Вместе с карточкой удаляются её пожелания и исключения.
-- Организатор, выйдя из игры, остаётся организатором коробки.
-- Запуск: SQL Editor -> New query -> вставить -> Run. Можно запускать повторно.
-- =====================================================================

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
