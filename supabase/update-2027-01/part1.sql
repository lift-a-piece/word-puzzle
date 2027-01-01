-- Word Puzzle update, part 1 of 3
create or replace function private.seen_name(t text) returns text
language sql stable set search_path = '' as $$ select case when t is null or t = '' or auth.uid() is not null then t else 'A classmate' end $$;
revoke execute on function private.seen_name(text) from public, anon, authenticated;
create or replace function public.likes_summary() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'count', (select count(*) from private.likes),
    'anonymous', (select count(*) from private.likes where name is null),
    'names', (select coalesce(json_agg(private.seen_name(name) order by at desc), '[]')
              from (select name, at from private.likes where name is not null order by at desc limit 200) x),
    'mine', exists (select 1 from private.likes where user_id = auth.uid()))
$$;
create or replace function public.public_makers() returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('name', name, 'n', n) order by at desc), '[]')      -- 沒登入就不給名單
  from (select (array_agg(author order by created_at desc))[1] as name, count(*) as n, max(created_at) as at
        from private.levels where private.seen_name(author) = author and public and author <> '' and not hidden and expires_at > now()
        group by lower(author) order by at desc limit 200) x
$$;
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
revoke execute on function private.badge(uuid), private.rare_is_on(), public.lucky(), public.draw_rare(text[]), public.claim_rare(text) from public, anon, authenticated;
grant execute on function public.lucky() to anon, authenticated;
grant execute on function public.draw_rare(text[]), public.claim_rare(text) to authenticated;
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
create or replace function public.picture_comments(p_code text) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(json_agg(json_build_object('id', c.id, 'name', private.seen_name(c.name), 'badge', private.badge(c.user_id), 'body', c.body, 'at', c.at, 'mine', coalesce(c.user_id = auth.uid(), false),
      'can', coalesce(c.user_id = auth.uid(), false) or coalesce(lower(l.author) = private.account(), false) or private.is_admin()) order by c.at), '[]')
  from private.levels l join private.comments c on c.level_id = l.id
  where l.code = private.clean_code(p_code) and not l.hidden and l.expires_at > now() and not c.hidden
$$;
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
alter table private.class_passes add column if not exists named boolean not null default false;      -- named = 真的答對過同學名字，不是用免驗證的舊帳號
alter table private.class_members add column if not exists named boolean not null default false;
alter table private.class_members add column if not exists seat int unique;                           -- 一個座號只能有一個帳號
create or replace function public.class_guard() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.class_on() or private.class_pass() or private.class_known() then return; end if;
  if coalesce(current_setting('request.path', true), '') ~ '^(/rest/v1)?/?rpc/(class_gate|class_check|class_join|find_account|db_check|push_take|push_gone)$' then return; end if;
  raise exception 'CLASS_ONLY';
end $$;
with want(f, h) as (values ('private.seen_name', '5d763d91457cc95631a45d0953af1a4a'), ('public.likes_summary', 'b9bb79c6a32bda85ebdfc16401e73b38'), ('public.public_makers', '6dc30032246158b95e4df5ab9d5bcc04'), ('public.player_name', 'b0bde689583346790563e7bfaa4d5d8a'), ('public.take_name', '9f2f018fe0e5956ce0645a971e83fc95'), ('public.lucky', '5efea4499f061cb46e2d4bb230863f4c'), ('public.draw_rare', '992f0699cb949dc5ff52ac133d2fb425'), ('public.picture_likes', 'c2910db540371526ca1674e9e2a473c3'), ('public.picture_comments', 'f30383f91b8bd953ce2bdd72985a6bdb'), ('public.site_reviews', '368ab8e1574bc5dceea6648025a04cc3'), ('public.class_guard', 'e41581e8f79e17e0d96fc79974cc892d'))
select coalesce('PART 1 IS DAMAGED, paste it again: ' || string_agg(w.f, ', '), 'PART 1 OK') as result from want w
where not exists (select 1 from pg_proc p where p.pronamespace::regnamespace || '.' || p.proname = w.f and md5(replace(p.prosrc, chr(13), '')) = w.h);
