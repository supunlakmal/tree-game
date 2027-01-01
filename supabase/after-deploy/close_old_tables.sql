-- Run this ONLY after the new version of the game is live. The old version
-- writes to these tables and stops saving scores once this is applied.
-- Keeps every old player and score, but nobody can add or change them.
drop policy if exists "Allow anonymous insert" on public.users;
drop policy if exists "Allow anonymous update last_played" on public.users;
drop policy if exists "Users can insert their own scores" on public.scores;
