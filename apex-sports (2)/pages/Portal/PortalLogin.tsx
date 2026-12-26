import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import type { Session, User } from '@supabase/supabase-js';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  LogOut,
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
  PRIMARY_SPORT_OPTIONS,
  PrimarySport,
  getSportPositionPlaceholder,
  PENDING_ACCESS_CODE_STORAGE_KEY,
  PRG_CAMP_ACCESS_CODE,
  consumePendingAccessCode,
  consumePendingAuthIntent,
  writePendingAuthIntent,
  clearApexCachedStorage,
  signOutAndClearApexCache,
  redeemTeamCode,
  verifyUserTeamCode,
  writeActiveTeamSession,
  readActiveTeamSession,
  isSuperAdminUser,
  TeamAccessResult,
} from '../../lib/supabase';
import {
  PopiaConsentFields,
  PopiaConsentState,
  isPopiaConsentValid,
  validatePopiaConsent,
  profileNeedsPopiaConsent,
  isMinorAge,
} from '../../components/PopiaConsentFields';

const ACCESS_DENIED_CODE_MSG =
  'Access denied: this code is not associated with your account.';

const OWNER_SUPER_ADMIN_EMAIL = 'marc@apexsports.co.za';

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
    // Ignore storage quota / privacy mode errors
  }
  return normalized;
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

