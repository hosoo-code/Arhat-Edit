-- Run this once in Supabase: SQL Editor -> New query -> paste -> Run

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  premium_until timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  plan text not null,
  days integer not null,
  amount integer not null,
  wire_intent_id text,
  status text not null default 'pending',
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

alter table public.profiles enable row level security;
alter table public.payments enable row level security;

-- users can only READ their own rows; every write happens on the server (service role key)
drop policy if exists "read own profile" on public.profiles;
create policy "read own profile" on public.profiles for select using (auth.uid() = id);
drop policy if exists "read own payments" on public.payments;
create policy "read own payments" on public.payments for select using (auth.uid() = user_id);

-- create a profile row automatically when someone registers
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email) on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- profiles for users that registered before this script ran
insert into public.profiles (id, email) select id, email from auth.users on conflict (id) do nothing;

-- already ran the old schema (QPay)? rename the column:
do $$ begin
  if exists (select 1 from information_schema.columns where table_name='payments' and column_name='qpay_invoice_id') then
    alter table public.payments rename column qpay_invoice_id to wire_intent_id;
  end if;
end $$;

-- admin-editable VIP settings (price / days / free switch). Everyone may read, only the server writes.
create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  vip_price int not null default 8000,
  vip_days int not null default 30,
  vip_free boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.settings (id) values (1) on conflict (id) do nothing;
alter table public.settings enable row level security;
drop policy if exists "read settings" on public.settings;
create policy "read settings" on public.settings for select using (true);
