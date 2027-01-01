-- Online progress and a checked leaderboard. Adds new objects only; the older
-- users and scores tables keep working until the new version is live.

create table public.drivers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  username text not null check (username ~ '^[A-Za-z0-9_-]{3,20}$'),
  country text check (country ~ '^[A-Z]{2}$'),
  progress jsonb not null check (pg_column_size(progress) < 8192),
  version integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index drivers_username_key on public.drivers (lower(username));

create table public.runs (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.drivers (user_id) on delete cascade,
  season smallint not null,
  world smallint not null check (world between 0 and 5),
  car smallint not null check (car between 0 and 2),
  score integer not null check (score >= 0),
  level integer not null check (level >= 1),
  -- Hash of the key presses, so the same recording counts once for everyone.
  fingerprint text not null unique,
  created_at timestamptz not null default now()
);
create index runs_user_idx on public.runs (user_id);
create index runs_board_idx on public.runs (season, world, score desc);
create index runs_recent_idx on public.runs (season, created_at);

-- No policies on purpose: players never touch these tables directly. The game
-- server writes, and the leaderboard function returns the public columns.
alter table public.drivers enable row level security;
alter table public.runs enable row level security;
revoke all on public.drivers, public.runs from public, anon, authenticated;
grant select, insert, update, delete on public.drivers, public.runs to service_role;

create function public.driver_get(p_user uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'username', d.username, 'progress', d.progress, 'version', d.version)
  from public.drivers d where d.user_id = p_user;
$$;

-- Creates the driver, or renames an existing one without touching progress.
create function public.driver_claim(
  p_user uuid, p_username text, p_country text, p_progress jsonb)
returns jsonb language plpgsql set search_path = '' as $$
begin
  insert into public.drivers (user_id, username, country, progress)
  values (p_user, p_username, p_country, p_progress)
  on conflict (user_id) do update
    set username = excluded.username,
        country = coalesce(public.drivers.country, excluded.country),
        updated_at = now();
  return public.driver_get(p_user);
end $$;

-- Returns null when another request changed the driver first.
create function public.driver_save(p_user uuid, p_version integer, p_progress jsonb)
returns jsonb language plpgsql set search_path = '' as $$
begin
  update public.drivers
  set progress = p_progress, version = version + 1, updated_at = now()
  where user_id = p_user and version = p_version;
  if not found then return null; end if;
  return public.driver_get(p_user);
end $$;

-- Stores the run and its rewards together, or neither.
create function public.record_run(
  p_user uuid, p_version integer, p_progress jsonb, p_season integer,
  p_world integer, p_car integer, p_score integer, p_level integer,
  p_fingerprint text)
returns jsonb language plpgsql set search_path = '' as $$
declare saved jsonb;
begin
  saved := public.driver_save(p_user, p_version, p_progress);
  if saved is null then return null; end if;
  insert into public.runs (user_id, season, world, car, score, level, fingerprint)
  values (p_user, p_season, p_world, p_car, p_score, p_level, p_fingerprint);
  return saved;
end $$;

-- Best run per driver. p_world and p_days are optional filters.
create function public.leaderboard(
  p_season integer, p_world integer default null, p_days integer default null,
  p_limit integer default 10)
returns table (
  place bigint, username text, country text, score integer, level integer,
  world smallint)
language sql stable security definer set search_path = '' as $$
  with best as (
    select distinct on (r.user_id) r.user_id, r.score, r.level, r.world, r.created_at
    from public.runs r
    where r.season = p_season
      and (p_world is null or r.world = p_world)
      and (p_days is null or r.created_at >= now() - make_interval(days => p_days))
    order by r.user_id, r.score desc, r.created_at
  )
  select row_number() over (order by b.score desc, b.created_at),
    d.username, d.country, b.score, b.level, b.world
  from best b join public.drivers d on d.user_id = b.user_id
  order by b.score desc, b.created_at
  limit least(greatest(coalesce(p_limit, 10), 1), 100);
$$;

revoke execute on function
  public.driver_get(uuid),
  public.driver_claim(uuid, text, text, jsonb),
  public.driver_save(uuid, integer, jsonb),
  public.record_run(uuid, integer, jsonb, integer, integer, integer, integer, integer, text),
  public.leaderboard(integer, integer, integer, integer)
from public, anon, authenticated;
grant execute on function
  public.driver_get(uuid),
  public.driver_claim(uuid, text, text, jsonb),
  public.driver_save(uuid, integer, jsonb),
  public.record_run(uuid, integer, jsonb, integer, integer, integer, integer, integer, text)
to service_role;
grant execute on function public.leaderboard(integer, integer, integer, integer)
to anon, authenticated, service_role;
