-- Migration: Update PRG HP Camp cohort access code to PRGHPCAMP2027
-- Idempotent and non-destructive.

-- 1. Seed / activate PRGHPCAMP2027 in public.access_codes
INSERT INTO public.access_codes (code, label, cohort_code, access_tier, is_active)
VALUES ('PRGHPCAMP2027', 'PRG HP Camp 2027', 'PRGHPCAMP2027', 'pilot', true)
ON CONFLICT (code) DO UPDATE SET
  label = EXCLUDED.label,
  cohort_code = EXCLUDED.cohort_code,
  access_tier = EXCLUDED.access_tier,
  is_active = true;

-- Deactivate old PRG-HP26 code in public.access_codes (if present)
UPDATE public.access_codes
SET is_active = false
WHERE UPPER(TRIM(code)) = 'PRG-HP26';

-- 2. Also keep legacy public.cohorts in sync if that table exists
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'cohorts'
  ) THEN
    INSERT INTO public.cohorts (code, is_active)
    VALUES ('PRGHPCAMP2027', true)
    ON CONFLICT (code) DO UPDATE SET is_active = true;

    UPDATE public.cohorts
    SET is_active = false
    WHERE UPPER(TRIM(code)) = 'PRG-HP26';
  END IF;
END
$$;
