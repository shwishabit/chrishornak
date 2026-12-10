-- 0026_chef: private "Chef" page at /audit/admin/chef (meals, store run, recipes, goals, weigh-ins).
--
-- Scope:
--   - chef_state:     one jsonb blob per key ('blob'), pushed by .agent/scripts/chef-sync.mjs on
--                     Chris's PC from the markdown files in Projects/chef/ (the live site cannot
--                     read local files). Same pattern as dash_state (0015).
--   - chef_trip:      the ONE current store run: picked meal ids + ticked item keys. Two devices
--                     merge instead of overwriting: picks and ticks are sent as add/remove deltas;
--                     "New trip" sends a newer started_at, which clears everything.
--   - chef_weigh_ins: weights typed on the page. chef-sync.mjs pulls them into weigh-ins.md and
--                     marks them pulled.
--   - Nothing else changes. This is health data: RLS is ON with NO policies (the anon key can't
--     touch the tables); every read/write goes through an admin_check()-gated security definer RPC
--     (admin_check lives in 0004).
--
-- Apply via Supabase Dashboard -> SQL Editor. Idempotent.

-- ── Tables ────────────────────────────────────────────────────────────────
create table if not exists chef_state (
  key        text primary key check (char_length(key) between 1 and 60),
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table chef_state enable row level security;

create table if not exists chef_trip (
  id         int primary key default 1 check (id = 1),   -- one current trip
  picks      jsonb not null default '[]'::jsonb,           -- picked meal ids
  ticks      jsonb not null default '[]'::jsonb,           -- ticked item keys
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table chef_trip enable row level security;

create table if not exists chef_weigh_ins (
  id         bigint generated always as identity primary key,
  entered_at timestamptz not null default now(),
  weight_lb  numeric(5,1) not null check (weight_lb between 80 and 400),
  note       text check (note is null or char_length(note) <= 200),
  pulled_at  timestamptz
);
alter table chef_weigh_ins enable row level security;
create index if not exists chef_weigh_ins_unpulled_idx on chef_weigh_ins (entered_at) where pulled_at is null;
-- No policies -> unreadable/unwritable via the anon key directly. RPCs below only.

-- ── Synced blob ───────────────────────────────────────────────────────────
-- { "<key>": { "data": <jsonb>, "updated_at": "<ts>" }, ... }
create or replace function chef_state_admin(p_secret text)
returns json language plpgsql stable security definer set search_path = public as $$
declare result json;
begin
  if not admin_check(p_secret) then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  select coalesce(json_object_agg(s.key, json_build_object('data', s.data, 'updated_at', s.updated_at)), '{}'::json)
    into result from chef_state s;
  return result;
end;
$$;

create or replace function chef_state_set(p_secret text, p_key text, p_data jsonb)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not admin_check(p_secret) then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  insert into chef_state (key, data, updated_at)
  values (p_key, coalesce(p_data, '{}'::jsonb), now())
  on conflict (key) do update set data = excluded.data, updated_at = now();
  return true;
end;
$$;

-- ── Current trip ──────────────────────────────────────────────────────────
create or replace function chef_trip_get(p_secret text)
returns json language plpgsql security definer set search_path = public as $$
declare t chef_trip;
begin
  if not admin_check(p_secret) then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  insert into chef_trip (id) values (1) on conflict (id) do nothing;
  select * into t from chef_trip where id = 1;
  return json_build_object('picks', t.picks, 'ticks', t.ticks, 'started_at', t.started_at, 'updated_at', t.updated_at);
end;
$$;

-- Merge, never overwrite:
--   p_started_at newer than the stored one  -> "New trip": clear picks + ticks, then apply the deltas.
--   p_started_at equal                       -> result = (stored + add) - remove, for picks and ticks.
--   p_started_at older (a stale device)      -> ignore the deltas; the caller gets the current trip back.
create or replace function chef_trip_set(
  p_secret       text,
  p_started_at   timestamptz,
  p_picks_add    jsonb default '[]',
  p_picks_remove jsonb default '[]',
  p_ticks_add    jsonb default '[]',
  p_ticks_remove jsonb default '[]'
) returns json language plpgsql security definer set search_path = public as $$
declare
  t        chef_trip;
  v_picks  jsonb;
  v_ticks  jsonb;
begin
  if not admin_check(p_secret) then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  insert into chef_trip (id) values (1) on conflict (id) do nothing;
  select * into t from chef_trip where id = 1 for update;

  if p_started_at is not null and p_started_at > t.started_at then
    t.picks := '[]'::jsonb; t.ticks := '[]'::jsonb; t.started_at := p_started_at;
  elsif p_started_at is not null and p_started_at < t.started_at then
    return json_build_object('picks', t.picks, 'ticks', t.ticks, 'started_at', t.started_at, 'updated_at', t.updated_at);
  end if;

  select coalesce(jsonb_agg(distinct v), '[]'::jsonb) into v_picks from (
    select x as v from jsonb_array_elements_text(t.picks) x
    union select x from jsonb_array_elements_text(coalesce(p_picks_add, '[]'::jsonb)) x
  ) a
  where v not in (select jsonb_array_elements_text(coalesce(p_picks_remove, '[]'::jsonb)));

  select coalesce(jsonb_agg(distinct v), '[]'::jsonb) into v_ticks from (
    select x as v from jsonb_array_elements_text(t.ticks) x
    union select x from jsonb_array_elements_text(coalesce(p_ticks_add, '[]'::jsonb)) x
  ) a
  where v not in (select jsonb_array_elements_text(coalesce(p_ticks_remove, '[]'::jsonb)));

  update chef_trip set picks = v_picks, ticks = v_ticks, started_at = t.started_at, updated_at = now() where id = 1
  returning * into t;
  return json_build_object('picks', t.picks, 'ticks', t.ticks, 'started_at', t.started_at, 'updated_at', t.updated_at);
end;
$$;

-- ── Weigh-ins ─────────────────────────────────────────────────────────────
create or replace function chef_weigh_in_add(p_secret text, p_weight numeric, p_note text default null)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not admin_check(p_secret) then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  if p_weight is null or p_weight < 80 or p_weight > 400 then
    raise exception 'weight out of range' using errcode = '22003';
  end if;
  insert into chef_weigh_ins (weight_lb, note) values (round(p_weight, 1), nullif(left(p_note, 200), ''));
  return true;
end;
$$;

create or replace function chef_weigh_ins_unpulled(p_secret text)
returns json language plpgsql stable security definer set search_path = public as $$
declare result json;
begin
  if not admin_check(p_secret) then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  select coalesce(json_agg(json_build_object('id', w.id, 'entered_at', w.entered_at, 'weight_lb', w.weight_lb, 'note', w.note) order by w.entered_at), '[]'::json)
    into result from chef_weigh_ins w where w.pulled_at is null;
  return result;
end;
$$;

create or replace function chef_weigh_ins_mark_pulled(p_secret text, p_ids bigint[])
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not admin_check(p_secret) then
    raise exception 'unauthorized' using errcode = '42501';
  end if;
  update chef_weigh_ins set pulled_at = now() where id = any(p_ids) and pulled_at is null;
  get diagnostics n = row_count;
  return n;
end;
$$;

grant execute on function chef_state_admin(text)                                   to anon, authenticated;
grant execute on function chef_state_set(text, text, jsonb)                        to anon, authenticated;
grant execute on function chef_trip_get(text)                                      to anon, authenticated;
grant execute on function chef_trip_set(text, timestamptz, jsonb, jsonb, jsonb, jsonb) to anon, authenticated;
grant execute on function chef_weigh_in_add(text, numeric, text)                   to anon, authenticated;
grant execute on function chef_weigh_ins_unpulled(text)                            to anon, authenticated;
grant execute on function chef_weigh_ins_mark_pulled(text, bigint[])               to anon, authenticated;
