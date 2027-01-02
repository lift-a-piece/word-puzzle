-- Word Puzzle update, part 6. Part 5 is included, so you only need to run this one.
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

-- ---------- Lex's Arcade：小遊戲每週最高分 ----------
create table if not exists private.arcade_best (
  user_id uuid not null references auth.users on delete cascade,
  game    text not null check (game in ('books', 'ghosts')),
  week    date not null,
  n       int  not null check (n between 1 and 300),
  at      timestamptz not null default now(),
  primary key (user_id, game, week)
);
create index if not exists arcade_rank on private.arcade_best (game, week, n desc, at);
alter table private.arcade_best enable row level security;
revoke all on private.arcade_best from public, anon, authenticated;
create or replace function public.arcade_score(p_game text, p_n int) returns json      -- 記下這次的分數，回傳本週前三名
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); w date := private.this_week(); r json;
begin
  if private.account() is null then raise exception 'SIGN_IN'; end if;
  if p_game is null or p_game not in ('books', 'ghosts') or p_n is null or p_n not between 0 and 300 then raise exception 'BAD_SCORE'; end if;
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

notify pgrst, 'reload schema';
with want(f, h) as (values ('public.letter_send', '74e39837d43a358c09a3116f57263a81'), ('public.letter_reward', '439289a8c98bc683ef4f9d1465350ee6'), ('public.arcade_score', '6b709e27cc6e7b34092a3a3a5c8ec881'))
select coalesce('PART 6 IS DAMAGED, paste it again: ' || string_agg(w.f, ', '), 'PART 6 OK') as result from want w
where not exists (select 1 from pg_proc p where p.pronamespace::regnamespace || '.' || p.proname = w.f and md5(replace(p.prosrc, chr(13), '')) = w.h);
