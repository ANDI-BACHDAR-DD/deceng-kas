-- Deceng Kas: the optional copy of somebody's books, for people who keep them on more than one device. The app works without it.
-- Everything sits in its own schema, so the app shares a Supabase project, and with it the accounts, with the other Deceng apps.

create schema if not exists deceng_kas;

create table deceng_kas.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text check (char_length(email) <= 320),
  full_name text check (char_length(full_name) <= 120),
  created_at timestamptz not null default now()
);

-- Money is counted in whole rupiah. In every table below, `updated_at` comes from the device and decides which of two changes is the newer one.
-- `changed_at` comes from the server and tells a device what it hasn't seen yet. A removed row stays as a marker, so that the others hear about it.
create table deceng_kas.wallets (
  owner_id uuid not null default auth.uid() references deceng_kas.profiles (id) on delete cascade,
  id text not null check (char_length(id) between 1 and 80),
  name text not null check (char_length(name) between 1 and 40),
  kind text not null check (kind in ('BANK', 'EWALLET', 'CASH', 'SAVINGS')),
  colour text not null check (char_length(colour) <= 12),
  -- What was in it before the first entry. Balances are counted from the entries, so two devices can never disagree about a subtraction.
  opening_balance bigint not null check (opening_balance between -1000000000000 and 1000000000000),
  sort integer not null default 0 check (sort between 0 and 1000),
  archived boolean not null default false,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  changed_at timestamptz not null default now(),
  primary key (owner_id, id)
);

create table deceng_kas.transactions (
  owner_id uuid not null default auth.uid() references deceng_kas.profiles (id) on delete cascade,
  -- For the payment of a bill: bill:due day. Two people who pay it on two devices write the same row, so it counts once.
  id text not null check (char_length(id) between 1 and 80),
  kind text not null check (kind in ('INCOME', 'EXPENSE', 'TRANSFER')),
  amount bigint not null check (amount between 1 and 1000000000000),
  wallet_id text not null,
  to_wallet_id text,
  category text check (category in ('FOOD', 'TRANSPORT', 'BILLS', 'SHOPPING', 'HOBBY', 'RESEARCH', 'HEALTH', 'FAMILY', 'OTHER', 'SALARY', 'BUSINESS', 'GIFT', 'OTHER_INCOME')),
  note text not null default '' check (char_length(note) <= 140),
  day date not null,
  source text not null check (source in ('TYPED', 'VOICE', 'SCAN', 'FORM', 'BILL', 'GOAL', 'DEMO')),
  bill_id text check (char_length(bill_id) <= 80),
  bill_due date,
  goal_id text check (char_length(goal_id) <= 80),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  changed_at timestamptz not null default now(),
  primary key (owner_id, id),
  -- With the owner in the key, an entry can only belong to a wallet of the same books.
  foreign key (owner_id, wallet_id) references deceng_kas.wallets (owner_id, id) on delete cascade,
  foreign key (owner_id, to_wallet_id) references deceng_kas.wallets (owner_id, id) on delete cascade,
  -- A transfer has two wallets and no category, because it is neither earned nor spent. Everything else has one wallet and a category.
  check ((kind = 'TRANSFER') = (to_wallet_id is not null) and (kind = 'TRANSFER') = (category is null)),
  check (to_wallet_id is distinct from wallet_id or goal_id is not null),
  check (kind <> 'INCOME' or category in ('SALARY', 'BUSINESS', 'GIFT', 'OTHER_INCOME')),
  check (kind <> 'EXPENSE' or category not in ('SALARY', 'BUSINESS', 'GIFT', 'OTHER_INCOME'))
);
create index transactions_wallet_idx on deceng_kas.transactions (owner_id, wallet_id);
create index transactions_to_wallet_idx on deceng_kas.transactions (owner_id, to_wallet_id);

create table deceng_kas.budgets (
  owner_id uuid not null default auth.uid() references deceng_kas.profiles (id) on delete cascade,
  -- The category is the name of the envelope.
  id text not null check (id in ('FOOD', 'TRANSPORT', 'BILLS', 'SHOPPING', 'HOBBY', 'RESEARCH', 'HEALTH', 'FAMILY', 'OTHER')),
  monthly_limit bigint not null check (monthly_limit between 1 and 1000000000000),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  changed_at timestamptz not null default now(),
  primary key (owner_id, id)
);

