-- Migration: Add multi-sport onboarding columns to public.profiles
-- and create public.access_codes lookup table for club/camp cohort validation.
-- Safe to run multiple times (idempotent, no destructive statements).

-- 1. Add primary_sport, position_role, and access_code to public.profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS primary_sport text,
  ADD COLUMN IF NOT EXISTS position_role text,
  ADD COLUMN IF NOT EXISTS access_code text;

-- Backfill position_role and access_code from legacy columns where empty
UPDATE public.profiles
SET
  position_role = COALESCE(position_role, position),
  access_code = COALESCE(access_code, cohort_code)
WHERE position_role IS NULL OR access_code IS NULL;

-- 2. Create public.access_codes lookup table
CREATE TABLE IF NOT EXISTS public.access_codes (
  code text PRIMARY KEY,
  label text NOT NULL,
  cohort_code text,
  access_tier text NOT NULL DEFAULT 'pilot',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Seed PRG HP Camp cohort code
INSERT INTO public.access_codes (code, label, cohort_code, access_tier, is_active)
VALUES ('PRGHPCAMP2027', 'PRG HP Camp 2027', 'PRGHPCAMP2027', 'pilot', true)
ON CONFLICT (code) DO UPDATE SET
  label = EXCLUDED.label,
  cohort_code = EXCLUDED.cohort_code,
  access_tier = EXCLUDED.access_tier,
  is_active = true;

-- 3. Grant read access and enable RLS on public.access_codes
GRANT SELECT ON TABLE public.access_codes TO authenticated;

ALTER TABLE public.access_codes ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'access_codes'
      AND policyname = 'Authenticated users can read active access codes'
  ) THEN
    CREATE POLICY "Authenticated users can read active access codes"
      ON public.access_codes
      FOR SELECT
      TO authenticated
      USING (is_active = true);
  END IF;
END
$$;
