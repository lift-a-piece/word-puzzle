-- 更新：加入單字排名，改用製作者名字找照片，加入玩家名單，並加入照片的讚與鈴鐺通知。不會刪除任何資料，可以重複執行。
create table if not exists private.scores (        -- 單字排名：自願加入，每個級數一列
  user_id uuid not null references auth.users (id) on delete cascade,
  level   smallint not null check (level in (4, 5, 6)),
  name    text not null,
  words   text[] not null default '{}',
  n       int generated always as (cardinality(words)) stored,
  at      timestamptz not null default now(),     -- 達到目前字數的時間，同分時先到的在前面
  primary key (user_id, level)
);
create index if not exists scores_rank on private.scores (level, n desc, at);
create table if not exists private.score_blocks (  -- 被管理員移除的帳號，不能再加入排名
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table private.scores enable row level security;
alter table private.score_blocks enable row level security;
revoke all on private.scores, private.score_blocks from public, anon, authenticated;

-- ---------- 單字排名 ----------
create or replace function public.save_score(p_name text, p_level int, p_words text[]) returns json
language plpgsql security definer set search_path = '' as $$
declare who text := private.clean_text(p_name, 20); w text[]; res json;
begin
  if auth.uid() is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false)
    then raise exception 'SIGN_IN'; end if;
  if who = '' then raise exception 'NO_NAME'; end if;
  if exists (select 1 from private.score_blocks where user_id = auth.uid()) then raise exception 'BLOCKED'; end if;
  if p_level is null or p_level not in (4, 5, 6) or coalesce(cardinality(p_words), 0) > 1000
    then raise exception 'BAD_SCORE'; end if;
  select coalesce(array_agg(distinct x), '{}') into w from unnest(p_words) x where x ~ '^[A-Za-z][A-Za-z ''.-]{0,39}$';
  if cardinality(w) > 0 then                       -- 和其他裝置學過的字合併
    insert into private.scores as s (user_id, level, name, words) values (auth.uid(), p_level, who, w)
    on conflict (user_id, level) do update set
      words = array(select distinct x from unnest(s.words || excluded.words) x order by x limit 1000),
      at = case when excluded.words <@ s.words then s.at else now() end;
  end if;
  update private.scores set name = who where user_id = auth.uid() and name <> who;
  with b as (
    select user_id, words, row_number() over o as rank, count(*) over () as total,
      lag(name) over o as up, lag(n) over o as up_n, lead(name) over o as down, lead(n) over o as down_n
    from private.scores where level = p_level window o as (order by n desc, at, user_id))
  select json_build_object('rank', rank, 'total', total, 'up', up, 'up_n', up_n, 'down', down, 'down_n', down_n, 'words', words)
    into res from b where user_id = auth.uid();
  return coalesce(res, json_build_object('rank', null, 'words', '[]'::json));
end $$;

create or replace function public.leave_ranking() returns void
language sql security definer set search_path = '' as $$
  delete from private.scores where user_id = auth.uid()
$$;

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
end $$;

revoke execute on function public.save_score(text, int, text[]), public.leave_ranking(),
  public.admin_scores(), public.admin_delete_score(uuid) from public, anon, authenticated;
grant execute on function public.save_score(text, int, text[]), public.leave_ranking(),
  public.admin_scores(), public.admin_delete_score(uuid) to authenticated;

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
    select left(split_part(email, '@', 1), 20) into acc from auth.users where id = auth.uid();
    if coalesce(acc, '') = '' then raise exception 'NO_AUTHOR'; end if;
    if lower(who) <> acc then who := acc; end if;                      -- 製作者一定是自己的帳號名稱，只能差在大小寫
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

-- 名單：只列出有公開照片的玩家
create or replace function public.public_makers() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('name', name, 'n', n) order by at desc), '[]')
  from (select (array_agg(author order by created_at desc))[1] as name, count(*) as n, max(created_at) as at
        from private.levels where public and author <> '' and not hidden and expires_at > now()
        group by lower(author) order by at desc limit 200) x
$$;

-- p_public：從名單點選時只給公開的照片；自己輸入名字才包含「輸入名字才能玩」的
drop function if exists public.maker_levels(text);
create or replace function public.maker_levels(p_name text, p_public boolean default false) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(code order by created_at desc), '{}')
  from (select code, created_at from private.levels
        where private.clean_text(p_name, 20) <> '' and lower(author) = lower(private.clean_text(p_name, 20))
          and (public or by_name and not coalesce(p_public, false)) and not hidden and expires_at > now()
        order by created_at desc limit 30) x
