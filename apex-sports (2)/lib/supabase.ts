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
        'VITE_SUPABASE_URL is not a valid https:// URL. Check Vercel Environment Variables to make sure it is set to https://iftzbgydwaklzoqtczmg.supabase.co (without quotes and not swapped with the anon key).',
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
const supabaseAnonKey = normalizeAnonKey(import.meta.env.VITE_SUPABASE_ANON_KEY);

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

export interface AthleteProfile {
  id: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  age: number | null;
  position: string | null;
  cohort_code: string | null;
  access_tier: string | null;
  created_at?: string;
}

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
  created_at: string;
}