const PortalLogin: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { fetchAndAddAthlete, upsertSupabasePrgAthlete } = useData();

  // Supabase Auth & Profile State
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(isSupabaseConfigured);
  const [profileLoading, setProfileLoading] = useState<boolean>(false);
  const [profileChecked, setProfileChecked] = useState<boolean>(false);
  const [profile, setProfile] = useState<AthleteProfile | null>(null);
  const [verifiedTeam, setVerifiedTeam] = useState<TeamAccessResult | null>(null);
  const [verifiedCode, setVerifiedCode] = useState<string>('');
  const [redirecting, setRedirecting] = useState<boolean>(false);

  // Unified Login / Sign-Up Form State
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [signupFirstName, setSignupFirstName] = useState('');
  const [signupLastName, setSignupLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authAccessCode, setAuthAccessCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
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

  // First-time Onboarding Form State
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [age, setAge] = useState('');
  const [primarySport, setPrimarySport] = useState<PrimarySport>('Field Hockey');
  const [position, setPosition] = useState('');
  const [popiaConsent, setPopiaConsent] = useState(false);
  const [videoAnalysisConsent, setVideoAnalysisConsent] = useState(false);
  const [guardianName, setGuardianName] = useState('');
  const [parentEmail, setParentEmail] = useState('');
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [onboardingBusy, setOnboardingBusy] = useState(false);
  const [onboardingError, setOnboardingError] = useState<string | null>(null);

  const handledUserIdRef = useRef<string | null>(null);
  const emailAuthInFlightRef = useRef<boolean>(false);
  const authAccessCodeRef = useRef<string>('');
  const verifiedCodeRef = useRef<string>('');

  useEffect(() => {
    authAccessCodeRef.current = authAccessCode;
  }, [authAccessCode]);

  useEffect(() => {
    verifiedCodeRef.current = verifiedCode;
  }, [verifiedCode]);

  // Auto-prefill Team / Access Code if ?code=... is present in the URL
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const urlCode = (params.get('code') || '').trim().toUpperCase();
    if (urlCode) {
      setAuthAccessCode(urlCode);
      authAccessCodeRef.current = urlCode;
    }
  }, [location.search]);

  const prefillNamesFromUser = useCallback((user: User) => {
    const { first, last } = extractNamesFromUser(user);
    if (first) setFirstName((prev) => prev || first);
    if (last) setLastName((prev) => prev || last);
  }, []);

  const routeByTeamAndProfile = useCallback(
    (resolvedProfile: AthleteProfile, team: TeamAccessResult | null, codeOverride?: string) => {
      const activeCode = codeOverride ?? verifiedCodeRef.current;
      if (team) {
        writeActiveTeamSession({ ...team, code: activeCode || undefined });
        if (team.role === 'coach') {
          setRedirecting(true);
          navigate('/coach', { replace: true });
          return;
        }
        upsertSupabasePrgAthlete(resolvedProfile);
        const dest = team.route_override || `/portal/${resolvedProfile.id}`;
        setRedirecting(true);
        navigate(dest, { replace: true });
        return;
      }

      if (isSuperAdminUser(resolvedProfile)) {
        writeActiveTeamSession(null);
        setRedirecting(true);
        navigate('/coach', { replace: true });
        return;
      }

      upsertSupabasePrgAthlete(resolvedProfile);
      setRedirecting(true);
      navigate(`/portal/${resolvedProfile.id}`, { replace: true });
    },
    [navigate, upsertSupabasePrgAthlete]
  );

  const rejectAndSignOut = useCallback(async (message: string, reason = 'unspecified') => {
    console.warn('[PortalLogin] Automatic sign-out / bounce to /login triggered:', {
      reason,
      message,
      pathname: window.location.pathname,
    });
    handledUserIdRef.current = null;
    await signOutAndClearApexCache();
    setSession(null);
    setProfile(null);
    setProfileChecked(false);
    setVerifiedTeam(null);
    setVerifiedCode('');
    setRedirecting(false);
    setAuthError(message);
  }, []);

  // Ensure first_name and last_name from Sign-Up metadata are immediately persisted to public.profiles
  const syncSignupNamesToProfile = useCallback(
    async (
      user: User,
      existingProfile: AthleteProfile | null,
      code: string,
      role: 'athlete' | 'coach'
    ): Promise<AthleteProfile | null> => {
      const { first, last } = extractNamesFromUser(user);
      const cleanFirst = first || existingProfile?.first_name || '';
      const cleanLast = last || existingProfile?.last_name || '';

      if (!cleanFirst && !cleanLast && existingProfile) {
        return existingProfile;
      }

      const payload: Record<string, unknown> = {
        id: user.id,
        email: user.email ?? existingProfile?.email ?? '',
        first_name: cleanFirst || null,
        last_name: cleanLast || null,
        access_code: code || existingProfile?.access_code || null,
        cohort_code: code || existingProfile?.cohort_code || null,
        access_tier: existingProfile?.access_tier || (code ? 'pilot' : 'standard'),
        role:
          existingProfile?.is_super_admin
            ? existingProfile.role || 'admin'
            : role,
      };

      const { data: upserted, error: upsertError } = await supabase
        .from('profiles')
        .upsert(payload, { onConflict: 'id' })
        .select('*')
        .maybeSingle();

      if (upsertError) {
        console.warn('[PortalLogin] Initial profile name upsert skipped:', upsertError.message);
        return existingProfile;
      }

      return (upserted as AthleteProfile | null) || existingProfile;
    },
    []
  );

  const handleSignedInUser = useCallback(
    async (user: User, activeSession?: Session | null) => {
      if (handledUserIdRef.current === user.id) return;
      handledUserIdRef.current = user.id;

      setProfileLoading(true);
      setOnboardingError(null);
      let teamVerified = false;
      let signedOutDuringFlow = false;

      try {
        // Ensure the shared Supabase client explicitly has the active session JWT attached before any RPC/table query
        const resolvedSession = activeSession ?? (await supabase.auth.getSession()).data.session;
        if (!resolvedSession?.access_token || !resolvedSession?.refresh_token) {
          console.error('verify_user_team_code error: missing active session JWT', {
            userId: user.id,
            email: user.email,
          });
          signedOutDuringFlow = true;
          await rejectAndSignOut(
            'Session could not be established. Please sign in again.',
            'missing_session_jwt'
          );
          return;
        }

        if (!activeSession) {
          await supabase.auth.setSession({
            access_token: resolvedSession.access_token,
            refresh_token: resolvedSession.refresh_token,
          });
        }

        // Atomically read + delete pending OAuth/email code & intent so they never leak to future logins
        const storedCode = consumePendingAccessCode();
        const storedIntent = consumePendingAuthIntent();

        const urlParams = new URLSearchParams(window.location.search);
        const urlCode = (urlParams.get('code') || '').trim().toUpperCase();
        const metaCode = String(user.user_metadata?.pending_access_code || '')
          .trim()
          .toUpperCase();
        const metaIntent =
          user.user_metadata?.pending_auth_intent === 'signup' ? 'signup' : null;

        const { data, error } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .maybeSingle();

        if (error) throw error;

        const loadedProfile = (data as AthleteProfile | null) || null;
        const superAdmin = isLoginSuperAdmin(loadedProfile, user);
        const isFirstTimeUser = !loadedProfile;
        const effectiveIntent: 'signin' | 'signup' =
          storedIntent || (isFirstTimeUser && metaIntent === 'signup' ? 'signup' : 'signin');

        // For existing sessions on page reload where user already verified a team in this browser tab
        const existingActiveTeam = readActiveTeamSession();
        const inputCode = authAccessCodeRef.current.trim().toUpperCase();
        const submittedCode =
          storedCode ||
          inputCode ||
          urlCode ||
          (isFirstTimeUser ? metaCode : '') ||
          existingActiveTeam?.code ||
          '';

        // --- SUPER ADMIN SIGN-IN CHECK FIRST (bypasses code requirement for super admins / marc@apexsports.co.za) ---
        if (superAdmin && effectiveIntent !== 'signup') {
          if (submittedCode) {
            const verifyRes = await verifyUserTeamCode(submittedCode);
            if (!verifyRes.error && verifyRes.data) {
              writeActiveTeamSession({ ...verifyRes.data, code: submittedCode });
              setVerifiedTeam(verifyRes.data);
              setVerifiedCode(submittedCode);
              if (loadedProfile) {
                setProfile(loadedProfile);
                routeByTeamAndProfile(loadedProfile, verifyRes.data, submittedCode);
                return;
              }
            }
          }

          writeActiveTeamSession(null);
          setRedirecting(true);
          navigate('/coach', { replace: true });
          return;
        }

        // --- SIGN-UP CODE REDEMPTION ---
        if (effectiveIntent === 'signup') {
          if (!submittedCode) {
            signedOutDuringFlow = true;
            await rejectAndSignOut(
              'A valid Team / Access Code is required to create an account.',
              'signup_missing_code'
            );
            return;
          }

          const redeemRes = await redeemTeamCode(submittedCode);
          if (redeemRes.error || !redeemRes.data) {
            console.error('redeem_team_code error:', redeemRes.error);
            signedOutDuringFlow = true;
            await rejectAndSignOut(
              redeemRes.error ||
                'Invalid team access code. Please check the code provided by your coach or academy.',
              'redeem_team_code_failed'
            );
            return;
          }

          teamVerified = true;
          writeActiveTeamSession({ ...redeemRes.data, code: submittedCode });
          setVerifiedTeam(redeemRes.data);
          setVerifiedCode(submittedCode);

          // Persist First Name + Last Name to public.profiles right away
          const syncedProfile = await syncSignupNamesToProfile(
            user,
            loadedProfile,
            submittedCode,
            redeemRes.data.role
          );

          prefillNamesFromUser(user);

          if (redeemRes.data.role === 'coach') {
            if (syncedProfile) {
              setProfile(syncedProfile);
              routeByTeamAndProfile(syncedProfile, redeemRes.data, submittedCode);
              return;
            }
            setRedirecting(true);
            navigate('/coach', { replace: true });
            return;
          }

          // If athlete still needs age/sport/POPIA onboarding, keep them on the onboarding/POPIA screen
          if (!syncedProfile || !syncedProfile.age || profileNeedsPopiaConsent(syncedProfile)) {
            if (syncedProfile?.first_name) setFirstName(syncedProfile.first_name);
            if (syncedProfile?.last_name) setLastName(syncedProfile.last_name);
            if (syncedProfile?.age != null) setAge(String(syncedProfile.age));
            setProfile(null);
            return;
          }

          setProfile(syncedProfile);
          routeByTeamAndProfile(syncedProfile, redeemRes.data, submittedCode);
          return;
        }

        // --- STANDARD SIGN-IN CODE VERIFICATION (Required for non-super-admins) ---
        if (!submittedCode) {
          console.error('verify_user_team_code error:', {
            reason: 'No team code supplied on Sign-In',
            userId: user.id,
            email: user.email,
          });
          signedOutDuringFlow = true;
          await rejectAndSignOut(ACCESS_DENIED_CODE_MSG, 'signin_missing_code');
          return;
        }

        const verifyRes = await verifyUserTeamCode(submittedCode);
        if (verifyRes.error || !verifyRes.data) {
          console.error('verify_user_team_code error:', verifyRes.rawError || verifyRes.error, {
            input_code: submittedCode,
            userId: user.id,
            email: user.email,
          });
          signedOutDuringFlow = true;
          await rejectAndSignOut(ACCESS_DENIED_CODE_MSG, 'verify_user_team_code_failed');
          return;
        }

        teamVerified = true;
        writeActiveTeamSession({ ...verifyRes.data, code: submittedCode });
        setVerifiedTeam(verifyRes.data);
        setVerifiedCode(submittedCode);

        if (!loadedProfile) {
          const syncedProfile = await syncSignupNamesToProfile(
            user,
            null,
            submittedCode,
            verifyRes.data.role
          );
          if (verifyRes.data.role === 'coach') {
            if (syncedProfile) {
              setProfile(syncedProfile);
              routeByTeamAndProfile(syncedProfile, verifyRes.data, submittedCode);
              return;
            }
            setRedirecting(true);
            navigate('/coach', { replace: true });
            return;
          }
          setProfile(null);
          prefillNamesFromUser(user);
          return;
        }

        setProfile(loadedProfile);
        setAge(loadedProfile.age != null ? String(loadedProfile.age) : '');
        setPopiaConsent(Boolean(loadedProfile.popia_consent));
        setVideoAnalysisConsent(Boolean(loadedProfile.video_analysis_consent));
        setGuardianName(loadedProfile.guardian_name || '');
        setParentEmail(loadedProfile.parent_email || '');
        setGuardianConsent(Boolean(loadedProfile.guardian_consent));

        if (verifyRes.data.role === 'coach') {
          routeByTeamAndProfile(loadedProfile, verifyRes.data, submittedCode);
          return;
        }

        if (!profileNeedsPopiaConsent(loadedProfile)) {
          routeByTeamAndProfile(loadedProfile, verifyRes.data, submittedCode);
        }
      } catch (err: any) {
        console.error('Error verifying athlete login:', err);
        if (teamVerified) {
          // Team access was already verified — never bounce back to /login on a post-verification error
          setOnboardingError(
            err?.message || 'Unable to finish loading your profile. Please complete your details below.'
          );
          return;
        }
        signedOutDuringFlow = true;
        await rejectAndSignOut(
          err?.message || 'Unable to verify your team access code. Please try again.',
          'handleSignedInUser_catch'
        );
      } finally {
        if (!signedOutDuringFlow) {
          setProfileChecked(true);
        }
        setProfileLoading(false);
      }
    },
    [
      navigate,
      prefillNamesFromUser,
      rejectAndSignOut,
      routeByTeamAndProfile,
      syncSignupNamesToProfile,
    ]
  );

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

  // Initialize Supabase session & listen for auth changes
  useEffect(() => {
    if (!isSupabaseConfigured) {
      setAuthLoading(false);
      return;
    }

    let mounted = true;

    const init = async () => {
      try {
        const {
          data: { session: currentSession },
        } = await supabase.auth.getSession();

        if (!mounted) return;
        if (currentSession?.user && !emailAuthInFlightRef.current) {
          setProfileLoading(true);
          setSession(currentSession);
          setAuthLoading(false);
          await handleSignedInUser(currentSession.user, currentSession);
        } else {
          setSession(currentSession);
          setAuthLoading(false);
        }
      } catch (err) {
        console.error('Error initializing auth session:', err);
        if (mounted) setAuthLoading(false);
      }
    };

    init();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;

      // While handleEmailAuth is explicitly running signIn/setSession -> RPC, do NOT mutate session or race ahead
      if (emailAuthInFlightRef.current) return;

      if (event === 'SIGNED_OUT') {
        console.warn('[PortalLogin] Supabase auth state changed to SIGNED_OUT');
        clearApexCachedStorage();
        handledUserIdRef.current = null;
        setSession(null);
        setProfile(null);
        setProfileChecked(false);
        setVerifiedTeam(null);
        setVerifiedCode('');
        setRedirecting(false);
        return;
      }

      setSession(nextSession);

      if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && nextSession?.user) {
        setAuthError(null);
        setAuthNotice(null);
        const signedInUser = nextSession.user;
        const signedInSession = nextSession;
        if (handledUserIdRef.current !== signedInUser.id) {
          setProfileLoading(true);
          // Defer outside Supabase's onAuthStateChange callback so the session JWT & auth lock finish committing before RPC calls
          window.setTimeout(() => {
            if (mounted && !emailAuthInFlightRef.current) {
              void handleSignedInUser(signedInUser, signedInSession);
            }
          }, 0);
        }
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [handleSignedInUser]);

  // --- Auth Handlers ---

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthNotice(null);

    const normalizedCode = authAccessCode.trim().toUpperCase();
    if (authMode === 'signup' && !normalizedCode) {
      setAuthError('Please enter your Team / Access Code below before creating an account.');
      return;
    }

    setAuthBusy(true);
    writeStoredPendingCode(normalizedCode);
    writePendingAuthIntent(authMode);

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
      setAuthError(err?.message || 'Unable to start Google sign-in.');
      setAuthBusy(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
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

    writeStoredPendingCode(normalizedCode);
    writePendingAuthIntent(authMode);

    const returnPath = window.location.pathname === '/login' ? '/login' : '/portal';

    setAuthBusy(true);
    emailAuthInFlightRef.current = true;
    try {
      if (authMode === 'signin') {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (error) throw error;

        if (!data.session?.access_token || !data.session?.refresh_token || !data.user) {
          throw new Error('Sign-in succeeded but no active session token was returned. Please try again.');
        }

        // Explicitly bind the new JWT onto the shared Supabase client before calling verify_user_team_code
        const { error: setSessionErr } = await supabase.auth.setSession({
          access_token: data.session.access_token,
          refresh_token: data.session.refresh_token,
        });
        if (setSessionErr) throw setSessionErr;

        setSession(data.session);
        await handleSignedInUser(data.user, data.session);
      } else {
        setFirstName(cleanFirst);
        setLastName(cleanLast);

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
        if (error) throw error;

        if (data.session?.access_token && data.session?.refresh_token && data.user) {
          // Explicitly bind the new JWT onto the shared Supabase client before calling redeem_team_code
          const { error: setSessionErr } = await supabase.auth.setSession({
            access_token: data.session.access_token,
            refresh_token: data.session.refresh_token,
          });
          if (setSessionErr) throw setSessionErr;

          setSession(data.session);
          await handleSignedInUser(data.user, data.session);
        } else if (data.user && !data.session) {
          setAuthNotice(
            'Account created. Check your email inbox to confirm your address, then return here with your Team / Access Code to sign in.'
          );
        }
      }
    } catch (err: any) {
      console.error('Email auth error:', err);
      clearApexCachedStorage();
      setAuthError(err?.message || 'Authentication failed. Please check your credentials.');
    } finally {
      emailAuthInFlightRef.current = false;
      setAuthBusy(false);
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

  const handleOnboardingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.user) return;

    setOnboardingError(null);

    const cleanFirst = firstName.trim();
    const cleanLast = lastName.trim();
    const cleanPosition = position.trim();
    const parsedAge = Number(age);
    const minor = isMinorAge(parsedAge);

    if (!cleanFirst || !cleanLast || !age || !primarySport) {
      setOnboardingError('Please complete all required fields.');
      return;
    }

    if (!Number.isFinite(parsedAge) || parsedAge < 8 || parsedAge > 80) {
      setOnboardingError('Please enter a valid age.');
      return;
    }

    const consentState: PopiaConsentState = {
      age,
      popiaConsent,
      videoAnalysisConsent,
      guardianName,
      parentEmail,
      guardianConsent,
    };
    const consentValidationError = validatePopiaConsent(consentState, { requireAge: true });
    if (consentValidationError) {
      setOnboardingError(consentValidationError);
      return;
    }

    setOnboardingBusy(true);
    try {
      const activeCode = verifiedCode || null;
      const assignedRole = verifiedTeam?.role || 'athlete';

      const basePayload = {
        id: session.user.id,
        email: session.user.email ?? '',
        first_name: cleanFirst,
        last_name: cleanLast,
        age: parsedAge,
        position: cleanPosition || null,
        cohort_code: activeCode,
        access_tier: activeCode ? 'pilot' : 'standard',
        popia_consent: true,
        popia_consent_at: new Date().toISOString(),
        video_analysis_consent: videoAnalysisConsent,
        guardian_consent: minor ? guardianConsent : false,
        guardian_name: minor ? guardianName.trim() : null,
        parent_email: minor ? parentEmail.trim() : null,
      };

      const extendedPayload = {
        ...basePayload,
        primary_sport: primarySport,
        position_role: cleanPosition || null,
        access_code: activeCode,
        role: assignedRole,
      };

      let { data: createdProfile, error: upsertError } = await supabase
        .from('profiles')
        .upsert(extendedPayload, { onConflict: 'id' })
        .select()
        .single();

      const missingNewProfileColumns =
        upsertError &&
        (upsertError.code === '42703' ||
          upsertError.code === 'PGRST204' ||
          /primary_sport|position_role|access_code|role/i.test(upsertError.message || ''));

      if (missingNewProfileColumns) {
        const retry = await supabase
          .from('profiles')
          .upsert(basePayload, { onConflict: 'id' })
          .select()
          .single();
        createdProfile = retry.data;
        upsertError = retry.error;
      }

      if (upsertError) throw upsertError;

      const hydratedProfile: AthleteProfile = {
        ...(createdProfile as AthleteProfile),
        primary_sport: (createdProfile as AthleteProfile)?.primary_sport ?? primarySport,
        position_role: (createdProfile as AthleteProfile)?.position_role ?? (cleanPosition || null),
        access_code: (createdProfile as AthleteProfile)?.access_code ?? activeCode,
        role: (createdProfile as AthleteProfile)?.role ?? assignedRole,
      };

      setProfile(hydratedProfile);
      routeByTeamAndProfile(hydratedProfile, verifiedTeam);
    } catch (err: any) {
      console.error('Onboarding submission error:', err);
      setOnboardingError(
        err?.message || 'Unable to save your profile. Please try again.'
      );
    } finally {
      setOnboardingBusy(false);
    }
  };

  const handleExistingConsentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.user || !profile) return;

    setOnboardingError(null);
    const consentState: PopiaConsentState = {
      age,
      popiaConsent,
      videoAnalysisConsent,
      guardianName,
      parentEmail,
      guardianConsent,
    };
    const validationError = validatePopiaConsent(consentState, { requireAge: true });
    if (validationError) {
      setOnboardingError(validationError);
      return;
    }

    const parsedAge = Number(age);
    const minor = isMinorAge(parsedAge);

    setOnboardingBusy(true);
    try {
      const { data: updatedProfile, error: updateError } = await supabase
        .from('profiles')
        .update({
          age: parsedAge,
          popia_consent: true,
          popia_consent_at: new Date().toISOString(),
          video_analysis_consent: videoAnalysisConsent,
          guardian_consent: minor ? guardianConsent : false,
          guardian_name: minor ? guardianName.trim() : null,
          parent_email: minor ? parentEmail.trim() : null,
        })
        .eq('id', session.user.id)
        .select()
        .single();

      if (updateError) throw updateError;
      const resolved = updatedProfile as AthleteProfile;
      setProfile(resolved);
      const teamToRoute = verifiedTeam || readActiveTeamSession();
      routeByTeamAndProfile(resolved, teamToRoute);
    } catch (err: any) {
      console.error('Failed to update POPIA consent:', err);
      setOnboardingError(err?.message || 'Unable to save consent. Please try again.');
    } finally {
      setOnboardingBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOutAndClearApexCache();
    setEmail('');
    setPassword('');
    setSignupFirstName('');
    setSignupLastName('');
    setAuthError(null);
    setAuthNotice(null);
  };

  // Shared ambient background layer from original heavy-aesthetic PortalLogin
  const AmbientBackdrop = (
    <div className="absolute inset-0 z-0 pointer-events-none">
      <div className="absolute top-0 left-0 w-[500px] h-[500px] bg-neutral-900/50 rounded-full blur-[120px] -translate-x-1/2 -translate-y-1/2" />
      <div className="absolute bottom-0 right-0 w-[500px] h-[500px] bg-white/[0.04] rounded-full blur-[120px] translate-x-1/2 translate-y-1/2" />
      <div className="absolute inset-0 bg-[url('/grid-pattern.svg')] opacity-10" />
    </div>
  );

  // --- STATE 1: Initializing / Verifying / Redirecting ---
  if (authLoading || (session && (profileLoading || !profileChecked || authBusy)) || redirecting) {
    return (
      <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center px-4 pt-24 relative overflow-hidden">
        {AmbientBackdrop}
        <div className="flex flex-col items-center gap-4 relative z-10">
          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-white/10 to-white/[0.02] border border-white/10">
            <img src="/images/logo.png" alt="Apex Sports Logo" className="w-12 h-12 object-contain" />
          </div>
          <div className="w-6 h-6 border-2 border-neutral-700 border-t-white rounded-full animate-spin" />
          <p className="text-[11px] font-mono uppercase tracking-[0.25em] text-neutral-400">
            {redirecting ? 'Opening Your Portal...' : 'Verifying Team Access...'}
          </p>
        </div>
      </div>
    );
  }

  // --- STATE 2: Signed In, First-Time Profile Onboarding (Team Code Already Redeemed) ---
  if (session && !profile) {
    const consentState: PopiaConsentState = {
      age,
      popiaConsent,
      videoAnalysisConsent,
      guardianName,
      parentEmail,
      guardianConsent,
    };
    const consentValid = isPopiaConsentValid(consentState, { requireAge: true });

    return (
      <div className="min-h-screen bg-black text-white flex flex-col justify-center items-center px-4 pt-28 pb-16 relative overflow-hidden">
        {AmbientBackdrop}
        <div className="w-full max-w-md relative z-10">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3 min-w-0">
              <img src="/images/logo.png" alt="Apex Sports" className="w-9 h-9 object-contain shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] font-mono uppercase tracking-[0.24em] text-neutral-400">
                  {verifiedTeam?.team_name || 'Apex Athlete Portal'}
                </p>
                <p className="text-xs text-neutral-300 truncate">{session.user.email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 text-xs text-neutral-300 hover:text-white hover:border-neutral-600 transition-colors shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>

          <div className="bg-black/50 backdrop-blur-2xl border border-white/10 rounded-3xl p-6 sm:p-8 shadow-[0_0_50px_rgba(0,0,0,0.6)]">
            <div className="mb-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-neutral-900 border border-neutral-800 text-[10px] font-mono uppercase tracking-widest text-neutral-300 mb-3">
                <UserIcon className="w-3 h-3" />
                {verifiedTeam?.role === 'coach' ? 'Coach Setup' : 'Athlete Setup'}
              </div>
              <h1 className="text-2xl font-black tracking-tight text-white">
                Complete Your Profile
              </h1>
              <p className="text-sm text-neutral-400 mt-1">
                {verifiedTeam
                  ? `You have joined ${verifiedTeam.team_name}. Complete your details to enter your portal.`
                  : 'Complete your sport profile to unlock your Athlete Portal.'}
              </p>
            </div>

            {onboardingError && (
              <div className="mb-5 p-3.5 rounded-xl bg-red-950/50 border border-red-800/70 flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <p className="text-xs text-red-100 leading-relaxed">{onboardingError}</p>
              </div>
            )}

            <form onSubmit={handleOnboardingSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="portal-first-name"
                    className="block text-[11px] font-mono uppercase tracking-widest text-neutral-400 mb-1.5"
                  >
                    First Name
                  </label>
                  <input
                    id="portal-first-name"
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="First name"
                    className="w-full bg-neutral-950/80 border border-neutral-800 rounded-xl px-3.5 py-3 text-base sm:text-sm text-white placeholder:text-neutral-600 outline-none focus:border-white transition-colors"
                  />
                </div>
                <div>
                  <label
                    htmlFor="portal-last-name"
                    className="block text-[11px] font-mono uppercase tracking-widest text-neutral-400 mb-1.5"
                  >
                    Last Name
                  </label>
                  <input
                    id="portal-last-name"
                    type="text"
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Last name"
                    className="w-full bg-neutral-950/80 border border-neutral-800 rounded-xl px-3.5 py-3 text-base sm:text-sm text-white placeholder:text-neutral-600 outline-none focus:border-white transition-colors"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="portal-age"
                    className="block text-[11px] font-mono uppercase tracking-widest text-neutral-400 mb-1.5"
                  >
                    Age
                  </label>
                  <input
                    id="portal-age"
                    type="number"
                    inputMode="numeric"
                    min={8}
                    max={80}
                    required
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder="18"
                    className="w-full bg-neutral-950/80 border border-neutral-800 rounded-xl px-3.5 py-3 text-base sm:text-sm text-white placeholder:text-neutral-600 outline-none focus:border-white transition-colors"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="portal-primary-sport"
                    className="block text-[11px] font-mono uppercase tracking-widest text-neutral-400 mb-1.5"
                  >
                    Primary Sport
                  </label>
                  <select
                    id="portal-primary-sport"
                    required
                    value={primarySport}
                    onChange={(e) => setPrimarySport(e.target.value as PrimarySport)}
                    className="w-full bg-neutral-950/80 border border-neutral-800 rounded-xl px-3.5 py-3 text-base sm:text-sm text-white outline-none focus:border-white transition-colors"
                  >
                    {PRIMARY_SPORT_OPTIONS.map((sportOption) => (
                      <option key={sportOption} value={sportOption} className="bg-black text-white">
                        {sportOption}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="portal-position"
                  className="block text-[11px] font-mono uppercase tracking-widest text-neutral-400 mb-1.5"
                >
                  Position / Specialty{' '}
                  <span className="text-neutral-500 normal-case tracking-normal">(Optional)</span>
                </label>
                <input
                  id="portal-position"
                  type="text"
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                  placeholder={getSportPositionPlaceholder(primarySport)}
                  className="w-full bg-neutral-950/80 border border-neutral-800 rounded-xl px-3.5 py-3 text-base sm:text-sm text-white placeholder:text-neutral-600 outline-none focus:border-white transition-colors"
                />
              </div>

              <div className="pt-2 border-t border-neutral-800">
                <PopiaConsentFields
                  value={consentState}
                  onChange={(next) => {
                    setAge(next.age);
                    setPopiaConsent(next.popiaConsent);
                    setVideoAnalysisConsent(next.videoAnalysisConsent);
                    setGuardianName(next.guardianName);
                    setParentEmail(next.parentEmail);
                    setGuardianConsent(next.guardianConsent);
                  }}
                  showAgeInput={false}
                  showVideoConsent
                  theme="dark"
                  idPrefix="portal-onboarding"
                />
              </div>

              <button
                type="submit"
                disabled={onboardingBusy || !consentValid}
                className="w-full mt-2 py-3.5 px-4 rounded-xl bg-white text-black font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-neutral-200 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {onboardingBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving Profile...</span>
                  </>
                ) : (
                  <>
                    <span>
                      {verifiedTeam?.role === 'coach'
                        ? 'Enter Coach Dashboard'
                        : 'Enter Athlete Portal'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // --- STATE 3: Existing Profile Needing POPIA / Minor Consent ---
  if (session && profile && profileNeedsPopiaConsent(profile)) {
    const consentState: PopiaConsentState = {
      age,
      popiaConsent,
      videoAnalysisConsent,
      guardianName,
      parentEmail,
      guardianConsent,
    };
    const consentValid = isPopiaConsentValid(consentState, { requireAge: true });

    return (
      <div className="min-h-screen bg-black text-white flex flex-col justify-center items-center px-4 pt-28 pb-16 relative overflow-hidden">
        {AmbientBackdrop}
        <div className="w-full max-w-md relative z-10">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3 min-w-0">
              <img src="/images/logo.png" alt="Apex Sports" className="w-9 h-9 object-contain shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] font-mono uppercase tracking-[0.24em] text-neutral-400">
                  {verifiedTeam?.team_name || 'Apex Athlete Portal'}
                </p>
                <p className="text-xs text-neutral-300 truncate">{session.user.email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-900 border border-neutral-800 text-xs text-neutral-300 hover:text-white hover:border-neutral-600 transition-colors shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>

          <div className="bg-black/50 backdrop-blur-2xl border border-white/10 rounded-3xl p-6 sm:p-8 shadow-[0_0_50px_rgba(0,0,0,0.6)]">
            <div className="mb-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-neutral-900 border border-neutral-800 text-[10px] font-mono uppercase tracking-widest text-neutral-300 mb-3">
                <ShieldCheck className="w-3 h-3" />
                POPIA Compliance Update
              </div>
              <h1 className="text-2xl font-black tracking-tight text-white">
                Confirm Your Consent
              </h1>
              <p className="text-sm text-neutral-400 mt-1">
                Before entering your Athlete Portal, please confirm your age and POPIA data consent.
              </p>
            </div>

            {onboardingError && (
              <div className="mb-5 p-3.5 rounded-xl bg-red-950/50 border border-red-800/70 flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <p className="text-xs text-red-100 leading-relaxed">{onboardingError}</p>
              </div>
            )}

            <form onSubmit={handleExistingConsentSubmit} className="space-y-4">
              <PopiaConsentFields
                value={consentState}
                onChange={(next) => {
                  setAge(next.age);
                  setPopiaConsent(next.popiaConsent);
                  setVideoAnalysisConsent(next.videoAnalysisConsent);
                  setGuardianName(next.guardianName);
                  setParentEmail(next.parentEmail);
                  setGuardianConsent(next.guardianConsent);
                }}
                showAgeInput
                showVideoConsent
                theme="dark"
                idPrefix="portal-existing"
              />

              <button
                type="submit"
                disabled={onboardingBusy || !consentValid}
                className="w-full mt-2 py-3.5 px-4 rounded-xl bg-white text-black font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-neutral-200 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {onboardingBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving Consent...</span>
                  </>
                ) : (
                  <>
                    <span>Save &amp; Continue</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // --- STATE 3.5: Signed-in user whose consent is complete — never fall through to login form ---
  if (session) {
    return (
      <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center px-4 pt-24 relative overflow-hidden">
        {AmbientBackdrop}
        <div className="flex flex-col items-center gap-4 relative z-10">
          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-white/10 to-white/[0.02] border border-white/10">
            <img src="/images/logo.png" alt="Apex Sports Logo" className="w-12 h-12 object-contain" />
          </div>
          <div className="w-6 h-6 border-2 border-neutral-700 border-t-white rounded-full animate-spin" />
          <p className="text-[11px] font-mono uppercase tracking-[0.25em] text-neutral-400">
            Opening Your Portal...
          </p>
        </div>
      </div>
    );
  }

  // --- STATE 4: Restored Heavy-Aesthetic Monochrome Unified Login & Sign-Up ---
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
              <p className="text-xs text-red-100 leading-relaxed">{authError}</p>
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
            disabled={authBusy || !isSupabaseConfigured}
            className="w-full py-3.5 px-4 rounded-xl bg-white text-black font-bold text-sm flex items-center justify-center gap-3 hover:bg-neutral-200 active:scale-[0.99] transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-[0_0_25px_rgba(255,255,255,0.12)]"
          >
            {authBusy ? (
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
          <form onSubmit={handleEmailAuth} className="space-y-4">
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
              disabled={authBusy || !isSupabaseConfigured}
              className="w-full py-3.5 px-4 rounded-xl bg-neutral-900 border border-white/20 text-white font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-white hover:text-black transition-all disabled:opacity-50 disabled:cursor-not-allowed group"
            >
              {authBusy ? (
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
