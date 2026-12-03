-- Times Sprint database. Paste all of this into Supabase > SQL Editor > New query, then press Run.

-- 1. Shared high-score board: anyone can read it and add a score.
create table if not exists public.scores (
  id bigint generated always as identity primary key,
  quiz text not null check (char_length(quiz) between 1 and 40),
  name text not null check (char_length(name) between 1 and 16),
  time real not null check (time > 0 and time < 36000),
  pct int not null check (pct between 0 and 100),
  eid bigint,
  created_at timestamptz not null default now()
);
create index if not exists scores_quiz_time on public.scores (quiz, time);
alter table public.scores enable row level security;
drop policy if exists "anyone can read scores" on public.scores;
create policy "anyone can read scores" on public.scores for select to anon, authenticated using (true);
drop policy if exists "anyone can add a score" on public.scores;
create policy "anyone can add a score" on public.scores for insert to anon, authenticated with check (true);
grant select, insert on public.scores to anon, authenticated;

-- 2. Each signed-in player's own rounds and stars: only that player can see or change them.
create table if not exists public.rounds (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  quiz text not null check (char_length(quiz) between 1 and 40),
  name text not null check (char_length(name) between 1 and 16),
  time real not null check (time > 0 and time < 36000),
  pct int not null check (pct between 0 and 100),
  star boolean not null default false,
  eid bigint not null,
  created_at timestamptz not null default now(),
  unique (user_id, eid)
);
alter table public.rounds enable row level security;
drop policy if exists "players see their own rounds" on public.rounds;
create policy "players see their own rounds" on public.rounds for select to authenticated using (user_id = auth.uid());
drop policy if exists "players add their own rounds" on public.rounds;
create policy "players add their own rounds" on public.rounds for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "players star their own rounds" on public.rounds;
create policy "players star their own rounds" on public.rounds for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
grant select, insert, update on public.rounds to authenticated;
