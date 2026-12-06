-- =====================================================================
-- Миграция 003: организатор может редактировать карточку любого участника
-- (пожелания, адрес, телефон). Имя участника организатор менять уже мог.
-- Запуск: SQL Editor -> New query -> вставить -> Run. Можно запускать повторно.
-- =====================================================================

drop policy if exists details_write on public.participant_details;

create policy details_write on public.participant_details for all to authenticated
  using (exists (select 1 from participants p
                 where p.id = participant_id
                   and (p.user_id = auth.uid() or public.is_box_admin(p.box_id))))
  with check (exists (select 1 from participants p
                      where p.id = participant_id
                        and (p.user_id = auth.uid() or public.is_box_admin(p.box_id))));
