-- Times Sprint push alerts. Paste all of this into Supabase > SQL Editor > New query, then press Run.

-- Remember which scores have already sent alerts.
alter table public.scores add column if not exists notified boolean not null default false;

-- Phones that want alerts. Nobody can read this table from the app; it is only changed through the two functions below.
create table if not exists public.push_subs (
  endpoint text primary key check (endpoint like 'https://%' and char_length(endpoint) < 1000),
  p256dh text not null check (char_length(p256dh) < 200),
  auth text not null check (char_length(auth) < 100),
  name text not null check (char_length(name) between 1 and 16),
  updated_at timestamptz not null default now()
);
alter table public.push_subs enable row level security;

create or replace function public.save_push_sub(p_endpoint text, p_p256dh text, p_auth text, p_name text)
returns void language sql security definer set search_path = public as $$
  insert into public.push_subs (endpoint, p256dh, auth, name) values (p_endpoint, p_p256dh, p_auth, p_name)
  on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, name = excluded.name, updated_at = now();
$$;
create or replace function public.remove_push_sub(p_endpoint text)
returns void language sql security definer set search_path = public as $$
  delete from public.push_subs where endpoint = p_endpoint;
$$;
grant execute on function public.save_push_sub(text, text, text, text) to anon, authenticated;
grant execute on function public.remove_push_sub(text) to anon, authenticated;

-- Each new score asks the notify-beaten function to check whose best time it just passed.
create extension if not exists pg_net with schema extensions;
create or replace function public.scores_notify() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(
    url := 'https://rjxdezqgdfjrbirhzovm.supabase.co/functions/v1/notify-beaten',
    body := jsonb_build_object('id', new.id),
    headers := '{"Content-Type": "application/json"}'::jsonb
  );
  return new;
end $$;
drop trigger if exists scores_notify on public.scores;
create trigger scores_notify after insert on public.scores for each row execute function public.scores_notify();
