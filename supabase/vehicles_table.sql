-- ─────────────────────────────────────────────────────────────────────────────
-- EV Navigator — Vehicles + Profiles Tables
-- Paste and run the entire file in Supabase → SQL Editor → New query
-- ─────────────────────────────────────────────────────────────────────────────

-- ─── 0. Drop existing tables (safe re-run) ────────────────────────────────────

DROP TABLE IF EXISTS public.vehicles CASCADE;
DROP TABLE IF EXISTS public.profiles  CASCADE;
DROP FUNCTION IF EXISTS public.handle_new_user() CASCADE;

-- ─── 1. Profiles table ────────────────────────────────────────────────────────
-- One row per auth user, auto-created on signup via trigger.

CREATE TABLE public.profiles (
  id         uuid        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name       text        NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "profiles_select" ON public.profiles
  FOR SELECT USING (auth.uid() = id);
CREATE POLICY "profiles_insert" ON public.profiles
  FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles_update" ON public.profiles
  FOR UPDATE USING (auth.uid() = id);

-- Auto-create a profile row whenever a new user signs up
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER AS $$
BEGIN
  INSERT INTO public.profiles (id, name)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'name', NEW.raw_user_meta_data->>'full_name', '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ─── 2. Vehicles table ────────────────────────────────────────────────────────
-- One row per user (user_id is the primary key).
-- vehicle_id stores the catalogue model identifier (e.g. "tesla-m3-lr").

CREATE TABLE public.vehicles (
  user_id                  text        PRIMARY KEY,
  vehicle_id               text        NOT NULL,
  make                     text        NOT NULL,
  model                    text        NOT NULL,
  year                     integer     NOT NULL,
  color                    text,
  battery_capacity_kwh     numeric     NOT NULL,
  range_km                 numeric     NOT NULL,
  efficiency_kwh_per_100km numeric     NOT NULL,
  max_charge_rate_kw       numeric     NOT NULL,
  connector_types          text[]      NOT NULL DEFAULT '{}',
  last_charged_at          timestamptz,
  last_serviced_at         timestamptz,
  next_service_km          numeric,
  created_at               timestamptz NOT NULL DEFAULT now(),
  updated_at               timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;

-- Users can only read and write their own vehicle row
CREATE POLICY "vehicles_select" ON public.vehicles
  FOR SELECT USING (auth.uid()::text = user_id);
CREATE POLICY "vehicles_insert" ON public.vehicles
  FOR INSERT WITH CHECK (auth.uid()::text = user_id);
CREATE POLICY "vehicles_update" ON public.vehicles
  FOR UPDATE USING (auth.uid()::text = user_id);
CREATE POLICY "vehicles_delete" ON public.vehicles
  FOR DELETE USING (auth.uid()::text = user_id);
