import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

if (!isSupabaseConfigured) {
  console.error(
    'Missing Supabase environment variables. Ensure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are defined in .env.local.'
  );
}

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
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
