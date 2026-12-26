-- ============================================================================
-- Apex Sports: Complete Multi-Tenant Teams, Dual-Key Access Codes,
-- Morning Wellness & Post-Session RPE Logs, RPCs, and Team-Scoped RLS
-- Idempotent & non-destructive (safe to run multiple times in SQL Editor).
-- ============================================================================

-- 1. Profiles: ensure role & super-admin columns exist
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'athlete',
  ADD COLUMN IF NOT EXISTS is_super_admin boolean NOT NULL DEFAULT false;

UPDATE public.profiles
SET
  is_super_admin = true,
  role = 'admin'
WHERE LOWER(COALESCE(email, '')) IN (
  'admin@apexsports.co.za',
  'marc@apexsports.co.za',
  'performance@apexsports.co.za'
);

-- 2. public.teams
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

-- 3. public.team_memberships
CREATE TABLE IF NOT EXISTS public.team_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('athlete', 'coach')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT team_memberships_team_user_unique UNIQUE (team_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_team_memberships_user ON public.team_memberships (user_id);
CREATE INDEX IF NOT EXISTS idx_team_memberships_team_role ON public.team_memberships (team_id, role);

-- 4. Seed starter teams
INSERT INTO public.teams (name, sport, player_code, coach_code, route_override)
VALUES
  ('PRG HP Camp 2027', 'Field Hockey', 'PRGHPCAMP2027', 'PRGCOACH2027', '/prg'),
  ('Bloemhof U19 Hockey', 'Field Hockey', 'BLOEMHOFU19', 'BLOEMHOFCOACH27', NULL)
ON CONFLICT (player_code) DO UPDATE SET
  name = EXCLUDED.name,
  sport = EXCLUDED.sport,
  coach_code = EXCLUDED.coach_code,
  route_override = EXCLUDED.route_override;

-- 5. public.wellness_logs (Morning Wellness Check-Ins)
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

-- 6. public.session_logs (Post-Session RPE & Computed Load)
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

-- 7. Security-Definer Helper Functions (prevent RLS recursion & protect codes)
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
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

CREATE OR REPLACE FUNCTION public.is_coach_or_admin()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT public.is_super_admin();
$$;

CREATE OR REPLACE FUNCTION public.is_coach_of_team(target_team_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT public.is_super_admin() OR EXISTS (
    SELECT 1 FROM public.team_memberships tm
    WHERE tm.team_id = target_team_id
      AND tm.user_id = auth.uid()
      AND tm.role = 'coach'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_coach_of_athlete(target_user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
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

-- 8. RPC Functions (trimmed, case-insensitive)
CREATE OR REPLACE FUNCTION public.redeem_team_code(input_code text)
RETURNS TABLE (team_id uuid, team_name text, role text, route_override text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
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

  SELECT * INTO v_team FROM public.teams t
  WHERE t.player_code = v_code OR t.coach_code = v_code
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid team access code.' USING ERRCODE = 'P0001';
  END IF;

  v_role := CASE WHEN v_team.coach_code = v_code THEN 'coach' ELSE 'athlete' END;

  INSERT INTO public.team_memberships (team_id, user_id, role)
  VALUES (v_team.id, v_uid, v_role)
  ON CONFLICT (team_id, user_id) DO UPDATE SET role = EXCLUDED.role;

  UPDATE public.profiles
  SET
    access_code = v_code,
    cohort_code = v_code,
    role = CASE
      WHEN v_role = 'coach' AND LOWER(COALESCE(public.profiles.role, 'athlete')) <> 'admin' THEN 'coach'
      ELSE COALESCE(public.profiles.role, 'athlete')
    END
  WHERE id = v_uid;

  RETURN QUERY SELECT v_team.id, v_team.name, v_role, v_team.route_override;
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_user_team_code(input_code text)
RETURNS TABLE (team_id uuid, team_name text, role text, route_override text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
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

  SELECT * INTO v_team FROM public.teams t
  WHERE t.player_code = v_code OR t.coach_code = v_code
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Access denied: this code is not associated with your account.' USING ERRCODE = 'P0001';
  END IF;

  v_expected_role := CASE WHEN v_team.coach_code = v_code THEN 'coach' ELSE 'athlete' END;

  IF public.is_super_admin() THEN
    RETURN QUERY SELECT v_team.id, v_team.name, 'coach'::text, v_team.route_override;
    RETURN;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.team_memberships tm
    WHERE tm.team_id = v_team.id
      AND tm.user_id = v_uid
      AND tm.role = v_expected_role
  ) INTO v_has_membership;

  IF NOT v_has_membership AND v_expected_role = 'athlete' THEN
    IF EXISTS (
      SELECT 1 FROM public.profiles p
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

  RETURN QUERY SELECT v_team.id, v_team.name, v_expected_role, v_team.route_override;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_my_teams()
RETURNS TABLE (team_id uuid, team_name text, sport text, role text, route_override text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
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

-- 9. Grants & Strict RLS Policies
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.teams TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.team_memberships TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.wellness_logs TO authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.session_logs TO authenticated;

ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wellness_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_logs ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  -- teams: super admins only
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='teams' AND policyname='Super admins manage all teams') THEN
    CREATE POLICY "Super admins manage all teams" ON public.teams FOR ALL TO authenticated
      USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());
  END IF;

  -- team_memberships
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='team_memberships' AND policyname='Users view own team memberships') THEN
    CREATE POLICY "Users view own team memberships" ON public.team_memberships FOR SELECT TO authenticated
      USING (auth.uid() = user_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='team_memberships' AND policyname='Coaches view memberships for coached teams') THEN
    CREATE POLICY "Coaches view memberships for coached teams" ON public.team_memberships FOR SELECT TO authenticated
      USING (public.is_coach_of_team(team_id));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='team_memberships' AND policyname='Super admins manage all team memberships') THEN
    CREATE POLICY "Super admins manage all team memberships" ON public.team_memberships FOR ALL TO authenticated
      USING (public.is_super_admin()) WITH CHECK (public.is_super_admin());
  END IF;

  -- profiles: team-scoped coach read
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='profiles' AND policyname='Team coaches select coached team profiles') THEN
    CREATE POLICY "Team coaches select coached team profiles" ON public.profiles FOR SELECT TO authenticated
      USING (public.is_coach_of_athlete(id));
  END IF;

  -- wellness_logs: athlete own CRUD (SELECT/INSERT/UPDATE) + team-scoped coach SELECT
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='wellness_logs' AND policyname='Athletes select own wellness logs') THEN
    CREATE POLICY "Athletes select own wellness logs" ON public.wellness_logs FOR SELECT TO authenticated
      USING (auth.uid() = athlete_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='wellness_logs' AND policyname='Athletes insert own wellness logs') THEN
    CREATE POLICY "Athletes insert own wellness logs" ON public.wellness_logs FOR INSERT TO authenticated
      WITH CHECK (auth.uid() = athlete_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='wellness_logs' AND policyname='Athletes update own wellness logs') THEN
    CREATE POLICY "Athletes update own wellness logs" ON public.wellness_logs FOR UPDATE TO authenticated
      USING (auth.uid() = athlete_id) WITH CHECK (auth.uid() = athlete_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='wellness_logs' AND policyname='Team coaches select coached team wellness logs') THEN
    CREATE POLICY "Team coaches select coached team wellness logs" ON public.wellness_logs FOR SELECT TO authenticated
      USING (public.is_coach_of_athlete(athlete_id));
  END IF;

  -- session_logs: athlete own CRUD (SELECT/INSERT/UPDATE) + team-scoped coach SELECT
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='session_logs' AND policyname='Athletes select own session logs') THEN
    CREATE POLICY "Athletes select own session logs" ON public.session_logs FOR SELECT TO authenticated
      USING (auth.uid() = athlete_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='session_logs' AND policyname='Athletes insert own session logs') THEN
    CREATE POLICY "Athletes insert own session logs" ON public.session_logs FOR INSERT TO authenticated
      WITH CHECK (auth.uid() = athlete_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='session_logs' AND policyname='Athletes update own session logs') THEN
    CREATE POLICY "Athletes update own session logs" ON public.session_logs FOR UPDATE TO authenticated
      USING (auth.uid() = athlete_id) WITH CHECK (auth.uid() = athlete_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='session_logs' AND policyname='Team coaches select coached team session logs') THEN
    CREATE POLICY "Team coaches select coached team session logs" ON public.session_logs FOR SELECT TO authenticated
      USING (public.is_coach_of_athlete(athlete_id));
  END IF;

  -- video_analyses: team-scoped coach SELECT (if table exists)
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='video_analyses') THEN
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='video_analyses' AND policyname='Team coaches select coached team video analyses') THEN
      CREATE POLICY "Team coaches select coached team video analyses" ON public.video_analyses FOR SELECT TO authenticated
        USING (public.is_coach_of_athlete(athlete_id));
    END IF;
  END IF;
END
$$;
