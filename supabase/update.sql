-- 更新：加入單字排名。不會刪除任何資料，可以重複執行。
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

select 'ok' as result;
