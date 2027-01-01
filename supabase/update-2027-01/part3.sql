-- Word Puzzle update, part 3 of 3
revoke execute on function public.wallet_sync(uuid, int, boolean, text[], text, date, int[]) from public, anon, authenticated;
grant execute on function public.wallet_sync(uuid, int, boolean, text[], text, date, int[]) to authenticated;
create or replace function public.push_take(p_secret text, p_pub text default null, p_priv text default null) returns json
language plpgsql security definer set search_path = '' as $$
declare c private.push_conf; j json;
begin
  select * into c from private.push_conf; if p_secret is distinct from c.secret then raise exception 'NO'; end if;
  update private.push_conf set ran_at = now(), pub = coalesce(pub, p_pub), priv = coalesce(priv, p_priv) where one returning * into c;   -- Supabase 不允許沒有 where 的 update
  if c.pub is null then return json_build_object('pub', null, 'jobs', '[]'::json); end if;
  with t as (update private.push_queue q set sent_at = now() where q.id in (select id from private.push_queue where sent_at is null and at > now() - interval '6 hours' order by id limit 50 for update skip locked) returning q.*)
  select json_agg(json_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth, 'msg', json_build_object('title', t.title, 'body', t.body, 'kind', t.kind))) into j
  from t join private.push_subs s on case t.kind when 'news' then s.news when 'daily' then s.endpoint = t.device else s.user_id = t.user_id and s.events end;
  return json_build_object('pub', c.pub, 'priv', c.priv, 'jobs', coalesce(j, '[]'::json));
end $$;
grant execute on function public.push_take(text, text, text), public.push_gone(text, text[]), public.class_guard() to service_role;
create table if not exists private.class_photos (
  id uuid primary key default gen_random_uuid(), image bytea not null, title text not null default '', w int not null, h int not null,
  soon timestamptz, at timestamptz not null default clock_timestamp());                      -- soon = 管理員按了「下一張用這張」
create table if not exists private.class_days (day date primary key, photo uuid references private.class_photos on delete set null);
create table if not exists private.class_pieces (
  day date not null, piece int not null check (piece between 0 and 47), user_id uuid references auth.users on delete set null,
  at timestamptz not null default clock_timestamp(), primary key (day, piece));
create index if not exists class_pieces_user on private.class_pieces (user_id, at);
alter table private.class_photos enable row level security;
alter table private.class_days enable row level security;
alter table private.class_pieces enable row level security;
revoke all on private.class_photos, private.class_days, private.class_pieces from public, anon, authenticated;
create or replace function private.class_real() returns boolean      -- 核對過座號和名字的帳號
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (private.is_admin() or exists (select 1 from private.class_members where user_id = auth.uid() and named))
$$;
create or replace function private.class_today() returns private.class_photos      -- 今天的照片（台灣時間）。還沒有就隨機抽一張：先用指定的，再抽沒出現過的，最後才抽出現過的（最近出現的先跳過）
language plpgsql security definer set search_path = '' as $$
declare d date := (now() at time zone 'Asia/Taipei')::date; p private.class_photos;
begin
  select f.* into p from private.class_days y join private.class_photos f on f.id = y.photo where y.day = d; if p.id is not null then return p; end if;
  perform pg_advisory_xact_lock(227048);
  select f.* into p from private.class_days y join private.class_photos f on f.id = y.photo where y.day = d; if p.id is not null then return p; end if;
  select f.* into p from private.class_photos f left join lateral (select max(y.day) as last from private.class_days y where y.photo = f.id) x on true
    order by f.soon nulls last, x.last is not null, x.last >= d - (select count(*) / 2 from private.class_photos)::int, random() limit 1;
  if p.id is null then return p; end if;
  delete from private.class_pieces where day = d;                     -- 今天的照片被刪掉時，換一張重新開始
  insert into private.class_days (day, photo) values (d, p.id) on conflict (day) do update set photo = excluded.photo;
  update private.class_photos set soon = null where id = p.id; return p;
