-- =====================================================================
-- Миграция 004: отметка «Санта посмотрел подопечного»
-- После первого «Показать» подопечный больше не прячется, а остальные
-- видят у участника «знает, кому дарить».
-- Запуск: SQL Editor -> New query -> вставить -> Run. Можно запускать повторно.
-- =====================================================================

alter table public.assignments add column if not exists seen_at timestamptz;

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

revoke execute on function public.mark_giftee_seen(uuid) from public, anon;
grant  execute on function public.mark_giftee_seen(uuid) to authenticated;
revoke execute on function public.box_seen_status(uuid) from public, anon;
grant  execute on function public.box_seen_status(uuid) to authenticated;
