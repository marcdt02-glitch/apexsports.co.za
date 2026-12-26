-- Migration: Native Player Wellness & Session RPE Logs + Coach/Admin RLS
-- Idempotent and non-destructive (safe to run multiple times in Supabase SQL Editor).

-- 0. Ensure profiles.role exists & add a non-recursive coach/admin helper function
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'athlete';

CREATE OR REPLACE FUNCTION public.is_coach_or_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND (
        LOWER(COALESCE(role, '')) IN ('coach', 'admin')
        OR LOWER(COALESCE(email, '')) IN (
          'admin@apexsports.co.za',
          'marc@apexsports.co.za',
          'performance@apexsports.co.za'
        )
      )
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_coach_or_admin() TO authenticated;

-- Allow coaches/admins to read all athlete profiles for /coach roster & charts
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'profiles'
      AND policyname = 'Coaches and admins can view all profiles'
  ) THEN
    CREATE POLICY "Coaches and admins can view all profiles"
      ON public.profiles
      FOR SELECT
      TO authenticated
      USING (public.is_coach_or_admin());
  END IF;
END
$$;

-- 1. public.wellness_logs (Morning Wellness Check-Ins)
CREATE TABLE IF NOT EXISTS public.wellness_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  athlete_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  log_date date NOT NULL DEFAULT CURRENT_DATE,
  sleep_quality smallint NOT NULL CHECK (sleep_quality BETWEEN 1 AND 5),
  sleep_hours numeric(4,2),
  soreness smallint NOT NULL CHECK (soreness BETWEEN 1 AND 5),
  fatigue smallint NOT NULL CHECK (fatigue BETWEEN 1 AND 5),
  stress smallint NOT NULL CHECK (stress BETWEEN 1 AND 5),
  mood smallint NOT NULL CHECK (mood BETWEEN 1 AND 5),
  injury_flag boolean NOT NULL DEFAULT false,
  notes text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT wellness_logs_athlete_date_unique UNIQUE (athlete_id, log_date)
);

CREATE INDEX IF NOT EXISTS idx_wellness_logs_athlete_date
  ON public.wellness_logs (athlete_id, log_date DESC);

GRANT SELECT, INSERT, UPDATE ON TABLE public.wellness_logs TO authenticated;
ALTER TABLE public.wellness_logs ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'wellness_logs' AND policyname = 'Athletes select own wellness logs'
  ) THEN
    CREATE POLICY "Athletes select own wellness logs"
      ON public.wellness_logs
      FOR SELECT
      TO authenticated
      USING (auth.uid() = athlete_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'wellness_logs' AND policyname = 'Athletes insert own wellness logs'
  ) THEN
    CREATE POLICY "Athletes insert own wellness logs"
      ON public.wellness_logs
      FOR INSERT
      TO authenticated
      WITH CHECK (auth.uid() = athlete_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'wellness_logs' AND policyname = 'Athletes update own wellness logs'
  ) THEN
    CREATE POLICY "Athletes update own wellness logs"
      ON public.wellness_logs
      FOR UPDATE
      TO authenticated
      USING (auth.uid() = athlete_id)
      WITH CHECK (auth.uid() = athlete_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'wellness_logs' AND policyname = 'Coaches and admins select all wellness logs'
  ) THEN
    CREATE POLICY "Coaches and admins select all wellness logs"
      ON public.wellness_logs
      FOR SELECT
      TO authenticated
      USING (public.is_coach_or_admin());
  END IF;
END
$$;

-- 2. public.session_logs (Post-Session RPE & Load Logs)
CREATE TABLE IF NOT EXISTS public.session_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  athlete_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  session_date date NOT NULL DEFAULT CURRENT_DATE,
  session_type text NOT NULL,
  duration_min integer NOT NULL CHECK (duration_min > 0),
  rpe smallint NOT NULL CHECK (rpe BETWEEN 1 AND 10),
  session_load integer GENERATED ALWAYS AS (rpe * duration_min) STORED,
  notes text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_session_logs_athlete_date
  ON public.session_logs (athlete_id, session_date DESC);

GRANT SELECT, INSERT, UPDATE ON TABLE public.session_logs TO authenticated;
ALTER TABLE public.session_logs ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'session_logs' AND policyname = 'Athletes select own session logs'
  ) THEN
    CREATE POLICY "Athletes select own session logs"
      ON public.session_logs
      FOR SELECT
      TO authenticated
      USING (auth.uid() = athlete_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'session_logs' AND policyname = 'Athletes insert own session logs'
  ) THEN
    CREATE POLICY "Athletes insert own session logs"
      ON public.session_logs
      FOR INSERT
      TO authenticated
      WITH CHECK (auth.uid() = athlete_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'session_logs' AND policyname = 'Athletes update own session logs'
  ) THEN
    CREATE POLICY "Athletes update own session logs"
      ON public.session_logs
      FOR UPDATE
      TO authenticated
      USING (auth.uid() = athlete_id)
      WITH CHECK (auth.uid() = athlete_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'session_logs' AND policyname = 'Coaches and admins select all session logs'
  ) THEN
    CREATE POLICY "Coaches and admins select all session logs"
      ON public.session_logs
      FOR SELECT
      TO authenticated
      USING (public.is_coach_or_admin());
  END IF;
END
$$;

-- Optional: Grant coach role to your own staff account(s) if not already set
UPDATE public.profiles
SET role = 'coach'
WHERE LOWER(COALESCE(email, '')) IN (
  'admin@apexsports.co.za',
  'marc@apexsports.co.za',
  'performance@apexsports.co.za'
)
AND LOWER(COALESCE(role, '')) NOT IN ('coach', 'admin');
