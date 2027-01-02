-- Word Puzzle：自訂關卡、檢舉、按讚
-- 在 Supabase 的 SQL Editor 貼上全部內容並執行。重複執行不會刪除資料。
--
-- 安全設計：資料表都放在 private，前端完全碰不到，只能呼叫下面 public 的函式。
-- 圖片存在 levels.image，刪掉一列就連照片一起刪掉。

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.levels (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null,
  image bytea not null,
  delete_hash bytea not null,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '90 days'
);
-- 公開 = 上傳者自願放進大家的隨機關卡；author 顯示在照片角落
alter table private.levels add column if not exists public boolean not null default false;
alter table private.levels add column if not exists author text not null default '';
create index if not exists levels_expires on private.levels (expires_at);

create table if not exists private.uploads (       -- 只用來計算每日上限
  device bytea not null,
  at timestamptz not null default now()
);
create index if not exists uploads_at on private.uploads (at);

create table if not exists private.reports (
  level_id uuid not null references private.levels on delete cascade,
  device bytea not null,
  reason text not null,
  at timestamptz not null default now(),
  primary key (level_id, device)                    -- 同一裝置只算一次
);

create table if not exists private.likes (
  user_id uuid primary key references auth.users on delete cascade,  -- 一個帳號一個讚
  name text,                                        -- null = 匿名
  at timestamptz not null default now()
);

create table if not exists private.admins (
  user_id uuid primary key references auth.users on delete cascade
);

alter table private.levels  enable row level security;
alter table private.uploads enable row level security;
alter table private.reports enable row level security;
alter table private.likes   enable row level security;
alter table private.admins  enable row level security;

-- ---------- 內部小工具 ----------
create or replace function private.random_code(n int) returns text
language plpgsql volatile set search_path = '' as $$
declare
  abc constant text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';  -- 32 個字，沒有 0 O 1 I
  b bytea; r text := '';
begin
  while length(r) < n loop
    b := uuid_send(gen_random_uuid());
    for i in 0..5 loop r := r || substr(abc, get_byte(b, i) % 32 + 1, 1); end loop;
  end loop;
  return left(r, n);
end $$;

create or replace function private.clean_code(t text) returns text
language sql immutable set search_path = '' as $$
  select upper(regexp_replace(coalesce(t, ''), '[^A-Za-z0-9]', '', 'g'))
$$;

create or replace function private.clean_text(t text, n int) returns text
language sql immutable set search_path = '' as $$
  select left(btrim(regexp_replace(regexp_replace(coalesce(t, ''), '[[:cntrl:]\u200b-\u200f\u202a-\u202e\u2066-\u2069]', ' ', 'g'), '\s+', ' ', 'g')), n)
$$;

create or replace function private.device_hash(t text) returns bytea
language plpgsql immutable set search_path = '' as $$
begin
  if t is null or t !~ '^[0-9a-f-]{36}$' then raise exception 'BAD_REQUEST'; end if;
  return sha256(convert_to(t, 'UTF8'));
end $$;

create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.admins where user_id = auth.uid())
$$;

create or replace function private.purge() returns void
language sql security definer set search_path = '' as $$
  delete from private.levels where expires_at < now();
  delete from private.uploads where at < now() - interval '2 days';
$$;

-- ---------- 自訂關卡 ----------
-- 用製作者名字找照片。by_name = 上傳的人知道輸入名字就能玩；以前只給代碼的照片維持 false
alter table private.levels add column if not exists by_name boolean not null default false;
drop table if exists private.makers;               -- 測試版用過，已改用帳號名稱
drop function if exists public.create_level(text, text, text, boolean);

create or replace function public.create_level(p_title text, p_image text, p_author text, p_public boolean, p_by_name boolean default false) returns json
language plpgsql security definer set search_path = '' as $$
declare
  d bytea;                                                             -- 每日上限依帳號計算
  t text := private.clean_text(p_title, 40);
  who text := private.clean_text(p_author, 20);
  acc text;                                                            -- 帳號名稱
  img bytea; c text; del text; r private.levels;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
    then raise exception 'SIGN_IN'; end if;
  d := sha256(convert_to(auth.uid()::text, 'UTF8'));
  if t = '' then raise exception 'NO_TITLE'; end if;
  if who <> '' or coalesce(p_public, false) or coalesce(p_by_name, false) then
    acc := private.account();
    if coalesce(acc, '') = '' then raise exception 'NO_AUTHOR'; end if;
    who := private.shown_name(who);                  -- 名字一定是自己的帳號
  end if;
  if p_image is null or length(p_image) > 560000 then raise exception 'BAD_IMAGE'; end if;
  begin img := decode(p_image, 'base64'); exception when others then raise exception 'BAD_IMAGE'; end;
  if length(img) < 1000 or length(img) > 410000 or substr(img, 1, 3) <> '\xffd8ff'::bytea
    then raise exception 'BAD_IMAGE'; end if;                          -- 只收 JPEG

  perform private.purge();
  perform pg_advisory_xact_lock(4201);                                 -- 避免同時送出而超過上限
  if (select count(*) from private.uploads where device = d and at > now() - interval '1 day') >= 5
    then raise exception 'DAILY_LIMIT'; end if;
  if (select count(*) from private.uploads where at > now() - interval '1 day') >= 60
    or (select count(*) from private.levels) >= 600
    then raise exception 'SITE_LIMIT'; end if;

  del := private.random_code(12);
  loop
    c := private.random_code(8);
    exit when not exists (select 1 from private.levels where code = c);
  end loop;
  insert into private.levels (code, title, image, delete_hash, author, public, by_name)
    values (c, t, img, sha256(convert_to(del, 'UTF8')), who, coalesce(p_public, false), coalesce(p_by_name, false)) returning * into r;
  insert into private.uploads (device) values (d);
  return json_build_object('code', r.code, 'title', r.title, 'delete_code', del, 'expires_at', r.expires_at);
end $$;

-- 舊版網頁還會用到的寫法：只用代碼分享
create or replace function public.create_level(p_title text, p_image text, p_device text) returns json
language sql security definer set search_path = '' as $$
  select public.create_level(p_title, p_image, '', false)
$$;

-- 大家都能隨機玩到的關卡代碼
create or replace function public.public_levels() returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(code), '{}') from private.levels
  where public and not hidden and expires_at > now()
$$;

-- 名單：只列出有公開照片的玩家
-- 沒登入的人看不到任何玩家的名字
create or replace function private.seen_name(t text) returns text
language sql stable set search_path = '' as $$ select case when t is null or t = '' or auth.uid() is not null then t else 'A classmate' end $$;
revoke execute on function private.seen_name(text) from public, anon, authenticated;

create or replace function public.public_makers() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('name', name, 'n', n) order by at desc), '[]')      -- 沒登入就不給名單
  from (select (array_agg(author order by created_at desc))[1] as name, count(*) as n, max(created_at) as at
        from private.levels where private.seen_name(author) = author and public and author <> '' and not hidden and expires_at > now()
        group by lower(author) order by at desc limit 200) x
$$;

-- p_public：從名單點選時只給公開的照片；自己輸入名字才包含「輸入名字才能玩」的
drop function if exists public.maker_levels(text);
create or replace function private.tidy_name(t text) returns text       -- 全形英數轉半形、去掉看不見的字元
language sql immutable set search_path = '' as $$
  select private.clean_text(normalize(coalesce(t, ''), NFKC), 20)
$$;

create or replace function public.maker_levels(p_name text, p_public boolean default false) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(code order by created_at desc), '{}')
  from (select code, created_at from private.levels
        where private.tidy_name(p_name) <> '' and lower(author) = lower(private.tidy_name(p_name))
          and (public or by_name and not coalesce(p_public, false)) and not hidden and expires_at > now()
        order by created_at desc limit 30) x
$$;

create or replace function public.get_level(p_code text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('code', code, 'title', title, 'author', private.seen_name(author), 'image', translate(encode(image, 'base64'), E'\n', ''))
  from private.levels
  where code = private.clean_code(p_code) and not hidden and expires_at > now()
$$;

-- 已刪除、隱藏或過期的關卡，玩家瀏覽器裡的小徽章也要跟著拿掉
create or replace function public.live_levels(p_codes text[]) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(code), '{}') from private.levels
  where code = any (p_codes[1:60]) and not hidden and expires_at > now()
$$;

create or replace function public.delete_level(p_code text, p_delete_code text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.levels where code = private.clean_code(p_code)
    and delete_hash = sha256(convert_to(private.clean_code(p_delete_code), 'UTF8'));
  return found;
end $$;

create or replace function public.report_level(p_code text, p_reason text, p_device text) returns void
language plpgsql security definer set search_path = '' as $$
declare lid uuid;
begin
  if p_reason is null or p_reason not in ('consent', 'inappropriate', 'other') then raise exception 'BAD_REQUEST'; end if;
  select id into lid from private.levels
    where code = private.clean_code(p_code) and not hidden and expires_at > now() for update;
  if lid is null then return; end if;
  insert into private.reports values (lid, private.device_hash(p_device), p_reason) on conflict do nothing;
  if (select count(*) from private.reports where level_id = lid) >= 3
    then update private.levels set hidden = true where id = lid; end if;
end $$;

-- ---------- 按讚 ----------
create or replace function public.likes_summary() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'count', (select count(*) from private.likes),
    'anonymous', (select count(*) from private.likes where name is null),
    'names', (select coalesce(json_agg(private.seen_name(name) order by at desc), '[]')
              from (select name, at from private.likes where name is not null order by at desc limit 200) x),
    'mine', exists (select 1 from private.likes where user_id = auth.uid()))
$$;

create or replace function public.like_site(p_name text) returns json
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
    then raise exception 'SIGN_IN'; end if;
  insert into private.likes (user_id, name) values (auth.uid(), nullif(private.clean_text(p_name, 20), ''))
    on conflict (user_id) do update set name = excluded.name;
  return public.likes_summary();
end $$;

create or replace function public.unlike_site() returns json
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.likes where user_id = auth.uid();
  return public.likes_summary();
end $$;

-- ---------- 照片的讚與鈴鐺通知 ----------
create table if not exists private.level_likes (   -- 一個帳號對一張照片一個讚；照片刪除時一起刪除
  level_id uuid not null references private.levels on delete cascade,
  user_id  uuid not null references auth.users on delete cascade,
  name     text not null,                          -- 按讚者的帳號名稱，只有照片的製作者看得到
  at       timestamptz not null default now(),
  primary key (level_id, user_id)
);
create table if not exists private.like_seen (     -- 上次看鈴鐺看到哪裡
  user_id uuid primary key references auth.users on delete cascade,
  at timestamptz not null
);
create index if not exists levels_author on private.levels (lower(author));
alter table private.level_likes enable row level security;
alter table private.like_seen   enable row level security;
revoke all on private.level_likes, private.like_seen from public, anon, authenticated;

-- ---------- 玩家名字：登入、排行榜、照片、讚和留言都用同一個名字，可以用中文 ----------
create table if not exists private.names (
  user_id uuid primary key references auth.users on delete cascade,
  key     text not null unique,                    -- 小寫，用來比對，不能重複
  name    text not null,                           -- 顯示用
  changed date                                     -- 上次改名的日期（台灣時間），一天只能改一次
);
alter table private.names enable row level security;
revoke all on private.names from public, anon, authenticated;

-- 新帳號的信箱是隨機的（p- 開頭），名字存在 private.names；以前的帳號沒改過名時，名字就是信箱前半
create or replace function private.account() returns text   -- 目前登入的名字（小寫）
language sql stable security definer set search_path = '' as $$
  select coalesce(n.key, case when u.email not like 'p-%' then lower(left(split_part(u.email, '@', 1), 20)) end)
  from auth.users u left join private.names n on n.user_id = u.id
  where u.id = auth.uid() and u.email like '%@lift-a-piece.github.io'
$$;

create or replace function private.shown_name(p text) returns text      -- 顯示的名字；以前的帳號只能差在大小寫
language sql stable security definer set search_path = '' as $$
  select coalesce((select n.name from private.names n where n.user_id = auth.uid()),
    case when lower(private.clean_text(p, 20)) = private.account() then private.clean_text(p, 20) else private.account() end)
$$;

create or replace function private.name_owner(p_key text) returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce((select n.user_id from private.names n where n.key = p_key),
    (select u.id from auth.users u where u.email = p_key || '@lift-a-piece.github.io' and p_key not like 'p-%'
       and not exists (select 1 from private.names n where n.user_id = u.id)))
$$;

create or replace function public.find_account(p_name text) returns text   -- 用名字登入：找出登入程式要的內部信箱；沒有這個名字就是 null
language sql stable security definer set search_path = '' as $$
  select u.email::text from auth.users u
  where u.id = private.name_owner(lower(private.tidy_name(p_name))) and u.email like '%@lift-a-piece.github.io'
$$;

-- 下面的函式會用到這幾欄，所以要先準備好（舊的資料庫可能還沒有）
create table if not exists private.classmates (seat int primary key check (seat between 1 and 31), nick text not null);
create table if not exists private.class_members (user_id uuid primary key references auth.users on delete cascade, at timestamptz not null default now());
alter table private.class_members add column if not exists named boolean not null default false;
alter table private.class_members add column if not exists seat int unique;
create or replace function public.player_name() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('name', coalesce(n.name, private.account()), 'set', n.name is not null, 'real', exists (select 1 from private.class_members m join private.classmates c on c.seat = m.seat where m.user_id = auth.uid() and c.nick = n.name))
  from (select 1) one left join private.names n on n.user_id = auth.uid()
$$;

drop function if exists public.take_name(text);
create or replace function public.take_name(p_name text default '', p_seat int default null, p_no text default null) returns json      -- 新帳號取名，或改名
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); t text := private.tidy_name(p_name); k text; old text := private.account(); own uuid; need boolean := private.class_list() and (p_seat is not null or not private.is_admin());
  day date := (now() at time zone 'Asia/Taipei')::date; r private.names;
begin
  if not exists (select 1 from auth.users where id = me and email like '%@lift-a-piece.github.io') then raise exception 'SIGN_IN'; end if;
  if need then                                    -- 有班級名單時，只看座號和學號，名字一律用名單上的
    if p_seat is null then raise exception 'NOT_MATCH'; end if;
    if private.class_busy('seat', 30) then raise exception 'SLOW'; end if;
    t := private.class_match(p_seat, p_no);
    if t is null then insert into private.class_fails (ip, kind) values (private.class_ip(), 'seat'); return json_build_object('bad', true); end if;
  end if;
  k := lower(t);
  if char_length(t) < 2 or t !~ '[^[:punct:][:space:]]' or k ~ '(https?:|www\.)' or k in ('anonymous', 'admin', 'word puzzle')
    then raise exception 'BAD_NAME'; end if;
  perform pg_advisory_xact_lock(4203);
  own := private.name_owner(k);
  if own is not null and own <> me or need and private.class_used(p_seat) then raise exception 'TAKEN'; end if;
  if need then insert into private.class_members (user_id, named, seat) values (me, true, p_seat) on conflict (user_id) do update set named = true, seat = excluded.seat; end if;
  select * into r from private.names where user_id = me;
  if r.name = t then return json_build_object('name', t); end if;
  if r.changed = day then raise exception 'WAIT'; end if;
  insert into private.names (user_id, key, name, changed) values (me, k, t, case when old is not null then day end)
    on conflict (user_id) do update set key = excluded.key, name = excluded.name, changed = excluded.changed;
  if old is not null then                          -- 以前的照片、讚、留言和排名都換成新名字
    update private.levels set author = t where lower(author) = old;
    update private.level_likes set name = t where user_id = me;
    update private.comments set name = t where user_id = me;
    update private.reviews set name = t where user_id = me;
    update private.scores set name = t where user_id = me;
    update private.week_scores set name = t where user_id = me;
    update private.likes set name = t where user_id = me and lower(name) = old;
    if k <> old then                               -- 管理員標註的實際名字跟著走
      delete from private.real_names where key = 'a:' || k and exists (select 1 from private.real_names where key = 'a:' || old);
      update private.real_names set key = 'a:' || k where key = 'a:' || old;
    end if;
  end if;
  return json_build_object('name', t);
end $$;
revoke execute on function private.tidy_name(text), private.account(), private.shown_name(text), private.name_owner(text),
  public.find_account(text), public.player_name(), public.take_name(text, int, text) from public, anon, authenticated;
grant execute on function public.find_account(text) to anon, authenticated;
grant execute on function public.player_name(), public.take_name(text, int, text) to authenticated;

-- ---------- 上傳者的實際名字：管理員自己標註，只有管理員讀得到 ----------
create table if not exists private.real_names (
  key  text primary key,                           -- a:帳號名稱（同一個人的照片共用），舊照片沒有製作者時用 l:照片編號
  name text not null,
  at   timestamptz not null default now()
);
alter table private.real_names enable row level security;
revoke all on private.real_names from public, anon, authenticated;

