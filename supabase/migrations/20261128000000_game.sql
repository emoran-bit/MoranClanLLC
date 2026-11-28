-- House of Traitors: the game's database.
--
-- Who may do what:
--   * The tables live in the schema "game", which the public API does not expose, and on which the client roles
--     (anon, authenticated) have no rights at all. Row level security is on with no policies, so even a mistaken
--     grant would return nothing.
--   * The game server (the Vercel functions, holding the secret key) is the only writer. It calls the mc_* functions
--     below, which only the service role may execute.
--   * A signed-in device may call exactly two things: mc_view(code), which returns that device's own view and
--     nothing else, and mc_is_member(topic), which the realtime service uses to decide whether that device may listen
--     to a room's "something changed" signal. The signal carries no confidential state.
-- This file is safe to run more than once.

create schema if not exists game;
revoke all on schema game from public, anon, authenticated;

create table if not exists game.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  host_uid uuid not null,
  created_at timestamptz not null default now(),
  status text not null default 'lobby',            -- lobby | season | ended
  settings jsonb not null default '{}',
  seed bigint not null default 0,
  season int not null default 0,
  version bigint not null default 1,
  clock_base_wall timestamptz not null default now(),
  clock_base_game double precision not null default 0,
  running boolean not null default false,
  speed real not null default 1,
  pause jsonb,
  pub jsonb not null default '{}',
  stage jsonb not null default '{}',
  wake double precision,
  mat_seq bigint not null default 0,
  mat_at double precision not null default 0,
  snap jsonb,
  snap_used bigint not null default 0
);
create table if not exists game.members (
  room_id uuid not null references game.rooms(id) on delete cascade,
  uid uuid not null,
  pid text not null,
  kind text not null default 'player',             -- screen | player
  name text not null default '',
  character jsonb,
  joined_at timestamptz not null default now(),
  seen_at timestamptz not null default now(),
  view text not null default '{}',
  primary key (room_id, uid),
  unique (room_id, pid)
);
create table if not exists game.inputs (
  room_id uuid not null references game.rooms(id) on delete cascade,
  seq bigint generated always as identity,
  season int not null,
  at double precision not null,
  pid text not null,
  op text not null,
  d jsonb not null default '{}',
  created_at timestamptz not null default now(),
  primary key (room_id, seq)
);
create index if not exists inputs_room_season on game.inputs (room_id, season, seq);

alter table game.rooms enable row level security;
alter table game.members enable row level security;
alter table game.inputs enable row level security;
revoke all on all tables in schema game from public, anon, authenticated;

-- The room's game clock, in seconds. It stops while the room is paused.
create or replace function game.now_game(r game.rooms) returns double precision language sql stable as $$
  select r.clock_base_game + case when r.running then extract(epoch from (clock_timestamp() - r.clock_base_wall)) * r.speed else 0 end
$$;

