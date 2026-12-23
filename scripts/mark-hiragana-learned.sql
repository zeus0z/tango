-- Marks every hiragana card as learned for specific accounts.
-- Plain SQL equivalent of scripts/mark-hiragana-learned.mjs, for the Supabase
-- dashboard SQL editor (runs as postgres) when no service role key is at hand.
--
-- No progress row: inserted as known. New/Learning/Relearning: promoted to
-- Review. Review: never touched. Idempotent; deletes nothing; does not touch
-- katakana, kanji or review_logs.
--
-- Before running: replace '<email-1>', '<email-2>' (lowercase) in the `targets`
-- CTE of EACH section. Add or remove entries as needed. Do not commit real emails.
-- Each section runs on its own: select it and run it. Run PREVIEW first and check
-- that it returns one row per account (a mistyped email silently matches nothing).


-- (1) PREVIEW (read-only)
with targets as (
  select id as user_id from auth.users
  where lower(email) in ('<email-1>', '<email-2>')
),
hira as (
  select id as card_id from public.cards where type = 'hiragana'
)
select
  t.user_id,
  count(h.card_id) as total_hiragana,
  count(p.card_id) as rows_present,
  count(*) filter (where p.state = 'Review') as already_review,
  count(*) filter (where h.card_id is not null and p.card_id is null) as would_insert,
  count(*) filter (where p.state in ('New', 'Learning', 'Relearning')) as would_promote
from targets t
left join hira h on true
left join public.user_card_progress p
  on p.user_id = t.user_id and p.card_id = h.card_id
group by t.user_id;


-- (2) APPLY (single statement)
with targets as (
  select id as user_id from auth.users
  where lower(email) in ('<email-1>', '<email-2>')
),
hira as (
  select id as card_id from public.cards where type = 'hiragana'
),
-- Referenced twice, so Postgres materializes it: one `days` value per row.
plan as (
  select t.user_id, h.card_id, 3 + floor(random() * 12)::int as days
  from targets t
  cross join hira h
),
inserted as (
  insert into public.user_card_progress
    (user_id, card_id, due, stability, difficulty, elapsed_days, scheduled_days,
     reps, lapses, state, last_review, source)
  select
    user_id, card_id, now() + days * interval '1 day', 14, 5, 0, days,
    1, 0, 'Review', now(), 'known'
  from plan
  on conflict (user_id, card_id) do nothing
  returning user_id
),
promoted as (
  update public.user_card_progress p
  set state = 'Review',
      stability = greatest(p.stability, 14),
      reps = greatest(p.reps, 1),
      scheduled_days = pl.days,
      due = now() + pl.days * interval '1 day',
      last_review = now()
  from plan pl
  where p.user_id = pl.user_id
    and p.card_id = pl.card_id
    and p.state in ('New', 'Learning', 'Relearning')
  returning p.user_id
)
select
  t.user_id,
  (select count(*) from inserted i where i.user_id = t.user_id) as inserted,
  (select count(*) from promoted pr where pr.user_id = t.user_id) as promoted
from targets t;


-- (3) VERIFY (read-only)
with targets as (
  select id as user_id from auth.users
  where lower(email) in ('<email-1>', '<email-2>')
),
hira as (
  select id as card_id from public.cards where type = 'hiragana'
)
select
  t.user_id,
  count(*) filter (where p.state = 'Review' and p.reps > 0) as learned,
  count(h.card_id) as total_hiragana
from targets t
left join hira h on true
left join public.user_card_progress p
  on p.user_id = t.user_id and p.card_id = h.card_id
group by t.user_id;
