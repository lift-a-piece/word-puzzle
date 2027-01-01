-- Word Puzzle update, part 2 of 3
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
revoke execute on function private.class_header(text), private.class_hash(text), private.class_token(), private.class_pass(), private.class_known(), private.class_on(), private.class_ip(), private.class_busy(text, int),
  private.class_list(), private.class_match(int, text), private.class_used(int), private.class_guarded(), private.purge(),
  public.class_guard(), public.class_gate(text), public.class_check(int, text), public.class_verify(int, text), public.class_join(), public.admin_class(), public.admin_class_save(text, json, boolean), public.admin_accounts(), public.admin_account_delete(uuid),
  public.app_save(text), public.app_take(boolean) from public, anon, authenticated;
grant execute on function public.class_guard(), public.class_gate(text), public.class_check(int, text), public.class_verify(int, text), public.class_join() to anon, authenticated;
grant execute on function public.admin_class(), public.admin_class_save(text, json, boolean), public.admin_accounts(), public.admin_account_delete(uuid), public.app_save(text), public.app_take(boolean) to authenticated;
create or replace function public.get_level(p_code text) returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('code', code, 'title', title, 'author', private.seen_name(author), 'image', translate(encode(image, 'base64'), E'\n', ''))
  from private.levels
  where code = private.clean_code(p_code) and code !~ '^OFFICIAL' and not hidden and expires_at > now()
$$;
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
with want(f, h) as (values ('private.class_list', 'c71075de22629f17ef63bbb68630651e'), ('public.class_gate', '3970aba8cf228e0fdd5a4139d5190f16'), ('private.class_match', '282ee70b2e01f543707ad7c4587323b1'), ('private.class_used', '57fb3ec1782f07f2efb214d32e2d2677'), ('public.class_check', '5fefeed7f28b3dafb970d95cd1621a99'), ('public.class_verify', '87e05b895b1af7bb99b48f4ea3111ed2'), ('public.class_join', 'ac4d375cdec9b95e8b097663f7a57d83'), ('public.admin_class_save', '4da0317ba221a78969f77f15db364a07'), ('public.admin_accounts', 'ba651260495a57e9a966c59600e1d359'), ('public.admin_account_delete', 'fba0649e475e7edb31c3cd20b4e87466'), ('public.get_level', '369beadf9b0343848bb8ad6462718434'), ('public.wallet_sync', '3d6ed373332105c2a32baaa1b67d5fc0'))
select coalesce('PART 2 IS DAMAGED, paste it again: ' || string_agg(w.f, ', '), 'PART 2 OK') as result from want w
where not exists (select 1 from pg_proc p where p.pronamespace::regnamespace || '.' || p.proname = w.f and md5(replace(p.prosrc, chr(13), '')) = w.h);
