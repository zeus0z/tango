-- "Hiragana I already know": a kana the user marked as known is stored as a
-- normal FSRS row in user_card_progress, tagged source = 'known'. Rows written
-- by lessons/reviews keep the default 'learned'.
--
-- RLS: no policy changes needed. The existing own-row policies
-- (SELECT / INSERT / UPDATE / DELETE, auth.uid() = user_id — DELETE added in
-- 20260630000000) are row-level and therefore cover the new column, and the
-- table-level grant in 20260628000000_grants.sql covers it too.
alter table public.user_card_progress
  add column source text not null default 'learned'
    constraint user_card_progress_source_check check (source in ('learned', 'known'));

-- Atomic "un-mark": deletes the caller's known row only while it is still an
-- unreviewed known row (source = 'known', reps <= 1, no review_logs for the
-- card). A single statement, so a review that lands in between can't be lost.
-- SECURITY INVOKER: RLS still applies (own-row DELETE policy); auth.uid() is
-- additionally pinned in the WHERE clause.
create or replace function public.unmark_known_card(p_card_id uuid)
returns boolean
language sql
security invoker
set search_path = public
as $$
  with deleted as (
    delete from public.user_card_progress p
    where p.user_id = auth.uid()
      and p.card_id = p_card_id
      and p.source = 'known'
      and p.reps <= 1
      and not exists (
        select 1 from public.review_logs l
        where l.user_id = auth.uid() and l.card_id = p_card_id
      )
    returning 1
  )
  select exists (select 1 from deleted);
$$;

revoke all on function public.unmark_known_card(uuid) from public, anon;
grant execute on function public.unmark_known_card(uuid) to authenticated;
