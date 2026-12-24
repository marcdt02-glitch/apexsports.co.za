import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Session, User } from '@supabase/supabase-js';
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  LogOut,
  Activity,
  History,
  AlertCircle,
  CheckCircle,
  Loader2,
  User as UserIcon,
  ShieldCheck,
  LayoutDashboard,
} from 'lucide-react';
import {
  supabase,
  isSupabaseConfigured,
  supabaseConfigError,
  fetchSpatAssessmentsForAthlete,
  AthleteProfile,
  SpatAssessmentRecord,
} from '../lib/supabase';
import { useData } from '../context/DataContext';
import { ApexLogo } from '../components/ApexLogo';
import SpatQuestionnaire from '../components/Mentorship/SpatQuestionnaire';
import SpatHistory from '../components/Mentorship/SpatHistory';

const DEFAULT_INVITE_CODE = 'PRG-HP26';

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

const PrgPortal: React.FC = () => {
  const navigate = useNavigate();
  const { upsertSupabasePrgAthlete } = useData();

  // Auth & Profile State
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [profile, setProfile] = useState<AthleteProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  // Portal Navigation & SPAT History State
  const [activeTab, setActiveTab] = useState<'spat' | 'history'>('spat');
  const [assessments, setAssessments] = useState<SpatAssessmentRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  // Email/Password Auth Form State
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Onboarding Form State
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [age, setAge] = useState('');
  const [position, setPosition] = useState('');
  const [inviteCode, setInviteCode] = useState(DEFAULT_INVITE_CODE);
  const [onboardingBusy, setOnboardingBusy] = useState(false);
  const [onboardingError, setOnboardingError] = useState<string | null>(null);

  // Logo fallback state
  const [logoFailed, setLogoFailed] = useState(false);

  // Track which user workspace has already been loaded so duplicate SIGNED_IN events (e.g. tab refocus) don't reset the active tab
  const loadedUserIdRef = useRef<string | null>(null);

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

  const fetchAssessments = useCallback(async (userId: string) => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const { data: rows, error } = await fetchSpatAssessmentsForAthlete(userId);
      if (error) {
        console.error('Error fetching SPAT assessments:', error);
        setHistoryError(error);
        return [];
      }
      setAssessments(rows);
      return rows;
    } catch (err: any) {
      console.error('Error fetching SPAT assessments:', err);
      setHistoryError(err?.message || 'Unable to load saved SPAT assessments.');
      return [];
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const loadUserWorkspace = useCallback(
    async (user: User) => {
      if (loadedUserIdRef.current === user.id) return;
      loadedUserIdRef.current = user.id;

      setProfileLoading(true);
      setOnboardingError(null);
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .maybeSingle();

        if (error) throw error;

        if (!data) {
          setProfile(null);
          prefillNamesFromUser(user);
          return;
        }

        const loadedProfile = data as AthleteProfile;
        setProfile(loadedProfile);

        const rows = await fetchAssessments(user.id);
        setActiveTab(rows.length > 0 ? 'history' : 'spat');
      } catch (err: any) {
        console.error('Error loading profile:', err);
        loadedUserIdRef.current = null;
        setAuthError(err?.message || 'Unable to load your athlete profile.');
      } finally {
        setProfileLoading(false);
      }
    },
    [fetchAssessments, prefillNamesFromUser]
  );

  // Check URL for any OAuth callback error params on first load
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

  // Initialize Supabase auth session and listen for auth changes
  useEffect(() => {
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
          await loadUserWorkspace(currentSession.user);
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
        loadUserWorkspace(nextSession.user);
      } else if (event === 'SIGNED_OUT') {
        loadedUserIdRef.current = null;
        setProfile(null);
        setAssessments([]);
        setActiveTab('spat');
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadUserWorkspace]);

  // --- Handlers ---

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthNotice(null);
    setAuthBusy(true);

    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin + '/prg',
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
            emailRedirectTo: window.location.origin + '/prg',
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
      setAuthError(err?.message || 'Authentication failed. Please check your credentials.');
    } finally {
      setAuthBusy(false);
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
    const normalizedCode = inviteCode.trim().toUpperCase();

    if (!cleanFirst || !cleanLast || !cleanPosition || !age) {
      setOnboardingError('Please complete all required fields.');
      return;
    }

    if (!Number.isFinite(parsedAge) || parsedAge < 8 || parsedAge > 80) {
      setOnboardingError('Please enter a valid age.');
      return;
    }

    if (!normalizedCode) {
      setOnboardingError('Please enter your camp invite code.');
      return;
    }

    setOnboardingBusy(true);
    try {
      // Validate invite code against public.cohorts (must match active cohort, default PRG-HP26)
      const { data: cohort, error: cohortError } = await supabase
        .from('cohorts')
        .select('code, is_active')
        .eq('code', normalizedCode)
        .eq('is_active', true)
        .maybeSingle();

      if (cohortError) {
        throw new Error(cohortError.message || 'Unable to verify invite code.');
      }

      if (!cohort) {
        setOnboardingError(
          `Invalid or inactive invite code "${normalizedCode}". Please check your PRG HP Camp code.`
        );
        setOnboardingBusy(false);
        return;
      }

      const { data: createdProfile, error: insertError } = await supabase
        .from('profiles')
        .insert({
          id: session.user.id,
          email: session.user.email ?? '',
          first_name: cleanFirst,
          last_name: cleanLast,
          age: parsedAge,
          position: cleanPosition,
          cohort_code: cohort.code,
          access_tier: 'pilot',
        })
        .select()
        .single();

      if (insertError) {
        throw insertError;
      }

      setProfile(createdProfile as AthleteProfile);
      setActiveTab('spat');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      console.error('Onboarding submission error:', err);
      setOnboardingError(
        err?.message || 'Unable to save your athlete profile. Please try again.'
      );
    } finally {
      setOnboardingBusy(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    setEmail('');
    setPassword('');
    setAuthError(null);
    setAuthNotice(null);
  };

  const handleAssessmentSaved = (record: SpatAssessmentRecord) => {
    setAssessments((prev) => [record, ...prev.filter((item) => item.id !== record.id)]);
  };

  const handleOpenPrgApexPortal = () => {
    if (!profile) return;
    upsertSupabasePrgAthlete(profile);
    navigate(`/portal/${profile.id}`);
  };

  const renderBrandMark = (sizeClass = 'w-10 h-10') =>
    !logoFailed ? (
      <img
        src="/images/logo.png"
        alt="Apex Sports"
        onError={() => setLogoFailed(true)}
        className={`${sizeClass} object-contain`}
      />
    ) : (
      <ApexLogo className={`${sizeClass} text-white`} />
    );

  // --- STATE 1: Initializing ---
  if (authLoading || (session && profileLoading)) {
    return (
      <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center px-4">
        <div className="flex flex-col items-center gap-4">
          {renderBrandMark('w-12 h-12')}
          <div className="w-6 h-6 border-2 border-neutral-800 border-t-white rounded-full animate-spin" />
          <p className="text-[11px] font-mono uppercase tracking-[0.25em] text-neutral-500">
            PRG HP Camp Portal
          </p>
        </div>
      </div>
    );
  }

  // --- STATE 2: Unauthenticated (Sign In / Sign Up) ---
  if (!session) {
    return (
      <div className="min-h-screen bg-black text-white flex flex-col justify-center items-center px-4 py-10 relative overflow-hidden">
        {/* Subtle monochrome ambient lighting */}
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'radial-gradient(circle at 50% 0%, rgba(255,255,255,0.14) 0%, transparent 55%)',
          }}
        />

        <div className="w-full max-w-md relative z-10">
          {/* Header */}
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-neutral-950 border border-neutral-800 mb-5">
              {renderBrandMark('w-10 h-10')}
            </div>
            <p className="text-[11px] font-mono uppercase tracking-[0.28em] text-neutral-400 mb-2">
              Apex Sports
            </p>
            <h1 className="text-3xl font-black tracking-tight text-white">
              PRG HP Camp Portal
            </h1>
            <p className="text-sm text-neutral-400 mt-2">
              Sign in to access your athlete profile and SPAT assessments.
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
              <div className="mb-5 p-3.5 rounded-xl bg-neutral-900 border border-white/25 flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-white shrink-0 mt-0.5" />
                <p className="text-xs text-neutral-200 leading-relaxed">{authError}</p>
              </div>
            )}

            {authNotice && (
              <div className="mb-5 p-3.5 rounded-xl bg-neutral-900 border border-white/30 flex items-start gap-3">
                <CheckCircle className="w-4 h-4 text-white shrink-0 mt-0.5" />
                <p className="text-xs text-neutral-200 leading-relaxed">{authNotice}</p>
              </div>
            )}

            {/* Primary Auth Action: Continue with Google */}
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={authBusy}
              className="w-full py-3.5 px-4 rounded-xl bg-white text-black font-bold text-sm flex items-center justify-center gap-3 hover:bg-neutral-200 active:scale-[0.99] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {authBusy ? (
                <Loader2 className="w-4 h-4 animate-spin text-black" />
              ) : (
                <GoogleMark />
              )}
              <span>Continue with Google</span>
            </button>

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

            {/* Sign In / Create Account Switch */}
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

            {/* Email + Password Form */}
            <form onSubmit={handleEmailAuth} className="space-y-4">
              <div>
                <label
                  htmlFor="prg-email"
                  className="block text-[11px] font-mono uppercase tracking-widest text-neutral-400 mb-1.5"
                >
                  Email
                </label>
                <div className="relative flex items-center bg-black border border-neutral-800 rounded-xl focus-within:border-white transition-colors">
                  <Mail className="w-4 h-4 text-neutral-500 ml-3.5 shrink-0" />
                  <input
                    id="prg-email"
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
                  htmlFor="prg-password"
                  className="block text-[11px] font-mono uppercase tracking-widest text-neutral-400 mb-1.5"
                >
                  Password
                </label>
                <div className="relative flex items-center bg-black border border-neutral-800 rounded-xl focus-within:border-white transition-colors">
                  <Lock className="w-4 h-4 text-neutral-500 ml-3.5 shrink-0" />
                  <input
                    id="prg-password"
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
              </div>

              <button
                type="submit"
                disabled={authBusy}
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
          </div>

          <p className="text-center text-[11px] font-mono uppercase tracking-widest text-neutral-600 mt-6">
            Apex Sports &middot; PRG HP Camp
          </p>
        </div>
      </div>
    );
  }

  // --- STATE 3: First-Time Onboarding (Signed in, no row in public.profiles yet) ---
  if (!profile) {
    return (
      <div className="min-h-screen bg-black text-white flex flex-col justify-center items-center px-4 py-10">
        <div className="w-full max-w-md">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              {renderBrandMark('w-9 h-9')}
              <div>
                <p className="text-[10px] font-mono uppercase tracking-[0.24em] text-neutral-500">
                  PRG HP Camp Portal
                </p>
                <p className="text-xs text-neutral-300 truncate max-w-[200px]">
                  {session.user.email}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-800 text-xs text-neutral-400 hover:text-white hover:border-neutral-600 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>

          <div className="bg-neutral-950 border border-neutral-800 rounded-3xl p-6 sm:p-8 shadow-2xl">
            <div className="mb-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black border border-neutral-800 text-[10px] font-mono uppercase tracking-widest text-neutral-300 mb-3">
                <UserIcon className="w-3 h-3" />
                Athlete Setup
              </div>
              <h1 className="text-2xl font-black tracking-tight text-white">
                Complete Your Profile
              </h1>
              <p className="text-sm text-neutral-400 mt-1">
                Enter your details to join the camp cohort and begin your SPAT assessment.
              </p>
            </div>

            {onboardingError && (
              <div className="mb-5 p-3.5 rounded-xl bg-neutral-900 border border-white/25 flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-white shrink-0 mt-0.5" />
                <p className="text-xs text-neutral-200 leading-relaxed">{onboardingError}</p>
              </div>
            )}

            <form onSubmit={handleOnboardingSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="prg-first-name"
                    className="block text-[11px] font-mono uppercase tracking-widest text-neutral-400 mb-1.5"
                  >
                    First Name
                  </label>
                  <input
                    id="prg-first-name"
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
                    htmlFor="prg-last-name"
                    className="block text-[11px] font-mono uppercase tracking-widest text-neutral-400 mb-1.5"
                  >
                    Last Name
                  </label>
                  <input
                    id="prg-last-name"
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
                    htmlFor="prg-age"
                    className="block text-[11px] font-mono uppercase tracking-widest text-neutral-400 mb-1.5"
                  >
                    Age
                  </label>
                  <input
                    id="prg-age"
                    type="number"
                    inputMode="numeric"
                    min={8}
                    max={80}
                    required
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                    placeholder="17"
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3.5 py-3 text-base sm:text-sm text-white placeholder:text-neutral-600 outline-none focus:border-white transition-colors"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="prg-position"
                    className="block text-[11px] font-mono uppercase tracking-widest text-neutral-400 mb-1.5"
                  >
                    Position
                  </label>
                  <input
                    id="prg-position"
                    type="text"
                    required
                    value={position}
                    onChange={(e) => setPosition(e.target.value)}
                    placeholder="e.g. Fly-half, Striker, Goalkeeper"
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3.5 py-3 text-base sm:text-sm text-white placeholder:text-neutral-600 outline-none focus:border-white transition-colors"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="prg-invite-code"
                  className="block text-[11px] font-mono uppercase tracking-widest text-neutral-400 mb-1.5"
                >
                  Invite Code
                </label>
                <div className="relative flex items-center bg-black border border-neutral-800 rounded-xl focus-within:border-white transition-colors">
                  <ShieldCheck className="w-4 h-4 text-neutral-500 ml-3.5 shrink-0" />
                  <input
                    id="prg-invite-code"
                    type="text"
                    required
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                    placeholder={DEFAULT_INVITE_CODE}
                    className="w-full bg-transparent px-3 py-3 text-base sm:text-sm font-mono uppercase tracking-wider text-white placeholder:text-neutral-600 outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={onboardingBusy}
                className="w-full mt-2 py-3.5 px-4 rounded-xl bg-white text-black font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-neutral-200 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {onboardingBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying & Saving...</span>
                  </>
                ) : (
                  <>
                    <span>Continue to SPAT Assessment</span>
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

  // --- STATE 4: Signed In & Onboarded Portal ---
  const fullName =
    [profile.first_name, profile.last_name].filter(Boolean).join(' ') ||
    profile.email ||
    'Athlete';

  return (
    <div className="min-h-screen bg-black text-white flex flex-col">
      {/* Sticky Monochrome Top Bar */}
      <header className="sticky top-0 z-30 bg-black/95 backdrop-blur-md border-b border-neutral-800">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {renderBrandMark('w-9 h-9 shrink-0')}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-black tracking-tight text-white truncate">
                  PRG HP Camp Portal
                </h1>
                {profile.cohort_code && (
                  <span className="hidden sm:inline-block px-2 py-0.5 rounded bg-neutral-900 border border-neutral-800 text-[10px] font-mono uppercase tracking-wider text-neutral-300">
                    {profile.cohort_code}
                  </span>
                )}
              </div>
              <p className="text-xs text-neutral-400 truncate">
                {fullName}
                {profile.position ? ` · ${profile.position}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleOpenPrgApexPortal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-black text-xs font-bold hover:bg-neutral-200 transition-colors"
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>Apex Portal</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-neutral-950 border border-neutral-800 text-xs font-semibold text-neutral-300 hover:text-white hover:border-neutral-600 transition-colors shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-5xl mx-auto px-4 sm:px-6 border-t border-neutral-900">
          <div className="flex gap-2 py-2.5">
            <button
              type="button"
              onClick={() => setActiveTab('spat')}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all ${
                activeTab === 'spat'
                  ? 'bg-white text-black'
                  : 'bg-neutral-950 border border-neutral-800 text-neutral-400 hover:text-white'
              }`}
            >
              <Activity className="w-4 h-4" />
              <span>SPAT Assessment</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all ${
                activeTab === 'history'
                  ? 'bg-white text-black'
                  : 'bg-neutral-950 border border-neutral-800 text-neutral-400 hover:text-white'
              }`}
            >
              <History className="w-4 h-4" />
              <span>Saved History</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                  activeTab === 'history'
                    ? 'bg-black text-white'
                    : 'bg-neutral-900 text-neutral-300'
                }`}
              >
                {assessments.length}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10">
        {activeTab === 'spat' ? (
          <SpatQuestionnaire
            athleteName={fullName}
            tier={profile.access_tier || 'pilot'}
            athleteId={session.user.id}
            monochrome
            onSaved={handleAssessmentSaved}
            onViewHistory={() => {
              setActiveTab('history');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : (
          <div className="space-y-6">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-widest text-neutral-500">
                Mental Performance Archive
              </p>
              <h2 className="text-2xl sm:text-3xl font-black text-white mt-1">
                SPAT Assessment History
              </h2>
            </div>

            <SpatHistory
              athleteId={session.user.id}
              athleteName={fullName}
              tier={profile.access_tier || 'pilot'}
              assessments={assessments}
              loading={historyLoading}
              error={historyError}
              monochrome
              onStartNew={() => {
                setActiveTab('spat');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onRefresh={() => fetchAssessments(session.user.id)}
            />
          </div>
        )}
      </main>
    </div>
  );
};

export default PrgPortal;