$$;

create or replace function public.admin_overview() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  return json_build_object(
    'levels', (select coalesce(json_agg(x order by x.reports desc, x.created_at desc), '[]') from (
      select l.id, l.code, l.title, l.author, l.public, l.by_name, l.hidden, l.created_at, l.expires_at,
        (select count(*) from private.reports r where r.level_id = l.id) as reports,
        (select string_agg(distinct r.reason, ', ') from private.reports r where r.level_id = l.id) as reasons
      from private.levels l where l.expires_at > now()) x),
    'likes', (select coalesce(json_agg(json_build_object('id', user_id, 'name', name) order by at desc), '[]')
      from private.likes where name is not null));
end $$;

revoke execute on function public.create_level(text, text, text, boolean, boolean), public.maker_levels(text, boolean), public.public_makers() from public, anon, authenticated;
grant execute on function public.create_level(text, text, text, boolean, boolean), public.maker_levels(text, boolean), public.public_makers() to anon, authenticated;
create or replace function public.public_levels() returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(code), '{}') from private.levels
  where public and not hidden and expires_at > now()
$$;
revoke execute on function public.public_levels() from public;
grant execute on function public.public_levels() to anon, authenticated;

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

create or replace function private.account() returns text   -- 目前登入的帳號名稱（小寫）
language sql stable security definer set search_path = '' as $$
  select lower(left(split_part(email, '@', 1), 20)) from auth.users
  where id = auth.uid() and email like '%@lift-a-piece.github.io'
$$;
revoke execute on function private.account() from public, anon, authenticated;

create or replace function public.picture_likes(p_code text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'n', (select count(*) from private.level_likes k where k.level_id = l.id),
    'mine', exists (select 1 from private.level_likes k where k.level_id = l.id and k.user_id = auth.uid()),
    'own', coalesce(lower(l.author) = private.account(), false))
  from private.levels l where l.code = private.clean_code(p_code) and not l.hidden and l.expires_at > now()
$$;

create or replace function public.like_picture(p_code text, p_name text, p_on boolean) returns json
language plpgsql security definer set search_path = '' as $$
declare acc text := private.account(); who text := private.clean_text(p_name, 20); l private.levels;
begin
  if acc is null then raise exception 'SIGN_IN'; end if;
  select * into l from private.levels where code = private.clean_code(p_code) and not hidden and expires_at > now();
  if l.id is null then raise exception 'GONE'; end if;
  if not coalesce(p_on, false) then
    delete from private.level_likes where level_id = l.id and user_id = auth.uid();
  else
    if lower(l.author) = acc then raise exception 'OWN'; end if;
    if lower(who) <> acc then who := acc; end if;            -- 名字一定是自己的帳號，只能差在大小寫
    insert into private.level_likes (level_id, user_id, name) values (l.id, auth.uid(), who) on conflict do nothing;
  end if;
  return public.picture_likes(p_code);
end $$;

create or replace function public.my_likes() returns json
language sql stable security definer set search_path = '' as $$
  with a as (
    select k.name, l.title, k.at, k.at > coalesce((select s.at from private.like_seen s where s.user_id = auth.uid()), '-infinity') as new
    from private.level_likes k join private.levels l on l.id = k.level_id
    where l.author <> '' and lower(l.author) = private.account() and l.expires_at > now())
  select json_build_object('unread', (select count(*) from a where new),
    'items', (select coalesce(json_agg(x order by x.at desc), '[]') from (select * from a order by at desc limit 50) x))
$$;

create or replace function public.seen_likes(p_at timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  insert into private.like_seen as s values (auth.uid(), least(p_at, now()))
    on conflict (user_id) do update set at = greatest(s.at, excluded.at);
end $$;

revoke execute on function public.picture_likes(text), public.like_picture(text, text, boolean), public.my_likes(), public.seen_likes(timestamptz) from public, anon, authenticated;
grant execute on function public.picture_likes(text) to anon, authenticated;
grant execute on function public.like_picture(text, text, boolean), public.my_likes(), public.seen_likes(timestamptz) to authenticated;
notify pgrst, 'reload schema';

select 'ok' as result;
