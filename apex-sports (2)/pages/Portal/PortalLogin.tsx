import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import type { Session, User } from '@supabase/supabase-js';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  AlertCircle,
  CheckCircle,
  Loader2,
  User as UserIcon,
  ShieldCheck,
  KeyRound,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useData } from '../../context/DataContext';
import {
  supabase,
  isSupabaseConfigured,
  supabaseConfigError,
  AthleteProfile,
  PENDING_ACCESS_CODE_STORAGE_KEY,
  PRG_CAMP_ACCESS_CODE,
  consumePendingAccessCode,
  consumePendingAuthIntent,
  writePendingAuthIntent,
  clearApexCachedStorage,
  writeActiveTeamSession,
  isSuperAdminUser,
  TeamAccessResult,
} from '../../lib/supabase';

const OWNER_SUPER_ADMIN_EMAIL = 'marc@apexsports.co.za';
const PENDING_OAUTH_STORAGE_KEY = 'apex_pending_oauth';

const GoogleMark: React.FC = () => (
  <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.29V6.61H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.39l4-3.1z"
    />
    <path
      fill="#EA4335"
      d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4 3.1c.95-2.84 3.6-4.94 6.72-4.94z"
    />
  </svg>
);

const writeStoredPendingCode = (rawCode: string): string => {
  const normalized = rawCode.trim().toUpperCase();
  try {
    if (normalized) {
      sessionStorage.setItem(PENDING_ACCESS_CODE_STORAGE_KEY, normalized);
    } else {
      sessionStorage.removeItem(PENDING_ACCESS_CODE_STORAGE_KEY);
    }
    localStorage.removeItem(PENDING_ACCESS_CODE_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  return normalized;
};

const consumePendingOAuthFlag = (): boolean => {
  try {
    const val = sessionStorage.getItem(PENDING_OAUTH_STORAGE_KEY);
    sessionStorage.removeItem(PENDING_OAUTH_STORAGE_KEY);
    return val === '1';
  } catch {
    return false;
  }
};

const extractNamesFromUser = (user: User): { first: string; last: string } => {
  const meta = user.user_metadata || {};
  let first = String(meta.first_name || meta.given_name || '').trim();
  let last = String(meta.last_name || meta.family_name || '').trim();

  if ((!first || !last) && meta.full_name) {
    const parts = String(meta.full_name).trim().split(/\s+/);
    if (!first && parts.length > 0) first = parts[0];
    if (!last && parts.length > 1) last = parts.slice(1).join(' ');
  }

  return { first, last };
};

const isLoginSuperAdmin = (
  loadedProfile: AthleteProfile | null,
  user: User
): boolean => {
  if (isSuperAdminUser(loadedProfile)) return true;
  const email = (loadedProfile?.email || user.email || '').trim().toLowerCase();
  return email === OWNER_SUPER_ADMIN_EMAIL;
};

const resolveDestination = (
  teamData: { role?: string | null; route_override?: string | null },
  userId: string
): string => {
  if (teamData.route_override) return teamData.route_override;
  const normalizedRole = String(teamData.role || '').trim().toLowerCase();
  if (normalizedRole === 'coach' || normalizedRole === 'admin') {
    return '/coach';
  }
  return `/portal/${userId}`;
};

const PortalLogin: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { fetchAndAddAthlete, upsertSupabasePrgAthlete } = useData();

  // Unified Login / Sign-Up Form State
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [signupFirstName, setSignupFirstName] = useState('');
  const [signupLastName, setSignupLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authAccessCode, setAuthAccessCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [oauthResuming, setOauthResuming] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Inline Forgot Password State
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);

  // Legacy Coach Passcode / PIN State (for Google Sheets / Team / Admin accounts)
  const [showLegacyPin, setShowLegacyPin] = useState(false);
  const [legacyEmail, setLegacyEmail] = useState('');
  const [legacyPin, setLegacyPin] = useState('');
  const [legacyLoading, setLegacyLoading] = useState(false);
  const [legacyError, setLegacyError] = useState<string | null>(null);

  // Guard ref so no effect or listener can run concurrently with handleSubmit
  const isSubmittingRef = useRef<boolean>(false);

  // Auto-prefill Team / Access Code if ?code=... is present in the URL
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const urlCode = (params.get('code') || '').trim().toUpperCase();
    if (urlCode) {
      setAuthAccessCode(urlCode);
    }
  }, [location.search]);

  // Surface any OAuth error params in the callback URL
  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const oauthErr =
      searchParams.get('error_description') ||
      hashParams.get('error_description') ||
      searchParams.get('error') ||
      hashParams.get('error');
    if (oauthErr) {
      setAuthError(decodeURIComponent(oauthErr.replace(/\+/g, ' ')));
    }
  }, []);

  // Helper: persist First Name + Last Name to public.profiles on Sign-Up
  const upsertProfileNames = useCallback(
    async (
      user: User,
      existingProfile: AthleteProfile | null,
      code: string,
      role: 'athlete' | 'coach',
      explicitFirst?: string,
      explicitLast?: string
    ): Promise<AthleteProfile | null> => {
      const extracted = extractNamesFromUser(user);
      const cleanFirst = (explicitFirst || extracted.first || existingProfile?.first_name || '').trim();
      const cleanLast = (explicitLast || extracted.last || existingProfile?.last_name || '').trim();

      const payload: Record<string, unknown> = {
        id: user.id,
        email: user.email ?? existingProfile?.email ?? '',
        first_name: cleanFirst || null,
        last_name: cleanLast || null,
        access_code: code || existingProfile?.access_code || null,
        cohort_code: code || existingProfile?.cohort_code || null,
        access_tier: existingProfile?.access_tier || (code ? 'pilot' : 'standard'),
        role: existingProfile?.is_super_admin ? existingProfile.role || 'admin' : role,
      };

      const { data: upserted, error: upsertErr } = await supabase
        .from('profiles')
        .upsert(payload, { onConflict: 'id' })
        .select('*')
        .maybeSingle();

      if (upsertErr) {
        console.warn('[PortalLogin] Profile upsert warning:', upsertErr.message);
        return existingProfile;
      }

      return (upserted as AthleteProfile | null) || existingProfile;
    },
    []
  );

  // Single sequential post-session team-code verification & navigation helper
  // Used ONLY by handleSubmit (and explicitly by Google OAuth return when !isSubmittingRef.current)
  const completeSequentialAuth = useCallback(
    async (params: {
      user: User;
      session: Session;
      mode: 'signin' | 'signup';
      code: string;
      firstName?: string;
      lastName?: string;
    }) => {
      const { user, session, mode, code, firstName, lastName } = params;
      const normalizedCode = code.trim().toUpperCase();

      // 1. Explicitly attach the session JWT to the shared Supabase client before any RPC/table calls
      const { error: setSessionError } = await supabase.auth.setSession({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
      });
      if (setSessionError) {
        console.error('setSession error:', setSessionError);
        setAuthError(setSessionError.message);
        return;
      }

      // 2. Load profile (for super admin check & athlete portal hydration)
      const { data: profileData } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();
      const loadedProfile = (profileData as AthleteProfile | null) || null;
      const superAdmin = isLoginSuperAdmin(loadedProfile, user);

      // 3. Super admin sign-in bypass (e.g. marc@apexsports.co.za) when no code is required
      if (mode === 'signin' && superAdmin && !normalizedCode) {
        writeActiveTeamSession(null);
        navigate('/coach', { replace: true });
        return;
      }

      // 4. Require Team / Access Code for non-super-admins (and all sign-ups)
      if (!normalizedCode) {
        setAuthError(
          mode === 'signup'
            ? 'Please enter your Team / Access Code to create an account.'
            : 'Please enter your Team / Access Code to sign in.'
        );
        await supabase.auth.signOut();
        clearApexCachedStorage();
        return;
      }

      // 5. Call the appropriate RPC directly on the shared Supabase client
      if (mode === 'signup') {
        const { data: rpcData, error: rpcError } = await supabase.rpc('redeem_team_code', {
          input_code: normalizedCode,
        });

        if (rpcError) {
          console.error('redeem_team_code error:', rpcError);
          setAuthError(rpcError.message);
          await supabase.auth.signOut();
          clearApexCachedStorage();
          return;
        }

        const teamRow = (Array.isArray(rpcData) ? rpcData[0] : rpcData) as TeamAccessResult | null;
        if (!teamRow?.team_id) {
          setAuthError('Invalid team access code: no matching team was returned.');
          await supabase.auth.signOut();
          clearApexCachedStorage();
          return;
        }

        const teamRole: 'athlete' | 'coach' = teamRow.role === 'coach' ? 'coach' : 'athlete';
        writeActiveTeamSession({
          team_id: teamRow.team_id,
          team_name: teamRow.team_name,
          role: teamRole,
          route_override: teamRow.route_override || null,
          code: normalizedCode,
        });

        const syncedProfile = await upsertProfileNames(
          user,
          loadedProfile,
          normalizedCode,
          teamRole,
          firstName,
          lastName
        );
        if (syncedProfile) {
          upsertSupabasePrgAthlete(syncedProfile);
        }

        const dest = resolveDestination(teamRow, user.id);
        navigate(dest, { replace: true });
        return;
      }

      // Sign-In: verify_user_team_code
      const { data: rpcData, error: rpcError } = await supabase.rpc('verify_user_team_code', {
        input_code: normalizedCode,
      });

      if (rpcError) {
        console.error('verify_user_team_code error:', rpcError);
        // Surface the EXACT Supabase RPC error message — never mask it with a generic string
        setAuthError(rpcError.message);
        await supabase.auth.signOut();
        clearApexCachedStorage();
        return;
      }

      const teamRow = (Array.isArray(rpcData) ? rpcData[0] : rpcData) as TeamAccessResult | null;
      if (!teamRow?.team_id) {
        setAuthError('verify_user_team_code returned no matching team for this account.');
        await supabase.auth.signOut();
        clearApexCachedStorage();
        return;
      }

      const teamRole: 'athlete' | 'coach' = teamRow.role === 'coach' ? 'coach' : 'athlete';
      writeActiveTeamSession({
        team_id: teamRow.team_id,
        team_name: teamRow.team_name,
        role: teamRole,
        route_override: teamRow.route_override || null,
        code: normalizedCode,
      });

      if (loadedProfile) {
        upsertSupabasePrgAthlete(loadedProfile);
      }

      const dest = resolveDestination(teamRow, user.id);
      navigate(dest, { replace: true });
    },
    [navigate, upsertProfileNames, upsertSupabasePrgAthlete]
  );

  // Resume ONLY when returning from an explicit Google OAuth redirect (never during email submit, never calls signOut while loading)
  useEffect(() => {
    if (!isSupabaseConfigured || isSubmittingRef.current) return;

    const pendingOAuth = consumePendingOAuthFlag();
    const searchParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const hasOAuthReturnParams =
      pendingOAuth ||
      hashParams.has('access_token') ||
      searchParams.has('code') && !pendingOAuth && Boolean(sessionStorage.getItem(PENDING_ACCESS_CODE_STORAGE_KEY));

    if (!pendingOAuth && !hasOAuthReturnParams) {
      return;
    }

    let mounted = true;
    const resumeOAuth = async () => {
      setOauthResuming(true);
      isSubmittingRef.current = true;
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!mounted || !session?.user) return;

        const storedCode = consumePendingAccessCode();
        const storedIntent = consumePendingAuthIntent();
        const urlCode = (searchParams.get('code') || '').trim().toUpperCase();
        const codeToUse = storedCode || urlCode || '';

        await completeSequentialAuth({
          user: session.user,
          session,
          mode: storedIntent === 'signup' ? 'signup' : 'signin',
          code: codeToUse,
        });
      } catch (err: any) {
        console.error('Google OAuth resume error:', err);
        if (mounted) {
          setAuthError(err?.message || 'Unable to complete Google sign-in.');
        }
      } finally {
        isSubmittingRef.current = false;
        if (mounted) setOauthResuming(false);
      }
    };

    void resumeOAuth();
    return () => {
      mounted = false;
    };
  }, [completeSequentialAuth]);

  // --- Auth Handlers ---

  const handleGoogleSignIn = async () => {
    if (isSubmittingRef.current) return;
    setAuthError(null);
    setAuthNotice(null);

    const normalizedCode = authAccessCode.trim().toUpperCase();
    if (authMode === 'signup' && !normalizedCode) {
      setAuthError('Please enter your Team / Access Code below before creating an account.');
      return;
    }

    setIsSubmitting(true);
    isSubmittingRef.current = true;
    writeStoredPendingCode(normalizedCode);
    writePendingAuthIntent(authMode);
    try {
      sessionStorage.setItem(PENDING_OAUTH_STORAGE_KEY, '1');
    } catch {
      // Ignore storage errors
    }

    const returnPath = window.location.pathname === '/login' ? '/login' : '/portal';

    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}${returnPath}`,
        },
      });
      if (error) throw error;
    } catch (err: any) {
      console.error('Google sign-in error:', err);
      clearApexCachedStorage();
      try {
        sessionStorage.removeItem(PENDING_OAUTH_STORAGE_KEY);
      } catch {
        // Ignore
      }
      setAuthError(err?.message || 'Unable to start Google sign-in.');
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  // Single sequential email Sign-In / Sign-Up handler — zero competing listeners
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current) return;

    setAuthError(null);
    setAuthNotice(null);

    const trimmedEmail = email.trim();
    const cleanFirst = signupFirstName.trim();
    const cleanLast = signupLastName.trim();
    const normalizedCode = authAccessCode.trim().toUpperCase();

    if (authMode === 'signup' && (!cleanFirst || !cleanLast)) {
      setAuthError('Please enter both your First Name and Last Name.');
      return;
    }

    if (!trimmedEmail || !password) {
      setAuthError('Please enter both your email and password.');
      return;
    }

    if (authMode === 'signup' && password.length < 6) {
      setAuthError('Password must be at least 6 characters.');
      return;
    }

    if (authMode === 'signup' && !normalizedCode) {
      setAuthError('Please enter your Team / Access Code to create an account.');
      return;
    }

    const returnPath = window.location.pathname === '/login' ? '/login' : '/portal';

    isSubmittingRef.current = true;
    setIsSubmitting(true);

    try {
      if (authMode === 'signin') {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });

        if (error) {
          setAuthError(error.message);
          return;
        }

        if (!data.session?.access_token || !data.session?.refresh_token || !data.user) {
          setAuthError('Sign-in succeeded but no active session was returned. Please try again.');
          return;
        }

        await completeSequentialAuth({
          user: data.user,
          session: data.session,
          mode: 'signin',
          code: normalizedCode,
        });
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}${returnPath}?code=${encodeURIComponent(normalizedCode)}`,
            data: {
              first_name: cleanFirst,
              last_name: cleanLast,
              given_name: cleanFirst,
              family_name: cleanLast,
              full_name: `${cleanFirst} ${cleanLast}`.trim(),
              pending_access_code: normalizedCode,
              pending_auth_intent: 'signup',
            },
          },
        });

        if (error) {
          setAuthError(error.message);
          return;
        }

        if (data.session?.access_token && data.session?.refresh_token && data.user) {
          await completeSequentialAuth({
            user: data.user,
            session: data.session,
            mode: 'signup',
            code: normalizedCode,
            firstName: cleanFirst,
            lastName: cleanLast,
          });
        } else if (data.user && !data.session) {
          setAuthNotice(
            'Account created. Check your email inbox to confirm your address, then return here with your Team / Access Code to sign in.'
          );
        }
      }
    } catch (err: any) {
      console.error('Email auth error:', err);
      setAuthError(err?.message || 'Authentication failed. Please check your credentials.');
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    setResetSent(false);

    const targetEmail = resetEmail.trim();
    if (!targetEmail) {
      setResetError('Please enter the email address associated with your account.');
      return;
    }

    setResetBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(targetEmail, {
        redirectTo: `${window.location.origin}/update-password`,
      });
      if (error) throw error;
      setResetSent(true);
    } catch (err: any) {
      console.error('Password reset request error:', err);
      setResetError(err?.message || 'Unable to send password reset email. Please try again.');
    } finally {
      setResetBusy(false);
    }
  };

  const handleLegacyPinLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const term = legacyEmail.trim();
    const securePin = legacyPin.trim();
    if (!term || !securePin) return;

    setLegacyLoading(true);
    setLegacyError(null);

    try {
      const result = await fetchAndAddAthlete(term, securePin);
      if (!result) {
        throw new Error('Invalid Email or Passcode.');
      }

      const isTeamUser =
        result.productTier === 'Team' ||
        result.package === 'Team' ||
        result.productTier === 'team';

      if (result.email === 'admin@apexsports.co.za' || isTeamUser) {
        navigate('/portal/team');
      } else {
        navigate(`/portal/${result.id}`);
      }
    } catch (err: any) {
      console.error('Legacy passcode login failed:', err);
      const errorMessage = err?.message || JSON.stringify(err);
      if (errorMessage.includes('security_error') || errorMessage.includes('Invalid Passcode')) {
        setLegacyError('Incorrect Passcode. Please try again.');
      } else if (errorMessage.includes('Athlete not found') || errorMessage.includes('not found')) {
        setLegacyError('Account Pending Verification. Please contact your coach.');
      } else {
        setLegacyError(`Access Denied: ${errorMessage}`);
      }
      setLegacyLoading(false);
    }
  };

  // Shared ambient background layer from original heavy-aesthetic PortalLogin
  const AmbientBackdrop = (
    <div className="absolute inset-0 z-0 pointer-events-none">
      <div className="absolute top-0 left-0 w-[500px] h-[500px] bg-neutral-900/50 rounded-full blur-[120px] -translate-x-1/2 -translate-y-1/2" />
      <div className="absolute bottom-0 right-0 w-[500px] h-[500px] bg-white/[0.04] rounded-full blur-[120px] translate-x-1/2 translate-y-1/2" />
      <div className="absolute inset-0 bg-[url('/grid-pattern.svg')] opacity-10" />
    </div>
  );

  // Full-screen loader ONLY when returning from Google OAuth redirect
  if (oauthResuming) {
    return (
      <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center px-4 pt-24 relative overflow-hidden">
        {AmbientBackdrop}
        <div className="flex flex-col items-center gap-4 relative z-10">
          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-white/10 to-white/[0.02] border border-white/10">
            <img src="/images/logo.png" alt="Apex Sports Logo" className="w-12 h-12 object-contain" />
          </div>
          <div className="w-6 h-6 border-2 border-neutral-700 border-t-white rounded-full animate-spin" />
          <p className="text-[11px] font-mono uppercase tracking-[0.25em] text-neutral-400">
            Completing Google Sign-In...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-white flex flex-col justify-start md:justify-center items-center pt-32 md:pt-24 pb-16 px-4 relative overflow-hidden">
      {AmbientBackdrop}

      <div className="w-full max-w-lg relative z-20">
        {/* Glassmorphic Card */}
        <div className="bg-black/50 backdrop-blur-2xl border border-white/10 p-6 sm:p-10 rounded-3xl shadow-[0_0_60px_rgba(0,0,0,0.75)]">
          {/* Branded Header */}
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center p-4 bg-gradient-to-br from-white/10 to-white/[0.02] rounded-2xl border border-white/10 mb-5 shadow-[0_0_30px_rgba(255,255,255,0.06)]">
              <img src="/images/logo.png" alt="Apex Sports Logo" className="w-12 h-12 object-contain" />
            </div>
            <p className="text-[11px] font-mono uppercase tracking-[0.28em] text-neutral-400 mb-2">
              Apex Sports &middot; High-Performance Gateway
            </p>
            <h1 className="text-3xl font-black tracking-tighter text-white">
              {authMode === 'signin' ? 'Athlete Sign In' : 'Create Account'}
            </h1>
            <p className="text-sm text-neutral-400 mt-2">
              One gateway for your Apex Athlete Dashboard, Video Lab, SPAT, and team portals.
            </p>
          </div>

          {!isSupabaseConfigured && (
            <div className="mb-5 p-3.5 rounded-xl bg-neutral-900 border border-neutral-700 flex items-start gap-3 text-xs text-neutral-300">
              <AlertCircle className="w-4 h-4 text-white shrink-0 mt-0.5" />
              <span>
                {supabaseConfigError || (
                  <>
                    Backend environment variables are not configured yet. Add{' '}
                    <code className="text-white">VITE_SUPABASE_URL</code> and{' '}
                    <code className="text-white">VITE_SUPABASE_ANON_KEY</code>.
                  </>
                )}
              </span>
            </div>
          )}

          {authError && (
            <div className="mb-5 p-4 rounded-xl bg-red-500/10 border border-red-500/30 flex items-start gap-3">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <p className="text-xs text-red-100 leading-relaxed break-words">{authError}</p>
            </div>
          )}

          {authNotice && (
            <div className="mb-5 p-4 rounded-xl bg-neutral-900/90 border border-white/15 flex items-start gap-3">
              <CheckCircle className="w-4 h-4 text-white shrink-0 mt-0.5" />
              <p className="text-xs text-neutral-200 leading-relaxed">{authNotice}</p>
            </div>
          )}

          {/* Primary Auth Action: Continue with Google */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={isSubmitting || !isSupabaseConfigured}
            className="w-full py-3.5 px-4 rounded-xl bg-white text-black font-bold text-sm flex items-center justify-center gap-3 hover:bg-neutral-200 active:scale-[0.99] transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-[0_0_25px_rgba(255,255,255,0.12)]"
          >
            {isSubmitting ? (
              <Loader2 className="w-4 h-4 animate-spin text-black" />
            ) : (
              <GoogleMark />
            )}
            <span>Continue with Google</span>
          </button>

          {authAccessCode.trim() && (
            <p className="mt-2.5 text-center text-[11px] font-mono text-neutral-400">
              Team code{' '}
              <span className="text-white font-semibold">
                {authAccessCode.trim().toUpperCase()}
              </span>{' '}
              will be verified automatically.
            </p>
          )}

          {/* Divider */}
          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-white/10" />
            </div>
            <div className="relative flex justify-center">
              <span className="bg-black px-3 text-[11px] font-mono uppercase tracking-widest text-neutral-500">
                or with email
              </span>
            </div>
          </div>

          {/* Sign In / Create Account Switch */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-neutral-950 border border-white/10 mb-5">
            <button
              type="button"
              onClick={() => {
                setAuthMode('signin');
                setAuthError(null);
                setAuthNotice(null);
              }}
              className={`py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${
                authMode === 'signin'
                  ? 'bg-white text-black shadow-sm'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode('signup');
                setShowForgotPassword(false);
                setAuthError(null);
                setAuthNotice(null);
              }}
              className={`py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${
                authMode === 'signup'
                  ? 'bg-white text-black shadow-sm'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Create Account
            </button>
          </div>

          {/* Email + Password (+ First/Last Name on Sign-Up) + Team Access Code Form */}
          <form onSubmit={handleSubmit} className="space-y-4">
            {authMode === 'signup' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="portal-signup-first-name"
                    className="block text-[11px] font-mono uppercase tracking-widest text-neutral-400 mb-1.5"
                  >
                    First Name
                  </label>
                  <div className="relative flex items-center bg-neutral-900/70 border border-neutral-800 rounded-xl focus-within:border-white transition-colors">
                    <UserIcon className="w-4 h-4 text-neutral-500 ml-3.5 shrink-0" />
                    <input
                      id="portal-signup-first-name"
                      type="text"
                      autoComplete="given-name"
                      required
                      value={signupFirstName}
                      onChange={(e) => setSignupFirstName(e.target.value)}
                      placeholder="First name"
                      className="w-full bg-transparent px-3 py-3 text-base sm:text-sm text-white placeholder:text-neutral-600 outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="portal-signup-last-name"
                    className="block text-[11px] font-mono uppercase tracking-widest text-neutral-400 mb-1.5"
                  >
                    Last Name
                  </label>
                  <div className="relative flex items-center bg-neutral-900/70 border border-neutral-800 rounded-xl focus-within:border-white transition-colors">
                    <UserIcon className="w-4 h-4 text-neutral-500 ml-3.5 shrink-0" />
                    <input
                      id="portal-signup-last-name"
                      type="text"
                      autoComplete="family-name"
                      required
                      value={signupLastName}
                      onChange={(e) => setSignupLastName(e.target.value)}
                      placeholder="Last name"
                      className="w-full bg-transparent px-3 py-3 text-base sm:text-sm text-white placeholder:text-neutral-600 outline-none"
                    />
                  </div>
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="portal-email"
                className="block text-[11px] font-mono uppercase tracking-widest text-neutral-400 mb-1.5"
              >
                Email
              </label>
              <div className="relative flex items-center bg-neutral-900/70 border border-neutral-800 rounded-xl focus-within:border-white transition-colors">
                <Mail className="w-4 h-4 text-neutral-500 ml-3.5 shrink-0" />
                <input
                  id="portal-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="athlete@example.com"
                  className="w-full bg-transparent px-3 py-3 text-base sm:text-sm text-white placeholder:text-neutral-600 outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="portal-password"
                className="block text-[11px] font-mono uppercase tracking-widest text-neutral-400 mb-1.5"
              >
                Password
              </label>
              <div className="relative flex items-center bg-neutral-900/70 border border-neutral-800 rounded-xl focus-within:border-white transition-colors">
                <Lock className="w-4 h-4 text-neutral-500 ml-3.5 shrink-0" />
                <input
                  id="portal-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={authMode === 'signin' ? 'current-password' : 'new-password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={authMode === 'signup' ? 'Min. 6 characters' : 'Enter password'}
                  className="w-full bg-transparent px-3 py-3 text-base sm:text-sm text-white placeholder:text-neutral-600 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="pr-3.5 text-neutral-500 hover:text-white transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>

              {/* Forgot Password Toggle directly beneath password input on Sign In */}
              {authMode === 'signin' && (
                <div className="mt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setShowForgotPassword((prev) => !prev);
                      setResetEmail((prev) => prev || email.trim());
                      setResetError(null);
                      setResetSent(false);
                    }}
                    className="text-xs text-neutral-400 hover:text-white underline underline-offset-4 transition-colors"
                  >
                    {showForgotPassword ? 'Close password reset' : 'Forgot password?'}
                  </button>
                </div>
              )}
            </div>

            {/* Team / Access Code layered cleanly below Password */}
            <div>
              <label
                htmlFor="portal-team-code"
                className="block text-[11px] font-mono uppercase tracking-widest text-neutral-400 mb-1.5"
              >
                Team / Access Code{authMode === 'signup' ? ' *' : ''}
              </label>
              <div className="relative flex items-center bg-neutral-900/70 border border-neutral-800 rounded-xl focus-within:border-white transition-colors">
                <ShieldCheck className="w-4 h-4 text-neutral-500 ml-3.5 shrink-0" />
                <input
                  id="portal-team-code"
                  type="text"
                  required={authMode === 'signup'}
                  value={authAccessCode}
                  onChange={(e) => setAuthAccessCode(e.target.value.toUpperCase())}
                  placeholder={`e.g. ${PRG_CAMP_ACCESS_CODE}`}
                  autoCapitalize="characters"
                  spellCheck={false}
                  className="w-full bg-transparent px-3 py-3 text-base sm:text-sm font-mono uppercase tracking-wider text-white placeholder:text-neutral-600 outline-none"
                />
              </div>
              <p className="text-[11px] text-neutral-500 mt-1.5 leading-relaxed">
                {authMode === 'signup'
                  ? 'Enter the team or coach code provided by your school, club, or Apex Sports.'
                  : 'Enter your assigned team or coach code to access your squad portal.'}
              </p>
            </div>

            <button
              type="submit"
              disabled={isSubmitting || !isSupabaseConfigured}
              className="w-full py-3.5 px-4 rounded-xl bg-neutral-900 border border-white/20 text-white font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-white hover:text-black transition-all disabled:opacity-50 disabled:cursor-not-allowed group"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Please wait...</span>
                </>
              ) : (
                <>
                  <span>{authMode === 'signin' ? 'Sign In with Email' : 'Create Account'}</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </>
              )}
            </button>
          </form>

          {/* Inline Password Reset Form */}
          {authMode === 'signin' && showForgotPassword && (
            <div className="mt-5 p-4 rounded-2xl bg-neutral-950/90 border border-white/10 space-y-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-white">
                  Reset Your Password
                </p>
                <p className="text-[11px] text-neutral-400 mt-0.5">
                  Enter your account email and we will send you a secure reset link.
                </p>
              </div>

              {resetError && (
                <div className="p-3 rounded-xl bg-red-950/50 border border-red-800/70 flex items-start gap-2.5 text-xs text-red-100">
                  <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{resetError}</span>
                </div>
              )}

              {resetSent ? (
                <div className="p-3 rounded-xl bg-neutral-900 border border-neutral-700 flex items-start gap-2.5 text-xs text-neutral-200">
                  <CheckCircle className="w-4 h-4 text-white shrink-0 mt-0.5" />
                  <span>Check your inbox and spam folder for a password reset link.</span>
                </div>
              ) : (
                <form onSubmit={handleForgotPasswordSubmit} className="space-y-3">
                  <input
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="athlete@example.com"
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 outline-none focus:border-white transition-colors"
                  />
                  <button
                    type="submit"
                    disabled={resetBusy || !isSupabaseConfigured}
                    className="w-full py-2.5 px-4 rounded-xl bg-white text-black font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-neutral-200 transition-colors disabled:opacity-50"
                  >
                    {resetBusy ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Sending Reset Link...</span>
                      </>
                    ) : (
                      <span>Send Reset Link</span>
                    )}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Legacy Coach-Issued Passcode / PIN Section */}
          <div className="mt-6 pt-5 border-t border-white/10">
            <button
              type="button"
              onClick={() => setShowLegacyPin((prev) => !prev)}
              className="w-full flex items-center justify-between text-xs text-neutral-400 hover:text-white transition-colors"
            >
              <span className="inline-flex items-center gap-2 font-mono uppercase tracking-wider">
                <KeyRound className="w-3.5 h-3.5" />
                Have a Legacy Coach Passcode / PIN?
              </span>
              {showLegacyPin ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>

            {showLegacyPin && (
              <form onSubmit={handleLegacyPinLogin} className="mt-4 space-y-3">
                {legacyError && (
                  <div className="p-3 rounded-xl bg-red-950/50 border border-red-800/70 text-xs text-red-100">
                    {legacyError}
                  </div>
                )}
                <input
                  type="email"
                  required
                  value={legacyEmail}
                  onChange={(e) => setLegacyEmail(e.target.value)}
                  placeholder="Registered athlete or team email"
                  className="w-full bg-neutral-900/70 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 outline-none focus:border-white transition-colors"
                />
                <input
                  type="password"
                  required
                  value={legacyPin}
                  onChange={(e) => setLegacyPin(e.target.value)}
                  placeholder="Security PIN"
                  className="w-full bg-neutral-900/70 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 outline-none focus:border-white transition-colors"
                />
                <button
                  type="submit"
                  disabled={!legacyEmail.trim() || !legacyPin.trim() || legacyLoading}
                  className="w-full py-2.5 px-4 rounded-xl bg-neutral-900 border border-neutral-700 text-xs font-bold uppercase tracking-wider text-white hover:border-white transition-colors disabled:opacity-50"
                >
                  {legacyLoading ? 'Verifying Passcode...' : 'Sign In with Passcode'}
                </button>
              </form>
            )}
          </div>

          {/* Legal & Support Links */}
          <div className="mt-6 pt-5 border-t border-white/10 flex items-center justify-between text-[10px] text-neutral-500 font-mono uppercase tracking-wider">
            <Link
              to="/privacy"
              className="hover:text-white transition-colors underline underline-offset-4"
            >
              POPIA &amp; Privacy
            </Link>
            <a
              href="mailto:performance@apexsports.co.za?subject=Athlete%20Portal%20Support"
              className="hover:text-neutral-300 transition-colors"
            >
              Support
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PortalLogin;