end $$;
create or replace function private.class_name(u uuid) returns text       -- 在排行榜隱藏名字的人，這裡也不顯示
language sql stable security definer set search_path = '' as $$
  select case when not exists (select 1 from private.rank_hidden where user_id = u) then (select name from private.names where user_id = u) end
$$;
create or replace function public.class_memory() returns json
language plpgsql security definer set search_path = '' as $$
declare d date := (now() at time zone 'Asia/Taipei')::date; p private.class_photos; me uuid := auth.uid();
begin
  if not private.class_real() then return json_build_object('locked', true, 'account', private.account() is not null, 'ready', (select count(*) >= 4 from private.classmates) and exists (select 1 from private.class_photos)); end if;
  p := private.class_today(); if p.id is null then return json_build_object('empty', true); end if;
  return json_build_object('id', p.id, 'day', d, 'title', p.title, 'w', p.w, 'h', p.h, 'account', private.account() is not null,
    'next', ceil(extract(epoch from ((d + 1)::timestamp at time zone 'Asia/Taipei') - now())),
    'open', (select coalesce(json_agg(json_build_array(piece, private.class_name(user_id)) order by at), '[]') from private.class_pieces where day = d),
    'top', (select coalesce(json_agg(json_build_object('name', private.class_name(x.user_id), 'n', x.n, 'me', x.user_id = me) order by x.n desc, x.t), '[]')
      from (select user_id, count(*) n, max(at) t from private.class_pieces where day = d and user_id is not null group by 1 order by 2 desc, 3 limit 5) x),
    'all', (select coalesce(json_agg(json_build_object('name', private.class_name(x.user_id), 'n', x.n, 'me', x.user_id = me) order by x.n desc, x.t), '[]')
      from (select user_id, count(*) n, max(at) t from private.class_pieces where user_id is not null group by 1 order by 2 desc, 3 limit 5) x),
    'mine', (select json_build_array(count(*) filter (where day = d), count(*)) from private.class_pieces where user_id = me));
end $$;
create or replace function public.class_photo(p_id uuid) returns text        -- 只給今天的照片
language plpgsql security definer set search_path = '' as $$
declare p private.class_photos;
begin
  if not private.class_real() then raise exception 'CLASS_NAME'; end if;
  p := private.class_today(); if p.id is distinct from p_id then return null; end if;
  return replace(encode(p.image, 'base64'), E'\n', '');
end $$;
create or replace function public.class_open(p_id uuid, p_piece int) returns json        -- 答對一題，打開一片
language plpgsql security definer set search_path = '' as $$
declare d date := (now() at time zone 'Asia/Taipei')::date; p private.class_photos; k int;
begin
  if not private.class_real() then raise exception 'CLASS_NAME'; end if;
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  if p_piece is null or p_piece not between 0 and 47 then raise exception 'BAD_REQUEST'; end if;
  p := private.class_today(); if p.id is distinct from p_id then return public.class_memory(); end if;        -- 換日了，直接給新的照片
  perform pg_advisory_xact_lock(227049);
  if exists (select 1 from private.class_pieces where user_id = auth.uid() and at > clock_timestamp() - interval '1.5 seconds') then raise exception 'TOO_FAST'; end if;
  -- 同一片剛好被別人先打開時，改開最接近的另一片，答對的題目不會白費
  select g into k from generate_series(0, 47) g where not exists (select 1 from private.class_pieces where day = d and piece = g) order by abs(g - p_piece), g limit 1;
  if k is not null then insert into private.class_pieces (day, piece, user_id) values (d, k, auth.uid()); end if;
  return (public.class_memory()::jsonb || jsonb_build_object('got', k))::json;