create or replace function private.maker_key(l private.levels) returns text
language sql immutable set search_path = '' as $$
  select case when l.author <> '' then 'a:' || lower(l.author) else 'l:' || l.id end
$$;

create or replace function private.purge() returns void
language sql security definer set search_path = '' as $$
  delete from private.levels where expires_at < now();
  delete from private.uploads where at < now() - interval '2 days';
  delete from private.real_names n where not exists (select 1 from private.levels l where private.maker_key(l) = n.key);
$$;
revoke execute on function private.maker_key(private.levels), private.purge() from public, anon, authenticated;

create or replace function public.admin_real_name(p_id uuid, p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare k text; t text := private.clean_text(p_name, 40);
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  select private.maker_key(l) into k from private.levels l where l.id = p_id;
  if k is null then raise exception 'GONE'; end if;
  if t = '' then delete from private.real_names where key = k;
  else insert into private.real_names values (k, t) on conflict (key) do update set name = excluded.name, at = now(); end if;
  return t;
end $$;
revoke execute on function public.admin_real_name(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_real_name(uuid, text) to authenticated;

-- ---------- 管理 ----------
create or replace function public.admin_overview() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  return json_build_object(
    'levels', (select coalesce(json_agg(x order by x.reports desc, x.created_at desc), '[]') from (
      select l.id, l.code, l.title, l.author, l.public, l.by_name, l.hidden, l.created_at, l.expires_at, coalesce(n.name, '') as real_name,
        (select count(*) from private.reports r where r.level_id = l.id) as reports,
        (select string_agg(distinct r.reason, ', ') from private.reports r where r.level_id = l.id) as reasons
      from private.levels l left join private.real_names n on n.key = private.maker_key(l) where l.expires_at > now()) x),
    'likes', (select coalesce(json_agg(json_build_object('id', user_id, 'name', name) order by at desc), '[]')
      from private.likes where name is not null));
end $$;

create or replace function public.admin_image(p_id uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  return (select translate(encode(image, 'base64'), E'\n', '') from private.levels where id = p_id);
end $$;

create or replace function public.admin_level(p_id uuid, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  if p_action = 'delete' then delete from private.levels where id = p_id;
  elsif p_action = 'hide' then update private.levels set hidden = true where id = p_id;
  elsif p_action = 'restore' then
    delete from private.reports where level_id = p_id;
    update private.levels set hidden = false where id = p_id;
  else raise exception 'BAD_REQUEST'; end if;
end $$;

create or replace function public.admin_clear_name(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  update private.likes set name = null where user_id = p_id;
end $$;

-- ---------- 權限：先全部收回，再逐一開放 ----------
revoke all on all tables in schema private from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function
  public.create_level(text, text, text), public.create_level(text, text, text, boolean, boolean),
  public.public_levels(), public.maker_levels(text, boolean), public.public_makers(), public.get_level(text), public.live_levels(text[]),
  public.delete_level(text, text), public.report_level(text, text, text), public.likes_summary(),
  public.like_site(text), public.unlike_site(), public.admin_overview(), public.admin_image(uuid),
  public.admin_level(uuid, text), public.admin_clear_name(uuid)
  from public, anon, authenticated;
grant execute on function
  public.create_level(text, text, text), public.create_level(text, text, text, boolean, boolean),
  public.public_levels(), public.maker_levels(text, boolean), public.public_makers(), public.get_level(text), public.live_levels(text[]),
  public.delete_level(text, text), public.report_level(text, text, text), public.likes_summary()
  to anon, authenticated;
grant execute on function
  public.like_site(text), public.unlike_site(), public.admin_overview(), public.admin_image(uuid),
  public.admin_level(uuid, text), public.admin_clear_name(uuid)
  to authenticated;

-- ---------- 稀有動物：公開照片夠多（20 張）後自動開始，少於 10 張時暫停 ----------
-- 登入的玩家由資料庫抽，平均約 10 張遇到 1 次，連續 15 張沒有，下一張一定有；先給還沒找到的
create table if not exists private.rare_mode (one boolean primary key default true check (one), is_on boolean not null default false);
insert into private.rare_mode default values on conflict do nothing;
create table if not exists private.rare_draws (
  user_id  uuid primary key references auth.users on delete cascade,
  pending  text,                                   -- 抽到了、還沒拼完的動物
  since    int not null default 0,                 -- 上次遇到動物之後玩了幾張
  drawn_at timestamptz not null default '-infinity'
);
create table if not exists private.finds (
  id      bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  animal  text not null check (animal in ('p', 't', 'c', 's', 'd', 'o')),
  at      timestamptz not null default now()
);
create index if not exists finds_user on private.finds (user_id, at);
create index if not exists finds_at on private.finds (at);
alter table private.rare_mode enable row level security;
alter table private.rare_draws enable row level security;
alter table private.finds enable row level security;
revoke all on private.rare_mode, private.rare_draws, private.finds from public, anon, authenticated;

create or replace function private.badge(p uuid) returns text       -- 名字旁的徽章：最近找到的動物
language sql stable security definer set search_path = '' as $$
  select animal from private.finds where user_id = p order by at desc, id desc limit 1
$$;
create or replace function private.rare_is_on() returns boolean
language plpgsql security definer set search_path = '' as $$
declare n int; o boolean;
begin
  select count(*) into n from private.levels where public and not hidden and expires_at > now();
  select is_on into o from private.rare_mode;
  if not o and n >= 20 or o and n < 10 then update private.rare_mode set is_on = not o; o := not o; end if;
  return o;
end $$;
create or replace function public.lucky() returns json              -- 是否開始、這週誰找到了、自己的收藏
language plpgsql security definer set search_path = '' as $$
declare o boolean := private.rare_is_on();
begin
  return json_build_object('on', o,
    'week', case when o then (select coalesce(json_agg(json_build_object('name', private.seen_name(x.name), 'animal', x.animal) order by x.at desc), '[]') from (
        select f.at, f.animal, coalesce(n.name, left(split_part(u.email, '@', 1), 20)) as name
        from private.finds f join auth.users u on u.id = f.user_id left join private.names n on n.user_id = f.user_id
        where f.at >= private.this_week()::timestamp at time zone 'Asia/Taipei'
          and not exists (select 1 from private.rank_hidden h where h.user_id = f.user_id)
          and not exists (select 1 from private.score_blocks b where b.user_id = f.user_id)
        order by f.at desc limit 5) x) else '[]'::json end,
    'mine', (select coalesce(json_object_agg(animal, n), '{}') from (select animal, count(*) as n from private.finds where user_id = auth.uid() group by animal) m));
end $$;
drop function if exists public.draw_rare();
create or replace function public.draw_rare(p_free text[] default null) returns text   -- 完成一張後抽下一張；沒抽到是 null。p_free = 已經救出來的守護者，只會抽到這些
language plpgsql security definer set search_path = '' as $$
declare r private.rare_draws; k text;
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  insert into private.rare_draws (user_id) values (auth.uid()) on conflict do nothing;
  select * into r from private.rare_draws where user_id = auth.uid() for update;
  if r.pending is not null and (p_free is null or r.pending = any (p_free)) then return r.pending; end if;
  if cardinality(p_free) = 0 then return null; end if;
  if not private.rare_is_on() or r.drawn_at > now() - interval '30 seconds' then return null; end if;   -- 太快就不算，避免一直重抽
  if random() < 0.07 or r.since >= 15 then
    select a into k from unnest(array['p', 't', 'c', 's', 'd', 'o']) a
      where p_free is null or a = any (p_free)
      order by exists (select 1 from private.finds f where f.user_id = auth.uid() and f.animal = a), random() limit 1;
  end if;
  update private.rare_draws set pending = k, since = case when k is null then r.since + 1 else 0 end, drawn_at = now() where user_id = auth.uid();
  return k;
end $$;
create or replace function public.claim_rare(p_animal text) returns boolean     -- 拼完抽到的動物，收進收藏
language plpgsql security definer set search_path = '' as $$
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  update private.rare_draws set pending = null where user_id = auth.uid() and pending = p_animal and drawn_at < now() - interval '10 seconds';
  if not found then return false; end if;
  insert into private.finds (user_id, animal) values (auth.uid(), p_animal);
  return true;
end $$;
revoke execute on function private.badge(uuid), private.rare_is_on(), public.lucky(), public.draw_rare(text[]), public.claim_rare(text) from public, anon, authenticated;
grant execute on function public.lucky() to anon, authenticated;
grant execute on function public.draw_rare(text[]), public.claim_rare(text) to authenticated;

-- ---------- 單字排行榜 ----------
create table if not exists private.scores (        -- 總榜：登入的玩家都會加入，每個級數一列
  user_id uuid not null references auth.users (id) on delete cascade,
  level   smallint not null check (level in (4, 5, 6)),
  name    text not null,                           -- 帳號名稱
  words   text[] not null default '{}',
  n       int generated always as (cardinality(words)) stored,
  at      timestamptz not null default now(),      -- 達到目前字數的時間，同分時先到的在前面
  primary key (user_id, level)
);
create index if not exists scores_rank on private.scores (level, n desc, at);
create table if not exists private.week_scores (   -- 本週榜：只留這一週答對的字，換週就重新開始
  user_id uuid not null references auth.users (id) on delete cascade,
  level   smallint not null check (level in (4, 5, 6)),
  week    date not null,                           -- 這一週的星期一（台灣時間）
  name    text not null,
  words   text[] not null default '{}',
  n       int generated always as (cardinality(words)) stored,
  at      timestamptz not null default now(),
  primary key (user_id, level)
);
create index if not exists week_scores_rank on private.week_scores (level, week, n desc, at);
create table if not exists private.rank_hidden (   -- 選擇不顯示名字的帳號
  user_id uuid primary key references auth.users (id) on delete cascade
);
create table if not exists private.score_blocks (  -- 被管理員移除的帳號，不能再加入排名
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table private.scores enable row level security;
alter table private.week_scores enable row level security;
alter table private.rank_hidden enable row level security;
alter table private.score_blocks enable row level security;
revoke all on private.scores, private.week_scores, private.rank_hidden, private.score_blocks from public, anon, authenticated;

-- 舊版存的是玩家填的名字（可能是真名），一律改成帳號名稱
update private.scores s set name = lower(left(split_part(u.email, '@', 1), 20)) from auth.users u
  where u.id = s.user_id and u.email like '%@lift-a-piece.github.io' and lower(s.name) <> lower(left(split_part(u.email, '@', 1), 20));
delete from private.scores s using auth.users u where u.id = s.user_id and u.email not like '%@lift-a-piece.github.io';

create or replace function private.this_week() returns date
language sql stable set search_path = '' as $$
  select date_trunc('week', now() at time zone 'Asia/Taipei')::date
$$;
create or replace function private.clean_words(p text[]) returns text[]
language sql immutable set search_path = '' as $$
  select coalesce(array_agg(distinct x), '{}') from unnest(p) x where x ~ '^[A-Za-z][A-Za-z ''.-]{0,39}$'
$$;
revoke execute on function private.this_week(), private.clean_words(text[]) from public, anon, authenticated;

drop function if exists public.leave_ranking();
drop function if exists public.save_score(text, int, text[]);
create or replace function public.save_score(p_name text, p_level int, p_words text[], p_week date default null, p_week_words text[] default '{}') returns json
language plpgsql security definer set search_path = '' as $$
declare acc text := private.account(); who text := private.clean_text(p_name, 20); w text[]; k text[]; res json;
begin
  if acc is null then raise exception 'SIGN_IN'; end if;
  if exists (select 1 from private.score_blocks where user_id = auth.uid()) then raise exception 'BLOCKED'; end if;
  if p_level is null or p_level not in (4, 5, 6) or coalesce(cardinality(p_words), 0) > 1000 or coalesce(cardinality(p_week_words), 0) > 1000
    then raise exception 'BAD_SCORE'; end if;
  who := private.shown_name(who);                  -- 名字一定是自己的帳號
  w := private.clean_words(p_words);
  if cardinality(w) > 0 then                       -- 和其他裝置學過的字合併
    insert into private.scores as s (user_id, level, name, words) values (auth.uid(), p_level, who, w)
    on conflict (user_id, level) do update set name = excluded.name,
      words = array(select distinct x from unnest(s.words || excluded.words) x order by x limit 1000),
      at = case when excluded.words <@ s.words then s.at else now() end;
  end if;
  perform private.invite_done(auth.uid());
  k := case when p_week = private.this_week() then private.clean_words(p_week_words) else '{}' end;
  if cardinality(k) > 0 then
    insert into private.week_scores as s (user_id, level, week, name, words) values (auth.uid(), p_level, p_week, who, k)
    on conflict (user_id, level) do update set name = excluded.name, week = excluded.week,
      words = case when s.week = excluded.week then array(select distinct x from unnest(s.words || excluded.words) x order by x limit 1000) else excluded.words end,
      at = case when s.week = excluded.week and excluded.words <@ s.words then s.at else now() end;
  end if;
  with a as (
    select s.*, case when h.user_id is null then s.name end as shown
    from private.scores s left join private.rank_hidden h using (user_id) where s.level = p_level),
  b as (
    select user_id, words, row_number() over o as rank, count(*) over () as total,
      lag(shown) over o as up, lag(n) over o as up_n, lead(shown) over o as down, lead(n) over o as down_n
    from a window o as (order by n desc, at, user_id))
  select json_build_object('rank', rank, 'total', total, 'up', up, 'up_n', up_n, 'down', down, 'down_n', down_n, 'words', words)
    into res from b where user_id = auth.uid();
  return coalesce(res, json_build_object('rank', null, 'words', '[]'::json));
end $$;

-- 排行榜：前 20 名，加上自己和前後各一位。隱藏名字的人 name 是 null
create or replace function public.ranking(p_level int, p_weekly boolean) returns json
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); res json;
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  with s as (
    select user_id, name, n, at from private.scores where not coalesce(p_weekly, false) and level = p_level
    union all
    select user_id, name, n, at from private.week_scores where p_weekly and level = p_level and week = private.this_week()),
  b as (
    select s.*, row_number() over (order by s.n desc, s.at, s.user_id) as rank, h.user_id is not null as hid
    from s left join private.rank_hidden h using (user_id)),
  m as (select rank from b where user_id = me)
  select json_build_object('total', (select count(*) from b),
    'mine', (select rank from m),
    'shown', not exists (select 1 from private.rank_hidden where user_id = me),
    'blocked', exists (select 1 from private.score_blocks where user_id = me),
    'rows', (select coalesce(json_agg(json_build_object('rank', rank, 'n', n, 'me', user_id = me, 'name', case when not hid then name end, 'badge', case when not hid then private.badge(user_id) end) order by rank), '[]')
             from b where rank <= 20 or rank between (select rank - 1 from m) and (select rank + 1 from m))) into res;
  return res;
end $$;

create or replace function public.rank_name(p_show boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  if coalesce(p_show, false) then delete from private.rank_hidden where user_id = auth.uid();
  else insert into private.rank_hidden values (auth.uid()) on conflict do nothing; end if;
  return coalesce(p_show, false);
end $$;

create or replace function public.admin_scores() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  return (select coalesce(json_agg(json_build_object('id', user_id, 'name', name, 'level', level, 'n', n) order by level, n desc, at), '[]')
          from (select * from private.scores order by n desc limit 600) x);
end $$;

create or replace function public.admin_delete_score(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  insert into private.score_blocks values (p_id) on conflict do nothing;
  delete from private.scores where user_id = p_id;
  delete from private.week_scores where user_id = p_id;
end $$;

revoke execute on function public.save_score(text, int, text[], date, text[]), public.ranking(int, boolean), public.rank_name(boolean),
  public.admin_scores(), public.admin_delete_score(uuid) from public, anon, authenticated;
grant execute on function public.save_score(text, int, text[], date, text[]), public.ranking(int, boolean), public.rank_name(boolean),
  public.admin_scores(), public.admin_delete_score(uuid) to authenticated;

-- ---------- 邀請朋友，解鎖更多表情 ----------
-- 朋友用連結建立帳號並完成一張拼圖後，兩個人都能用愛心以外的表情。找到稀有動物也會解鎖
alter table private.level_likes add column if not exists kind text not null default 'love';
create table if not exists private.invites (
  user_id uuid primary key references auth.users on delete cascade,
  code    text not null unique
);
create table if not exists private.invited (
  user_id uuid primary key references auth.users on delete cascade,      -- 被邀請的人，只能算一次
  by_user uuid not null references auth.users on delete cascade,
  at      timestamptz not null default now(),
  done_at timestamptz                              -- 完成第一張拼圖的時間
);
create index if not exists invited_by on private.invited (by_user);
alter table private.invites enable row level security;
alter table private.invited enable row level security;
revoke all on private.invites, private.invited from public, anon, authenticated;

create or replace function private.can_react(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.invited where done_at is not null and (user_id = p or by_user = p))
      or exists (select 1 from private.finds where user_id = p)
$$;
create or replace function public.gift() returns json              -- 我的邀請碼、幾位朋友完成了、解鎖了沒
language plpgsql security definer set search_path = '' as $$
declare c text;
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  insert into private.invites (user_id, code) values (auth.uid(), private.random_code(8)) on conflict (user_id) do nothing;
  select code into c from private.invites where user_id = auth.uid();
  return json_build_object('code', c, 'open', private.can_react(auth.uid()),
    'friends', (select count(*) from private.invited where by_user = auth.uid() and done_at is not null));
end $$;
create or replace function public.join_invite(p_code text) returns boolean     -- 只有剛建立的帳號可以用
language plpgsql security definer set search_path = '' as $$
declare b uuid;
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  select user_id into b from private.invites where code = private.clean_code(p_code);
  if b is null or b = auth.uid() or exists (select 1 from private.invited where user_id = b and by_user = auth.uid())
    or not exists (select 1 from auth.users where id = auth.uid() and created_at > now() - interval '2 days') then return false; end if;
  insert into private.invited (user_id, by_user) values (auth.uid(), b) on conflict do nothing;
  if not found then return false; end if;
  perform private.invite_done(auth.uid());         -- 先玩再建立帳號的人，可能已經完成了
  return true;
end $$;
create or replace function private.invite_done(p uuid) returns void     -- 答對 10 個不同的單字，大約就是一張拼圖
language sql security definer set search_path = '' as $$
  update private.invited set done_at = now() where user_id = p and done_at is null
    and (select coalesce(sum(cardinality(words)), 0) from private.scores where user_id = p) >= 10
$$;
create or replace function public.react_picture(p_code text, p_kind text) returns json     -- 空白 = 收回
language plpgsql security definer set search_path = '' as $$
declare l private.levels := private.open_level(p_code); acc text := private.account();
begin
  if acc is null then raise exception 'SIGN_IN'; end if;
  if l.id is null then raise exception 'GONE'; end if;
  if coalesce(p_kind, '') = '' then
    delete from private.level_likes where level_id = l.id and user_id = auth.uid();
  else
    if p_kind not in ('love', 'up', 'laugh', 'wow', 'sad', 'pray') then raise exception 'BAD_KIND'; end if;
    if lower(l.author) = acc then raise exception 'OWN'; end if;
    if p_kind <> 'love' and not private.can_react(auth.uid()) then raise exception 'LOCKED'; end if;
    insert into private.level_likes as k (level_id, user_id, name, shown, kind) values (l.id, auth.uid(), private.shown_name(null), true, p_kind)
      on conflict (level_id, user_id) do update set kind = excluded.kind, shown = true, name = excluded.name;
  end if;
  return public.picture_likes(p_code);
end $$;
revoke execute on function private.can_react(uuid), private.invite_done(uuid), public.gift(), public.join_invite(text), public.react_picture(text, text) from public, anon, authenticated;
grant execute on function public.gift(), public.join_invite(text), public.react_picture(text, text) to authenticated;

-- ---------- 照片底下的讚與留言 ----------
-- shown = 按讚時已說明名字會公開；以前按的讚維持 false，只算人數
alter table private.level_likes add column if not exists shown boolean not null default false;
alter table private.like_seen add column if not exists c_at timestamptz not null default '-infinity';
create table if not exists private.comments (
  id       uuid primary key default gen_random_uuid(),
  level_id uuid not null references private.levels on delete cascade,
  user_id  uuid not null references auth.users on delete cascade,
  name     text not null,                          -- 帳號名稱
  body     text not null,
  hidden   boolean not null default false,         -- 3 個帳號檢舉後隱藏
  at       timestamptz not null default now()
);
create index if not exists comments_level on private.comments (level_id, at);
create index if not exists comments_user on private.comments (user_id, at);
create table if not exists private.comment_reports (
  comment_id uuid not null references private.comments on delete cascade,
  user_id    uuid not null references auth.users on delete cascade,
  primary key (comment_id, user_id)
);
alter table private.comments enable row level security;
alter table private.comment_reports enable row level security;
revoke all on private.comments, private.comment_reports from public, anon, authenticated;

create or replace function private.open_level(p_code text) returns private.levels   -- 找得到、沒隱藏、沒過期的照片
language sql stable security definer set search_path = '' as $$
  select l from private.levels l where l.code = private.clean_code(p_code) and not l.hidden and l.expires_at > now()
$$;
revoke execute on function private.open_level(text) from public, anon, authenticated;

create or replace function public.picture_likes(p_code text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'n', (select count(*) from private.level_likes k where k.level_id = l.id),
    'mine', exists (select 1 from private.level_likes k where k.level_id = l.id and k.user_id = auth.uid()),
    'own', coalesce(lower(l.author) = private.account(), false),
    'kind', (select kind from private.level_likes k where k.level_id = l.id and k.user_id = auth.uid()),
    'kinds', (select coalesce(json_object_agg(kind, n), '{}') from (select kind, count(*) as n from private.level_likes k where k.level_id = l.id group by kind) x),
    'perk', private.can_react(auth.uid()),
    'names', (select coalesce(json_agg(private.seen_name(name) order by at desc), '[]') from
      (select name, at from private.level_likes k where k.level_id = l.id and k.shown order by at desc limit 3) x),
    'comments', (select count(*) from private.comments c where c.level_id = l.id and not c.hidden))
  from private.levels l where l.code = private.clean_code(p_code) and not l.hidden and l.expires_at > now()
$$;

drop function if exists public.like_picture(text, text, boolean);
create or replace function public.like_picture(p_code text, p_name text, p_on boolean, p_public boolean default false) returns json
language plpgsql security definer set search_path = '' as $$
declare acc text := private.account(); who text := private.clean_text(p_name, 20); l private.levels := private.open_level(p_code);
begin
  if acc is null then raise exception 'SIGN_IN'; end if;
  if l.id is null then raise exception 'GONE'; end if;
  if not coalesce(p_on, false) then
    delete from private.level_likes where level_id = l.id and user_id = auth.uid();
  else
    if lower(l.author) = acc then raise exception 'OWN'; end if;
    who := private.shown_name(who);                  -- 名字一定是自己的帳號
    insert into private.level_likes (level_id, user_id, name, shown) values (l.id, auth.uid(), who, coalesce(p_public, false)) on conflict do nothing;
  end if;
  return public.picture_likes(p_code);
end $$;

create or replace function public.picture_comments(p_code text) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('id', c.id, 'name', private.seen_name(c.name), 'badge', private.badge(c.user_id), 'body', c.body, 'at', c.at, 'mine', coalesce(c.user_id = auth.uid(), false),
      'can', coalesce(c.user_id = auth.uid(), false) or coalesce(lower(l.author) = private.account(), false) or private.is_admin()) order by c.at), '[]')
  from private.levels l join private.comments c on c.level_id = l.id
  where l.code = private.clean_code(p_code) and not l.hidden and l.expires_at > now() and not c.hidden
$$;

create or replace function public.add_comment(p_code text, p_name text, p_body text) returns json
language plpgsql security definer set search_path = '' as $$
declare acc text := private.account(); who text := private.clean_text(p_name, 20); t text := private.clean_text(p_body, 200); l private.levels := private.open_level(p_code);
begin
  if acc is null then raise exception 'SIGN_IN'; end if;
  if l.id is null then raise exception 'GONE'; end if;
  if t = '' then raise exception 'NO_COMMENT'; end if;
  if t ~* '(https?:|www\.)' then raise exception 'NO_LINKS'; end if;
  who := private.shown_name(who);                  -- 名字一定是自己的帳號
  perform pg_advisory_xact_lock(4202, hashtext(auth.uid()::text));
  if (select count(*) from private.comments where user_id = auth.uid() and at > now() - interval '10 minutes') >= 10 then raise exception 'SLOW'; end if;
  if (select count(*) from private.comments where level_id = l.id) >= 300 then raise exception 'FULL'; end if;
  insert into private.comments (level_id, user_id, name, body) values (l.id, auth.uid(), who, t);
  return public.picture_comments(p_code);
end $$;

create or replace function public.delete_comment(p_id uuid) returns void        -- 留言的人、照片的製作者、管理員
language plpgsql security definer set search_path = '' as $$
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  delete from private.comments c using private.levels l
    where c.id = p_id and l.id = c.level_id and (c.user_id = auth.uid() or lower(l.author) = private.account() or private.is_admin());
end $$;

create or replace function public.report_comment(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  perform 1 from private.comments where id = p_id and not hidden for update;
  if not found then return; end if;
  insert into private.comment_reports values (p_id, auth.uid()) on conflict do nothing;
  if (select count(*) from private.comment_reports where comment_id = p_id) >= 3
    then update private.comments set hidden = true where id = p_id; end if;
end $$;

-- 鈴鐺：別人給我照片的讚和留言
create or replace function public.my_likes() returns json
language sql stable security definer set search_path = '' as $$
  with me as (select private.account() as acc,
      coalesce((select s.at from private.like_seen s where s.user_id = auth.uid()), '-infinity') as at,
      coalesce((select s.c_at from private.like_seen s where s.user_id = auth.uid()), '-infinity') as c_at),
  l as (select l.id, l.title from private.levels l, me where l.author <> '' and lower(l.author) = me.acc and l.expires_at > now()),
  a as (select k.name, k.kind, l.title, k.at, k.at > me.at as new from private.level_likes k join l on l.id = k.level_id, me),
  c as (select c.id, c.name, l.title, c.body, c.at, c.at > me.c_at as new from private.comments c join l on l.id = c.level_id, me
        where not c.hidden and c.user_id <> auth.uid())
  select json_build_object('unread', (select count(*) from a where new),
    'total', (select count(*) from a), 'people', (select count(distinct name) from a),
    'items', (select coalesce(json_agg(x order by x.at desc), '[]') from (select * from a order by at desc limit 50) x),
    'c_unread', (select count(*) from c where new), 'c_total', (select count(*) from c),
    'comments', (select coalesce(json_agg(x order by x.at desc), '[]') from (select * from c order by at desc limit 50) x))
$$;

create or replace function public.seen_likes(p_at timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  insert into private.like_seen as s (user_id, at) values (auth.uid(), least(p_at, now()))
    on conflict (user_id) do update set at = greatest(s.at, excluded.at);
end $$;

create or replace function public.seen_comments(p_at timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  insert into private.like_seen as s (user_id, at, c_at) values (auth.uid(), '-infinity', least(p_at, now()))
    on conflict (user_id) do update set c_at = greatest(s.c_at, excluded.c_at);
end $$;

create or replace function public.admin_comments() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  return (select coalesce(json_agg(x order by x.reports desc, x.at desc), '[]') from (
    select c.id, c.name, c.body, c.at, c.hidden, l.title, (select count(*) from private.comment_reports r where r.comment_id = c.id) as reports
    from private.comments c join private.levels l on l.id = c.level_id order by reports desc, c.at desc limit 300) x);
end $$;

create or replace function public.admin_restore_comment(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  delete from private.comment_reports where comment_id = p_id;
  update private.comments set hidden = false where id = p_id;
end $$;

revoke execute on function public.picture_likes(text), public.like_picture(text, text, boolean, boolean), public.my_likes(), public.seen_likes(timestamptz),
  public.picture_comments(text), public.add_comment(text, text, text), public.delete_comment(uuid), public.report_comment(uuid),
  public.seen_comments(timestamptz), public.admin_comments(), public.admin_restore_comment(uuid) from public, anon, authenticated;
grant execute on function public.picture_likes(text), public.picture_comments(text) to anon, authenticated;
grant execute on function public.like_picture(text, text, boolean, boolean), public.my_likes(), public.seen_likes(timestamptz),
  public.add_comment(text, text, text), public.delete_comment(uuid), public.report_comment(uuid),
  public.seen_comments(timestamptz), public.admin_comments(), public.admin_restore_comment(uuid) to authenticated;

-- ---------- 後台：關係圖與邀請樹（只有管理員讀得到；不含檢舉） ----------
create or replace function public.admin_relations() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  return (with own as (select l.id, private.name_owner(lower(l.author)) as uid from private.levels l where l.author <> ''),
  e as (select k.user_id as a, o.uid as b, 1 as likes, 0 as talks from private.level_likes k join own o on o.id = k.level_id
    union all
    select c.user_id, o.uid, 0, 1 from private.comments c join own o on o.id = c.level_id where not c.hidden),
  g as (select a, b, sum(likes) as likes, sum(talks) as talks from e where b is not null and a <> b group by a, b order by sum(likes + talks) desc, a, b limit 400),
  i as (select by_user, user_id, done_at from private.invited order by at limit 2000),
  p as (select a as id from g union select b from g union select by_user from i union select user_id from i),
  n as (select p.id, row_number() over (order by p.id) as no, coalesce(m.name, left(split_part(u.email, '@', 1), 20)) as name
    from p join auth.users u on u.id = p.id left join private.names m on m.user_id = p.id)
  select json_build_object(
    'people', (select coalesce(json_agg(json_build_object('no', no, 'name', name) order by no), '[]') from n),
    'links', (select coalesce(json_agg(json_build_object('a', x.no, 'b', y.no, 'likes', g.likes, 'talks', g.talks)), '[]') from g join n x on x.id = g.a join n y on y.id = g.b),
    'invites', (select coalesce(json_agg(json_build_object('a', x.no, 'b', y.no, 'done', i.done_at is not null)), '[]') from i join n x on x.id = i.by_user join n y on y.id = i.user_id)));
end $$;
revoke execute on function public.admin_relations() from public, anon, authenticated;
grant execute on function public.admin_relations() to authenticated;

-- ---------- 整個遊戲的評價：每個帳號一則，1 到 5 顆星加上文字，所有人看得到 ----------
create table if not exists private.reviews (
  id      uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users on delete cascade,
  name    text not null,
  stars   int not null check (stars between 1 and 5),
  body    text not null default '',
  hidden  boolean not null default false,          -- 3 個帳號檢舉後隱藏
  at      timestamptz not null default now()
);
create table if not exists private.review_reports (
  review_id uuid not null references private.reviews on delete cascade,
  user_id   uuid not null references auth.users on delete cascade,
  primary key (review_id, user_id)
);
alter table private.reviews enable row level security;
alter table private.review_reports enable row level security;
revoke all on private.reviews, private.review_reports from public, anon, authenticated;

create or replace function public.site_reviews() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'n', (select count(*) from private.reviews where not hidden),
    'avg', (select round(avg(stars), 1) from private.reviews where not hidden),
    'mine', (select json_build_object('id', id, 'stars', stars, 'body', body, 'hidden', hidden) from private.reviews where user_id = auth.uid()),
    'items', (select coalesce(json_agg(json_build_object('id', id, 'name', private.seen_name(name), 'badge', private.badge(user_id), 'stars', stars, 'body', body, 'at', at,
        'mine', coalesce(user_id = auth.uid(), false)) order by at desc), '[]')
      from (select * from private.reviews where not hidden order by at desc limit 50) x))
$$;
create or replace function public.write_review(p_stars int, p_body text) returns json      -- 再寫一次就是修改；被隱藏的修改後仍然隱藏
language plpgsql security definer set search_path = '' as $$
declare t text := private.clean_text(p_body, 500);
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  if p_stars is null or p_stars not between 1 and 5 then raise exception 'NO_STARS'; end if;
  if t ~* '(https?:|www\.)' then raise exception 'NO_LINKS'; end if;
  insert into private.reviews as r (user_id, name, stars, body) values (auth.uid(), private.shown_name(''), p_stars, t)
    on conflict (user_id) do update set name = excluded.name, stars = excluded.stars, body = excluded.body, at = now();
  return public.site_reviews();
end $$;
create or replace function public.delete_review(p_id uuid) returns json                    -- 寫的人或管理員
language plpgsql security definer set search_path = '' as $$
begin
  if private.account() is null and not private.is_admin() then raise exception 'SIGN_IN'; end if;
  delete from private.reviews where id = p_id and (user_id = auth.uid() or private.is_admin());
  return public.site_reviews();
end $$;
create or replace function public.report_review(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  perform 1 from private.reviews where id = p_id and not hidden and user_id <> auth.uid() for update;
  if not found then return; end if;
  insert into private.review_reports values (p_id, auth.uid()) on conflict do nothing;
  if (select count(*) from private.review_reports where review_id = p_id) >= 3
    then update private.reviews set hidden = true where id = p_id; end if;
end $$;
create or replace function public.admin_reviews() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  return (select coalesce(json_agg(x order by x.reports desc, x.at desc), '[]') from (
    select r.id, r.name, r.stars, r.body, r.at, r.hidden, (select count(*) from private.review_reports p where p.review_id = r.id) as reports
    from private.reviews r order by reports desc, r.at desc limit 500) x);
end $$;
create or replace function public.admin_restore_review(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  delete from private.review_reports where review_id = p_id;
  update private.reviews set hidden = false where id = p_id;
end $$;
revoke execute on function public.site_reviews(), public.write_review(int, text), public.delete_review(uuid), public.report_review(uuid),
  public.admin_reviews(), public.admin_restore_review(uuid) from public, anon, authenticated;
grant execute on function public.site_reviews() to anon, authenticated;
grant execute on function public.write_review(int, text), public.delete_review(uuid), public.report_review(uuid),
  public.admin_reviews(), public.admin_restore_review(uuid) to authenticated;

-- ---------- Word Conquest：雙人即時對戰。所有判定都在這裡，瀏覽器只負責顯示 ----------
create table if not exists private.duels (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique,                 -- 房間代碼
  level      smallint not null check (level in (4, 5, 6)),
  pic        text not null,                        -- 動物代號（一個字母），或玩家照片的代碼
  board      text not null default repeat('.', 25),    -- 每塊拼圖一個字：. 還沒被占領、b 藍方、r 紅方
  state      text not null default 'lobby' check (state in ('lobby', 'play', 'done', 'closed')),
  round      int not null default 1,
  v          int not null default 1,               -- 每次改變加 1，瀏覽器用來丟掉晚到的舊資料
  blue       uuid not null references auth.users (id) on delete cascade,
  red        uuid references auth.users (id) on delete cascade,
  blue_ready boolean not null default false,
  red_ready  boolean not null default false,
  blue_seen  timestamptz not null default now(),   -- 最後一次連線
  red_seen   timestamptz not null default now(),
  blue_back  timestamptz not null default now(),   -- 這次連線從什麼時候開始
  red_back   timestamptz not null default now(),
  blue_take  timestamptz not null default '-infinity',
  red_take   timestamptz not null default '-infinity',
  blue_left  boolean not null default false,
  red_left   boolean not null default false,
  starts_at  timestamptz,
  winner     text check (winner in ('b', 'r')),
  why        text check (why in ('full', 'left', 'gone')),
  created_at timestamptz not null default now()
);
create index if not exists duels_blue on private.duels (blue, created_at);
create index if not exists duels_red on private.duels (red, created_at);
create table if not exists private.duel_records (
  user_id uuid primary key references auth.users (id) on delete cascade,
  won     int not null default 0,
  lost    int not null default 0
);
alter table private.duels enable row level security;
alter table private.duel_records enable row level security;
revoke all on private.duels, private.duel_records from public, anon, authenticated;

create or replace function private.duel_name(p uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce((select n.name from private.names n where n.user_id = p), (select left(split_part(u.email, '@', 1), 20) from auth.users u where u.id = p))
$$;
create or replace function private.duel_pic(p_old text) returns text      -- 六隻動物和公開的照片裡隨機一張，不和上一張相同
language sql volatile security definer set search_path = '' as $$
  select x from unnest(array['p', 't', 'c', 's', 'd', 'o'] || public.public_levels()) x where x is distinct from p_old order by random() limit 1
$$;
-- 結束一場。只有還在進行的才會改變，所以勝負只會記錄一次
create or replace function private.duel_end(p_id uuid, p_winner text, p_why text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare d private.duels;
begin
  update private.duels set state = 'done', winner = p_winner, why = p_why, blue_ready = false, red_ready = false, v = v + 1
    where id = p_id and state = 'play' returning * into d;
  if not found then return; end if;
  insert into private.duel_records as k (user_id, won, lost)
    values (d.blue, (p_winner = 'b')::int, (p_winner = 'r')::int), (d.red, (p_winner = 'r')::int, (p_winner = 'b')::int)
    on conflict (user_id) do update set won = k.won + excluded.won, lost = k.lost + excluded.lost;
end $$;
-- 每次連線都先經過這裡：鎖住房間、記下連線時間、處理開始和斷線
create or replace function private.duel_touch(p_id uuid) returns private.duels
language plpgsql volatile security definer set search_path = '' as $$
declare d private.duels; me uuid := auth.uid(); t timestamptz; mine_back timestamptz; other_seen timestamptz;
begin
  if me is null or private.account() is null then raise exception 'SIGN_IN'; end if;
  select * into d from private.duels where id = p_id and me in (blue, red) for update;
  if not found then raise exception 'NO_ROOM'; end if;
  t := clock_timestamp();
  if d.blue = me then
    update private.duels set blue_back = case when blue_seen < t - interval '8 seconds' then t else blue_back end, blue_seen = t where id = p_id returning * into d;
    mine_back := d.blue_back; other_seen := d.red_seen;
  else
    update private.duels set red_back = case when red_seen < t - interval '8 seconds' then t else red_back end, red_seen = t where id = p_id returning * into d;
    mine_back := d.red_back; other_seen := d.blue_seen;
  end if;
  -- 兩個人都準備好、都在線上才開始。倒數 3 秒，兩邊用同一個開始時間
  if d.state in ('lobby', 'done') and d.red is not null and d.blue_ready and d.red_ready and not d.blue_left and not d.red_left and other_seen > t - interval '8 seconds' then
    update private.duels set state = 'play', board = repeat('.', 25), winner = null, why = null, blue_ready = false, red_ready = false,
      round = round + (state = 'done')::int, pic = case when state = 'done' then private.duel_pic(pic) else pic end,
      starts_at = t + interval '3500 milliseconds', blue_take = '-infinity', red_take = '-infinity', v = v + 1
      where id = p_id returning * into d;
  -- 對手斷線超過 60 秒就判輸。自己也斷過線的話，從自己回來的時候重新算
  elsif d.state = 'play' and greatest(other_seen, mine_back) < t - interval '60 seconds' then
    perform private.duel_end(p_id, case when d.blue = me then 'b' else 'r' end, 'gone');
    select * into d from private.duels where id = p_id;
  end if;
  return d;
end $$;
create or replace function private.duel_json(d private.duels) returns json
language sql volatile security definer set search_path = '' as $$
  select json_build_object('id', d.id, 'code', d.code, 'level', d.level, 'pic', d.pic, 'board', d.board, 'state', d.state, 'round', d.round, 'v', d.v,
    'me', case when d.blue = auth.uid() then 'b' else 'r' end, 'winner', d.winner, 'why', d.why,
    'starts_in', case when d.state = 'play' then greatest(0, ceil(extract(epoch from d.starts_at - clock_timestamp()) * 1000))::int end,
    'gone_in', case when d.state = 'play' and o.seen < clock_timestamp() - interval '8 seconds'
      then greatest(0, ceil(60 - extract(epoch from clock_timestamp() - greatest(o.seen, o.back))))::int end,
    'b', json_build_object('name', private.duel_name(d.blue), 'ready', d.blue_ready, 'left', d.blue_left, 'on', d.blue_seen > clock_timestamp() - interval '8 seconds',
      'won', coalesce((select won from private.duel_records where user_id = d.blue), 0)),
    'r', case when d.red is not null then json_build_object('name', private.duel_name(d.red), 'ready', d.red_ready, 'left', d.red_left, 'on', d.red_seen > clock_timestamp() - interval '8 seconds',
      'won', coalesce((select won from private.duel_records where user_id = d.red), 0)) end)
  from (select case when d.blue = auth.uid() then d.red_seen else d.blue_seen end as seen, case when d.blue = auth.uid() then d.blue_back else d.red_back end as back) o
$$;
-- 離開。對戰中離開算對手贏；兩個人都不在的舊對戰直接關閉，不算勝負
create or replace function private.duel_quit(p_id uuid, me uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare d private.duels; b boolean;
begin
  select * into d from private.duels where id = p_id and me in (blue, red) for update;
  if not found then return; end if;
  b := d.blue = me;
  if d.state = 'play' then
    if (case when b then d.red_seen else d.blue_seen end) > clock_timestamp() - interval '60 seconds' then perform private.duel_end(p_id, case when b then 'r' else 'b' end, 'left');
    else update private.duels set state = 'closed' where id = p_id; end if;
  elsif d.state = 'lobby' then
    if b then update private.duels set state = 'closed' where id = p_id;
    else update private.duels set red = null, red_ready = false, v = v + 1 where id = p_id; return; end if;
  end if;
  update private.duels set blue_left = blue_left or b, red_left = red_left or not b, blue_ready = false, red_ready = false, v = v + 1 where id = p_id;
end $$;
-- 開新房間或加入前，先離開自己其他沒在玩的房間；還在對戰就不行
create or replace function private.duel_free(p_keep uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare r record; me uuid := auth.uid();
begin
  if me is null or private.account() is null then raise exception 'SIGN_IN'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 7));
  if exists (select 1 from private.duels where me in (blue, red) and state = 'play' and id is distinct from p_keep
      and greatest(blue_seen, red_seen) > now() - interval '60 seconds') then raise exception 'IN_GAME'; end if;
  for r in select id from private.duels where me in (blue, red) and state <> 'closed' and id is distinct from p_keep
      and not case when blue = me then blue_left else red_left end order by id loop
    perform private.duel_quit(r.id, me);
  end loop;
end $$;

create or replace function public.duel_mine() returns json      -- 回到還沒結束的對戰，以及自己的勝場
language plpgsql volatile security definer set search_path = '' as $$
declare d private.duels; me uuid := auth.uid(); k uuid;
begin
  if me is null or private.account() is null then raise exception 'SIGN_IN'; end if;
  select id into k from private.duels where me in (blue, red) and not case when blue = me then blue_left else red_left end
    and (state = 'play' or state in ('lobby', 'done') and greatest(blue_seen, red_seen) > now() - interval '10 minutes') order by created_at desc limit 1;
  if k is not null then d := private.duel_touch(k); end if;
  return json_build_object('duel', case when k is not null then private.duel_json(d) end,
    'won', coalesce((select won from private.duel_records where user_id = me), 0), 'lost', coalesce((select lost from private.duel_records where user_id = me), 0));
end $$;
create or replace function public.duel_make(p_level int) returns json
language plpgsql volatile security definer set search_path = '' as $$
declare d private.duels;
begin
  if p_level is null or p_level not in (4, 5, 6) then raise exception 'BAD_LEVEL'; end if;
  perform private.duel_free(null);
  delete from private.duels where greatest(blue_seen, red_seen, created_at) < now() - interval '1 day';
  if (select count(*) from private.duels where blue = auth.uid() and created_at > now() - interval '1 hour') >= 40 then raise exception 'MANY_ROOMS'; end if;
  loop
    insert into private.duels (code, level, pic, blue) values (private.random_code(6), p_level, private.duel_pic(null), auth.uid())
      on conflict (code) do nothing returning * into d;
    exit when found;
  end loop;
  return private.duel_json(d);
end $$;
create or replace function public.duel_join(p_code text) returns json
language plpgsql volatile security definer set search_path = '' as $$
declare d private.duels; me uuid := auth.uid();
begin
  select * into d from private.duels where code = private.clean_code(p_code);
  perform private.duel_free(d.id);
  if d.id is null then raise exception 'NO_ROOM'; end if;
  select * into d from private.duels where id = d.id for update;
  if d.state = 'closed' or d.blue_left or d.id is null then raise exception 'NO_ROOM'; end if;
  if me = d.blue or me = d.red and not d.red_left then return private.duel_json(private.duel_touch(d.id)); end if;
  -- 已經有人，而且那個人還在（離開超過 60 秒就讓位）
  if d.state <> 'lobby' or d.red is not null and d.red_seen > clock_timestamp() - interval '60 seconds' then raise exception 'ROOM_FULL'; end if;
  update private.duels set red = me, red_ready = false, red_left = false, red_seen = clock_timestamp(), red_back = clock_timestamp(), v = v + 1 where id = d.id returning * into d;
  return private.duel_json(d);
end $$;
create or replace function public.duel_state(p_id uuid) returns json
language sql volatile security definer set search_path = '' as $$
  select private.duel_json(private.duel_touch(p_id))
$$;
create or replace function public.duel_ready(p_id uuid, p_ready boolean) returns json    -- 開始前的準備，或結束後再戰一次
language plpgsql volatile security definer set search_path = '' as $$
declare d private.duels;
begin
  d := private.duel_touch(p_id);
  if d.state in ('lobby', 'done') then
    update private.duels set blue_ready = case when blue = auth.uid() then coalesce(p_ready, false) else blue_ready end,
      red_ready = case when red = auth.uid() then coalesce(p_ready, false) else red_ready end, v = v + 1 where id = p_id;
    d := private.duel_touch(p_id);
  end if;
  return private.duel_json(d);
end $$;
create or replace function public.duel_take(p_id uuid, p_round int, p_piece int) returns json    -- 占領一塊。房間已鎖住，先到的成功
language plpgsql volatile security definer set search_path = '' as $$
declare d private.duels; s text; c text; b int; ok boolean := false;
begin
  d := private.duel_touch(p_id);
  s := case when d.blue = auth.uid() then 'b' else 'r' end;
  if d.state = 'play' and d.round = p_round and d.starts_at <= clock_timestamp() and p_piece between 0 and length(d.board) - 1 then
    c := substr(d.board, p_piece + 1, 1);
    if c = '.' then
      if (case when s = 'b' then d.blue_take else d.red_take end) > clock_timestamp() - interval '1 second' then raise exception 'TOO_FAST'; end if;
      update private.duels set board = overlay(board placing s from p_piece + 1 for 1), v = v + 1,
        blue_take = case when s = 'b' then clock_timestamp() else blue_take end, red_take = case when s = 'r' then clock_timestamp() else red_take end
        where id = p_id returning * into d;
      ok := true;
      if position('.' in d.board) = 0 then
        b := length(replace(d.board, 'r', ''));
        perform private.duel_end(p_id, case when b * 2 > length(d.board) then 'b' else 'r' end, 'full');
        select * into d from private.duels where id = p_id;
      end if;
    else ok := c = s; end if;                      -- 網路不穩重送同一塊時，自己的仍然算成功
  elsif d.state = 'done' and d.round = p_round and p_piece between 0 and length(d.board) - 1 then ok := substr(d.board, p_piece + 1, 1) = s;
  end if;
  return json_build_object('ok', ok, 'duel', private.duel_json(d));
end $$;
create or replace function public.duel_leave(p_id uuid) returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'SIGN_IN'; end if;
  perform private.duel_quit(p_id, auth.uid());
end $$;
create or replace function private.purge() returns void
language sql security definer set search_path = '' as $$
  delete from private.levels where expires_at < now();
  delete from private.uploads where at < now() - interval '2 days';
  delete from private.real_names n where not exists (select 1 from private.levels l where private.maker_key(l) = n.key);
  delete from private.duels where greatest(blue_seen, red_seen, created_at) < now() - interval '1 day';
$$;
revoke execute on function private.duel_name(uuid), private.duel_pic(text), private.duel_end(uuid, text, text), private.duel_touch(uuid), private.duel_json(private.duels),
  private.duel_quit(uuid, uuid), private.duel_free(uuid), private.purge(), public.duel_mine(), public.duel_make(int), public.duel_join(text), public.duel_state(uuid),
  public.duel_ready(uuid, boolean), public.duel_take(uuid, int, int), public.duel_leave(uuid) from public, anon, authenticated;
grant execute on function public.duel_mine(), public.duel_make(int), public.duel_join(text), public.duel_state(uuid),
  public.duel_ready(uuid, boolean), public.duel_take(uuid, int, int), public.duel_leave(uuid) to authenticated;

-- ---------- A Letter for You：玩家之間的私人英文信。只有寄件者和收件者讀得到；被檢舉的那一封，管理員也讀得到 ----------
create table if not exists private.letters (
  id        uuid primary key default gen_random_uuid(),
  from_id   uuid not null references auth.users on delete cascade,
  to_id     uuid not null references auth.users on delete cascade,
  mode      text not null check (mode in ('own', 'fun')),
  theme     text not null default '',
  body      text not null,
  at        timestamptz not null default now(),
  solved_at timestamptz,                           -- 收件者拼完的時間
  saved     boolean not null default false,        -- 收件者收藏：不會過期
  liked_at  timestamptz,
  from_seen timestamptz not null default now(),    -- 兩邊各自看到哪裡，用來算鈴鐺的新通知
  to_seen   timestamptz not null default '-infinity',
  from_gone boolean not null default false,        -- 從自己的信箱刪除；兩邊都刪除就真的刪掉
  to_gone   boolean not null default false,
  report    text, report_by uuid, report_at timestamptz
);
create index if not exists letters_from on private.letters (from_id, at);
create index if not exists letters_to on private.letters (to_id, at);
create table if not exists private.letter_notes (
  id uuid primary key default gen_random_uuid(),
  letter_id uuid not null references private.letters on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  body text not null, at timestamptz not null default now()
);
create index if not exists letter_notes_l on private.letter_notes (letter_id, at);
create table if not exists private.letter_sent (   -- 只用來計算每日上限，刪掉信也算數
  from_id uuid not null references auth.users on delete cascade, to_id uuid not null, at timestamptz not null default now()
);
create table if not exists private.letter_blocks (
  user_id uuid not null references auth.users on delete cascade, other uuid not null references auth.users on delete cascade, primary key (user_id, other)
);
create table if not exists private.letter_off (user_id uuid primary key references auth.users on delete cascade);    -- 不收信
create table if not exists private.letter_bans (user_id uuid primary key references auth.users on delete cascade);   -- 管理員停用寄信
alter table private.letters enable row level security;
alter table private.letter_notes enable row level security;
alter table private.letter_sent enable row level security;
alter table private.letter_blocks enable row level security;
alter table private.letter_off enable row level security;
alter table private.letter_bans enable row level security;

create or replace function private.letter_words(t text) returns int       -- 英文單字數，和網頁的算法相同
language sql immutable set search_path = '' as $$
  select count(*)::int from regexp_matches(t, '[A-Za-z]+(?:[''’-][A-Za-z]+)*', 'g')
$$;
create or replace function private.letter_text(t text) returns text       -- 保留換行，去掉看不見的字元
language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(regexp_replace(regexp_replace(replace(coalesce(t, ''), E'\r', ''), '[\u0001-\u0009\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]', ' ', 'g'), ' *\n *', E'\n', 'g'), '\n{3,}', E'\n\n', 'g'), E' \n')
$$;
create or replace function private.letter_shut(a uuid, b uuid) returns boolean      -- 兩個人之間有任何一方封鎖
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.letter_blocks where (user_id = a and other = b) or (user_id = b and other = a))
$$;
create or replace function private.letter_mine(p_id uuid) returns private.letters   -- 我寄的或寄給我的、沒刪除、沒過期；否則是空的
language sql stable security definer set search_path = '' as $$
  select l.* from private.letters l where l.id = p_id and ((l.to_id = auth.uid() and not l.to_gone) or (l.from_id = auth.uid() and not l.from_gone))
    and (l.saved or l.at > now() - interval '90 days')
$$;

create or replace function public.letter_people() returns json            -- 收件者名單：登入的玩家都看得到名字
language plpgsql stable security definer set search_path = '' as $$
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  return (select coalesce(json_agg(x.name order by lower(x.name)), '[]') from (
    select private.duel_name(u.id) as name from auth.users u left join private.names n on n.user_id = u.id
    where u.email like '%@lift-a-piece.github.io' and (n.user_id is not null or u.email not like 'p-%') and u.id <> auth.uid()
      and not exists (select 1 from private.letter_off o where o.user_id = u.id) and not private.letter_shut(u.id, auth.uid())
    limit 5000) x where x.name <> '');
end $$;

create or replace function public.letters_mine() returns json              -- 信箱。沒拼完的信不會送出內容
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  return (with l as (
      select l.*, l.to_id = me as inn, (select max(n.at) from private.letter_notes n where n.letter_id = l.id and n.user_id <> me) as n_at,
        (select count(*) from private.letter_notes n where n.letter_id = l.id) as notes
      from private.letters l where ((l.to_id = me and not l.to_gone) or (l.from_id = me and not l.from_gone)) and (l.saved or l.at > now() - interval '90 days')),
    x as (select l.id, l.inn, private.duel_name(case when l.inn then l.from_id else l.to_id end) as name, l.at, l.solved_at is not null as solved, l.liked_at is not null as liked,
        l.inn and l.saved as saved, l.notes, case when l.saved and l.inn then null else l.at + interval '90 days' end as until,
        case when l.inn then greatest(l.at, l.n_at) > l.to_seen else coalesce(greatest(l.liked_at, l.n_at) > l.from_seen, false) end as new
      from l order by l.at desc limit 400)
    select json_build_object('unread', (select count(*) from x where x.new), 'letters', (select coalesce(json_agg(x order by x.at desc), '[]') from x),
      'off', exists (select 1 from private.letter_off where user_id = me), 'banned', exists (select 1 from private.letter_bans where user_id = me),
      'blocked', (select coalesce(json_agg(private.duel_name(b.other)), '[]') from private.letter_blocks b where b.user_id = me)));
end $$;

create or replace function public.letter_open(p_id uuid) returns json      -- 一封信的內容，只有雙方拿得到
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); l private.letters := private.letter_mine(p_id);
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  if l.id is null then raise exception 'NO_LETTER'; end if;
  return json_build_object('id', l.id, 'inn', l.to_id = me, 'from', private.duel_name(l.from_id), 'to', private.duel_name(l.to_id), 'body', l.body, 'mode', l.mode, 'theme', l.theme, 'at', l.at,
    'solved', l.solved_at is not null, 'liked', l.liked_at is not null, 'saved', l.to_id = me and l.saved, 'shut', private.letter_shut(l.from_id, l.to_id),
    'notes', (select coalesce(json_agg(json_build_object('id', n.id, 'name', private.duel_name(n.user_id), 'body', n.body, 'at', n.at, 'mine', n.user_id = me) order by n.at), '[]') from private.letter_notes n where n.letter_id = l.id));
end $$;

create or replace function public.letter_send(p_to text, p_mode text, p_theme text, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); t text := private.letter_text(p_body); o uuid; n int; r uuid;
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  if exists (select 1 from private.letter_bans where user_id = me) then raise exception 'L_BANNED'; end if;
  o := private.name_owner(lower(private.tidy_name(p_to)));
  if o is null then raise exception 'NO_PLAYER'; end if;
  if o = me then raise exception 'L_SELF'; end if;
  if exists (select 1 from private.letter_off where user_id = o) or private.letter_shut(me, o) then raise exception 'L_CLOSED'; end if;
  if p_mode not in ('own', 'fun') or p_mode is null or (p_mode = 'fun' and coalesce(p_theme, '') !~ '^[a-z]{2,20}$') then raise exception 'L_BAD'; end if;
  n := private.letter_words(t);
  if n < (case p_mode when 'own' then 1 else 20 end) then raise exception 'L_SHORT'; end if;
  if char_length(t) > 20000 then raise exception 'L_LONG'; end if;
  if t ~* '(https?:|www\.)' then raise exception 'NO_LINKS'; end if;
  perform pg_advisory_xact_lock(4204, hashtext(me::text));
  delete from private.letter_sent where at < now() - interval '2 days';
  if (select count(*) from private.letter_sent where from_id = me and at > now() - interval '1 day') >= 10 then raise exception 'L_DAY'; end if;
  if (select count(*) from private.letter_sent where from_id = me and to_id = o and at > now() - interval '1 day') >= 3 then raise exception 'L_SAME'; end if;
  insert into private.letter_sent values (me, o);
  insert into private.letters (from_id, to_id, mode, theme, body) values (me, o, p_mode, case when p_mode = 'fun' then p_theme else '' end, t) returning id into r;
  return r;
end $$;

create or replace function public.letter_seen(p_ids uuid[]) returns void   -- 看過通知
language plpgsql security definer set search_path = '' as $$
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  update private.letters set to_seen = now() where to_id = auth.uid() and id = any(p_ids);
  update private.letters set from_seen = now() where from_id = auth.uid() and id = any(p_ids);
end $$;

create or replace function public.letter_mark(p_id uuid, p_what text, p_on boolean) returns json      -- 收件者：拼完、按讚、收藏
language plpgsql security definer set search_path = '' as $$
declare l private.letters := private.letter_mine(p_id);
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  if l.id is null or l.to_id <> auth.uid() then raise exception 'NO_LETTER'; end if;
  if p_what = 'done' then update private.letters set solved_at = coalesce(solved_at, now()) where id = l.id;
  elsif l.solved_at is null then raise exception 'L_FIRST';
  elsif p_what = 'like' then update private.letters set liked_at = case when p_on then coalesce(liked_at, now()) end where id = l.id;
  elsif p_what = 'save' then
    if p_on is not true and l.at < now() - interval '90 days' then raise exception 'L_OLD'; end if;
    update private.letters set saved = coalesce(p_on, false) where id = l.id;
  else raise exception 'L_BAD'; end if;
  return public.letter_open(l.id);
end $$;

create or replace function public.letter_note(p_id uuid, p_body text) returns json
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); l private.letters := private.letter_mine(p_id); t text := private.clean_text(p_body, 500);
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  if l.id is null then raise exception 'NO_LETTER'; end if;
  if l.solved_at is null then raise exception 'L_FIRST'; end if;
  if exists (select 1 from private.letter_bans where user_id = me) then raise exception 'L_BANNED'; end if;
  if private.letter_shut(l.from_id, l.to_id) then raise exception 'L_CLOSED'; end if;
  if t = '' then raise exception 'NO_COMMENT'; end if;
  if t ~* '(https?:|www\.)' then raise exception 'NO_LINKS'; end if;
  perform pg_advisory_xact_lock(4204, hashtext(me::text));
  if (select count(*) from private.letter_notes where user_id = me and at > now() - interval '10 minutes') >= 10 then raise exception 'SLOW'; end if;
  if (select count(*) from private.letter_notes where letter_id = l.id) >= 200 then raise exception 'FULL'; end if;
  insert into private.letter_notes (letter_id, user_id, body) values (l.id, me, t);
  return public.letter_open(l.id);
end $$;

create or replace function public.letter_note_delete(p_id uuid) returns void        -- 只能刪自己寫的回覆
language plpgsql security definer set search_path = '' as $$
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  delete from private.letter_notes n using private.letters l where n.id = p_id and n.user_id = auth.uid() and l.id = n.letter_id and l.report_at is null;
end $$;

create or replace function public.letter_delete(p_id uuid) returns void    -- 從自己的信箱刪除。被檢舉的信等管理員處理完
language plpgsql security definer set search_path = '' as $$
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  update private.letters set to_gone = true, saved = false where id = p_id and to_id = auth.uid();
  update private.letters set from_gone = true where id = p_id and from_id = auth.uid();
  delete from private.letters where id = p_id and to_gone and from_gone and report_at is null;
end $$;

create or replace function public.letter_report(p_id uuid, p_reason text) returns void       -- 檢舉後，這封信從檢舉人的信箱拿掉，管理員看得到內容
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); l private.letters := private.letter_mine(p_id);
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  if l.id is null then raise exception 'NO_LETTER'; end if;
  if p_reason is null or p_reason not in ('bully', 'unsafe', 'other') then raise exception 'L_BAD'; end if;
  update private.letters set report = coalesce(report, p_reason), report_by = coalesce(report_by, me), report_at = coalesce(report_at, now()),
    to_gone = to_gone or to_id = me, from_gone = from_gone or from_id = me where id = l.id;
end $$;

create or replace function public.letter_block(p_name text, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare o uuid := private.name_owner(lower(private.tidy_name(p_name)));
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  if o is null then raise exception 'NO_PLAYER'; end if;
  if o = auth.uid() then raise exception 'L_SELF'; end if;
  if p_on then insert into private.letter_blocks values (auth.uid(), o) on conflict do nothing;
  else delete from private.letter_blocks where user_id = auth.uid() and other = o; end if;
end $$;

create or replace function public.letter_accept(p_on boolean) returns void          -- 要不要收信
language plpgsql security definer set search_path = '' as $$
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  if coalesce(p_on, true) then delete from private.letter_off where user_id = auth.uid();
  else insert into private.letter_off values (auth.uid()) on conflict do nothing; end if;
end $$;

create or replace function public.admin_letters() returns json             -- 管理員只拿得到被檢舉的信
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  return json_build_object(
    'reports', (select coalesce(json_agg(json_build_object('id', l.id, 'from', private.duel_name(l.from_id), 'to', private.duel_name(l.to_id), 'by', private.duel_name(l.report_by), 'why', l.report, 'body', l.body, 'at', l.at,
        'banned', exists (select 1 from private.letter_bans b where b.user_id = l.from_id),
        'notes', (select coalesce(json_agg(json_build_object('name', private.duel_name(n.user_id), 'body', n.body) order by n.at), '[]') from private.letter_notes n where n.letter_id = l.id)) order by l.report_at desc), '[]')
      from private.letters l where l.report_at is not null),
    'bans', (select coalesce(json_agg(json_build_object('id', b.user_id, 'name', private.duel_name(b.user_id))), '[]') from private.letter_bans b));
end $$;
create or replace function public.admin_letter(p_id uuid, p_action text) returns void        -- p_id = 信；unban 時是帳號
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  if p_action = 'delete' then delete from private.letters where id = p_id and report_at is not null;
  elsif p_action = 'clear' then
    update private.letters set report = null, report_by = null, report_at = null where id = p_id;
    delete from private.letters where id = p_id and to_gone and from_gone;
  elsif p_action = 'ban' then
    insert into private.letter_bans select case when l.report_by = l.from_id then l.to_id else l.from_id end from private.letters l where l.id = p_id and l.report_at is not null on conflict do nothing;
  elsif p_action = 'unban' then delete from private.letter_bans where user_id = p_id;
  else raise exception 'L_BAD'; end if;
end $$;

create or replace function private.purge() returns void
language sql security definer set search_path = '' as $$
  delete from private.levels where expires_at < now();
  delete from private.uploads where at < now() - interval '2 days';
  delete from private.real_names n where not exists (select 1 from private.levels l where private.maker_key(l) = n.key);
  delete from private.duels where greatest(blue_seen, red_seen, created_at) < now() - interval '1 day';
  delete from private.letters where at < now() - interval '90 days' and not saved;
  delete from private.letter_sent where at < now() - interval '2 days';
$$;
revoke execute on function private.purge(), private.letter_words(text), private.letter_text(text), private.letter_shut(uuid, uuid), private.letter_mine(uuid),
  public.letter_people(), public.letters_mine(), public.letter_open(uuid), public.letter_send(text, text, text, text), public.letter_seen(uuid[]), public.letter_mark(uuid, text, boolean),
  public.letter_note(uuid, text), public.letter_note_delete(uuid), public.letter_delete(uuid), public.letter_report(uuid, text), public.letter_block(text, boolean), public.letter_accept(boolean),
  public.admin_letters(), public.admin_letter(uuid, text) from public, anon, authenticated;
grant execute on function public.letter_people(), public.letters_mine(), public.letter_open(uuid), public.letter_send(text, text, text, text), public.letter_seen(uuid[]), public.letter_mark(uuid, text, boolean),
  public.letter_note(uuid, text), public.letter_note_delete(uuid), public.letter_delete(uuid), public.letter_report(uuid, text), public.letter_block(text, boolean), public.letter_accept(boolean),
  public.admin_letters(), public.admin_letter(uuid, text) to authenticated;
alter table private.letters add column if not exists like_paid boolean not null default false;
create or replace function public.letter_reward() returns json              -- 我寄的信被按讚：每封信只算一次，回傳是誰按的
language plpgsql security definer set search_path = '' as $$
declare r json;
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  with p as (update private.letters set like_paid = true where from_id = auth.uid() and liked_at is not null and not like_paid returning to_id)
  select coalesce(json_agg(private.duel_name(to_id)), '[]') into r from p;
  return r;
end $$;
revoke execute on function public.letter_reward() from public, anon, authenticated;
grant execute on function public.letter_reward() to authenticated;

-- ---------- Class 227 班級驗證 ----------
-- 暱稱、座號和邀請碼只存在這裡，由管理員在後台填寫。沒有通過驗證的人，除了驗證和登入以外的功能都不能用。
create table if not exists private.class_gate (
  one   boolean primary key default true check (one),
  is_on boolean not null default false,
  code  text not null default '',
  since timestamptz not null default now()                      -- 這個時間以前建立的帳號免驗證
);
insert into private.class_gate (one) values (true) on conflict do nothing;
create table if not exists private.classmates (seat int primary key check (seat between 1 and 31), nick text not null);
create table if not exists private.class_tries (                -- 邀請碼正確後，正在回答座號的裝置
  hash bytea primary key, pick int, fails int not null default 0, until timestamptz, at timestamptz not null default now());
create table if not exists private.class_passes (hash bytea primary key, at timestamptz not null default now());      -- 通過驗證的裝置
create table if not exists private.class_members (user_id uuid primary key references auth.users on delete cascade, at timestamptz not null default now());
alter table private.class_passes add column if not exists named boolean not null default false;      -- named = 真的答對過同學名字，不是用免驗證的舊帳號
alter table private.class_members add column if not exists named boolean not null default false;
alter table private.class_members add column if not exists seat int unique;                           -- 一個座號只能有一個帳號
create table if not exists private.class_fails (ip bytea not null, kind text not null, at timestamptz not null default now());
create index if not exists class_fails_ip on private.class_fails (ip, kind, at);
-- iPhone 主畫面的 App 和 Safari 的資料是分開的：安裝前把學習進度暫放這裡，在 App 登入後取回並刪除
create table if not exists private.app_moves (user_id uuid primary key references auth.users on delete cascade, data text not null, at timestamptz not null default now());

create or replace function private.class_header(p_name text) returns text
language plpgsql stable set search_path = '' as $$
begin
  return nullif(current_setting('request.headers', true), '')::json ->> p_name;
exception when others then return null;
end $$;
create or replace function private.class_hash(t text) returns bytea
language sql immutable set search_path = '' as $$ select sha256(convert_to(coalesce(t, ''), 'UTF8')) $$;
create or replace function private.class_token() returns text
language sql volatile set search_path = '' as $$ select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') $$;
create or replace function private.class_pass() returns boolean      -- 這台裝置有沒有通行證
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.class_passes where hash = private.class_hash(private.class_header('x-class-pass')))
$$;
create or replace function private.class_known() returns boolean     -- 這個帳號是否免驗證或已驗證
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (private.is_admin()
    or exists (select 1 from private.class_members where user_id = auth.uid())
    or exists (select 1 from auth.users u, private.class_gate g where u.id = auth.uid() and u.created_at <= g.since))
$$;
create or replace function private.class_on() returns boolean
language sql stable security definer set search_path = '' as $$ select coalesce((select is_on from private.class_gate), false) $$;

-- 每一個請求進來時先執行。只有下面列出的功能，沒驗證的人也能用
create or replace function public.class_guard() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.class_on() or private.class_pass() or private.class_known() then return; end if;
  if coalesce(current_setting('request.path', true), '') ~ '^(/rest/v1)?/?rpc/(class_gate|class_check|class_join|find_account|db_check|push_take|push_gone)$' then return; end if;
  raise exception 'CLASS_ONLY';
end $$;

create or replace function private.class_ip() returns bytea
language sql stable set search_path = '' as $$
  select private.class_hash('227:' || coalesce(private.class_header('cf-connecting-ip'), split_part(private.class_header('x-forwarded-for'), ',', 1), 'none'))
$$;
create or replace function private.class_busy(p_kind text, p_max int) returns boolean       -- 同一個網路十分鐘內錯太多次（全班可能共用學校網路，所以上限比較寬）
language sql stable security definer set search_path = '' as $$
  select count(*) >= p_max from private.class_fails where ip = private.class_ip() and kind = p_kind and at > now() - interval '10 minutes'
$$;
create or replace function private.class_list() returns boolean      -- 名單和學號都填好了沒；還沒填以前，不核對
language sql stable security definer set search_path = '' as $$ select (select count(*) >= 4 from private.classmates) and exists (select 1 from private.class_gate where code <> '') $$;

create or replace function public.class_gate(p_ticket text default '') returns json         -- 網站打開時先問：要不要驗證、驗證到哪裡
language sql stable security definer set search_path = '' as $$
  select json_build_object('on', private.class_on(), 'list', private.class_list(), 'ok', private.class_pass() or private.class_known(),
    'ask', exists (select 1 from private.class_tries where hash = private.class_hash(p_ticket) and at > now() - interval '1 day'))
$$;
drop function if exists public.class_code(text, text);
drop function if exists public.class_answer(text, int);
drop function if exists public.class_answer(text, text);
drop function if exists public.class_start(text);
drop function if exists public.class_spin(text);
drop function if exists private.class_wait(private.class_tries);
drop function if exists private.class_draw(int);
drop function if exists public.admin_class_reset();
update private.class_gate set is_on = false, code = case when code ~ '^[0-9]{3}$' then code else '' end where true;            -- 不再擋在門口，改成建立帳號時核對座號和名字
create or replace function private.class_match(p_seat int, p_no text) returns text       -- 座號和學號後三碼符合時，回傳名單上的名字。1 號的後三碼由管理員填（存在 code），其他人依序加一
language sql stable security definer set search_path = '' as $$
  select m.nick from private.classmates m, private.class_gate g where m.seat = p_seat and g.code <> '' and lpad((g.code::int + p_seat - 1)::text, 3, '0') = btrim(coalesce(p_no, ''))
$$;
create or replace function private.class_used(p_seat int) returns boolean      -- 這個座號或這個名字已經有別的帳號
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.class_members where seat = p_seat and user_id is distinct from auth.uid())
    or exists (select 1 from private.classmates m where m.seat = p_seat and private.name_owner(lower(m.nick)) is distinct from auth.uid() and private.name_owner(lower(m.nick)) is not null)
$$;
create or replace function public.class_check(p_seat int, p_no text) returns json          -- 表單一填完就先核對；只回答對或不對，不會說出名字
language plpgsql security definer set search_path = '' as $$
begin
  if not private.class_list() then return json_build_object('off', true); end if;
  if private.class_busy('seat', 30) then return json_build_object('wait', true); end if;
  if private.class_match(p_seat, p_no) is null then
    insert into private.class_fails (ip, kind) values (private.class_ip(), 'seat'); return json_build_object('ok', false);
  end if;
  return json_build_object('ok', true, 'used', private.class_used(p_seat));
end $$;
create or replace function public.class_verify(p_seat int, p_no text) returns json         -- 以前的帳號：核對一次，就能看班級照片。帳號的名字不變
language plpgsql security definer set search_path = '' as $$
declare r json := public.class_check(p_seat, p_no);
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  if (r ->> 'ok')::boolean and not (r ->> 'used')::boolean then
    insert into private.class_members (user_id, named, seat) values (auth.uid(), true, p_seat) on conflict (user_id) do update set named = true, seat = excluded.seat;
  end if;
  return r;
end $$;
create or replace function public.class_join() returns json          -- 已驗證的裝置登入後，帳號也算驗證過；免驗證的帳號登入後，這台裝置也算驗證過
language plpgsql security definer set search_path = '' as $$
declare k text; n boolean;
begin
  if auth.uid() is null then return json_build_object('ok', private.class_pass()); end if;
  if private.class_pass() then
    select named into n from private.class_passes where hash = private.class_hash(private.class_header('x-class-pass'));
    insert into private.class_members as m (user_id, named) select id, n from auth.users where id = auth.uid() on conflict (user_id) do update set named = m.named or excluded.named;
    return json_build_object('ok', true);
  end if;
  if not private.class_known() then return json_build_object('ok', false); end if;
  k := private.class_token(); insert into private.class_passes (hash, named) values (private.class_hash(k), exists (select 1 from private.class_members where user_id = auth.uid() and named));
  return json_build_object('ok', true, 'pass', k);
end $$;

create or replace function private.class_guarded() returns boolean    -- 後端檢查有沒有真的接上
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from pg_catalog.pg_db_role_setting s join pg_catalog.pg_roles r on r.oid = s.setrole, unnest(s.setconfig) c where r.rolname = 'authenticator' and c = 'pgrst.db_pre_request=public.class_guard')
$$;
create or replace function public.admin_class() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  return (select json_build_object('on', g.is_on, 'code', g.code, 'guard', private.class_guarded(),
    'list', (select coalesce(json_agg(json_build_object('seat', seat, 'nick', nick) order by seat), '[]') from private.classmates),
    'passes', (select count(*) from private.class_passes), 'members', (select count(*) from private.class_members)) from private.class_gate g);
end $$;
create or replace function public.admin_class_save(p_code text, p_list json, p_on boolean) returns json
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  create temp table if not exists class_new (seat int, nick text) on commit drop; truncate pg_temp.class_new;
  insert into pg_temp.class_new select (x ->> 'seat')::int, private.clean_text(x ->> 'nick', 20) from json_array_elements(p_list) x;
  delete from pg_temp.class_new where nick = ''; select count(*) into n from pg_temp.class_new;
  if exists (select 1 from pg_temp.class_new where seat not between 1 and 31 or seat is null) then raise exception 'C_SEAT'; end if;
  if n <> (select count(distinct seat) from pg_temp.class_new) or n <> (select count(distinct lower(nick)) from pg_temp.class_new) then raise exception 'C_SAME'; end if;
  if n between 1 and 3 then raise exception 'C_FEW'; end if;
  if btrim(coalesce(p_code, '')) !~ (case when n = 0 then '^([0-9]{3})?$' else '^[0-9]{3}$' end) then raise exception 'C_CODE'; end if;
  update private.class_gate set code = btrim(coalesce(p_code, '')) where true;
  delete from private.classmates where true; insert into private.classmates select seat, nick from pg_temp.class_new;
  return public.admin_class();
end $$;
create or replace function public.admin_accounts() returns json            -- 帳號清單：看得出誰還沒核對過座號
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  return (select coalesce(json_agg(json_build_object('id', u.id, 'name', coalesce(n.name, case when u.email not like 'p-%' then split_part(u.email, '@', 1) else '' end), 'seat', m.seat, 'nick', c.nick,
      'at', u.created_at, 'admin', exists (select 1 from private.admins a where a.user_id = u.id)) order by u.created_at desc), '[]')
    from auth.users u left join private.names n on n.user_id = u.id left join private.class_members m on m.user_id = u.id and m.named left join private.classmates c on c.seat = m.seat
    where u.email like '%@lift-a-piece.github.io');
end $$;
create or replace function public.admin_account_delete(p_id uuid) returns json          -- 刪除帳號，讚、留言、信件和排名一起刪除；照片先隱藏並改成匿名，由管理員決定
language plpgsql security definer set search_path = '' as $$
declare k text;
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  if exists (select 1 from private.admins where user_id = p_id) then raise exception 'IS_ADMIN'; end if;
  select coalesce(n.key, case when u.email not like 'p-%' then lower(split_part(u.email, '@', 1)) end) into k from auth.users u left join private.names n on n.user_id = u.id
    where u.id = p_id and u.email like '%@lift-a-piece.github.io';
  if not found then return public.admin_accounts(); end if;
  update private.levels set hidden = true, author = '' where author <> '' and lower(author) = k;
  delete from private.real_names where key = 'a:' || k;
  delete from auth.users where id = p_id;
  return public.admin_accounts();
end $$;

create or replace function public.app_save(p_data text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'SIGN_IN'; end if;
  if p_data is null or length(p_data) > 300000 or left(p_data, 1) <> '{' then raise exception 'BAD_REQUEST'; end if;
  perform p_data::json;
  insert into private.app_moves (user_id, data) values (auth.uid(), p_data) on conflict (user_id) do update set data = excluded.data, at = now();
end $$;
create or replace function public.app_take(p_keep boolean default false) returns text        -- p_keep = false：收到以後刪除
language plpgsql security definer set search_path = '' as $$
declare d text;
begin
  if auth.uid() is null then raise exception 'SIGN_IN'; end if;
  select data into d from private.app_moves where user_id = auth.uid() and at > now() - interval '7 days';
  if not p_keep then delete from private.app_moves where user_id = auth.uid(); end if;
  return d;
end $$;

create or replace function private.purge() returns void
language sql security definer set search_path = '' as $$
  delete from private.levels where expires_at < now();
  delete from private.uploads where at < now() - interval '2 days';
  delete from private.real_names n where not exists (select 1 from private.levels l where private.maker_key(l) = n.key);
  delete from private.duels where greatest(blue_seen, red_seen, created_at) < now() - interval '1 day';
  delete from private.letters where at < now() - interval '90 days' and not saved;
  delete from private.letter_sent where at < now() - interval '2 days';
  delete from private.class_fails where at < now() - interval '1 day';
  delete from private.class_tries where at < now() - interval '1 day';
  delete from private.app_moves where at < now() - interval '7 days';
$$;
revoke all on private.class_gate, private.classmates, private.class_tries, private.class_passes, private.class_members, private.class_fails, private.app_moves from public, anon, authenticated;
revoke execute on function private.class_header(text), private.class_hash(text), private.class_token(), private.class_pass(), private.class_known(), private.class_on(), private.class_ip(), private.class_busy(text, int),
  private.class_list(), private.class_match(int, text), private.class_used(int), private.class_guarded(), private.purge(),
  public.class_guard(), public.class_gate(text), public.class_check(int, text), public.class_verify(int, text), public.class_join(), public.admin_class(), public.admin_class_save(text, json, boolean), public.admin_accounts(), public.admin_account_delete(uuid),
  public.app_save(text), public.app_take(boolean) from public, anon, authenticated;
grant execute on function public.class_guard(), public.class_gate(text), public.class_check(int, text), public.class_verify(int, text), public.class_join() to anon, authenticated;
grant execute on function public.admin_class(), public.admin_class_save(text, json, boolean), public.admin_accounts(), public.admin_account_delete(uuid), public.app_save(text), public.app_take(boolean) to authenticated;
-- 讓 Supabase 在每個請求之前執行 class_guard
do $$ begin
  alter role authenticator set pgrst.db_pre_request = 'public.class_guard';
  notify pgrst, 'reload config';
exception when others then raise notice '後端檢查沒有接上（%）。後台的班級驗證區會顯示警告。', sqlerrm;
end $$;

-- ---------- 六隻動物的官方照片：讓大家也能按讚和留言。照片放在網站上，這裡只有編號；不會過期、不會被抽到，也不能被檢舉下架（留言還是可以檢舉） ----------
insert into private.levels (code, title, image, delete_hash, expires_at) values
  ('OFFICIALP', 'sea eagle', '', '', 'infinity'), ('OFFICIALT', 'giant tortoise', '', '', 'infinity'), ('OFFICIALC', 'Maine Coon cat', '', '', 'infinity'),
  ('OFFICIALS', 'serow', '', '', 'infinity'), ('OFFICIALD', 'red panda', '', '', 'infinity'), ('OFFICIALO', 'eagle owl', '', '', 'infinity')
on conflict (code) do nothing;
create or replace function public.get_level(p_code text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('code', code, 'title', title, 'author', private.seen_name(author), 'image', translate(encode(image, 'base64'), E'\n', ''))
  from private.levels
  where code = private.clean_code(p_code) and code !~ '^OFFICIAL' and not hidden and expires_at > now()
$$;
create or replace function public.report_level(p_code text, p_reason text, p_device text) returns void
language plpgsql security definer set search_path = '' as $$
declare lid uuid;
begin
  if p_reason is null or p_reason not in ('consent', 'inappropriate', 'other') then raise exception 'BAD_REQUEST'; end if;
  select id into lid from private.levels
    where code = private.clean_code(p_code) and code !~ '^OFFICIAL' and not hidden and expires_at > now() for update;
  if lid is null then return; end if;
  insert into private.reports values (lid, private.device_hash(p_device), p_reason) on conflict do nothing;
  if (select count(*) from private.reports where level_id = lid) >= 3
    then update private.levels set hidden = true where id = lid; end if;
end $$;
create or replace function public.admin_overview() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  return json_build_object(
    'levels', (select coalesce(json_agg(x order by x.reports desc, x.created_at desc), '[]') from (
      select l.id, l.code, l.title, l.author, l.public, l.by_name, l.hidden, l.created_at, l.expires_at, coalesce(n.name, '') as real_name,
        (select count(*) from private.reports r where r.level_id = l.id) as reports,
        (select string_agg(distinct r.reason, ', ') from private.reports r where r.level_id = l.id) as reasons
      from private.levels l left join private.real_names n on n.key = private.maker_key(l) where l.expires_at > now() and l.code !~ '^OFFICIAL') x),
    'likes', (select coalesce(json_agg(json_build_object('id', user_id, 'name', name) order by at desc), '[]')
      from private.likes where name is not null));
end $$;

-- ---------- 照片猜字和經驗值 ----------
-- 上傳者寫「Use a word to describe ＿＿」和一個秘密單字；玩家拼完之前可以猜一次，越早猜對 XP 越多
-- 正式資料庫裡如果已經有別的工具建立的同名資料表（欄位不同），先改名保留，不刪除任何資料
do $$
declare t text; want text; have text; n int;
begin
  foreach t in array array['guesses', 'quizzes', 'xp_log'] loop
    continue when to_regclass('private.' || t) is null;
    want := case t when 'quizzes' then 'cleared:bool,level_id:uuid,topic:text,word:text'
      when 'guesses' then 'at:timestamptz,done:bool,level_id:uuid,user_id:uuid,word:text,worth:int4' else 'at:timestamptz,key:text,user_id:uuid,xp:int4' end;
    select string_agg(column_name || ':' || udt_name, ',' order by column_name collate "C") into have from information_schema.columns where table_schema = 'private' and table_name = t;
    continue when have = want;
    n := 1; while to_regclass('private.' || t || '_old' || n) is not null loop n := n + 1; end loop;
    execute format('alter table private.%I rename to %I', t, t || '_old' || n);
    raise notice 'kept the old table as private.%_old%', t, n;
  end loop;
end $$;
create table if not exists private.quizzes (
  level_id uuid primary key references private.levels on delete cascade,
  topic    text not null,
  word     text not null,
  cleared  boolean not null default false          -- 管理員看過並恢復：之後要 3 人檢舉才會再隱藏
);
create table if not exists private.guesses (
  level_id uuid not null references private.quizzes on delete cascade,
  user_id  uuid not null references auth.users on delete cascade,
  word     text,                                   -- null = 沒有猜就拼完了
  worth    int not null default 0,                 -- 猜對可以得到的 XP
  done     boolean not null default false,         -- 拼完了，可以看答案
  at       timestamptz not null default now(),
  primary key (level_id, user_id)
);
create table if not exists private.xp_log (        -- 照片過期刪除後，得到的 XP 仍然保留
  user_id uuid not null references auth.users on delete cascade,
  key     text not null,
  xp      int not null,
  at      timestamptz not null default now(),
  primary key (user_id, key)
);
alter table private.quizzes enable row level security;
alter table private.guesses enable row level security;
alter table private.xp_log enable row level security;
revoke all on private.quizzes, private.guesses, private.xp_log from public, anon, authenticated;

create or replace function private.one_word(t text) returns text       -- 一個英文單字，轉小寫
language sql immutable set search_path = '' as $$
  select case when w ~ '^[a-z]+([''-][a-z]+)?$' and char_length(w) between 2 and 20 then w end
  from (select lower(replace(btrim(normalize(coalesce(t, ''), NFKC)), '’', '''')) as w) x
$$;
create or replace function private.xp(p uuid) returns int              -- 每學會一個不同的單字 10 XP，加上拼完照片和猜對的 XP
language sql stable security definer set search_path = '' as $$
  select (10 * (select count(distinct w) from private.scores s, unnest(s.words) w where s.user_id = p)
    + coalesce((select sum(xp) from private.xp_log where user_id = p), 0))::int
$$;
create or replace function private.xp_level(n int) returns int         -- 第 2 級 100 XP、第 3 級 300、第 4 級 600……
language sql immutable set search_path = '' as $$ select floor((1 + sqrt(1 + n / 12.5)) / 2)::int $$;

create or replace function public.xp_mine() returns json
language plpgsql stable security definer set search_path = '' as $$
declare n int; l int;
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  n := private.xp(auth.uid()); l := private.xp_level(n);
  return json_build_object('xp', n, 'level', l, 'from', 50 * l * (l - 1), 'next', 50 * l * (l + 1));
end $$;
create or replace function public.xp_names(p_names text[]) returns json    -- 名字旁邊的等級
language plpgsql stable security definer set search_path = '' as $$
begin
  return (select coalesce(json_object_agg(k, private.xp_level(private.xp(private.name_owner(k)))), '{}')
    from (select distinct lower(n) as k from unnest(p_names[1:100]) n) x where private.name_owner(k) is not null);
end $$;
create or replace function public.xp_map(p_key text) returns json      -- 第一次拼完一張照片 40 XP，一天最多 15 張
language plpgsql security definer set search_path = '' as $$
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  if p_key is null or p_key !~ '^[456]:([a-z]|[A-Z0-9]{8})$' then raise exception 'BAD_REQUEST'; end if;
  perform pg_advisory_xact_lock(4227, hashtext(auth.uid()::text));
  if (select count(*) from private.xp_log where user_id = auth.uid() and key like 'map:%' and at > now() - interval '1 day') < 15
    then insert into private.xp_log (user_id, key, xp) values (auth.uid(), 'map:' || p_key, 40) on conflict do nothing; end if;
  return public.xp_mine();
end $$;

create or replace function public.create_quiz(p_title text, p_image text, p_author text, p_public boolean, p_topic text, p_word text, p_agree boolean) returns json
language plpgsql security definer set search_path = '' as $$
declare t text := regexp_replace(private.clean_text(p_topic, 60), '[ .?!]+$', ''); w text := private.one_word(p_word); r json;
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  if char_length(t) < 2 then raise exception 'Q_TOPIC'; end if;
  if t ~* '(https?:|www\.)' then raise exception 'NO_LINKS'; end if;
  if w is null then raise exception 'Q_WORD'; end if;
  if p_agree is not true then raise exception 'Q_AGREE'; end if;
  r := public.create_level(p_title, p_image, p_author, p_public, true);
  insert into private.quizzes (level_id, topic, word) select id, t, w from private.levels where code = r->>'code';
  return r;
end $$;
-- 秘密單字只給上傳者，和已經拼完的玩家
create or replace function public.quiz_info(p_code text) returns json
language plpgsql stable security definer set search_path = '' as $$
declare l private.levels := private.open_level(p_code); q private.quizzes; g private.guesses; own boolean;
begin
  select * into q from private.quizzes where level_id = l.id; if q.level_id is null then return null; end if;
  select * into g from private.guesses where level_id = l.id and user_id = auth.uid();
  own := coalesce(l.author <> '' and lower(l.author) = private.account(), false);
  return json_build_object('topic', q.topic, 'letters', char_length(q.word), 'first', left(q.word, 1), 'own', own, 'guess', g.word, 'worth', g.worth, 'done', coalesce(g.done, false),
    'word', case when own or g.done then q.word end, 'right', case when g.done then coalesce(replace(g.word, '-', '') = replace(q.word, '-', ''), false) end,
    'n', case when own or g.done then (select count(*) from private.guesses where level_id = l.id and word is not null and done) end,
    'hits', case when own or g.done then (select count(*) from private.guesses where level_id = l.id and done and replace(word, '-', '') = replace(q.word, '-', '')) end);
end $$;
create or replace function public.quiz_guess(p_code text, p_word text, p_gone int, p_total int) returns json
language plpgsql security definer set search_path = '' as $$
declare l private.levels := private.open_level(p_code); w text := private.one_word(p_word);
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  if not exists (select 1 from private.quizzes where level_id = l.id) then raise exception 'GONE'; end if;
  if lower(l.author) = private.account() then raise exception 'OWN'; end if;
  if w is null then raise exception 'Q_WORD'; end if;
  if p_total is null or p_gone is null or p_total not between 4 and 60 or p_gone < 0 or p_gone >= p_total then raise exception 'BAD_REQUEST'; end if;
  insert into private.guesses (level_id, user_id, word, worth) values (l.id, auth.uid(), w, 30 + round(120.0 * (p_total - p_gone) / p_total)) on conflict do nothing;
  return public.quiz_info(p_code);
end $$;
create or replace function public.quiz_end(p_code text) returns json      -- 拼完：公布答案，猜對就加 XP。沒猜的人之後不能再猜
language plpgsql security definer set search_path = '' as $$
declare l private.levels := private.open_level(p_code); r json;
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  if not exists (select 1 from private.quizzes where level_id = l.id) then return null; end if;
  if lower(l.author) <> private.account() then
    insert into private.guesses (level_id, user_id, done) values (l.id, auth.uid(), true) on conflict (level_id, user_id) do update set done = true;
    insert into private.xp_log (user_id, key, xp) select g.user_id, 'guess:' || l.code, g.worth from private.guesses g join private.quizzes q using (level_id)
      where g.level_id = l.id and g.user_id = auth.uid() and replace(g.word, '-', '') = replace(q.word, '-', '') on conflict do nothing;
  end if;
  return public.quiz_info(p_code);
end $$;
create or replace function public.report_level(p_code text, p_reason text, p_device text) returns void
language plpgsql security definer set search_path = '' as $$
declare lid uuid;
begin
  if p_reason is null or p_reason not in ('consent', 'inappropriate', 'other') then raise exception 'BAD_REQUEST'; end if;
  select id into lid from private.levels
    where code = private.clean_code(p_code) and code !~ '^OFFICIAL' and not hidden and expires_at > now() for update;
  if lid is null then return; end if;
  insert into private.reports values (lid, private.device_hash(p_device), p_reason) on conflict do nothing;
  if (select count(*) from private.reports where level_id = lid) >= 3
    or p_reason = 'consent' and exists (select 1 from private.quizzes q where q.level_id = lid and not q.cleared)      -- 照片裡的人沒有同意：先隱藏，等管理員決定
    then update private.levels set hidden = true where id = lid; end if;
end $$;
create or replace function public.admin_level(p_id uuid, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  if p_action = 'delete' then delete from private.levels where id = p_id;
  elsif p_action = 'hide' then update private.levels set hidden = true where id = p_id;
  elsif p_action = 'restore' then
    delete from private.reports where level_id = p_id;
    update private.levels set hidden = false where id = p_id;
    update private.quizzes set cleared = true where level_id = p_id;
  else raise exception 'BAD_REQUEST'; end if;
end $$;
create or replace function public.admin_overview() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  return json_build_object(
    'levels', (select coalesce(json_agg(x order by x.reports desc, x.created_at desc), '[]') from (
      select l.id, l.code, l.title, l.author, l.public, l.by_name, l.hidden, l.created_at, l.expires_at, coalesce(n.name, '') as real_name,
        (select q.topic from private.quizzes q where q.level_id = l.id) as topic, (select q.word from private.quizzes q where q.level_id = l.id) as word,
        (select count(*) from private.reports r where r.level_id = l.id) as reports,
        (select string_agg(distinct r.reason, ', ') from private.reports r where r.level_id = l.id) as reasons
      from private.levels l left join private.real_names n on n.key = private.maker_key(l) where l.expires_at > now() and l.code !~ '^OFFICIAL') x),
    'likes', (select coalesce(json_agg(json_build_object('id', user_id, 'name', name) order by at desc), '[]')
      from private.likes where name is not null));
end $$;
revoke execute on function private.one_word(text), private.xp(uuid), private.xp_level(int), public.xp_mine(), public.xp_names(text[]), public.xp_map(text),
  public.create_quiz(text, text, text, boolean, text, text, boolean), public.quiz_info(text), public.quiz_guess(text, text, int, int), public.quiz_end(text) from public, anon, authenticated;
grant execute on function public.quiz_info(text), public.xp_names(text[]) to anon, authenticated;
grant execute on function public.xp_mine(), public.xp_map(text), public.create_quiz(text, text, text, boolean, text, text, boolean), public.quiz_guess(text, text, int, int), public.quiz_end(text) to authenticated;

-- ---------- 書包：金幣、Lex 的衣服、每日禮物 ----------
-- 裝置先記在自己那裡，再把「增加或減少了多少」送來，所以兩台裝置輪流玩也不會互相蓋掉。p_id 同一筆只算一次（網路斷掉重送也不會重複）。
create table if not exists private.wallets (
  user_id uuid primary key references auth.users on delete cascade,
  coins int not null default 10 check (coins between 0 and 99999),
  own text[] not null default '{}', wear text not null default '', gift date, freed int[] not null default '{}',
  ops uuid[] not null default '{}', at timestamptz not null default now());
alter table private.wallets enable row level security;
revoke all on private.wallets from public, anon, authenticated;
create or replace function public.wallet_sync(p_id uuid, p_delta int default 0, p_first boolean default false, p_own text[] default '{}', p_wear text default null,
  p_gift date default null, p_freed int[] default '{}') returns json
language plpgsql security definer set search_path = '' as $$
declare w private.wallets; d int := greatest(-5000, least(5000, coalesce(p_delta, 0)));
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then raise exception 'SIGN_IN'; end if;
  insert into private.wallets (user_id) values (auth.uid()) on conflict do nothing;
  select * into w from private.wallets where user_id = auth.uid() for update;
  if p_id is not null and not p_id = any (w.ops) then
    if coalesce(p_first, false) then d := d - 10; end if;      -- 每個帳號只送一次開始的 10 枚
    w.coins := greatest(0, least(99999, w.coins + d));
    w.own := array(select distinct x from unnest(w.own || coalesce(p_own[1:40], '{}')) x where x ~ '^[a-z]{2,12}$' order by x limit 40);
    w.freed := array(select distinct x from unnest(w.freed || coalesce(p_freed[1:12], '{}')) x where x between 0 and 5 order by x);
    if p_wear is not null and string_to_array(p_wear, ' ') <@ w.own and char_length(p_wear) < 40 then w.wear := p_wear; end if;
    if p_gift <= (now() at time zone 'Pacific/Kiritimati')::date then w.gift := greatest(w.gift, p_gift); end if;
    w.ops := (p_id || w.ops)[1:20];
    update private.wallets set coins = w.coins, own = w.own, freed = w.freed, wear = w.wear, gift = w.gift, ops = w.ops, at = now() where user_id = w.user_id;
  end if;
  return json_build_object('coins', w.coins, 'own', w.own, 'wear', w.wear, 'gift', to_char(w.gift, 'FMYYYY-FMMM-FMDD'), 'freed', w.freed);
end $$;
revoke execute on function public.wallet_sync(uuid, int, boolean, text[], text, date, int[]) from public, anon, authenticated;
grant execute on function public.wallet_sync(uuid, int, boolean, text[], text, date, int[]) to authenticated;

-- ---------- 商店：金色名字、置頂照片 ----------
create table if not exists private.pins (
  level_id uuid primary key references private.levels on delete cascade,
  user_id uuid not null references auth.users on delete cascade, until timestamptz not null);
create index if not exists pins_user on private.pins (user_id);
alter table private.pins enable row level security;
revoke all on private.pins from public, anon, authenticated;

create or replace function public.pin_level(p_code text) returns timestamptz      -- 自己公開的照片，一天內大家先抽到；一次只能一張
language plpgsql security definer set search_path = '' as $$
declare l private.levels; t timestamptz := now() + interval '1 day';
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  perform pg_advisory_xact_lock(4231, hashtext(auth.uid()::text));
  select * into l from private.levels where code = p_code and not hidden and expires_at > now();
  if l.id is null or l.author = '' or private.name_owner(lower(l.author)) is distinct from auth.uid() then raise exception 'NOT_YOURS'; end if;
  if not l.public then raise exception 'NOT_PUBLIC'; end if;
  if exists (select 1 from private.pins where user_id = auth.uid() and until > now()) then raise exception 'PINNED'; end if;
  insert into private.pins (level_id, user_id, until) values (l.id, auth.uid(), t) on conflict (level_id) do update set user_id = excluded.user_id, until = excluded.until;
  return t;
end $$;

create or replace function public.pinned_levels() returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(l.code), '{}') from private.pins p join private.levels l on l.id = p.level_id
  where p.until > now() and l.public and not l.hidden and l.expires_at > now()
$$;

create or replace function public.name_styles(p_names text[]) returns text[]      -- 哪些名字是金色的
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(k), '{}') from (select distinct lower(n) as k from unnest(p_names[1:100]) n) x
  where exists (select 1 from private.wallets w where w.user_id = private.name_owner(k) and 'ngold' = any (string_to_array(w.wear, ' ')))
$$;
revoke execute on function public.pin_level(text), public.pinned_levels(), public.name_styles(text[]) from public, anon, authenticated;
grant execute on function public.pin_level(text), public.name_styles(text[]) to authenticated;
grant execute on function public.pinned_levels() to anon, authenticated;

-- ---------- 手機通知 ----------
-- 事件（信、讚、留言、公告、每日提醒）先排進 push_queue，每分鐘由 pg_cron 叫醒 Edge Function「push」送出。
-- 金鑰由 Edge Function 第一次執行時自己產生，只存在 private，任何玩家都讀不到。
create table if not exists private.push_conf (
  one boolean primary key default true check (one),
  secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),   -- 叫醒 Edge Function 的暗號
  url text not null default 'https://xupfglvxiiyovkwfgjmr.supabase.co/functions/v1/push',
  pub text, priv text, ran_at timestamptz);
insert into private.push_conf default values on conflict do nothing;
create table if not exists private.push_subs (        -- 一台裝置一列
  endpoint text primary key, user_id uuid not null references auth.users on delete cascade,
  p256dh text not null, auth text not null, events boolean not null default true, news boolean not null default true,
  daily boolean not null default false, hour smallint not null default 20 check (hour between 6 and 22), tz text not null default 'Asia/Taipei',
  reminded date, at timestamptz not null default now());
create index if not exists push_subs_user on private.push_subs (user_id);
create table if not exists private.push_queue (       -- user_id 空白 = 公告，給所有願意收的裝置
  id bigint generated always as identity primary key, user_id uuid references auth.users on delete cascade, device text, kind text not null, ref text not null default '',
  title text not null, body text not null, at timestamptz not null default now(), sent_at timestamptz);
create unique index if not exists push_queue_once on private.push_queue (kind, ref, coalesce(user_id, '00000000-0000-0000-0000-000000000000'::uuid));   -- 同一件事只通知一次（收回讚再按不會重複）
create index if not exists push_queue_todo on private.push_queue (id) where sent_at is null;

create or replace function private.push_add(p_user uuid, p_kind text, p_ref text, p_title text, p_body text) returns void
language sql security definer set search_path = '' as $$
  insert into private.push_queue (user_id, kind, ref, title, body) select p_user, p_kind, p_ref, p_title, p_body
  where exists (select 1 from private.push_subs s where s.user_id = p_user and s.events) on conflict do nothing
$$;
-- 通知會出現在鎖定畫面，所以只寫「誰」，不寫信件或留言的內容。出任何錯都不能影響寄信、按讚和留言
create or replace function private.push_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare o uuid; w text;
begin
  begin
    if tg_table_name = 'letters' then
      select coalesce(n.name, left(split_part(u.email, '@', 1), 20)) into w from auth.users u left join private.names n on n.user_id = u.id where u.id = new.from_id;
      perform private.push_add(new.to_id, 'letter', new.id::text, 'A letter for you', w || ' sent you a letter. Solve the puzzle to read it!');
    else
      select private.name_owner(lower(l.author)) into o from private.levels l where l.id = new.level_id and l.author <> '' and not l.hidden;
      if o is null or o = new.user_id then return null; end if;
      if tg_table_name = 'level_likes' then
        perform private.push_add(o, 'like', new.level_id || ':' || new.user_id, 'Someone likes your picture', case when new.shown then new.name else 'A player' end || ' liked a picture you made.');
      else
        perform private.push_add(o, 'comment', new.id::text, 'New comment', new.name || ' commented on a picture you made.');
      end if;
    end if;
  exception when others then null;
  end;
  return null;
end $$;
drop trigger if exists push_letter on private.letters;       create trigger push_letter after insert on private.letters for each row execute function private.push_event();
drop trigger if exists push_like on private.level_likes;     create trigger push_like after insert on private.level_likes for each row execute function private.push_event();
drop trigger if exists push_comment on private.comments;     create trigger push_comment after insert on private.comments for each row execute function private.push_event();

-- 每分鐘執行：排入每日提醒（當地時間到了、今天還沒學新單字的裝置），有東西要送才叫醒 Edge Function
create or replace function private.push_tick() returns void
language plpgsql security definer set search_path = '' as $$
declare c private.push_conf;
begin
  select * into c from private.push_conf;
  with due as (
    select s.endpoint, s.user_id, (now() at time zone s.tz)::date as d,
      exists (select 1 from private.scores k where k.user_id = s.user_id and (k.at at time zone s.tz)::date = (now() at time zone s.tz)::date) as done
    from private.push_subs s where s.daily and extract(hour from now() at time zone s.tz) = s.hour and s.reminded is distinct from (now() at time zone s.tz)::date for update of s skip locked),
  m as (update private.push_subs s set reminded = due.d from due where s.endpoint = due.endpoint)
  insert into private.push_queue (user_id, device, kind, ref, title, body)
    select user_id, endpoint, 'daily', d || ':' || md5(endpoint), 'The ghosts are waiting', 'Learn a few words today and send one away!' from due where not done on conflict do nothing;
  delete from private.push_queue where at < now() - interval '3 days' and kind in ('daily', 'comment', 'letter') or at < now() - interval '60 days';
  if c.pub is null or exists (select 1 from private.push_queue where sent_at is null and at > now() - interval '6 hours') then
    execute 'select net.http_post(url := $1, body := ''{}''::jsonb, headers := $2, timeout_milliseconds := 20000)' using c.url, jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', c.secret);
  end if;
end $$;

-- 只有 Edge Function（service_role＋暗號）能用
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
create or replace function public.push_gone(p_secret text, p_list text[]) returns void      -- 已經移除通知的裝置
language plpgsql security definer set search_path = '' as $$
begin
  if p_secret is distinct from (select secret from private.push_conf) then raise exception 'NO'; end if;
  delete from private.push_subs where endpoint = any (p_list);
end $$;

-- 玩家自己的設定
create or replace function public.push_key() returns text   -- 空白 = 發送功能還沒裝好，網站就不顯示
language sql stable security definer set search_path = '' as $$ select pub from private.push_conf $$;
create or replace function public.push_mine(p_endpoint text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('events', events, 'news', news, 'daily', daily, 'hour', hour) from private.push_subs where endpoint = p_endpoint and user_id = auth.uid()
$$;
create or replace function public.push_save(p_endpoint text, p_p256dh text, p_auth text, p_events boolean, p_news boolean, p_daily boolean, p_hour int, p_tz text) returns void
language plpgsql security definer set search_path = '' as $$
declare z text := coalesce((select name from pg_catalog.pg_timezone_names where name = p_tz limit 1), 'Asia/Taipei'); h int := coalesce(p_hour, 20);
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  -- 只接受瀏覽器公司的推播伺服器，避免有人叫我們的伺服器去連別的網址
  if p_endpoint !~ '^https://(fcm\.googleapis\.com|[a-z0-9.-]+\.push\.apple\.com|[a-z0-9.-]+\.push\.services\.mozilla\.com|[a-z0-9.-]+\.notify\.windows\.com)/[^\s]+$' or length(p_endpoint) > 1000
    or p_p256dh !~ '^[A-Za-z0-9_-]{87}$' or p_auth !~ '^[A-Za-z0-9_-]{22}$' or h not between 6 and 22 then raise exception 'BAD_PUSH'; end if;
  insert into private.push_subs as s (endpoint, user_id, p256dh, auth, events, news, daily, hour, tz, reminded)
    values (p_endpoint, auth.uid(), p_p256dh, p_auth, coalesce(p_events, true), coalesce(p_news, true), coalesce(p_daily, false), h, z, case when extract(hour from now() at time zone z) = h then (now() at time zone z)::date end)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, events = excluded.events, news = excluded.news, daily = excluded.daily, tz = excluded.tz, hour = excluded.hour,
    reminded = case when s.hour = excluded.hour and s.daily then s.reminded else excluded.reminded end, at = now();
  delete from private.push_subs where user_id = auth.uid() and endpoint in (select endpoint from private.push_subs where user_id = auth.uid() order by at desc offset 10);
end $$;
create or replace function public.push_drop(p_endpoint text) returns void
language sql security definer set search_path = '' as $$ delete from private.push_subs where endpoint = p_endpoint and user_id = auth.uid() $$;

-- 後台公告
create or replace function public.admin_push() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  return json_build_object('ready', (select pub is not null from private.push_conf), 'ran', (select ran_at from private.push_conf),
    'people', (select count(distinct user_id) from private.push_subs), 'news', (select count(distinct user_id) from private.push_subs where news),
    'list', (select coalesce(json_agg(x order by x.at desc), '[]') from (select title, body, at, sent_at from private.push_queue where kind = 'news' order by at desc limit 5) x));
end $$;
create or replace function public.admin_push_send(p_title text, p_body text) returns json
language plpgsql security definer set search_path = '' as $$
declare t text := private.clean_text(p_title, 50); b text := private.clean_text(p_body, 150);
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  if t = '' or b = '' then raise exception 'P_EMPTY'; end if;
  if (select count(*) from private.push_queue where kind = 'news' and at > now() - interval '24 hours') >= 3 then raise exception 'P_MANY'; end if;
  insert into private.push_queue (kind, ref, title, body) values ('news', gen_random_uuid()::text, t, b);
  return public.admin_push();
end $$;
revoke execute on function private.push_add(uuid, text, text, text, text), private.push_event(), private.push_tick(), public.push_take(text, text, text), public.push_gone(text, text[]),
  public.push_key(), public.push_mine(text), public.push_save(text, text, text, boolean, boolean, boolean, int, text), public.push_drop(text), public.admin_push(), public.admin_push_send(text, text) from public, anon, authenticated;
grant execute on function public.push_take(text, text, text), public.push_gone(text, text[]), public.class_guard() to service_role;
grant execute on function public.push_key() to anon, authenticated;
grant execute on function public.push_mine(text), public.push_save(text, text, text, boolean, boolean, boolean, int, text), public.push_drop(text), public.admin_push(), public.admin_push_send(text, text) to authenticated;
do $$ begin
  create extension if not exists pg_cron;
  create extension if not exists pg_net;
  perform cron.schedule('word-puzzle-push', '* * * * *', 'select private.push_tick()');
exception when others then raise notice '通知的排程沒有開啟（%）。', sqlerrm;
end $$;

-- ---------- 班級回憶 Class Memories：每天一張全班照片，切成 48 片，大家合力打開 ----------
-- 照片只給答對過同學名字的人（或管理員）看，和網站有沒有開啟班級驗證無關
create table if not exists private.class_photos (
  id uuid primary key default gen_random_uuid(), image bytea not null, title text not null default '', w int not null, h int not null,
  soon timestamptz, at timestamptz not null default clock_timestamp());                      -- soon = 管理員按了「下一張用這張」
create table if not exists private.class_days (day date primary key, photo uuid references private.class_photos on delete set null);
create table if not exists private.class_pieces (
  day date not null, piece int not null check (piece between 0 and 47), user_id uuid references auth.users on delete set null,
  at timestamptz not null default clock_timestamp(), primary key (day, piece));
create index if not exists class_pieces_user on private.class_pieces (user_id, at);
alter table private.class_photos enable row level security; alter table private.class_days enable row level security; alter table private.class_pieces enable row level security;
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

-- 後台：照片的上傳、排序和刪除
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

-- ---------- 檢查資料庫和這份檔案是否相同：只回傳每個功能內容的指紋，沒有任何玩家資料 ----------
-- ---------- Lex's Arcade：小遊戲每週最高分 ----------
create table if not exists private.arcade_best (
  user_id uuid not null references auth.users on delete cascade,
  game    text not null check (game in ('books', 'ghosts')),
  week    date not null,
  n       int  not null check (n between 1 and 300),
  at      timestamptz not null default now(),
  primary key (user_id, game, week)
);
alter table private.arcade_best drop constraint if exists arcade_best_game_check;
alter table private.arcade_best add constraint arcade_best_game_check check (game in ('books', 'ghosts', 'bricks'));
create index if not exists arcade_rank on private.arcade_best (game, week, n desc, at);
alter table private.arcade_best enable row level security;
revoke all on private.arcade_best from public, anon, authenticated;
create or replace function public.arcade_score(p_game text, p_n int) returns json      -- 記下這次的分數，回傳本週前三名
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); w date := private.this_week(); r json;
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  if p_game is null or p_game not in ('books', 'ghosts', 'bricks') or p_n is null or p_n not between 0 and 300 then raise exception 'BAD_SCORE'; end if;
  if p_n > 0 and not exists (select 1 from private.score_blocks where user_id = me) then
    insert into private.arcade_best as b (user_id, game, week, n) values (me, p_game, w, p_n)
      on conflict (user_id, game, week) do update set n = excluded.n, at = now() where excluded.n > b.n;
    delete from private.arcade_best where week < w - 28;
  end if;
  select json_build_object('top', coalesce(json_agg(json_build_object('n', t.n, 'me', t.user_id = me, 'name', case when h.user_id is null then private.duel_name(t.user_id) end) order by t.n desc, t.at), '[]')) into r
    from (select b.user_id, b.n, b.at from private.arcade_best b where b.game = p_game and b.week = w
            and not exists (select 1 from private.score_blocks s where s.user_id = b.user_id) order by b.n desc, b.at limit 3) t
    left join private.rank_hidden h on h.user_id = t.user_id;
  return r;
end $$;
revoke execute on function public.arcade_score(text, int) from public, anon, authenticated;
grant execute on function public.arcade_score(text, int) to authenticated;

-- ---------- 幫 Lex 補充力氣、玩家檔案、邀請獎金 ----------
create table if not exists private.helps (
  id uuid primary key default gen_random_uuid(),
  from_id uuid not null references auth.users on delete cascade,
  to_id   uuid not null references auth.users on delete cascade,
  at      timestamptz not null default now(),
  answer  boolean,                                 -- 空白 = 還沒回答
  paid    boolean not null default false           -- 這次幫忙有沒有拿到金幣
);
create index if not exists helps_to on private.helps (to_id, at);
create index if not exists helps_from on private.helps (from_id, at);
alter table private.helps enable row level security;
revoke all on private.helps from public, anon, authenticated;
alter table private.invited add column if not exists paid_by boolean not null default false;
alter table private.invited add column if not exists paid_new boolean not null default false;
create or replace function public.help_ask(p_to text) returns void       -- 請朋友幫忙，10 分鐘內有效
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); o uuid; r uuid;
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  o := private.name_owner(lower(private.tidy_name(p_to)));
  if o is null then raise exception 'NO_PLAYER'; end if;
  if o = me then raise exception 'L_SELF'; end if;
  if private.letter_shut(me, o) then raise exception 'L_CLOSED'; end if;
  perform pg_advisory_xact_lock(4207, hashtext(me::text));
  delete from private.helps where at < now() - interval '3 days';
  if (select count(*) from private.helps where from_id = me and at > now() - interval '1 day') >= 12 then raise exception 'H_DAY'; end if;
  if exists (select 1 from private.helps where from_id = me and to_id = o and at > now() - interval '10 minutes') then raise exception 'H_SAME'; end if;
  insert into private.helps (from_id, to_id) values (me, o) returning id into r;
  begin
    perform private.push_add(o, 'help', r::text, 'Lex needs help!', private.duel_name(me) || ' asks you to give Lex some energy.');
  exception when others then null;
  end;
end $$;
create or replace function public.help_mine() returns json               -- 誰在等我幫忙、我請了誰
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  return json_build_object(
    'asks', (select coalesce(json_agg(json_build_object('id', h.id, 'name', private.duel_name(h.from_id)) order by h.at), '[]') from private.helps h
             where h.to_id = me and h.answer is null and h.at > now() - interval '10 minutes' and not private.letter_shut(h.from_id, me)),
    'mine', (select coalesce(json_agg(json_build_object('id', h.id, 'name', private.duel_name(h.to_id), 'yes', h.answer) order by h.at), '[]') from private.helps h
             where h.from_id = me and h.at > now() - interval '10 minutes'));
end $$;
create or replace function public.help_answer(p_id uuid, p_yes boolean) returns json      -- 同意的人拿 5 枚，一天最多 3 次
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); h private.helps; pay boolean;
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  perform pg_advisory_xact_lock(4208, hashtext(me::text));
  select * into h from private.helps where id = p_id and to_id = me and answer is null and at > now() - interval '10 minutes' for update;
  if h.id is null then raise exception 'H_LATE'; end if;
  pay := coalesce(p_yes, false) and (select count(*) from private.helps where to_id = me and paid and at > now() - interval '1 day') < 3;
  update private.helps set answer = coalesce(p_yes, false), paid = pay where id = h.id;
  if p_yes then
    begin
      perform private.push_add(h.from_id, 'help', 'yes:' || h.id, 'Lex is strong again!', private.duel_name(me) || ' gave Lex some energy. Come back and play!');
    exception when others then null;
    end;
  end if;
  return json_build_object('coins', case when pay then 5 else 0 end);
end $$;
create or replace function public.invite_reward() returns json           -- 邀請的人和新來的人，每一組只算一次
language plpgsql security definer set search_path = '' as $$
declare n int; m int;
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  update private.invited set paid_by = true where by_user = auth.uid() and done_at is not null and not paid_by; get diagnostics n = row_count;
  update private.invited set paid_new = true where user_id = auth.uid() and done_at is not null and not paid_new; get diagnostics m = row_count;
  return json_build_object('friends', n, 'me', m > 0);
end $$;
create or replace function public.player_card(p_name text) returns json  -- 別人的檔案。關掉「Show my name」的人不顯示進度
language plpgsql stable security definer set search_path = '' as $$
declare o uuid; nm text; hid boolean; w private.wallets;
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  o := private.name_owner(lower(private.tidy_name(p_name)));
  if o is null then raise exception 'NO_PLAYER'; end if;
  nm := private.duel_name(o); hid := o <> auth.uid() and exists (select 1 from private.rank_hidden where user_id = o);
  select * into w from private.wallets where user_id = o;
  return json_build_object('name', nm, 'me', o = auth.uid(), 'hidden', hid, 'wear', coalesce(w.wear, ''),
    'freed', case when not hid then coalesce(cardinality(w.freed), 0) end,
    'words', case when not hid then (select coalesce(json_object_agg(level, n), '{}') from private.scores where user_id = o) end,
    'week', case when not hid then (select coalesce(sum(n), 0) from private.week_scores where user_id = o and week = private.this_week()) end,
    'pics', (select count(*) from private.levels l where lower(l.author) = lower(nm) and l.public and not l.hidden and l.expires_at > now()),
    'likes', (select count(*) from private.level_likes k join private.levels l on l.id = k.level_id where lower(l.author) = lower(nm) and l.public and not l.hidden and l.expires_at > now()),
    'write', o <> auth.uid() and not private.letter_shut(o, auth.uid()) and not exists (select 1 from private.letter_off where user_id = o));
end $$;
revoke execute on function public.help_ask(text), public.help_mine(), public.help_answer(uuid, boolean), public.invite_reward(), public.player_card(text) from public, anon, authenticated;
grant execute on function public.help_ask(text), public.help_mine(), public.help_answer(uuid, boolean), public.invite_reward(), public.player_card(text) to authenticated;

create or replace function public.db_check() returns json
language sql stable security definer set search_path = '' as $$
  select json_object_agg(f, h order by f) from (
    select n.nspname || '.' || p.proname || '/' || p.pronargs as f, left(md5(string_agg(regexp_replace(p.prosrc, '\s', '', 'g'), '|' order by p.oid::regprocedure::text)), 8) as h
    from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private' or (n.nspname = 'public' and p.prosecdef) group by 1) x
$$;
revoke execute on function public.db_check() from public;
grant execute on function public.db_check() to anon, authenticated;

-- ---------- 每天自動刪除過期照片 ----------
do $$ begin
  create extension if not exists pg_cron;
  perform cron.schedule('word-puzzle-purge', '17 19 * * *', 'select private.purge()');
exception when others then
  raise notice '自動排程沒有開啟（%）。過期照片仍無法遊玩，並會在下次有人上傳時刪除。', sqlerrm;
end $$;
