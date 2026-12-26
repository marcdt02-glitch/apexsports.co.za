import { createClient } from '@supabase/supabase-js';

const sanitizeEnvValue = (raw?: string): string => {
  if (!raw) return '';
  return raw.trim().replace(/^["']+|["']+$/g, '').trim();
};

const normalizeSupabaseUrl = (raw?: string): { url: string | null; error: string | null } => {
  let value = sanitizeEnvValue(raw);
  if (!value) {
    return {
      url: null,
      error: 'VITE_SUPABASE_URL is missing in your deployment environment variables.',
    };
  }

  if (value.startsWith('VITE_SUPABASE_URL=')) {
    value = sanitizeEnvValue(value.slice('VITE_SUPABASE_URL='.length));
  }

  if (!/^https?:\/\//i.test(value) && value.includes('.supabase.co')) {
    value = `https://${value}`;
  }

  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        url: null,
        error: 'VITE_SUPABASE_URL must be a valid https:// URL.',
      };
    }
    return { url: parsed.origin, error: null };
  } catch {
    return {
      url: null,
      error:
        'VITE_SUPABASE_URL is not a valid https:// URL. Check Vercel Environment Variables to make sure it is set to your https://<project>.supabase.co URL (without quotes and not swapped with the anon key).',
    };
  }
};

const normalizeAnonKey = (raw?: string): string => {
  let value = sanitizeEnvValue(raw);
  if (value.startsWith('VITE_SUPABASE_ANON_KEY=')) {
    value = sanitizeEnvValue(value.slice('VITE_SUPABASE_ANON_KEY='.length));
  }
  return value;
};

const normalizedUrl = normalizeSupabaseUrl(import.meta.env.VITE_SUPABASE_URL);
export const supabaseUrl = normalizedUrl.url || '';
export const supabaseAnonKey = normalizeAnonKey(import.meta.env.VITE_SUPABASE_ANON_KEY);

export const supabaseConfigError: string | null =
  normalizedUrl.error ||
  (!supabaseAnonKey
    ? 'VITE_SUPABASE_ANON_KEY is missing in your deployment environment variables.'
    : null);

export const isSupabaseConfigured = Boolean(normalizedUrl.url && supabaseAnonKey);

if (supabaseConfigError) {
  console.error('Supabase configuration issue:', supabaseConfigError);
}

export const supabase = createClient(
  normalizedUrl.url || 'https://placeholder.supabase.co',
  supabaseAnonKey || 'placeholder-anon-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
);

export const PRIMARY_SPORT_OPTIONS = [
  'Field Hockey',
  'Golf',
  'Padel',
  'Rugby',
  'General Performance',
] as const;

export type PrimarySport = (typeof PRIMARY_SPORT_OPTIONS)[number];

export const SPORT_ASSESSMENT_PRESETS: Record<string, readonly string[]> = {
  'Field Hockey': [
    'Drag Flick',
    'Goalkeeping Dive',
    'Penalty Corner',
    'Sprint Mechanics',
    'Rotational Screen',
    'Other',
  ],
  Golf: [
    'Rotational Screen',
    'Driver Swing',
    'Iron Ball-Striking',
    'Short Game',
    'Sprint Mechanics',
    'Other',
  ],
  Padel: [
    'Overhead Serve',
    'Bandeja / Vibora',
    'Smash Mechanics',
    'Split-Step Agility',
    'Rotational Screen',
    'Other',
  ],
  Rugby: [
    'Sprint Mechanics',
    'Place Kicking',
    'Pass Mechanics',
    'Contact / Tackle Mechanics',
    'Rotational Screen',
    'Other',
  ],
  'General Performance': [
    'Sprint Mechanics',
    'Rotational Screen',
    'Jump / Landing Screen',
    'Squat / Hinge Mechanics',
    'Other',
  ],
  Cricket: [
    'Bowling Action',
    'Batting Trigger',
    'Sprint Mechanics',
    'Rotational Screen',
    'Other',
  ],
  Other: [
    'Sprint Mechanics',
    'Rotational Screen',
    'Drag Flick',
    'Overhead Serve',
    'Other',
  ],
};

export interface AthleteProfile {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  age: number | null;
  position: string | null;
  primary_sport?: string | null;
  position_role?: string | null;
  access_code?: string | null;
  cohort_code: string | null;
  access_tier: string | null;
  role?: string | null;
  is_super_admin?: boolean | null;
  popia_consent?: boolean | null;
  popia_consent_at?: string | null;
  video_analysis_consent?: boolean | null;
  guardian_consent?: boolean | null;
  guardian_name?: string | null;
  parent_email?: string | null;
  created_at?: string;
}