end $$;
create or replace function public.admin_memory() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  return json_build_object('size', (select coalesce(sum(length(image)), 0) from private.class_photos),
    'open', (select count(*) from private.class_pieces where day = (now() at time zone 'Asia/Taipei')::date),
    'list', (select coalesce(json_agg(json_build_object('id', f.id, 'title', f.title, 'soon', f.soon is not null, 'day', x.day, 'today', x.day = (now() at time zone 'Asia/Taipei')::date) order by f.soon nulls last, x.day nulls first, f.at), '[]')
      from private.class_photos f left join lateral (select max(y.day) as day from private.class_days y where y.photo = f.id) x on true));
end $$;
create or replace function public.admin_memory_image(p_id uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  return (select replace(encode(image, 'base64'), E'\n', '') from private.class_photos where id = p_id);
end $$;
create or replace function public.admin_memory_add(p_image text, p_title text, p_w int, p_h int) returns void
language plpgsql security definer set search_path = '' as $$
declare b bytea;
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  if length(coalesce(p_image, '')) not between 100 and 1400000 then raise exception 'BAD_IMAGE'; end if;
  begin b := decode(p_image, 'base64'); exception when others then raise exception 'BAD_IMAGE'; end;
  if substring(b from 1 for 3) <> '\xffd8ff'::bytea or coalesce(p_w, 0) not between 200 and 2400 or coalesce(p_h, 0) not between 200 and 2400 then raise exception 'BAD_IMAGE'; end if;
  if (select count(*) from private.class_photos) >= 300 then raise exception 'TOO_MANY'; end if;
  insert into private.class_photos (image, title, w, h) values (b, private.clean_text(p_title, 60), p_w, p_h);
end $$;
create or replace function public.admin_memory_do(p_id uuid, p_action text, p_title text default '') returns json
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  if p_action = 'delete' then delete from private.class_photos where id = p_id;
  elsif p_action = 'soon' then update private.class_photos set soon = null where soon is not null; update private.class_photos set soon = now() where id = p_id;
  elsif p_action = 'title' then update private.class_photos set title = private.clean_text(p_title, 60) where id = p_id;
  else raise exception 'BAD_REQUEST'; end if;
  return public.admin_memory();
end $$;
revoke execute on function private.class_real(), private.class_today(), private.class_name(uuid), public.class_memory(), public.class_photo(uuid), public.class_open(uuid, int),
  public.admin_memory(), public.admin_memory_image(uuid), public.admin_memory_add(text, text, int, int), public.admin_memory_do(uuid, text, text) from public, anon, authenticated;
grant execute on function public.class_memory(), public.class_photo(uuid) to anon, authenticated;
grant execute on function public.class_open(uuid, int), public.admin_memory(), public.admin_memory_image(uuid), public.admin_memory_add(text, text, int, int), public.admin_memory_do(uuid, text, text) to authenticated;
notify pgrst, 'reload schema';
with want(f, h) as (values ('public.push_take', '57bdcc74b2f9b460fc1e3e7314644c0d'), ('private.class_real', 'e5364acf5155f57bb3e451be4638695b'), ('private.class_today', 'dafc6533f829b54a3d9c0533a2d375d9'), ('private.class_name', '85434b0f82c2d46394c5866d5b4bee9e'), ('public.class_memory', '34c64e99d476ccc3ee450b272f51e30c'), ('public.class_photo', '5eadda3b5eec91bbbd62d73705222e69'), ('public.class_open', 'd9459a835f7eea0aabe0f684330867c1'), ('public.admin_memory', 'b789d22c80fe048aa0760fe4a8315ba1'), ('public.admin_memory_image', '0bb210f2c7d953570582ac589dd944dd'), ('public.admin_memory_add', '3ece98754165c783b85afa1cabb6a74c'), ('public.admin_memory_do', '4319205a885fb83e303f0ce3291f74d6'))
select coalesce('PART 3 IS DAMAGED, paste it again: ' || string_agg(w.f, ', '), 'PART 3 OK') as result from want w
where not exists (select 1 from pg_proc p where p.pronamespace::regnamespace || '.' || p.proname = w.f and md5(replace(p.prosrc, chr(13), '')) = w.h);
