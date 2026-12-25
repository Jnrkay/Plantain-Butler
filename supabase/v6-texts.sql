-- =====================================================================
-- v6 — payment texts and Review (additive only, safe to run more than once)
-- What a text says is private to the person who received it. It becomes part of an
-- account only when they confirm it.
-- =====================================================================

-- The private link an iPhone sends texts to. It can add to one person's Review and nothing else.
create table if not exists public.text_links (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  token_hash text not null unique,                 -- the link itself is never stored
  created_at timestamptz not null default now(),
  last_at    timestamptz,
  day        date not null default current_date,
  texts      integer not null default 0,           -- received today
  asks       integer not null default 0            -- sent to Claude today
);

-- Where each bank or wallet's texts belong, and the last balance it stated
create table if not exists public.text_sources (
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  source       text not null check (length(source) between 1 and 40),
  label        text not null default '',
  household_id uuid references public.households(id) on delete set null,
  wallet_id    text,
  balance      numeric,
  balance_at   timestamptz,
  primary key (user_id, source)
);

create table if not exists public.inbox (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  household_id uuid references public.households(id) on delete set null,
  source       text not null,
  kind         text not null check (kind in ('in', 'out')),
  title        text not null default '',
  party        text not null default '',
  key          text not null default '',
  amount       numeric not null check (amount > 0),  -- charges included
  fee          numeric not null default 0,
  currency     text not null default 'GHS',
  balance      numeric,
  happened_at  timestamptz not null default now(),
  note         text,                                 -- the text with numbers cut short; cleared once reviewed
  hash         text not null,
  status       text not null default 'new' check (status in ('new', 'done', 'skipped')),
  entry_id     text,
  created_at   timestamptz not null default now(),
  unique (user_id, hash)
);
create index if not exists inbox_user_idx on public.inbox(user_id, status, happened_at desc);

-- What someone chose last time, so the next one is filled in (or confirmed for them)
create table if not exists public.text_rules (
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key          text not null check (length(key) between 1 and 80),
  household_id uuid not null references public.households(id) on delete cascade,
  title        text not null default '',
  pot_id       text,
  category     text,
  to_wallet_id text,                                 -- set when it was a move to their own wallet
  auto         boolean not null default false,
  primary key (user_id, key, household_id)
);

do $$
declare t text;
begin
  foreach t in array array['text_links', 'text_sources', 'inbox', 'text_rules'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('drop policy if exists %I_own on public.%I', t, t);
    execute format('create policy %I_own on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t, t);
  end loop;
end $$;
grant select (user_id, created_at, last_at), delete on public.text_links to authenticated;
grant select, insert, update, delete on public.text_sources, public.text_rules to authenticated;
grant select, update, delete on public.inbox to authenticated;

-- A new link replaces the old one, which stops working at once
create or replace function public.new_text_link() returns text
language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  t := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.text_links (user_id, token_hash) values (auth.uid(), encode(sha256(convert_to(t, 'UTF8')), 'hex'))
    on conflict (user_id) do update set token_hash = excluded.token_hash, created_at = now(), last_at = null;
  return t;
end $$;

-- Shared by the link and by pasting. Not callable from outside.
create or replace function public.keep_text(p_user uuid, p_hash text, p jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare src text := left(p->>'source', 40); at timestamptz := least(coalesce((p->>'at')::timestamptz, now()), now() + interval '1 day'); hid uuid; added int;
begin
  if coalesce(src, '') = '' then return 'ignored'; end if;
  insert into public.text_sources as s (user_id, source, label, balance, balance_at)
    values (p_user, src, left(coalesce(p->>'label', src), 40), (p->>'balance')::numeric, case when p->>'balance' is not null then at end)
    on conflict (user_id, source) do update set
      balance    = case when excluded.balance is not null and excluded.balance_at >= coalesce(s.balance_at, '-infinity') then excluded.balance else s.balance end,
      balance_at = case when excluded.balance is not null and excluded.balance_at >= coalesce(s.balance_at, '-infinity') then excluded.balance_at else s.balance_at end;
  if p->>'type' <> 'payment' then return 'balance'; end if;
  select household_id into hid from public.text_sources where user_id = p_user and source = src;
  if hid is not null and not exists (select 1 from public.household_members m where m.household_id = hid and m.user_id = p_user) then hid := null; end if;
  insert into public.inbox (user_id, household_id, source, kind, title, party, key, amount, fee, currency, balance, happened_at, note, hash)
    values (p_user, hid, src, p->>'kind', left(coalesce(p->>'title', ''), 80), left(coalesce(p->>'party', ''), 80), left(coalesce(p->>'key', ''), 80), (p->>'amount')::numeric, coalesce((p->>'fee')::numeric, 0),
            coalesce(nullif(left(p->>'currency', 3), ''), 'GHS'), (p->>'balance')::numeric, at, left(p->>'note', 300), p_hash)
    on conflict (user_id, hash) do nothing;
  get diagnostics added = row_count;
  update public.inbox set note = null where user_id = p_user and note is not null and created_at < now() - interval '30 days';
  return case when added = 1 then 'added' else 'seen' end;
end $$;
revoke all on function public.keep_text(uuid, text, jsonb) from public, anon, authenticated;

-- Checks a link and counts its use. p_ask also counts one question to Claude.
create or replace function public.open_text_link(p_token text, p_hash text, p_ask boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l public.text_links; nm text;
begin
  update public.text_links set
      texts = case when day = current_date then texts + (case when p_ask then 0 else 1 end) else 1 end,
      asks  = case when day = current_date then asks else 0 end + (case when p_ask then 1 else 0 end),
      day = current_date, last_at = now()
    where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex') returning * into l;
  if l.user_id is null then return jsonb_build_object('ok', false); end if;
  select raw_user_meta_data->>'name' into nm from auth.users where id = l.user_id;
  return jsonb_build_object('ok', true, 'name', coalesce(nm, ''), 'busy', l.texts > 300, 'ask', l.asks <= 40,
    'seen', exists (select 1 from public.inbox where user_id = l.user_id and hash = p_hash));
end $$;
create or replace function public.add_text(p_token text, p_hash text, p jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  select user_id into u from public.text_links where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex');
  if u is null then return 'no link'; end if;
  return public.keep_text(u, p_hash, p);
end $$;
create or replace function public.add_my_text(p_hash text, p jsonb) returns text
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  return public.keep_text(auth.uid(), p_hash, p);
end $$;
revoke all on function public.new_text_link(), public.open_text_link(text, text, boolean), public.add_text(text, text, jsonb), public.add_my_text(text, jsonb) from public, anon;
grant execute on function public.new_text_link(), public.add_my_text(text, jsonb) to authenticated;
grant execute on function public.open_text_link(text, text, boolean), public.add_text(text, text, jsonb) to anon, authenticated;
