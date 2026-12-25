-- =====================================================================
-- v5 — pots, wallets, bills and money in/out (additive only)
-- Safe to run more than once. Adds columns, tables and functions; never drops or
-- rewrites anything people have saved. The app version before this one keeps working.
-- =====================================================================

-- A household is shared. A personal account belongs to one person and is never shared.
alter table public.households add column if not exists kind text not null default 'household';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'households_kind_check') then
    alter table public.households add constraint households_kind_check check (kind in ('household', 'personal'));
  end if;
end $$;
create or replace function public.keep_household_kind() returns trigger
language plpgsql as $$ begin new.kind = old.kind; return new; end $$;
drop trigger if exists households_keep_kind on public.households;
create trigger households_keep_kind before update on public.households for each row execute function public.keep_household_kind();

-- Which wallet a purchase was paid from (empty = the main wallet)
alter table public.transactions add column if not exists wallet_id text;
-- What left that wallet, when the wallet is not in cedis
alter table public.transactions add column if not exists paid numeric;
-- Each pot can have its own butler: its own chats and its own memories (empty = everything so far)
alter table public.butler_chats    add column if not exists pot_id text;
alter table public.butler_memories add column if not exists pot_id text;

create table if not exists public.wallets (
  id           text primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  name         text not null check (length(name) between 1 and 60),
  currency     text not null default 'GHS' check (currency ~ '^[A-Z]{3}$'),
  opening      numeric not null default 0,              -- what it held when it was added
  opened_at    timestamptz not null default now(),      -- only money logged after this changes it
  sort         integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists wallets_household_idx on public.wallets(household_id);

create table if not exists public.pots (
  id           text primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  kind         text not null default 'own',             -- supplies, home, car, family, giving, other, own …
  type         text not null default 'plain' check (type in ('stock', 'due', 'plain')),
  name         text not null check (length(name) between 1 and 40),
  plan         numeric not null default 0,              -- each month, in cedis
  opening      numeric not null default 0,              -- put in at the start, in cedis
  opened_at    timestamptz not null default now(),
  categories   jsonb not null default '[]'::jsonb,
  butler_name  text,
  sort         integer not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists pots_household_idx on public.pots(household_id);

-- Money in, money out and moves. Balances are worked out from these, never stored, so two
-- people can log at the same moment without overwriting each other. (Shopping for House
-- supplies stays in public.transactions, where it has always been.)
create table if not exists public.entries (
  id            text primary key,
  household_id  uuid not null references public.households(id) on delete cascade,
  kind          text not null check (kind in ('out', 'in', 'move', 'swap')),
  title         text not null default '' check (length(title) <= 120),
  amount        numeric not null check (amount >= 0),   -- in the wallet's currency
  currency      text not null default 'GHS' check (currency ~ '^[A-Z]{3}$'),
  base          numeric not null check (base >= 0),     -- the same amount in cedis, on the day
  wallet_id     text,
  to_wallet_id  text,
  to_amount     numeric check (to_amount >= 0),         -- what arrived, in the other wallet's currency
  pot_id        text,
  to_pot_id     text,
  category      text,
  store         text,
  one_off       boolean not null default false,
  bill_id       text,
  source        text not null default 'typed',
  date          date not null default current_date,
  logged_at     timestamptz not null default now(),
  created_by    uuid default auth.uid() references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists entries_household_date_idx on public.entries(household_id, date desc);

create table if not exists public.bills (
  id           text primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  name         text not null check (length(name) between 1 and 80),
  amount       numeric not null default 0 check (amount >= 0),   -- in cedis
  pot_id       text,
  category     text,
  due          date not null,
  day          integer not null default 1 check (day between 1 and 31), -- keeps "the 31st" through short months
  repeats      text not null default 'month' check (repeats in ('once', 'month', 'year')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists bills_household_idx on public.bills(household_id);

-- One person's own settings in one account, and when they finished setup
create table if not exists public.member_settings (
  household_id  uuid not null references public.households(id) on delete cascade,
  user_id       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  setup_at      timestamptz,
  main_currency text not null default 'GHS' check (main_currency ~ '^[A-Z]{3}$'),
  remind_days   integer not null default 3 check (remind_days between 0 and 31),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  primary key (household_id, user_id)
);

do $$
declare t text;
begin
  foreach t in array array['wallets', 'pots', 'entries', 'bills', 'member_settings'] loop
    execute format('drop trigger if exists %I_touch on public.%I', t, t);
    execute format('create trigger %I_touch before update on public.%I for each row execute function public.touch_updated_at()', t, t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
  foreach t in array array['wallets', 'pots', 'entries', 'bills'] loop
    execute format('drop policy if exists %I_all on public.%I', t, t);
    execute format(
      'create policy %I_all on public.%I for all to authenticated using (public.is_household_member(household_id)) with check (public.is_household_member(household_id))',
      t, t);
  end loop;
end $$;
drop policy if exists member_settings_own on public.member_settings;
create policy member_settings_own on public.member_settings for all to authenticated
  using (user_id = auth.uid() and public.is_household_member(household_id))
  with check (user_id = auth.uid() and public.is_household_member(household_id));

-- The shared household this person uses. Now skips personal accounts, so invites, joining and
-- the previous app version can never land on one.
create or replace function public.ensure_household() returns uuid
language plpgsql security definer set search_path = public as $$
declare hid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select m.household_id into hid from public.household_members m
    join public.households h on h.id = m.household_id and h.kind = 'household'
    where m.user_id = auth.uid() order by m.created_at desc limit 1;
  if hid is null then
    insert into public.households (created_by) values (auth.uid()) returning id into hid;
    insert into public.household_members (household_id, user_id, role) values (hid, auth.uid(), 'owner');
  end if;
  return hid;
end $$;

-- This person's own private account, made the first time they ask for it.
create or replace function public.ensure_personal() returns uuid
language plpgsql security definer set search_path = public as $$
declare hid uuid;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  perform pg_advisory_xact_lock(hashtext('personal:' || auth.uid()::text));
  select h.id into hid from public.households h
    join public.household_members m on m.household_id = h.id and m.user_id = auth.uid()
    where h.kind = 'personal' and h.created_by = auth.uid() limit 1;
  if hid is null then
    insert into public.households (created_by, name, kind) values (auth.uid(), 'Personal', 'personal') returning id into hid;
    insert into public.household_members (household_id, user_id, role) values (hid, auth.uid(), 'owner');
  end if;
  return hid;
end $$;
revoke all on function public.ensure_personal() from public, anon;
grant execute on function public.ensure_personal() to authenticated;
