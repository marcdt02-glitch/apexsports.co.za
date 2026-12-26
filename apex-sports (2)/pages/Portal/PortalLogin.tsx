import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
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
  validateAccessCode,
  getPostAuthDestination,
  PENDING_ACCESS_CODE_STORAGE_KEY,
  PRG_CAMP_ACCESS_CODE,
  consumePendingAccessCode,
  clearApexCachedStorage,
  signOutAndClearApexCache,
} from '../../lib/supabase';
import {
  PopiaConsentFields,
  PopiaConsentState,
  isPopiaConsentValid,
  validatePopiaConsent,
  profileNeedsPopiaConsent,
  isMinorAge,
} from '../../components/PopiaConsentFields';

const UNRECOGNIZED_CODE_MESSAGE =
  'Code not recognized. Leave blank to enter the standard Apex Portal.';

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

const clearStoredPendingCode = () => {
  try {
    sessionStorage.removeItem(PENDING_ACCESS_CODE_STORAGE_KEY);
    localStorage.removeItem(PENDING_ACCESS_CODE_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
};

const PortalLogin: React.FC = () => {
  const navigate = useNavigate();
  const { fetchAndAddAthlete, upsertSupabasePrgAthlete } = useData();

  // Supabase Auth & Profile State
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(isSupabaseConfigured);
  const [profileLoading, setProfileLoading] = useState<boolean>(false);
  const [profile, setProfile] = useState<AthleteProfile | null>(null);
  const [redirecting, setRedirecting] = useState<boolean>(false);

  // Unified Login / Sign-Up Form State
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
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

  // Unrecognized Access Code Recovery State (when an existing signed-in user enters an invalid code)
  const [invalidCodeReview, setInvalidCodeReview] = useState(false);
  const [retryAccessCode, setRetryAccessCode] = useState('');
  const [retryCodeBusy, setRetryCodeBusy] = useState(false);
  const [retryCodeError, setRetryCodeError] = useState<string | null>(null);

  // Legacy Coach Passcode / PIN State (for Google Sheets / Team / Admin accounts)
  const [showLegacyPin, setShowLegacyPin] = useState(false);
  const [legacyEmail, setLegacyEmail] = useState('');
  const [legacyPin, setLegacyPin] = useState('');
  const [legacyLoading, setLegacyLoading] = useState(false);
  const [legacyError, setLegacyError] = useState<string | null>(null);

  // First-time Onboarding Form State (General Multi-Sport + Optional Access Code)
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [age, setAge] = useState('');
  const [primarySport, setPrimarySport] = useState<PrimarySport>('Field Hockey');
  const [position, setPosition] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [popiaConsent, setPopiaConsent] = useState(false);
  const [videoAnalysisConsent, setVideoAnalysisConsent] = useState(false);
  const [guardianName, setGuardianName] = useState('');
  const [parentEmail, setParentEmail] = useState('');
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [onboardingBusy, setOnboardingBusy] = useState(false);
  const [onboardingError, setOnboardingError] = useState<string | null>(null);

  const handledUserIdRef = useRef<string | null>(null);

  const prefillNamesFromUser = useCallback((user: User) => {
    const meta = user.user_metadata || {};
    if (meta.given_name) {
      setFirstName((prev) => prev || String(meta.given_name));
    }
    if (meta.family_name) {
      setLastName((prev) => prev || String(meta.family_name));
    }
    if (!meta.given_name && meta.full_name) {
      const parts = String(meta.full_name).trim().split(/\s+/);
      if (parts.length > 0) setFirstName((prev) => prev || parts[0]);
      if (parts.length > 1) setLastName((prev) => prev || parts.slice(1).join(' '));
    }
  }, []);

  const routeAuthenticatedProfile = useCallback(
    (resolvedProfile: AthleteProfile) => {
      upsertSupabasePrgAthlete(resolvedProfile);
      const destination = getPostAuthDestination(resolvedProfile, {
        signedInFromPrg: false,
      });
      setRedirecting(true);
      navigate(destination, { replace: true });
    },
    [navigate, upsertSupabasePrgAthlete]
  );

  const persistAccessCodeOnProfile = useCallback(
    async (
      userId: string,
      existingProfile: AthleteProfile,
      validated: { accessCode: string; cohortCode: string | null; accessTier: string }
    ): Promise<AthleteProfile> => {
      const baseUpdate = {
        cohort_code: validated.cohortCode,
        access_tier: validated.accessTier,
      };
      const extendedUpdate = {
        ...baseUpdate,
        access_code: validated.accessCode,
      };

      let { data: updatedProfile, error: updateError } = await supabase
        .from('profiles')
        .update(extendedUpdate)
        .eq('id', userId)
        .select()
        .single();

      const missingAccessCodeColumn =
        updateError &&
        (updateError.code === '42703' ||
          updateError.code === 'PGRST204' ||
          /access_code/i.test(updateError.message || ''));

      if (missingAccessCodeColumn) {
        const retry = await supabase
          .from('profiles')
          .update(baseUpdate)
          .eq('id', userId)
          .select()
          .single();
        updatedProfile = retry.data;
        updateError = retry.error;
      }

      if (updateError) {
        throw updateError;
      }

      return {
        ...existingProfile,
        ...(updatedProfile as AthleteProfile),
        access_code: (updatedProfile as AthleteProfile)?.access_code ?? validated.accessCode,
        cohort_code: (updatedProfile as AthleteProfile)?.cohort_code ?? validated.cohortCode,
        access_tier: (updatedProfile as AthleteProfile)?.access_tier ?? validated.accessTier,
      };
    },
    []
  );

  const handleSignedInUser = useCallback(
    async (user: User) => {
      if (handledUserIdRef.current === user.id) return;
      handledUserIdRef.current = user.id;

      setProfileLoading(true);
      setOnboardingError(null);
      setRetryCodeError(null);

      try {
        // Immediately consume (read + delete) any pending OAuth/login code so it can never persist to future logins
        const storedPendingCode = consumePendingAccessCode();
        const metadataPendingCode = String(user.user_metadata?.pending_access_code || '')
          .trim()
          .toUpperCase();

        const { data, error } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .maybeSingle();

        if (error) throw error;

        // First-time user (no profiles row yet): pre-fill onboarding form
        if (!data) {
          const initialCode = storedPendingCode || metadataPendingCode;
          setProfile(null);
          prefillNamesFromUser(user);
          if (initialCode) {
            setAccessCode(initialCode);
            const codeCheck = await validateAccessCode(initialCode);
            if (!codeCheck.valid) {
              setOnboardingError(codeCheck.error || UNRECOGNIZED_CODE_MESSAGE);
            }
          }
          return;
        }

        let loadedProfile = data as AthleteProfile;

        // Pre-fill consent values in case an older profile still requires POPIA / minor consent
        setAge(loadedProfile.age != null ? String(loadedProfile.age) : '');
        setPopiaConsent(Boolean(loadedProfile.popia_consent));
        setVideoAnalysisConsent(Boolean(loadedProfile.video_analysis_consent));
        setGuardianName(loadedProfile.guardian_name || '');
        setParentEmail(loadedProfile.parent_email || '');
        setGuardianConsent(Boolean(loadedProfile.guardian_consent));

        // Only apply a pending code if the user actively submitted it during this login session
        if (storedPendingCode) {
          const codeCheck = await validateAccessCode(storedPendingCode);

          if (!codeCheck.valid || !codeCheck.accessCode) {
            setProfile(loadedProfile);
            setRetryAccessCode(storedPendingCode);
            setRetryCodeError(codeCheck.error || UNRECOGNIZED_CODE_MESSAGE);
            setInvalidCodeReview(true);
            return;
          }

          loadedProfile = await persistAccessCodeOnProfile(user.id, loadedProfile, {
            accessCode: codeCheck.accessCode,
            cohortCode: codeCheck.cohortCode,
            accessTier: codeCheck.accessTier,
          });
        }

        setProfile(loadedProfile);

        if (!profileNeedsPopiaConsent(loadedProfile)) {
          routeAuthenticatedProfile(loadedProfile);
        }
      } catch (err: any) {
        console.error('Error loading athlete profile:', err);
        handledUserIdRef.current = null;
        setAuthError(err?.message || 'Unable to load your athlete profile.');
      } finally {
        setProfileLoading(false);
      }
    },
    [persistAccessCodeOnProfile, prefillNamesFromUser, routeAuthenticatedProfile]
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
        setSession(currentSession);
        setAuthLoading(false);

        if (currentSession?.user) {
          await handleSignedInUser(currentSession.user);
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
      setSession(nextSession);

      if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && nextSession?.user) {
        setAuthError(null);
        setAuthNotice(null);
        handleSignedInUser(nextSession.user);
      } else if (event === 'SIGNED_OUT') {
        clearApexCachedStorage();
        handledUserIdRef.current = null;
        setProfile(null);
        setRedirecting(false);
        setInvalidCodeReview(false);
        setRetryCodeError(null);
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
    setAuthBusy(true);

    // Store any entered Access / Club Code before OAuth redirect so we route straight to /prg when Google returns
    writeStoredPendingCode(authAccessCode);

    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: `${window.location.origin}/portal`,
        },
      });
      if (error) throw error;
    } catch (err: any) {
      console.error('Google sign-in error:', err);
      setAuthError(err?.message || 'Unable to start Google sign-in.');
      setAuthBusy(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthNotice(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setAuthError('Please enter both your email and password.');
      return;
    }

    if (authMode === 'signup' && password.length < 6) {
      setAuthError('Password must be at least 6 characters.');
      return;
    }

    const normalizedCode = writeStoredPendingCode(authAccessCode);

    setAuthBusy(true);
    try {
      if (authMode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/portal`,
            data: normalizedCode ? { pending_access_code: normalizedCode } : undefined,
          },
        });
        if (error) throw error;

        if (data.user && !data.session) {
          setAuthNotice(
            'Account created. Check your email inbox to confirm your address, then return here to sign in.'
          );
        }
      }
    } catch (err: any) {
      console.error('Email auth error:', err);
      clearStoredPendingCode();
      setAuthError(err?.message || 'Authentication failed. Please check your credentials.');
    } finally {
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

  const handleRetryAccessCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.user || !profile) return;

    setRetryCodeError(null);
    const trimmed = retryAccessCode.trim();

    if (!trimmed) {
      setInvalidCodeReview(false);
      if (!profileNeedsPopiaConsent(profile)) {
        routeAuthenticatedProfile(profile);
      }
      return;
    }

    setRetryCodeBusy(true);
    try {
      const codeCheck = await validateAccessCode(trimmed);
      if (!codeCheck.valid || !codeCheck.accessCode) {
        setRetryCodeError(codeCheck.error || UNRECOGNIZED_CODE_MESSAGE);
        setRetryCodeBusy(false);
        return;
      }

      const updated = await persistAccessCodeOnProfile(session.user.id, profile, {
        accessCode: codeCheck.accessCode,
        cohortCode: codeCheck.cohortCode,
        accessTier: codeCheck.accessTier,
      });

      setProfile(updated);
      setInvalidCodeReview(false);
      if (!profileNeedsPopiaConsent(updated)) {
        routeAuthenticatedProfile(updated);
      }
    } catch (err: any) {
      console.error('Failed to validate retry access code:', err);
      setRetryCodeError(err?.message || UNRECOGNIZED_CODE_MESSAGE);
    } finally {
      setRetryCodeBusy(false);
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
      const codeCheck = await validateAccessCode(accessCode);
      if (!codeCheck.valid) {
        setOnboardingError(codeCheck.error || UNRECOGNIZED_CODE_MESSAGE);
        setOnboardingBusy(false);
        return;
      }

      const basePayload = {
        id: session.user.id,
        email: session.user.email ?? '',
        first_name: cleanFirst,
        last_name: cleanLast,
        age: parsedAge,
        position: cleanPosition || null,
        cohort_code: codeCheck.cohortCode,
        access_tier: codeCheck.accessTier,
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
        access_code: codeCheck.accessCode,
      };

      let { data: createdProfile, error: insertError } = await supabase
        .from('profiles')
        .insert(extendedPayload)
        .select()
        .single();

      const missingNewProfileColumns =
        insertError &&
        (insertError.code === '42703' ||
          insertError.code === 'PGRST204' ||
          /primary_sport|position_role|access_code/i.test(insertError.message || ''));

      if (missingNewProfileColumns) {
        const retry = await supabase
          .from('profiles')
          .insert(basePayload)
          .select()
          .single();
        createdProfile = retry.data;
        insertError = retry.error;
      }

      if (insertError) throw insertError;

      const hydratedProfile: AthleteProfile = {
        ...(createdProfile as AthleteProfile),
        primary_sport: (createdProfile as AthleteProfile)?.primary_sport ?? primarySport,
        position_role: (createdProfile as AthleteProfile)?.position_role ?? (cleanPosition || null),
        access_code: (createdProfile as AthleteProfile)?.access_code ?? codeCheck.accessCode,
      };

      clearStoredPendingCode();
      setProfile(hydratedProfile);
      routeAuthenticatedProfile(hydratedProfile);
    } catch (err: any) {
      console.error('Onboarding submission error:', err);
      setOnboardingError(
        err?.message || 'Unable to save your athlete profile. Please try again.'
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
      routeAuthenticatedProfile(resolved);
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
    setAuthAccessCode('');
    setAuthError(null);
    setAuthNotice(null);
  };

  // --- STATE 1: Initializing / Redirecting ---
  if (authLoading || (session && profileLoading) || redirecting) {
    return (
      <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center px-4 pt-24">
        <div className="flex flex-col items-center gap-4">
          <img src="/images/logo.png" alt="Apex Sports Logo" className="w-14 h-14 object-contain" />
          <div className="w-6 h-6 border-2 border-neutral-700 border-t-white rounded-full animate-spin" />
          <p className="text-[11px] font-mono uppercase tracking-[0.25em] text-neutral-400">
            {redirecting ? 'Opening Your Athlete Portal...' : 'Checking Session...'}
          </p>
        </div>
      </div>
    );
  }

  // --- STATE 2: Signed In, Unrecognized Code Entered on Login ---
  if (session && profile && invalidCodeReview) {
    return (
      <div className="min-h-screen bg-black text-white flex flex-col justify-center items-center px-4 pt-28 pb-16">
        <div className="w-full max-w-md">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3 min-w-0">
              <img src="/images/logo.png" alt="Apex Sports" className="w-9 h-9 object-contain shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] font-mono uppercase tracking-[0.24em] text-neutral-400">
                  Apex Athlete Portal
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

          <div className="bg-neutral-950 border border-neutral-800 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5">
            <div>
              <h1 className="text-xl font-black tracking-tight text-white">
                Check Your Access / Club Code
              </h1>
              <p className="text-sm text-neutral-400 mt-1">
                You are signed in, but the access code entered was not recognized.
              </p>
            </div>

            {retryCodeError && (
              <div className="p-3.5 rounded-xl bg-red-950/50 border border-red-800/70 flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <p className="text-xs text-red-100 leading-relaxed">{retryCodeError}</p>
              </div>
            )}

            <form onSubmit={handleRetryAccessCodeSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="retry-access-code"
                  className="block text-[11px] font-mono uppercase tracking-widest text-neutral-400 mb-1.5"
                >
                  Access / Club Code (Optional)
                </label>
                <div className="relative flex items-center bg-black border border-neutral-800 rounded-xl focus-within:border-white transition-colors">
                  <ShieldCheck className="w-4 h-4 text-neutral-500 ml-3.5 shrink-0" />
                  <input
                    id="retry-access-code"
                    type="text"
                    value={retryAccessCode}
                    onChange={(e) => setRetryAccessCode(e.target.value.toUpperCase())}
                    placeholder={`e.g. ${PRG_CAMP_ACCESS_CODE}`}
                    className="w-full bg-transparent px-3 py-3 text-base sm:text-sm font-mono uppercase tracking-wider text-white placeholder:text-neutral-600 outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={retryCodeBusy}
                className="w-full py-3.5 px-4 rounded-xl bg-white text-black font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-neutral-200 transition-all disabled:opacity-50"
              >
                {retryCodeBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying...</span>
                  </>
                ) : (
                  <>
                    <span>{retryAccessCode.trim() ? 'Apply Code & Continue' : 'Enter Standard Apex Portal'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setRetryAccessCode('');
                  setInvalidCodeReview(false);
                  if (!profileNeedsPopiaConsent(profile)) {
                    routeAuthenticatedProfile(profile);
                  }
                }}
                className="w-full py-3 px-4 rounded-xl bg-neutral-900 border border-neutral-800 text-neutral-300 hover:text-white hover:border-neutral-600 text-xs font-bold uppercase tracking-wider transition-colors"
              >
                Skip Code &amp; Open Standard Apex Portal
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // --- STATE 3: Signed In, First-Time Onboarding ---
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
      <div className="min-h-screen bg-black text-white flex flex-col justify-center items-center px-4 pt-28 pb-16">
        <div className="w-full max-w-md">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3 min-w-0">
              <img src="/images/logo.png" alt="Apex Sports" className="w-9 h-9 object-contain shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] font-mono uppercase tracking-[0.24em] text-neutral-400">
                  Apex Athlete Portal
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

          <div className="bg-neutral-950 border border-neutral-800 rounded-3xl p-6 sm:p-8 shadow-2xl">
            <div className="mb-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-neutral-900 border border-neutral-800 text-[10px] font-mono uppercase tracking-widest text-neutral-300 mb-3">
                <UserIcon className="w-3 h-3" />
                Athlete Setup
              </div>
              <h1 className="text-2xl font-black tracking-tight text-white">
                Complete Your Profile
              </h1>
              <p className="text-sm text-neutral-400 mt-1">
                Set your sport profile to unlock your Athlete Portal, SPAT mental assessment, and Video Lab.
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
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3.5 py-3 text-base sm:text-sm text-white placeholder:text-neutral-600 outline-none focus:border-white transition-colors"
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
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3.5 py-3 text-base sm:text-sm text-white placeholder:text-neutral-600 outline-none focus:border-white transition-colors"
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
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3.5 py-3 text-base sm:text-sm text-white placeholder:text-neutral-600 outline-none focus:border-white transition-colors"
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
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3.5 py-3 text-base sm:text-sm text-white outline-none focus:border-white transition-colors"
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
                  className="w-full bg-black border border-neutral-800 rounded-xl px-3.5 py-3 text-base sm:text-sm text-white placeholder:text-neutral-600 outline-none focus:border-white transition-colors"
                />
                {primarySport === 'Field Hockey' && (
                  <p className="text-[11px] text-neutral-500 mt-1.5">
                    Field Hockey Goalkeepers: enter <span className="text-neutral-200 font-semibold">Goalkeeper</span> to unlock GK Video Lab presets and Apex Membership eligibility.
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="portal-access-code"
                  className="block text-[11px] font-mono uppercase tracking-widest text-neutral-400 mb-1.5"
                >
                  Access / Club Code (Optional)
                </label>
                <div className="relative flex items-center bg-black border border-neutral-800 rounded-xl focus-within:border-white transition-colors">
                  <ShieldCheck className="w-4 h-4 text-neutral-500 ml-3.5 shrink-0" />
                  <input
                    id="portal-access-code"
                    type="text"
                    value={accessCode}
                    onChange={(e) => setAccessCode(e.target.value.toUpperCase())}
                    placeholder={`e.g. ${PRG_CAMP_ACCESS_CODE}`}
                    className="w-full bg-transparent px-3 py-3 text-base sm:text-sm font-mono uppercase tracking-wider text-white placeholder:text-neutral-600 outline-none"
                  />
                </div>
                <p className="text-[11px] text-neutral-500 mt-1.5">
                  Have a school, camp, or club code? Enter it here to go straight to your team portal. Leave blank for the standard Apex Athlete Portal.
                </p>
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
                    <span>Enter Athlete Portal</span>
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

  // --- STATE 4: Existing Profile Needing POPIA / Minor Consent ---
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
      <div className="min-h-screen bg-black text-white flex flex-col justify-center items-center px-4 pt-28 pb-16">
        <div className="w-full max-w-md">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3 min-w-0">
              <img src="/images/logo.png" alt="Apex Sports" className="w-9 h-9 object-contain shrink-0" />
              <div className="min-w-0">
                <p className="text-[10px] font-mono uppercase tracking-[0.24em] text-neutral-400">
                  Apex Athlete Portal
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

          <div className="bg-neutral-950 border border-neutral-800 rounded-3xl p-6 sm:p-8 shadow-2xl">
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

  // --- STATE 5: Unauthenticated Unified Athlete Login & Sign-Up ---
  return (
    <div className="min-h-screen bg-black text-white flex flex-col justify-center items-center pt-32 pb-16 px-4 relative overflow-hidden">
      <div className="w-full max-w-md relative z-10">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center p-3.5 rounded-2xl bg-neutral-950 border border-neutral-800 mb-5">
            <img src="/images/logo.png" alt="Apex Sports Logo" className="w-12 h-12 object-contain" />
          </div>
          <p className="text-[11px] font-mono uppercase tracking-[0.28em] text-neutral-400 mb-2">
            Apex Sports &middot; Athlete Portal
          </p>
          <h1 className="text-3xl font-black tracking-tight text-white">
            Athlete Sign In
          </h1>
          <p className="text-sm text-neutral-400 mt-2">
            One login for your Apex Athlete Dashboard, Video Lab, SPAT, and team portals.
          </p>
        </div>

        {/* Auth Card */}
        <div className="bg-neutral-950 border border-neutral-800 rounded-3xl p-6 sm:p-8 shadow-2xl">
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
            <div className="mb-5 p-3.5 rounded-xl bg-red-950/50 border border-red-800/70 flex items-start gap-3">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <p className="text-xs text-red-100 leading-relaxed">{authError}</p>
            </div>
          )}

          {authNotice && (
            <div className="mb-5 p-3.5 rounded-xl bg-neutral-900 border border-neutral-700 flex items-start gap-3">
              <CheckCircle className="w-4 h-4 text-white shrink-0 mt-0.5" />
              <p className="text-xs text-neutral-200 leading-relaxed">{authNotice}</p>
            </div>
          )}

          {/* Primary Auth Action: Continue with Google */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={authBusy || !isSupabaseConfigured}
            className="w-full py-3.5 px-4 rounded-xl bg-white text-black font-bold text-sm flex items-center justify-center gap-3 hover:bg-neutral-200 active:scale-[0.99] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {authBusy ? (
              <Loader2 className="w-4 h-4 animate-spin text-black" />
            ) : (
              <GoogleMark />
            )}
            <span>Continue with Google</span>
          </button>

          {authAccessCode.trim() && (
            <p className="mt-2 text-center text-[11px] font-mono text-neutral-400">
              Code <span className="text-white font-semibold">{authAccessCode.trim().toUpperCase()}</span> will be applied automatically after Google sign-in.
            </p>
          )}

          {/* Divider */}
          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-neutral-800" />
            </div>
            <div className="relative flex justify-center">
              <span className="bg-neutral-950 px-3 text-[11px] font-mono uppercase tracking-widest text-neutral-500">
                or with email
              </span>
            </div>
          </div>

          {/* Sign In / Create Account Toggle */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black border border-neutral-800 mb-5">
            <button
              type="button"
              onClick={() => {
                setAuthMode('signin');
                setAuthError(null);
                setAuthNotice(null);
              }}
              className={`py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${
                authMode === 'signin'
                  ? 'bg-white text-black'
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
              className={`py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${
                authMode === 'signup'
                  ? 'bg-white text-black'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              Create Account
            </button>
          </div>

          {/* Email + Password + Optional Access Code Form */}
          <form onSubmit={handleEmailAuth} className="space-y-4">
            <div>
              <label
                htmlFor="portal-email"
                className="block text-[11px] font-mono uppercase tracking-widest text-neutral-400 mb-1.5"
              >
                Email
              </label>
              <div className="relative flex items-center bg-black border border-neutral-800 rounded-xl focus-within:border-white transition-colors">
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
              <div className="relative flex items-center bg-black border border-neutral-800 rounded-xl focus-within:border-white transition-colors">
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

            {/* Optional Access / Club Code on Both Sign In and Create Account */}
            <div>
              <label
                htmlFor="portal-auth-access-code"
                className="block text-[11px] font-mono uppercase tracking-widest text-neutral-400 mb-1.5"
              >
                Access / Club Code (Optional)
              </label>
              <div className="relative flex items-center bg-black border border-neutral-800 rounded-xl focus-within:border-white transition-colors">
                <ShieldCheck className="w-4 h-4 text-neutral-500 ml-3.5 shrink-0" />
                <input
                  id="portal-auth-access-code"
                  type="text"
                  value={authAccessCode}
                  onChange={(e) => setAuthAccessCode(e.target.value.toUpperCase())}
                  placeholder={`e.g. ${PRG_CAMP_ACCESS_CODE}`}
                  className="w-full bg-transparent px-3 py-3 text-base sm:text-sm font-mono uppercase tracking-wider text-white placeholder:text-neutral-600 outline-none"
                />
              </div>
              <p className="text-[11px] text-neutral-500 mt-1.5 leading-relaxed">
                Have a school, camp, or club code? Enter it here to go straight to your team portal. Leave blank for the standard Apex Athlete Portal.
              </p>
            </div>

            <button
              type="submit"
              disabled={authBusy || !isSupabaseConfigured}
              className="w-full py-3.5 px-4 rounded-xl bg-neutral-900 border border-neutral-700 text-white font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-neutral-800 hover:border-white transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {authBusy ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Please wait...</span>
                </>
              ) : (
                <>
                  <span>{authMode === 'signin' ? 'Sign In with Email' : 'Create Account'}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Inline Password Reset Form */}
          {authMode === 'signin' && showForgotPassword && (
            <div className="mt-5 p-4 rounded-2xl bg-black border border-neutral-800 space-y-3">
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
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 outline-none focus:border-white transition-colors"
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
          <div className="mt-6 pt-5 border-t border-neutral-800">
            <button
              type="button"
              onClick={() => setShowLegacyPin((prev) => !prev)}
              className="w-full flex items-center justify-between text-xs text-neutral-400 hover:text-white transition-colors"
            >
              <span className="inline-flex items-center gap-2 font-mono uppercase tracking-wider">
                <KeyRound className="w-3.5 h-3.5" />
                Have a Coach Passcode / Team PIN?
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
                  className="w-full bg-black border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 outline-none focus:border-white transition-colors"
                />
                <input
                  type="password"
                  required
                  value={legacyPin}
                  onChange={(e) => setLegacyPin(e.target.value)}
                  placeholder="Security PIN"
                  className="w-full bg-black border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 outline-none focus:border-white transition-colors"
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
          <div className="mt-6 pt-5 border-t border-neutral-800 flex items-center justify-between text-[10px] text-neutral-500 font-mono uppercase tracking-wider">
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