create table deceng_kas.recurring_bills (
  owner_id uuid not null default auth.uid() references deceng_kas.profiles (id) on delete cascade,
  id text not null check (char_length(id) between 1 and 60),
  name text not null check (char_length(name) between 1 and 60),
  amount bigint not null check (amount between 1 and 1000000000000),
  category text not null check (category in ('FOOD', 'TRANSPORT', 'BILLS', 'SHOPPING', 'HOBBY', 'RESEARCH', 'HEALTH', 'FAMILY', 'OTHER')),
  wallet_id text not null,
  rhythm text not null check (rhythm in ('MONTH', 'YEAR')),
  due_date smallint not null check (due_date between 1 and 31),
  due_month smallint check (due_month between 1 and 12),
  starts_on date not null,
  paused boolean not null default false,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  changed_at timestamptz not null default now(),
  primary key (owner_id, id),
  foreign key (owner_id, wallet_id) references deceng_kas.wallets (owner_id, id) on delete cascade,
  check ((rhythm = 'YEAR') = (due_month is not null))
);
create index recurring_bills_wallet_idx on deceng_kas.recurring_bills (owner_id, wallet_id);

create table deceng_kas.savings_goals (
  owner_id uuid not null default auth.uid() references deceng_kas.profiles (id) on delete cascade,
  id text not null check (char_length(id) between 1 and 80),
  name text not null check (char_length(name) between 1 and 60),
  icon text not null check (char_length(icon) <= 12),
  target_amount bigint not null check (target_amount between 1 and 1000000000000),
  target_day date,
  wallet_id text not null,
  saved_before bigint not null default 0 check (saved_before between 0 and 1000000000000),
  done boolean not null default false,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  changed_at timestamptz not null default now(),
  primary key (owner_id, id),
  foreign key (owner_id, wallet_id) references deceng_kas.wallets (owner_id, id) on delete cascade
);
create index savings_goals_wallet_idx on deceng_kas.savings_goals (owner_id, wallet_id);

-- One row: the payday, on which the whole plan hangs.
create table deceng_kas.plan (
  owner_id uuid not null default auth.uid() references deceng_kas.profiles (id) on delete cascade,
  id text not null check (id = 'plan'),
  pay_date smallint not null check (pay_date between 1 and 31),
  created_at timestamptz not null,
  updated_at timestamptz not null,
  deleted_at timestamptz,
  changed_at timestamptz not null default now(),
  primary key (owner_id, id)
);

create function deceng_kas.keep() returns trigger
  language plpgsql set search_path = ''
  as $$
  declare rows integer;
  begin
    if tg_op = 'INSERT' then
      -- An upsert of a row that exists passes here as well. It must not count as one more.
      execute pg_catalog.format('select count(*) from deceng_kas.%I where owner_id = $1 and id <> $2 and deleted_at is null', tg_table_name) into rows using new.owner_id, new.id;
      if rows >= tg_argv[0]::integer then
        raise exception 'These books have reached the limit of %.', tg_argv[0] using errcode = 'check_violation';
      end if;
    -- A device that was offline for days must not undo what happened since.
    elsif new.updated_at < old.updated_at then
      return null;
    end if;
    new.changed_at := pg_catalog.clock_timestamp();
    return new;
  end $$;

-- What was written about a removed row must not stay. Only the marker does.
create function deceng_kas.scrub() returns trigger
  language plpgsql set search_path = ''
  as $$
  begin
    if new.deleted_at is null then
      return new;
    end if;
    case tg_table_name
      when 'wallets' then new.name := '-'; new.opening_balance := 0;
      when 'transactions' then new.note := ''; new.amount := 1; new.day := date '2000-01-01'; new.bill_due := null;
      when 'budgets' then new.monthly_limit := 1;
      when 'recurring_bills' then new.name := '-'; new.amount := 1;
      when 'savings_goals' then new.name := '-'; new.target_amount := 1; new.saved_before := 0; new.target_day := null;
      else null;
    end case;
    return new;
  end $$;

do $$
declare
  name text;
  most integer;
begin
  for name, most in select * from (values ('wallets', 100), ('transactions', 100000), ('budgets', 20), ('recurring_bills', 500), ('savings_goals', 200), ('plan', 1)) as limits (name, most) loop
    execute format('create index %I on deceng_kas.%I (owner_id, changed_at)', name || '_changed_idx', name);
    execute format('create trigger keep before insert or update on deceng_kas.%I for each row execute function deceng_kas.keep(%L)', name, most);
    execute format('create trigger scrub before insert or update on deceng_kas.%I for each row execute function deceng_kas.scrub()', name);
    -- Locked from the first moment. The next migration opens the tables to their owners.
    execute format('alter table deceng_kas.%I enable row level security', name);
  end loop;
end $$;
alter table deceng_kas.profiles enable row level security;
