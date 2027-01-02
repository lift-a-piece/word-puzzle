-- Word Puzzle update, part 7: ask a friend for help, player cards, coins for invitations, Brick Breaker
alter table private.arcade_best drop constraint if exists arcade_best_game_check;
alter table private.arcade_best add constraint arcade_best_game_check check (game in ('books', 'ghosts', 'bricks'));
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

notify pgrst, 'reload schema';
with want(f, h) as (values ('public.arcade_score', '8b0d666da0aadfd4cbe367b7f58337b4'), ('public.help_ask', 'd64f7c0af10de718faae0957d19b8559'), ('public.help_mine', 'cd0e45ad13df43b4b5cc35edc0cdb80d'), ('public.help_answer', '10ee9f46727a8115b4e20b6392d93b4f'), ('public.invite_reward', '03d2a48ed7891eb3a5a85212bad05a2f'), ('public.player_card', '3af99c4c921999a95b72b9b62cd75274'))
select coalesce('PART 7 IS DAMAGED, paste it again: ' || string_agg(w.f, ', '), 'PART 7 OK') as result from want w
where not exists (select 1 from pg_proc p where p.pronamespace::regnamespace || '.' || p.proname = w.f and md5(replace(p.prosrc, chr(13), '')) = w.h);
