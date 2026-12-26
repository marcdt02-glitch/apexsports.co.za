-- ============================================================================
-- Migration: Tighten Coach Team/Code Isolation & Seed Age-Group Squads
-- Idempotent & non-destructive (zero DROP statements).
-- ============================================================================

-- 1. Tighten is_super_admin() strictly to profiles.is_super_admin = true
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_super_admin boolean NOT NULL DEFAULT false;

UPDATE public.profiles
SET is_super_admin = true, role = 'admin'
WHERE LOWER(COALESCE(email, '')) IN (
  'admin@apexsports.co.za',
  'marc@apexsports.co.za',
  'performance@apexsports.co.za'
);

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND is_super_admin = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_coach_or_admin()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT public.is_super_admin();
$$;

-- 2. Seed PRG + Bloemhof age-group teams cleanly (each with unique player_code & coach_code)
INSERT INTO public.teams (name, sport, player_code, coach_code, route_override)
VALUES
  ('PRG HP Camp 2027', 'Field Hockey', 'PRGHPCAMP2027', 'PRGCOACH2027', '/prg'),
  ('Bloemhof U14 Hockey', 'Field Hockey', 'BLOEMHOFU14', 'BLOEMHOFCOACHU14', NULL),
  ('Bloemhof U16 Hockey', 'Field Hockey', 'BLOEMHOFU16', 'BLOEMHOFCOACHU16', NULL),
  ('Bloemhof U18 Hockey', 'Field Hockey', 'BLOEMHOFU18', 'BLOEMHOFCOACHU18', NULL),
  ('Bloemhof U19 Hockey', 'Field Hockey', 'BLOEMHOFU19', 'BLOEMHOFCOACH27', NULL)
ON CONFLICT (player_code) DO UPDATE SET
  name = EXCLUDED.name,
  sport = EXCLUDED.sport,
  coach_code = EXCLUDED.coach_code,
  route_override = EXCLUDED.route_override;

-- 3. Update redeem_team_code(input_code text):
--    - Validates trimmed uppercase code against teams.player_code or teams.coach_code
--    - If caller already holds a coach role (and is not super admin), rejects player_code
--      so coaches adding another squad via "Add Squad Code" MUST provide a valid coach_code.
CREATE OR REPLACE FUNCTION public.redeem_team_code(input_code text)
RETURNS TABLE (team_id uuid, team_name text, role text, route_override text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_code text := UPPER(TRIM(COALESCE(input_code, '')));
  v_team public.teams%ROWTYPE;
  v_role text;
  v_is_existing_coach boolean := false;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required to redeem a team code.' USING ERRCODE = '42501';
  END IF;

  IF v_code = '' THEN
    RAISE EXCEPTION 'Please enter a valid Team / Squad Code.' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_team
  FROM public.teams t
  WHERE t.player_code = v_code OR t.coach_code = v_code
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid team access code.' USING ERRCODE = 'P0001';
  END IF;

  v_role := CASE WHEN v_team.coach_code = v_code THEN 'coach' ELSE 'athlete' END;

  -- Existing coaches attaching additional squads must supply a coach_code (never a player_code)
  SELECT EXISTS (
    SELECT 1
    FROM public.team_memberships tm
    WHERE tm.user_id = v_uid AND tm.role = 'coach'
  ) INTO v_is_existing_coach;

  IF v_is_existing_coach AND NOT public.is_super_admin() AND v_role <> 'coach' THEN
    RAISE EXCEPTION 'Invalid coach code. Please enter a valid coach squad code (player codes cannot be used here).' USING ERRCODE = 'P0001';
  END IF;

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

-- 4. Safe read RPC for non-admin coaches/members:
--    Returns ONLY id, name, sport, role, route_override for auth.uid()'s own memberships.
--    NEVER returns player_code or coach_code.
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
GRANT EXECUTE ON FUNCTION public.get_my_teams() TO authenticated;

-- 5. Confirm public.teams RLS allows ONLY super_admins to SELECT/INSERT/UPDATE/DELETE directly
--    (Regular coaches cannot run SELECT * FROM public.teams to see other schools or codes.)
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'teams' AND policyname = 'Super admins manage all teams'
  ) THEN
    CREATE POLICY "Super admins manage all teams"
      ON public.teams FOR ALL TO authenticated
      USING (public.is_super_admin())
      WITH CHECK (public.is_super_admin());
  END IF;
END
$$;
