-- Users profile (extends Supabase auth.users)
create table public.profiles (
  id          uuid references auth.users(id) on delete cascade primary key,
  name        text not null,
  email       text not null,
  created_at  timestamptz default now()
);

-- EV Vehicle per user
create table public.vehicles (
  id                      uuid default gen_random_uuid() primary key,
  user_id                 uuid references public.profiles(id) on delete cascade not null,
  make                    text not null,
  model                   text not null,
  year                    int not null,
  battery_capacity_kwh    float not null,
  range_km                float not null,
  efficiency_kwh_per_100km float not null,
  max_charge_rate_kw      float not null,
  connector_types         text[] not null,
  created_at              timestamptz default now()
);

-- Charging sessions
create table public.charging_sessions (
  id             uuid default gen_random_uuid() primary key,
  user_id        uuid references public.profiles(id) on delete cascade not null,
  charger_id     text not null,
  charger_name   text not null,
  start_time     timestamptz not null,
  end_time       timestamptz,
  kwh_added      float not null default 0,
  cost           float,
  connector_type text not null,
  distance_km    float,
  created_at     timestamptz default now()
);

-- Forum threads
create table public.forum_threads (
  id               uuid default gen_random_uuid() primary key,
  user_id          uuid references public.profiles(id) on delete cascade not null,
  author_name      text not null,
  reputation_tags  text[] default '{}',
  vehicle_tag      text,
  title            text not null,
  content          text not null,
  category         text not null,
  upvotes          int default 0,
  upvoted_by       uuid[] default '{}',
  reply_count      int default 0,
  is_pinned        bool default false,
  charger_id       text,
  charger_name     text,
  created_at       timestamptz default now()
);

-- Forum replies
create table public.forum_replies (
  id               uuid default gen_random_uuid() primary key,
  thread_id        uuid references public.forum_threads(id) on delete cascade not null,
  user_id          uuid references public.profiles(id) on delete cascade not null,
  author_name      text not null,
  reputation_tags  text[] default '{}',
  vehicle_tag      text,
  content          text not null,
  upvotes          int default 0,
  upvoted_by       uuid[] default '{}',
  is_status_report bool default false,
  status_value     text,
  verified_by      uuid[] default '{}',
  created_at       timestamptz default now()
);

-- Row Level Security — users can only read/write their own data
alter table public.profiles         enable row level security;
alter table public.vehicles         enable row level security;
alter table public.charging_sessions enable row level security;
alter table public.forum_threads    enable row level security;
alter table public.forum_replies    enable row level security;

-- Profiles: own row only
create policy "profiles_own" on public.profiles
  for all using (auth.uid() = id);

-- Vehicles: own rows only
create policy "vehicles_own" on public.vehicles
  for all using (auth.uid() = user_id);

-- Sessions: own rows only
create policy "sessions_own" on public.charging_sessions
  for all using (auth.uid() = user_id);

-- Forum threads: anyone can read, only owner can write
create policy "threads_read"  on public.forum_threads for select using (true);
create policy "threads_write" on public.forum_threads for insert with check (auth.uid() = user_id);
create policy "threads_update" on public.forum_threads for update using (auth.uid() = user_id);

-- Forum replies: anyone can read, only owner can write
create policy "replies_read"  on public.forum_replies for select using (true);
create policy "replies_write" on public.forum_replies for insert with check (auth.uid() = user_id);
create policy "replies_update" on public.forum_replies for update using (auth.uid() = user_id);

-- Auto-create profile when a user signs up
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', ''), new.email);
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
