-- Reset progress was a silent no-op: RLS was enabled on these tables with
-- SELECT/INSERT/UPDATE policies only, so DELETE matched 0 rows (no error).
-- Allow users to delete their own rows.
create policy "Users can delete own progress"
  on user_card_progress for delete using (auth.uid() = user_id);

create policy "Users can delete own logs"
  on review_logs for delete using (auth.uid() = user_id);