create or replace function game.poke(r game.rooms, extra jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(jsonb_build_object('v', r.version) || coalesce(extra, '{}'::jsonb), 'poke', 'room:' || r.id::text, true);
exception when others then
  null;  -- a lost signal is recovered by the devices' own polling; it must never fail a move
end $$;

-- ---------- server only ----------

create or replace function public.mc_create(p_uid uuid, p_code text, p_settings jsonb, p_speed real, p_pub jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r game.rooms;
begin
  delete from game.rooms where created_at < now() - interval '3 days';
  insert into game.rooms (code, host_uid, settings, speed, pub) values (upper(p_code), p_uid, coalesce(p_settings, '{}'), greatest(1, coalesce(p_speed, 1)), coalesce(p_pub, '{}'))
    on conflict (code) do nothing returning * into r;
  if r.id is null then return jsonb_build_object('error', 'taken'); end if;
  insert into game.members (room_id, uid, pid, kind, name) values (r.id, p_uid, 'screen', 'screen', 'Screen');
  return jsonb_build_object('id', r.id, 'code', r.code);
end $$;

-- Everything the server needs to work on a room. p_inputs: also return the moves since the last restart point.
create or replace function public.mc_load(p_code text, p_inputs boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r game.rooms; res jsonb;
begin
  select * into r from game.rooms where code = upper(p_code);
  if r.id is null then return null; end if;
  res := jsonb_build_object(
    'room', to_jsonb(r) - 'snap' - 'pub' - 'stage',
    'now', game.now_game(r),
    'members', coalesce((select jsonb_agg(jsonb_build_object('uid', m.uid, 'pid', m.pid, 'kind', m.kind, 'name', m.name, 'character', m.character) order by m.joined_at) from game.members m where m.room_id = r.id), '[]'::jsonb));
  if p_inputs then
    res := res || jsonb_build_object('snap', r.snap, 'pub', r.pub,
      'inputs', coalesce((select jsonb_agg(jsonb_build_object('seq', i.seq, 'at', i.at, 'pid', i.pid, 'op', i.op, 'd', i.d) order by i.seq) from game.inputs i where i.room_id = r.id and i.season = r.season and i.seq > r.snap_used), '[]'::jsonb));
  end if;
  return res;
end $$;

create or replace function public.mc_member_put(p_room uuid, p_uid uuid, p_pid text, p_name text, p_character jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  insert into game.members (room_id, uid, pid, kind, name, character) values (p_room, p_uid, p_pid, 'player', p_name, p_character)
    on conflict (room_id, uid) do update set name = excluded.name, character = excluded.character, seen_at = now() where game.members.kind = 'player';
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.mc_member_drop(p_room uuid, p_pid text)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  delete from game.members where room_id = p_room and pid = p_pid and kind = 'player';
  return jsonb_build_object('ok', true);
end $$;

-- Change a room's own fields (settings, status, pause, public state...). Refused if someone else changed the room first.
create or replace function public.mc_room_update(p_room uuid, p_version bigint, p_patch jsonb, p_poke jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r game.rooms; g double precision;
begin
  select * into r from game.rooms where id = p_room for update;
  if r.id is null then return jsonb_build_object('error', 'gone'); end if;
  if p_version is not null and r.version <> p_version then return jsonb_build_object('error', 'conflict', 'version', r.version); end if;
  g := game.now_game(r);
  if p_patch ? 'settings' then r.settings := p_patch->'settings'; end if;
  if p_patch ? 'status' then r.status := p_patch->>'status'; end if;
  if p_patch ? 'pub' then r.pub := p_patch->'pub'; end if;
  if p_patch ? 'stage' then r.stage := p_patch->'stage'; end if;
  if p_patch ? 'pause' then r.pause := nullif(p_patch->'pause', 'null'::jsonb); end if;
  if p_patch ? 'seed' then r.seed := (p_patch->>'seed')::bigint; end if;
  if p_patch ? 'begin' then      -- a new season: a fresh clock and a clean slate
    r.season := r.season + 1; r.clock_base_game := 0; r.clock_base_wall := clock_timestamp(); r.running := true;
    r.snap := null; r.snap_used := 0; r.mat_seq := 0; r.mat_at := 0; r.wake := 0; r.pause := null;
  end if;
  if p_patch ? 'running' then
    if (p_patch->>'running')::boolean and not r.running then r.clock_base_wall := clock_timestamp(); r.running := true;
    elsif not (p_patch->>'running')::boolean and r.running then r.clock_base_game := g; r.running := false; end if;
  end if;
  r.version := r.version + 1;
  update game.rooms set settings = r.settings, status = r.status, pub = r.pub, stage = r.stage, pause = r.pause, seed = r.seed, season = r.season,
    clock_base_game = r.clock_base_game, clock_base_wall = r.clock_base_wall, running = r.running, snap = r.snap, snap_used = r.snap_used,
    mat_seq = r.mat_seq, mat_at = r.mat_at, wake = r.wake, version = r.version where id = r.id;
  perform game.poke(r, p_poke);
  return jsonb_build_object('ok', true, 'version', r.version, 'now', game.now_game(r));
end $$;

-- Record one move by one player, stamped by the database clock, and hand back what the server needs to work out its effect.
create or replace function public.mc_act(p_code text, p_uid uuid, p_op text, p_d jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r game.rooms; m game.members; g double precision; recent int; s bigint;
begin
  select * into r from game.rooms where code = upper(p_code) for update;
  if r.id is null then return jsonb_build_object('error', 'gone'); end if;
  select * into m from game.members where room_id = r.id and uid = p_uid;
  if m.uid is null then return jsonb_build_object('error', 'stranger'); end if;
  if r.status <> 'season' then return jsonb_build_object('error', 'not_playing'); end if;
  if not r.running then return jsonb_build_object('error', 'paused'); end if;
  if (m.kind = 'screen') <> (p_op = 'skip') then return jsonb_build_object('error', 'not_allowed'); end if;
  select count(*) into recent from game.inputs where room_id = r.id and pid = m.pid and created_at > clock_timestamp() - interval '1 second';
  if recent >= 12 then return jsonb_build_object('error', 'slow_down'); end if;
  g := greatest(game.now_game(r), r.mat_at);
  insert into game.inputs (room_id, season, at, pid, op, d) values (r.id, r.season, g, m.pid, p_op, coalesce(p_d, '{}')) returning seq into s;
  return public.mc_load(r.code, true) || jsonb_build_object('seq', s, 'pid', m.pid);
end $$;

-- Store what the server worked out: the public state, the television's cues and one private view per player.
-- Only ever moves forward: a slower request that finishes late cannot overwrite a newer state.
create or replace function public.mc_commit(p_room uuid, p_season int, p_mat_seq bigint, p_at double precision, p_pub jsonb, p_stage jsonb, p_views jsonb, p_wake double precision, p_snap jsonb, p_snap_used bigint, p_status text, p_poke jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r game.rooms; k text;
begin
  select * into r from game.rooms where id = p_room for update;
  if r.id is null or r.season <> p_season then return jsonb_build_object('error', 'gone'); end if;
  if p_mat_seq < r.mat_seq or (p_mat_seq = r.mat_seq and p_at <= r.mat_at) then return jsonb_build_object('ok', true, 'stale', true, 'version', r.version); end if;
  r.version := r.version + 1;
  update game.rooms set pub = p_pub, stage = p_stage, wake = p_wake, mat_seq = p_mat_seq, mat_at = p_at, version = r.version,
    snap = case when p_snap is not null and p_snap_used >= snap_used then p_snap else snap end,
    snap_used = case when p_snap is not null and p_snap_used >= snap_used then p_snap_used else snap_used end,
    status = coalesce(p_status, status) where id = r.id;
  for k in select jsonb_object_keys(p_views) loop
    update game.members set view = p_views->>k where room_id = r.id and pid = k;
  end loop;
  perform game.poke(r, p_poke);
  return jsonb_build_object('ok', true, 'version', r.version);
end $$;

create or replace function public.mc_ready(p_room uuid, p_pid text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare r game.rooms;
begin
  select * into r from game.rooms where id = p_room for update;
  if r.id is null or r.pause is null then return jsonb_build_object('ok', false); end if;
  r.version := r.version + 1;
  update game.rooms set pause = jsonb_set(pause, array['ready', p_pid], 'true'::jsonb, true), version = r.version where id = r.id;
  perform game.poke(r, null);
  return jsonb_build_object('ok', true);
end $$;

-- ---------- what a signed-in device may call ----------

-- This device's own view of a room: the public state, plus the television's cues if this device is the room's screen,
-- or this player's private view if it is a player. The caller is identified by the database from their sign-in; there
-- is no argument by which one device could ask for another's view.
create or replace function public.mc_view(p_code text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r game.rooms; m game.members;
begin
  if auth.uid() is null then return null; end if;
  select * into r from game.rooms where code = upper(p_code);
  if r.id is null then return jsonb_build_object('error', 'gone'); end if;
  select * into m from game.members where room_id = r.id and uid = auth.uid();
  if m.uid is null then
    return jsonb_build_object('room', r.id, 'code', r.code, 'status', r.status, 'member', false, 'v', r.version);
  end if;
  return jsonb_build_object('room', r.id, 'code', r.code, 'status', r.status, 'member', true, 'kind', m.kind, 'pid', m.pid, 'v', r.version,
    'clock', jsonb_build_object('g', game.now_game(r), 'running', r.running, 'speed', r.speed), 'pause', r.pause, 'wake', r.wake,
    'pub', r.pub, 'stage', case when m.kind = 'screen' then r.stage else null end, 'me', case when m.kind = 'player' then m.view else null end,
    'character', m.character, 'name', m.name);
end $$;

create or replace function public.mc_is_member(p_topic text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from game.members m where m.uid = auth.uid() and 'room:' || m.room_id::text = p_topic)
$$;

revoke all on function public.mc_create(uuid, text, jsonb, real, jsonb), public.mc_load(text, boolean), public.mc_member_put(uuid, uuid, text, text, jsonb), public.mc_member_drop(uuid, text),
  public.mc_room_update(uuid, bigint, jsonb, jsonb), public.mc_act(text, uuid, text, jsonb), public.mc_commit(uuid, int, bigint, double precision, jsonb, jsonb, jsonb, double precision, jsonb, bigint, text, jsonb),
  public.mc_ready(uuid, text), public.mc_view(text), public.mc_is_member(text) from public, anon, authenticated;
grant execute on function public.mc_create(uuid, text, jsonb, real, jsonb), public.mc_load(text, boolean), public.mc_member_put(uuid, uuid, text, text, jsonb), public.mc_member_drop(uuid, text),
  public.mc_room_update(uuid, bigint, jsonb, jsonb), public.mc_act(text, uuid, text, jsonb), public.mc_commit(uuid, int, bigint, double precision, jsonb, jsonb, jsonb, double precision, jsonb, bigint, text, jsonb),
  public.mc_ready(uuid, text) to service_role;
grant execute on function public.mc_view(text), public.mc_is_member(text) to authenticated;

-- A room's "something changed" signal may be heard only by devices that belong to that room. Nobody may send on it.
do $$ begin
  if exists (select 1 from pg_tables where schemaname = 'realtime' and tablename = 'messages') then
    execute 'drop policy if exists "room members hear their room" on realtime.messages';
    execute 'create policy "room members hear their room" on realtime.messages for select to authenticated using (extension = ''broadcast'' and public.mc_is_member(realtime.topic()))';
  end if;
end $$;
