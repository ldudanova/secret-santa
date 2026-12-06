-- =====================================================================
-- Миграция 002: организатор видит карточки всех участников своей коробки
-- (пожелания, адрес, телефон). Только чтение: менять карточку может лишь её владелец.
-- Запуск: SQL Editor -> New query -> вставить -> Run. Можно запускать повторно.
-- =====================================================================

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
