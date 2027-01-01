-- Word Puzzle update, part 4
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
grant execute on function public.pin_level(text) to authenticated;
grant execute on function public.pinned_levels(), public.name_styles(text[]) to anon, authenticated;
notify pgrst, 'reload schema';
with want(f, h) as (values ('public.pin_level', 'ca67f5f7383bc81110902d5e18ba867e'), ('public.pinned_levels', 'bc6e7828bf4220f3c3b7057cb9f5540a'), ('public.name_styles', '2f9ea1f882ef51abc301687fe954fa63'))
select coalesce('PART 4 IS DAMAGED, paste it again: ' || string_agg(w.f, ', '), 'PART 4 OK') as result from want w
where not exists (select 1 from pg_proc p where p.pronamespace::regnamespace || '.' || p.proname = w.f and md5(replace(p.prosrc, chr(13), '')) = w.h);
