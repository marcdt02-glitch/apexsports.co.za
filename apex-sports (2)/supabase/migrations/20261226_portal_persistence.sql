-- Migration: Create Supabase persistence tables & RLS policies for
-- Athlete Schedule, Player Journal, and Athlete Portal Goals/Routines.
-- Idempotent and non-destructive (safe to run multiple times).

-- 1. public.athlete_schedules (CoachingScheduler)
CREATE TABLE IF NOT EXISTS public.athlete_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  athlete_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event_date date NOT NULL,
  event_time text NOT NULL DEFAULT '',
  event_type text NOT NULL DEFAULT 'practice',
  opponent text NOT NULL DEFAULT '',
  location text NOT NULL DEFAULT '',
  goals jsonb NOT NULL DEFAULT '{"psychological":"","technical":"","tactical":"","physical":""}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_athlete_schedules_athlete_date
  ON public.athlete_schedules (athlete_id, event_date);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.athlete_schedules TO authenticated;
ALTER TABLE public.athlete_schedules ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'athlete_schedules' AND policyname = 'Athletes manage own schedules'
  ) THEN
    CREATE POLICY "Athletes manage own schedules"
      ON public.athlete_schedules
      FOR ALL
      TO authenticated
      USING (auth.uid() = athlete_id)
      WITH CHECK (auth.uid() = athlete_id);
  END IF;
END
$$;

-- 2. public.player_journal_entries (PlayerJournal)
CREATE TABLE IF NOT EXISTS public.player_journal_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  athlete_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  entry_date date NOT NULL,
  title text NOT NULL,
  content text NOT NULL,
  mood text NOT NULL DEFAULT 'neutral',
  tags text[] NOT NULL DEFAULT '{}'::text[],
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_player_journal_athlete_date
  ON public.player_journal_entries (athlete_id, entry_date DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.player_journal_entries TO authenticated;
ALTER TABLE public.player_journal_entries ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'player_journal_entries' AND policyname = 'Athletes manage own journal entries'
  ) THEN
    CREATE POLICY "Athletes manage own journal entries"
      ON public.player_journal_entries
      FOR ALL
      TO authenticated
      USING (auth.uid() = athlete_id)
      WITH CHECK (auth.uid() = athlete_id);
  END IF;
END
$$;

-- 3. public.athlete_portal_state (Dashboard Goals, Mentorship Goals, Routines, Tactics)
CREATE TABLE IF NOT EXISTS public.athlete_portal_state (
  athlete_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  dashboard_goals jsonb NOT NULL DEFAULT '{"year":"","process":"","why":""}'::jsonb,
  mentorship_goals jsonb NOT NULL DEFAULT '{}'::jsonb,
  routines jsonb NOT NULL DEFAULT '{}'::jsonb,
  tactics jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.athlete_portal_state
  ADD COLUMN IF NOT EXISTS tactics jsonb NOT NULL DEFAULT '[]'::jsonb;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.athlete_portal_state TO authenticated;
ALTER TABLE public.athlete_portal_state ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'athlete_portal_state' AND policyname = 'Athletes manage own portal state'
  ) THEN
    CREATE POLICY "Athletes manage own portal state"
      ON public.athlete_portal_state
      FOR ALL
      TO authenticated
      USING (auth.uid() = athlete_id)
      WITH CHECK (auth.uid() = athlete_id);
  END IF;
END
$$;