export const PRG_CAMP_ACCESS_CODE = 'PRGHPCAMP2027' as const;
export const PENDING_ACCESS_CODE_STORAGE_KEY = 'apex_pending_access_code' as const;
export const PENDING_AUTH_INTENT_STORAGE_KEY = 'apex_pending_auth_intent' as const;
export const ACTIVE_TEAM_STORAGE_KEY = 'apex_active_team' as const;

const COACH_ADMIN_EMAILS = new Set([
  'admin@apexsports.co.za',
  'marc@apexsports.co.za',
  'performance@apexsports.co.za',
]);

export interface TeamRecord {
  id: string;
  name: string;
  sport: string;
  player_code: string;
  coach_code: string;
  route_override: string | null;
  created_at?: string;
}

export interface TeamAccessResult {
  team_id: string;
  team_name: string;
  role: 'athlete' | 'coach';
  route_override: string | null;
}

export interface ActiveTeamSession extends TeamAccessResult {
  code?: string;
}

export const readActiveTeamSession = (): ActiveTeamSession | null => {
  try {
    const raw = sessionStorage.getItem(ACTIVE_TEAM_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.team_id && parsed.team_name && parsed.role) {
      return parsed as ActiveTeamSession;
    }
    return null;
  } catch {
    return null;
  }
};

