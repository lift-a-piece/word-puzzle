-- 更新：登入才能做拼圖，並加入自願公開的隨機關卡。不會刪除任何資料，可以重複執行。
alter table private.levels add column if not exists public boolean not null default false;
alter table private.levels add column if not exists author text not null default '';

create or replace function public.create_level(p_title text, p_image text, p_author text, p_public boolean) returns json
language plpgsql security definer set search_path = '' as $$
declare
  d bytea;                                                             -- 每日上限依 Google 帳號計算
  t text := private.clean_text(p_title, 40);
  who text := private.clean_text(p_author, 20);
  img bytea; c text; del text; r private.levels;
begin
  if auth.uid() is null or coalesce(auth.jwt() -> 'app_metadata' ->> 'provider', '') <> 'google'
    then raise exception 'SIGN_IN'; end if;
  d := sha256(convert_to(auth.uid()::text, 'UTF8'));
  if t = '' then raise exception 'NO_TITLE'; end if;
  if coalesce(p_public, false) and who = '' then raise exception 'NO_AUTHOR'; end if;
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
  insert into private.levels (code, title, image, delete_hash, author, public)
    values (c, t, img, sha256(convert_to(del, 'UTF8')), who, coalesce(p_public, false)) returning * into r;
  insert into private.uploads (device) values (d);
  return json_build_object('code', r.code, 'title', r.title, 'delete_code', del, 'expires_at', r.expires_at);
end $$;

create or replace function public.create_level(p_title text, p_image text, p_device text) returns json
language sql security definer set search_path = '' as $$
  select public.create_level(p_title, p_image, '', false)
$$;

create or replace function public.public_levels() returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(code), '{}') from private.levels
  where public and not hidden and expires_at > now()
$$;

create or replace function public.get_level(p_code text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('code', code, 'title', title, 'author', author, 'image', translate(encode(image, 'base64'), E'\n', ''))
  from private.levels
  where code = private.clean_code(p_code) and not hidden and expires_at > now()
$$;

create or replace function public.live_levels(p_codes text[]) returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(code), '{}') from private.levels
  where code = any (p_codes[1:60]) and not hidden and expires_at > now()
$$;

create or replace function public.admin_overview() returns json
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'NOT_ADMIN'; end if;
  return json_build_object(
    'levels', (select coalesce(json_agg(x order by x.reports desc, x.created_at desc), '[]') from (
      select l.id, l.code, l.title, l.author, l.public, l.hidden, l.created_at, l.expires_at,
        (select count(*) from private.reports r where r.level_id = l.id) as reports,
        (select string_agg(distinct r.reason, ', ') from private.reports r where r.level_id = l.id) as reasons
      from private.levels l where l.expires_at > now()) x),
    'likes', (select coalesce(json_agg(json_build_object('id', user_id, 'name', name) order by at desc), '[]')
      from private.likes where name is not null));
end $$;

revoke execute on function public.create_level(text, text, text), public.create_level(text, text, text, boolean), public.public_levels() from public;
grant execute on function public.create_level(text, text, text), public.create_level(text, text, text, boolean), public.public_levels() to anon, authenticated;

select 'ok' as result;
