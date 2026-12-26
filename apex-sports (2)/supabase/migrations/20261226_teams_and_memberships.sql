-- Migration: Multi-Tenant Teams, Team Memberships, Code Verification RPCs,
-- and Strict Team-Scoped RLS Policies.
-- Idempotent and non-destructive (safe to run multiple times in Supabase SQL Editor).

-- 0. Ensure super-admin flag & role column exist on public.profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'athlete',
  ADD COLUMN IF NOT EXISTS is_super_admin boolean NOT NULL DEFAULT false;

-- Promote Apex Sports staff accounts to super admin
UPDATE public.profiles
SET
  is_super_admin = true,
  role = 'admin'
WHERE LOWER(COALESCE(email, '')) IN (
  'admin@apexsports.co.za',
  'marc@apexsports.co.za',
  'performance@apexsports.co.za'
);

-- 1. Create public.teams
CREATE TABLE IF NOT EXISTS public.teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  sport text NOT NULL DEFAULT 'Field Hockey',
  player_code text NOT NULL UNIQUE CHECK (player_code = UPPER(TRIM(player_code)) AND LENGTH(TRIM(player_code)) >= 4),
  coach_code text NOT NULL UNIQUE CHECK (coach_code = UPPER(TRIM(coach_code)) AND LENGTH(TRIM(coach_code)) >= 4),
  route_override text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT teams_distinct_codes CHECK (player_code <> coach_code)
);

-- 2. Create public.team_memberships
CREATE TABLE IF NOT EXISTS public.team_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('athlete', 'coach')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT team_memberships_team_user_unique UNIQUE (team_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_team_memberships_user
  ON public.team_memberships (user_id);

CREATE INDEX IF NOT EXISTS idx_team_memberships_team_role
  ON public.team_memberships (team_id, role);

-- 3. Seed starter teams (PRG HP Camp 2027 & Bloemhof U19 Hockey)
INSERT INTO public.teams (name, sport, player_code, coach_code, route_override)
VALUES
  ('PRG HP Camp 2027', 'Field Hockey', 'PRGHPCAMP2027', 'PRGCOACH2027', '/prg'),
  ('Bloemhof U19 Hockey', 'Field Hockey', 'BLOEMHOFU19', 'BLOEMHOFCOACH27', NULL)
ON CONFLICT (player_code) DO UPDATE SET
  name = EXCLUDED.name,
  sport = EXCLUDED.sport,
  coach_code = EXCLUDED.coach_code,
  route_override = EXCLUDED.route_override;

-- 4. Security-definer helper functions (avoid RLS recursion & prevent direct browsing of teams/codes)
CREATE OR REPLACE FUNCTION public.is_super_admin()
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
        is_super_admin = true
        OR LOWER(COALESCE(email, '')) IN (
          'admin@apexsports.co.za',
          'marc@apexsports.co.za',
          'performance@apexsports.co.za'
        )
      )
  );
$$;

-- Tighten legacy is_coach_or_admin() to super_admin only so existing broad SELECT policies
-- do not leak cross-team data to team-scoped coaches (zero DROP POLICY needed).
CREATE OR REPLACE FUNCTION public.is_coach_or_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_super_admin();
$$;