export const writeActiveTeamSession = (team: ActiveTeamSession | null): void => {
  try {
    if (team) {
      sessionStorage.setItem(ACTIVE_TEAM_STORAGE_KEY, JSON.stringify(team));
    } else {
      sessionStorage.removeItem(ACTIVE_TEAM_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
};

export const consumePendingAuthIntent = (): 'signin' | 'signup' | null => {
  let raw = '';
  try {
    raw = sessionStorage.getItem(PENDING_AUTH_INTENT_STORAGE_KEY) || '';
    sessionStorage.removeItem(PENDING_AUTH_INTENT_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  return raw === 'signup' ? 'signup' : raw === 'signin' ? 'signin' : null;
};

export const writePendingAuthIntent = (intent: 'signin' | 'signup' | null): void => {
  try {
    if (intent) {
      sessionStorage.setItem(PENDING_AUTH_INTENT_STORAGE_KEY, intent);
    } else {
      sessionStorage.removeItem(PENDING_AUTH_INTENT_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
};

export const isSuperAdminUser = (
  profile?: Partial<Pick<AthleteProfile, 'email' | 'is_super_admin'>> | null,
  _user?: { email?: string | null } | null
): boolean => {
  return profile?.is_super_admin === true;
};

export const redeemTeamCode = async (
  rawCode: string
): Promise<{ data: TeamAccessResult | null; error: string | null }> => {
  const normalized = rawCode.trim().toUpperCase();
  if (!normalized) {
    return { data: null, error: 'Please enter your Team / Access Code.' };
  }

  const { data, error } = await supabase.rpc('redeem_team_code', {
    input_code: normalized,
  });

  if (error) {
    console.error('[Supabase RPC] redeem_team_code failed:', {
      code: error.code,
      message: error.message,
      details: error.details,
      hint: error.hint,
    });
    return {
      data: null,
      error: error.message || 'Invalid team access code.',
    };
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.team_id) {
    return { data: null, error: 'Invalid team access code.' };
  }

  return {
    data: {
      team_id: row.team_id,
      team_name: row.team_name,
      role: row.role === 'coach' ? 'coach' : 'athlete',
      route_override: row.route_override || null,
    },
    error: null,
  };
};

export const verifyUserTeamCode = async (
  rawCode: string
): Promise<{ data: TeamAccessResult | null; error: string | null; rawError?: unknown }> => {
  const normalized = rawCode.trim().toUpperCase();
  if (!normalized) {
    const emptyErr = new Error('Missing team access code (empty input_code).');
    console.error('verify_user_team_code error:', emptyErr);
    return {
      data: null,
      error: 'Access denied: this code is not associated with your account.',
      rawError: emptyErr,
    };
  }

  const { data, error } = await supabase.rpc('verify_user_team_code', {
    input_code: normalized,
  });

  if (error) {
    console.error('verify_user_team_code error:', error);
    return {
      data: null,
      error: error.message || 'Access denied: this code is not associated with your account.',
      rawError: error,
    };
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row?.team_id) {
    console.error('verify_user_team_code error: empty RPC result', {
      input_code: normalized,
      data,
    });
    return {
      data: null,
      error: 'Access denied: this code is not associated with your account.',
      rawError: { message: 'Empty RPC result from verify_user_team_code', data },
    };
  }

  return {
    data: {
      team_id: row.team_id,
      team_name: row.team_name,
      role: row.role === 'coach' ? 'coach' : 'athlete',
      route_override: row.route_override || null,
    },
    error: null,
  };
};

export const consumePendingAccessCode = (): string => {
  let raw = '';
  try {
    raw = sessionStorage.getItem(PENDING_ACCESS_CODE_STORAGE_KEY) || '';
    sessionStorage.removeItem(PENDING_ACCESS_CODE_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
  try {
    if (!raw) {
      raw = localStorage.getItem(PENDING_ACCESS_CODE_STORAGE_KEY) || '';
    }
    localStorage.removeItem(PENDING_ACCESS_CODE_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
  return raw.trim().toUpperCase();
};

export const clearApexCachedStorage = (): void => {
  const clearMatching = (storage: Storage) => {
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < storage.length; i += 1) {
        const key = storage.key(i);
        if (
          key &&
          (key === PENDING_ACCESS_CODE_STORAGE_KEY ||
            key.startsWith('apex_') ||
            key === 'google_access_token')
        ) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => storage.removeItem(k));
    } catch {
      // Ignore storage access errors
    }
  };

  if (typeof window !== 'undefined') {
    clearMatching(window.sessionStorage);
    clearMatching(window.localStorage);
  }
};

export const signOutAndClearApexCache = async (): Promise<void> => {
  clearApexCachedStorage();
  await supabase.auth.signOut().catch(() => {});
  clearApexCachedStorage();
};

export const isPrgCohortCode = (code?: string | null): boolean => {
  if (!code) return false;
  return code.trim().toUpperCase() === PRG_CAMP_ACCESS_CODE;
};

export const isPrgProfile = (
  profile?: Partial<Pick<AthleteProfile, 'access_code' | 'cohort_code'>> | null
): boolean => {
  if (!profile) return false;
  return isPrgCohortCode(profile.access_code) || isPrgCohortCode(profile.cohort_code);
};

export const isCoachOrAdmin = (
  profile?: Partial<Pick<AthleteProfile, 'email' | 'role' | 'access_tier' | 'is_super_admin'>> | null,
  user?: { email?: string | null; app_metadata?: Record<string, any> | null } | null
): boolean => {
  if (profile?.is_super_admin) return true;
  const email = (profile?.email || user?.email || '').trim().toLowerCase();
  if (email && COACH_ADMIN_EMAILS.has(email)) return true;

  const role = String(
    profile?.role || user?.app_metadata?.role || ''
  )
    .trim()
    .toLowerCase();
  if (role === 'admin' || role === 'coach') return true;

  const tier = String(profile?.access_tier || '')
    .trim()
    .toLowerCase();
  if (tier === 'admin' || tier === 'coach') return true;

  return false;
};

export const hasPrgCampAccess = (
  profile?: Partial<Pick<AthleteProfile, 'email' | 'role' | 'access_tier' | 'access_code' | 'cohort_code'>> | null,
  user?: { email?: string | null; app_metadata?: Record<string, any> | null } | null
): boolean => {
  return isPrgProfile(profile) || isCoachOrAdmin(profile, user);
};

export const getPostAuthDestination = (
  profile: Pick<AthleteProfile, 'id' | 'access_code' | 'cohort_code'>,
  options?: { signedInFromPrg?: boolean }
): string => {
  if (options?.signedInFromPrg || isPrgProfile(profile)) {
    return '/prg';
  }
  return `/portal/${profile.id}`;
};

export interface AccessCodeValidationResult {
  valid: boolean;
  accessCode: string | null;
  cohortCode: string | null;
  accessTier: string;
  error: string | null;
}

export const validateAccessCode = async (
  rawCode: string,
  options?: { requirePrgCode?: boolean }
): Promise<AccessCodeValidationResult> => {
  const normalizedCode = rawCode.trim().toUpperCase();
  const requirePrg = Boolean(options?.requirePrgCode);

  if (!normalizedCode) {
    if (requirePrg) {
      return {
        valid: false,
        accessCode: null,
        cohortCode: null,
        accessTier: 'standard',
        error: `Please enter the PRG HP Camp access code (${PRG_CAMP_ACCESS_CODE}) to continue.`,
      };
    }
    return {
      valid: true,
      accessCode: null,
      cohortCode: null,
      accessTier: 'standard',
      error: null,
    };
  }

  if (requirePrg && normalizedCode !== PRG_CAMP_ACCESS_CODE) {
    return {
      valid: false,
      accessCode: null,
      cohortCode: null,
      accessTier: 'standard',
      error: `Invalid PRG HP Camp access code "${normalizedCode}". This portal is restricted to the ${PRG_CAMP_ACCESS_CODE} cohort.`,
    };
  }

  // Prefer public.access_codes (case-insensitive); fall back to public.cohorts if not yet migrated
  const { data: accessCodeRow, error: accessCodeError } = await supabase
    .from('access_codes')
    .select('code, cohort_code, access_tier, is_active')
    .ilike('code', normalizedCode)
    .eq('is_active', true)
    .maybeSingle();

  const missingAccessCodesTable =
    accessCodeError &&
    (accessCodeError.code === '42P01' ||
      accessCodeError.code === 'PGRST205' ||
      /access_codes/i.test(accessCodeError.message || ''));

  if (accessCodeRow) {
    const canonicalCode = String(accessCodeRow.code || normalizedCode).trim().toUpperCase();
    return {
      valid: true,
      accessCode: canonicalCode,
      cohortCode: (accessCodeRow.cohort_code || canonicalCode).trim().toUpperCase(),
      accessTier: accessCodeRow.access_tier || 'pilot',
      error: null,
    };
  }

  if (!accessCodeError || missingAccessCodesTable) {
    const { data: cohort, error: cohortError } = await supabase
      .from('cohorts')
      .select('code, is_active')
      .ilike('code', normalizedCode)
      .eq('is_active', true)
      .maybeSingle();

    if (cohortError) {
      return {
        valid: false,
        accessCode: null,
        cohortCode: null,
        accessTier: 'standard',
        error: cohortError.message || 'Unable to verify access code.',
      };
    }

    if (!cohort) {
      return {
        valid: false,
        accessCode: null,
        cohortCode: null,
        accessTier: 'standard',
        error: requirePrg
          ? `Access code "${normalizedCode}" is not active. Please check your PRG HP Camp code.`
          : 'Code not recognized. Leave blank to enter the standard Apex Portal.',
      };
    }

    const canonicalCode = String(cohort.code || normalizedCode).trim().toUpperCase();
    return {
      valid: true,
      accessCode: canonicalCode,
      cohortCode: canonicalCode,
      accessTier: 'pilot',
      error: null,
    };
  }

  return {
    valid: false,
    accessCode: null,
    cohortCode: null,
    accessTier: 'standard',
    error: accessCodeError.message || 'Unable to verify access code.',
  };
};

export const isHockeyGoalkeeper = (
  profile?: Partial<Pick<AthleteProfile, 'primary_sport' | 'position_role' | 'position'>> | null
): boolean => {
  if (!profile) return false;
  const sport = (profile.primary_sport || '').trim().toLowerCase();
  const role = (profile.position_role || profile.position || '').trim();
  if (!role) return false;
  const isGkRole = /goal\s*keeper|\bgk\b|\bkeeper\b/i.test(role);
  if (!isGkRole) return false;
  return sport === '' || sport === 'field hockey' || sport === 'hockey';
};

export const getSportPositionPlaceholder = (sport?: string | null): string => {
  switch (sport) {
    case 'Field Hockey':
      return 'e.g. Goalkeeper, Striker, Midfielder';
    case 'Golf':
      return 'e.g. Low Handicap, Junior Tour, Long Drive';
    case 'Padel':
      return 'e.g. Left-Side (Revés), Right-Side (Drive)';
    case 'Rugby':
      return 'e.g. Fly-half, Loose Forward, Wing';
    case 'General Performance':
      return 'e.g. Sprinter, Multi-Sport, Youth Athlete';
    default:
      return 'e.g. Goalkeeper, Fly-half, Left-Side';
  }
};

export const getAssessmentPresetsForSport = (sport?: string | null): readonly string[] => {
  if (sport && SPORT_ASSESSMENT_PRESETS[sport]) {
    return SPORT_ASSESSMENT_PRESETS[sport];
  }
  return SPORT_ASSESSMENT_PRESETS['General Performance'];
};

export const getDefaultAssessmentForSport = (
  sport?: string | null,
  positionRole?: string | null
): string => {
  if (
    sport === 'Field Hockey' &&
    positionRole &&
    /goal\s*keeper|\bgk\b|\bkeeper\b/i.test(positionRole)
  ) {
    return 'Goalkeeping Dive';
  }
  return getAssessmentPresetsForSport(sport)[0] || 'Sprint Mechanics';
};

export interface VideoAnalysisRecord {
  id: string;
  athlete_id: string;
  title: string;
  storage_path: string;
  sport: string;
  assessment_type: string;
  status: string;
  created_at?: string;
}

export interface WellnessLogRecord {
  id: string;
  athlete_id: string;
  log_date: string;
  sleep_quality: number;
  sleep_hours: number | null;
  soreness: number;
  fatigue: number;
  stress: number;
  mood: number;
  injury_flag: boolean;
  notes: string | null;
  created_at?: string;
}

export interface SessionLogRecord {
  id: string;
  athlete_id: string;
  session_date: string;
  session_type: string;
  duration_min: number;
  rpe: number;
  session_load: number;
  notes: string | null;
  created_at?: string;
}

export const computeCompositeReadiness = (
  log: Pick<WellnessLogRecord, 'sleep_quality' | 'soreness' | 'fatigue' | 'stress' | 'mood'>
): number => {
  const sum =
    Number(log.sleep_quality || 0) +
    Number(log.soreness || 0) +
    Number(log.fatigue || 0) +
    Number(log.stress || 0) +
    Number(log.mood || 0);
  return Math.round((sum / 25) * 100);
};

export interface SpatSubscaleScores {
  FCW: number;
  GS: number;
  V: number;
  CCF: number;
  CCN: number;
}

export interface SpatAssessmentRecord {
  id: string;
  athlete_id: string;
  raw_responses: Record<string, number>;
  subscale_scores: SpatSubscaleScores;
  total_score: number;
  created_at?: string;
  completed_at?: string;
  submitted_at?: string;
  assessed_at?: string;
  inserted_at?: string;
  updated_at?: string;
}

export const getAssessmentTimestamp = (record?: Partial<SpatAssessmentRecord> | null): string => {
  if (!record) return new Date().toISOString();
  return (
    record.created_at ||
    record.completed_at ||
    record.submitted_at ||
    record.assessed_at ||
    record.inserted_at ||
    record.updated_at ||
    new Date().toISOString()
  );
};

export const fetchSpatAssessmentsForAthlete = async (
  athleteId: string
): Promise<{ data: SpatAssessmentRecord[]; error: string | null }> => {
  const { data, error } = await supabase
    .from('spat_assessments')
    .select('*')
    .eq('athlete_id', athleteId)
    .order('created_at', { ascending: false });

  if (!error) {
    return { data: (data as SpatAssessmentRecord[]) || [], error: null };
  }

  // Fallback if `created_at` doesn't exist on `public.spat_assessments`
  const fallback = await supabase
    .from('spat_assessments')
    .select('*')
    .eq('athlete_id', athleteId);

  if (fallback.error) {
    return { data: [], error: fallback.error.message || error.message };
  }

  const rows = ((fallback.data as SpatAssessmentRecord[]) || []).sort((a, b) => {
    const ta = new Date(getAssessmentTimestamp(a)).getTime() || 0;
    const tb = new Date(getAssessmentTimestamp(b)).getTime() || 0;
    return tb - ta;
  });

  return { data: rows, error: null };
};

export const formatSupabaseError = (context: string, error: any): string => {
  console.error(`[Supabase Error] ${context}:`, {
    code: error?.code ?? null,
    message: error?.message ?? null,
    details: error?.details ?? null,
    hint: error?.hint ?? null,
    raw: error,
  });
  const parts = [
    error?.message || 'Unexpected database error.',
    error?.code ? `[${error.code}]` : '',
    error?.details ? `— ${error.details}` : '',
    error?.hint ? `(Hint: ${error.hint})` : '',
  ].filter(Boolean);
  return parts.join(' ');
};

export const getAuthenticatedUserId = async (): Promise<{
  userId: string | null;
  error: string | null;
}> => {
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();

  if (error) {
    return { userId: null, error: formatSupabaseError('auth.getSession', error) };
  }

  if (!session?.user?.id) {
    return {
      userId: null,
      error: 'No active Supabase session found. Please sign in at /portal to save your data.',
    };
  }

  return { userId: session.user.id, error: null };
};
