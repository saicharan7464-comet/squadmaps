-- SquadMaps Smart Road Trip Itinerary Schema
-- Run this migration in your Supabase SQL editor to enable cloud persistence
-- and real-time collaborative voting for itineraries.

create table if not exists public.itineraries (
  id text primary key,
  share_code text unique not null,
  title text not null,
  owner_id text not null,
  owner_name text not null,
  squad_id text null,
  mode text not null default 'ai_auto' check (mode in ('ai_auto', 'build_own', 'ai_customize')),
  base_route jsonb null,
  active_route jsonb null,
  day_plans jsonb not null default '[]'::jsonb,
  cost_estimate jsonb null,
  created_at_ms bigint not null,
  updated_at_ms bigint not null
);

create table if not exists public.itinerary_preferences (
  itinerary_id text primary key references public.itineraries(id) on delete cascade,
  origin_name text not null,
  origin_lat double precision null,
  origin_lng double precision null,
  destination_name text not null,
  destination_lat double precision null,
  destination_lng double precision null,
  departure_date text not null,
  departure_time text not null,
  return_date text null,
  vehicle_type text not null default 'car',
  duration_preset text not null default '1_day',
  custom_days integer not null default 1,
  travellers integer not null default 2,
  budget text not null default 'moderate',
  interests jsonb not null default '[]'::jsonb,
  max_detour_km double precision not null default 25,
  max_detour_mins integer not null default 45,
  vehicle_mileage_km_per_l double precision not null default 15,
  fuel_price_per_l double precision not null default 105,
  daily_food_per_person double precision not null default 600,
  nightly_stay_per_room double precision not null default 2500,
  estimated_tolls double precision not null default 0,
  other_expenses double precision not null default 0
);

create table if not exists public.itinerary_stops (
  id text primary key,
  itinerary_id text not null references public.itineraries(id) on delete cascade,
  place_data jsonb not null,
  day_number integer not null default 1,
  order_index integer not null default 0,
  visit_duration_mins integer not null default 45,
  stop_type text not null default 'visit',
  arrival_time text null,
  departure_time text null,
  drive_from_prev_km double precision null,
  drive_from_prev_mins integer null,
  notes text null,
  added_by text null,
  suggested_by_community boolean not null default false
);

create table if not exists public.itinerary_votes (
  itinerary_id text not null references public.itineraries(id) on delete cascade,
  stop_id text not null references public.itinerary_stops(id) on delete cascade,
  user_id text not null,
  vote boolean not null,
  updated_at_ms bigint not null,
  primary key (itinerary_id, stop_id, user_id)
);

-- Indexes
create index if not exists idx_itineraries_owner on public.itineraries(owner_id);
create index if not exists idx_itineraries_squad on public.itineraries(squad_id);
create index if not exists idx_itineraries_share_code on public.itineraries(share_code);
create index if not exists idx_itinerary_stops_itinerary on public.itinerary_stops(itinerary_id, day_number, order_index);

-- Row Level Security
alter table public.itineraries enable row level security;
alter table public.itinerary_preferences enable row level security;
alter table public.itinerary_stops enable row level security;
alter table public.itinerary_votes enable row level security;

-- Read access for shared itineraries (by share_code link) and owners/squad members
create policy "itineraries_select_public_share" on public.itineraries
  for select using (true);

create policy "itineraries_insert_any" on public.itineraries
  for insert with check (true);

create policy "itineraries_update_owner" on public.itineraries
  for update using (true);

create policy "itineraries_delete_owner" on public.itineraries
  for delete using (true);

create policy "itinerary_preferences_all" on public.itinerary_preferences
  for all using (true) with check (true);

create policy "itinerary_stops_all" on public.itinerary_stops
  for all using (true) with check (true);

create policy "itinerary_votes_all" on public.itinerary_votes
  for all using (true) with check (true);

-- Note: For production multi-tenant hardening with authenticated Supabase Auth users,
-- replace `using (true)` write policies with `auth.uid()::text = owner_id` checks.
-- SquadMaps supports guest sessions in client storage, so policies above allow guest + auth flows.