CREATE OR REPLACE FUNCTION public.is_coach_of_team(target_team_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_super_admin() OR EXISTS (
    SELECT 1
    FROM public.team_memberships tm
    WHERE tm.team_id = target_team_id
      AND tm.user_id = auth.uid()
      AND tm.role = 'coach'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_coach_of_athlete(target_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_super_admin() OR EXISTS (
    SELECT 1
    FROM public.team_memberships coach_tm
    INNER JOIN public.team_memberships athlete_tm
      ON athlete_tm.team_id = coach_tm.team_id
    WHERE coach_tm.user_id = auth.uid()
      AND coach_tm.role = 'coach'
      AND athlete_tm.user_id = target_user_id
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_super_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_coach_or_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_coach_of_team(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_coach_of_athlete(uuid) TO authenticated;

-- 5. RPC Functions (so non-admin users never need direct SELECT access to public.teams)

-- 5a. redeem_team_code(input_code text) — validates code, upserts membership, returns team info
CREATE OR REPLACE FUNCTION public.redeem_team_code(input_code text)
RETURNS TABLE (
  team_id uuid,
  team_name text,
  role text,
  route_override text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_code text := UPPER(TRIM(COALESCE(input_code, '')));
  v_team public.teams%ROWTYPE;
  v_role text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to redeem a team code.' USING ERRCODE = '42501';
  END IF;

  IF v_code = '' THEN
    RAISE EXCEPTION 'Please enter a valid Team / Access Code.' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_team
  FROM public.teams t
  WHERE t.player_code = v_code OR t.coach_code = v_code
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid team access code.' USING ERRCODE = 'P0001';
  END IF;

  IF v_team.coach_code = v_code THEN
    v_role := 'coach';
  ELSE
    v_role := 'athlete';
  END IF;

  INSERT INTO public.team_memberships (team_id, user_id, role)
  VALUES (v_team.id, v_uid, v_role)
  ON CONFLICT (team_id, user_id)
  DO UPDATE SET role = EXCLUDED.role;

  -- Sync profile access_code / cohort_code / role if a profile row already exists
  UPDATE public.profiles
  SET
    access_code = v_code,
    cohort_code = v_code,
    role = CASE
      WHEN v_role = 'coach' AND LOWER(COALESCE(public.profiles.role, 'athlete')) <> 'admin' THEN 'coach'
      ELSE COALESCE(public.profiles.role, 'athlete')
    END
  WHERE id = v_uid;

  RETURN QUERY
  SELECT v_team.id, v_team.name, v_role, v_team.route_override;
END;
$$;

-- 5b. verify_user_team_code(input_code text) — confirms auth.uid() belongs to the team matching input_code
CREATE OR REPLACE FUNCTION public.verify_user_team_code(input_code text)
RETURNS TABLE (
  team_id uuid,
  team_name text,
  role text,
  route_override text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_code text := UPPER(TRIM(COALESCE(input_code, '')));
  v_team public.teams%ROWTYPE;
  v_expected_role text;
  v_has_membership boolean := false;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required.' USING ERRCODE = '42501';
  END IF;

  IF v_code = '' THEN
    RAISE EXCEPTION 'Access denied: this code is not associated with your account.' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_team
  FROM public.teams t
  WHERE t.player_code = v_code OR t.coach_code = v_code
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Access denied: this code is not associated with your account.' USING ERRCODE = 'P0001';
  END IF;

  IF v_team.coach_code = v_code THEN
    v_expected_role := 'coach';
  ELSE
    v_expected_role := 'athlete';
  END IF;

  -- Super admins can enter any valid team code to inspect that team as coach
  IF public.is_super_admin() THEN
    RETURN QUERY
    SELECT v_team.id, v_team.name, 'coach'::text, v_team.route_override;
    RETURN;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.team_memberships tm
    WHERE tm.team_id = v_team.id
      AND tm.user_id = v_uid
      AND tm.role = v_expected_role
  ) INTO v_has_membership;

  -- Graceful migration bridge: if an existing athlete already had this exact code saved on
  -- public.profiles before team_memberships existed, backfill their membership automatically.
  IF NOT v_has_membership AND v_expected_role = 'athlete' THEN
    IF EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = v_uid
        AND (
          UPPER(TRIM(COALESCE(p.access_code, ''))) = v_code
          OR UPPER(TRIM(COALESCE(p.cohort_code, ''))) = v_code
        )
    ) THEN
      INSERT INTO public.team_memberships (team_id, user_id, role)
      VALUES (v_team.id, v_uid, 'athlete')
      ON CONFLICT (team_id, user_id) DO NOTHING;
      v_has_membership := true;
    END IF;
  END IF;

  IF NOT v_has_membership THEN
    RAISE EXCEPTION 'Access denied: this code is not associated with your account.' USING ERRCODE = 'P0001';
  END IF;

  RETURN QUERY
  SELECT v_team.id, v_team.name, v_expected_role, v_team.route_override;
END;
$$;

-- 5c. Safe helper RPC returning ONLY the current user's joined teams (never exposes codes)
CREATE OR REPLACE FUNCTION public.get_my_teams()
RETURNS TABLE (
  team_id uuid,
  team_name text,
  sport text,
  role text,
  route_override text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT t.id, t.name, t.sport, tm.role, t.route_override
  FROM public.team_memberships tm
  INNER JOIN public.teams t ON t.id = tm.team_id
  WHERE tm.user_id = auth.uid()
  ORDER BY t.name ASC;
$$;

GRANT EXECUTE ON FUNCTION public.redeem_team_code(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_user_team_code(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_teams() TO authenticated;

-- 6. Strict RLS Policies

-- 6a. public.teams — ONLY super admins can directly query/manage teams & codes
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.teams TO authenticated;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'teams' AND policyname = 'Super admins manage all teams'
  ) THEN
    CREATE POLICY "Super admins manage all teams"
      ON public.teams
      FOR ALL
      TO authenticated
      USING (public.is_super_admin())
      WITH CHECK (public.is_super_admin());
  END IF;
END
$$;

-- 6b. public.team_memberships — own rows, coached team rows, or super admin
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.team_memberships TO authenticated;
ALTER TABLE public.team_memberships ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'team_memberships' AND policyname = 'Users view own team memberships'
  ) THEN
    CREATE POLICY "Users view own team memberships"
      ON public.team_memberships
      FOR SELECT
      TO authenticated
      USING (auth.uid() = user_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'team_memberships' AND policyname = 'Coaches view memberships for coached teams'
  ) THEN
    CREATE POLICY "Coaches view memberships for coached teams"
      ON public.team_memberships
      FOR SELECT
      TO authenticated
      USING (public.is_coach_of_team(team_id));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'team_memberships' AND policyname = 'Super admins manage all team memberships'
  ) THEN
    CREATE POLICY "Super admins manage all team memberships"
      ON public.team_memberships
      FOR ALL
      TO authenticated
      USING (public.is_super_admin())
      WITH CHECK (public.is_super_admin());
  END IF;
END
$$;

-- 6c. public.profiles — team coaches can SELECT athletes only in their coached teams
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'profiles' AND policyname = 'Team coaches select coached team profiles'
  ) THEN
    CREATE POLICY "Team coaches select coached team profiles"
      ON public.profiles
      FOR SELECT
      TO authenticated
      USING (public.is_coach_of_athlete(id));
  END IF;
END
$$;

-- 6d. public.wellness_logs — team coaches can SELECT logs only for their coached team athletes
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'wellness_logs'
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = 'wellness_logs' AND policyname = 'Team coaches select coached team wellness logs'
    ) THEN
      CREATE POLICY "Team coaches select coached team wellness logs"
        ON public.wellness_logs
        FOR SELECT
        TO authenticated
        USING (public.is_coach_of_athlete(athlete_id));
    END IF;
  END IF;
END
$$;

-- 6e. public.session_logs — team coaches can SELECT logs only for their coached team athletes
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'session_logs'
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = 'session_logs' AND policyname = 'Team coaches select coached team session logs'
    ) THEN
      CREATE POLICY "Team coaches select coached team session logs"
        ON public.session_logs
        FOR SELECT
        TO authenticated
        USING (public.is_coach_of_athlete(athlete_id));
    END IF;
  END IF;
END
$$;

-- 6f. public.video_analyses — athletes own rows + team coaches SELECT only coached team athletes
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'video_analyses'
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM pg_policies
      WHERE schemaname = 'public' AND tablename = 'video_analyses' AND policyname = 'Team coaches select coached team video analyses'
    ) THEN
      CREATE POLICY "Team coaches select coached team video analyses"
        ON public.video_analyses
        FOR SELECT
        TO authenticated
        USING (public.is_coach_of_athlete(athlete_id));
    END IF;
  END IF;
END
$$;
