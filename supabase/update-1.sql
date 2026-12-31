-- 更新 1：登入 Google 才能建立拼圖。不會刪除任何資料。
create or replace function public.create_level(p_title text, p_image text, p_device text) returns json
language plpgsql security definer set search_path = '' as $$
declare
  d bytea;                                                             -- 每日上限依 Google 帳號計算
  t text := private.clean_text(p_title, 40);
  img bytea; c text; del text; r private.levels;
begin
  if auth.uid() is null or coalesce(auth.jwt() -> 'app_metadata' ->> 'provider', '') <> 'google'
    then raise exception 'SIGN_IN'; end if;
  d := sha256(convert_to(auth.uid()::text, 'UTF8'));
  if t = '' then raise exception 'NO_TITLE'; end if;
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
  insert into private.levels (code, title, image, delete_hash)
    values (c, t, img, sha256(convert_to(del, 'UTF8'))) returning * into r;
  insert into private.uploads (device) values (d);
  return json_build_object('code', r.code, 'title', r.title, 'delete_code', del, 'expires_at', r.expires_at);
end $$;
