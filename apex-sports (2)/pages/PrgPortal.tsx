import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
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
  Video,
} from 'lucide-react';
import {
  supabase,
  isSupabaseConfigured,
  supabaseConfigError,
  fetchSpatAssessmentsForAthlete,
  AthleteProfile,
  SpatAssessmentRecord,
  PRIMARY_SPORT_OPTIONS,
  PrimarySport,
  isHockeyGoalkeeper,
  getSportPositionPlaceholder,
  getAssessmentPresetsForSport,
  validateAccessCode,
  isPrgProfile,
  hasPrgCampAccess,
  isCoachOrAdmin,
  PRG_CAMP_ACCESS_CODE,
  readActiveTeamSession,
  signOutAndClearApexCache,
  clearApexCachedStorage,
} from '../lib/supabase';
import { useData } from '../context/DataContext';
import { ApexLogo } from '../components/ApexLogo';
import SpatQuestionnaire from '../components/Mentorship/SpatQuestionnaire';
import SpatHistory from '../components/Mentorship/SpatHistory';
import PrivateVideoLab from '../components/VideoLab/PrivateVideoLab';
import DailyCheckIn from '../components/CheckIn/DailyCheckIn';
import {
  PopiaConsentFields,
  PopiaConsentState,
  isPopiaConsentValid,
  validatePopiaConsent,
  profileNeedsPopiaConsent,
  isMinorAge,
} from '../components/PopiaConsentFields';

const EXAMPLE_ACCESS_CODE = PRG_CAMP_ACCESS_CODE;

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
  const [profileChecked, setProfileChecked] = useState(false);
  const [hasPrgTeamMembership, setHasPrgTeamMembership] = useState<boolean>(
    () => readActiveTeamSession()?.route_override === '/prg'
  );

  // Portal Navigation & SPAT History State
  const [activeTab, setActiveTab] = useState<'checkin' | 'spat' | 'history' | 'videolab'>('spat');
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
  const [primarySport, setPrimarySport] = useState<PrimarySport>('Field Hockey');
  const [position, setPosition] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [popiaConsent, setPopiaConsent] = useState(false);
  const [videoAnalysisConsent, setVideoAnalysisConsent] = useState(false);
  const [guardianName, setGuardianName] = useState('');
  const [parentEmail, setParentEmail] = useState('');
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [onboardingBusy, setOnboardingBusy] = useState(false);
  const [onboardingError, setOnboardingError] = useState<string | null>(null);

  // Existing-profile PRG Camp Access Gate State
  const [unlockCode, setUnlockCode] = useState('');
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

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

        // Also check team_memberships via get_my_teams() so PRG squad members unlock /prg even if cohort_code wasn't backfilled
        let prgMembershipMatch = readActiveTeamSession()?.route_override === '/prg';
        if (!prgMembershipMatch) {
          const { data: myTeams } = await supabase.rpc('get_my_teams');
          if (Array.isArray(myTeams)) {
            prgMembershipMatch = myTeams.some((t: any) => t?.route_override === '/prg');
          }
        }
        setHasPrgTeamMembership(prgMembershipMatch);

        if (!data) {
          setProfile(null);
          prefillNamesFromUser(user);
          return;
        }

        const loadedProfile = data as AthleteProfile;
        setProfile(loadedProfile);

        // Pre-populate consent state in case an existing profile still needs POPIA / minor consent
        setAge(loadedProfile.age != null ? String(loadedProfile.age) : '');
        setPopiaConsent(Boolean(loadedProfile.popia_consent));
        setVideoAnalysisConsent(Boolean(loadedProfile.video_analysis_consent));
        setGuardianName(loadedProfile.guardian_name || '');
        setParentEmail(loadedProfile.parent_email || '');
        setGuardianConsent(Boolean(loadedProfile.guardian_consent));

        const rows = await fetchAssessments(user.id);
        setActiveTab(rows.length > 0 ? 'history' : 'spat');
      } catch (err: any) {
        console.error('Error loading profile:', err);
        loadedUserIdRef.current = null;
        setAuthError(err?.message || 'Unable to load your athlete profile.');
      } finally {
        setProfileChecked(true);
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
        if (currentSession?.user) {
          setProfileLoading(true);
          setSession(currentSession);
          setAuthLoading(false);
          await loadUserWorkspace(currentSession.user);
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
      setSession(nextSession);

      if ((event === 'SIGNED_IN' || event === 'INITIAL_SESSION') && nextSession?.user) {
        setAuthError(null);
        setAuthNotice(null);
        const signedInUser = nextSession.user;
        if (loadedUserIdRef.current !== signedInUser.id) {
          setProfileLoading(true);
          window.setTimeout(() => {
            if (mounted) {
              void loadUserWorkspace(signedInUser);
            }
          }, 0);
        }
      } else if (event === 'SIGNED_OUT') {
        console.warn('[PrgPortal] Supabase auth state changed to SIGNED_OUT');
        clearApexCachedStorage();
        loadedUserIdRef.current = null;
        setProfile(null);
        setProfileChecked(false);
        setHasPrgTeamMembership(false);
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
          redirectTo: `${window.location.origin}/prg`,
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
    const isMinor = Number.isFinite(parsedAge) && parsedAge > 0 && parsedAge < 18;

    if (!cleanFirst || !cleanLast || !age || !primarySport) {
      setOnboardingError('Please complete all required fields.');
      return;
    }

    if (!Number.isFinite(parsedAge) || parsedAge < 8 || parsedAge > 80) {
      setOnboardingError('Please enter a valid age.');
      return;
    }

    if (!popiaConsent) {
      setOnboardingError('Please accept the POPIA data processing consent to continue.');
      return;
    }

    if (isMinor) {
      if (!guardianName.trim() || !parentEmail.trim()) {
        setOnboardingError(
          'Athletes under 18 must provide a Parent/Guardian full name and email address.'
        );
        return;
      }
      if (!guardianConsent) {
        setOnboardingError(
          'Parent/Guardian permission confirmation is required for athletes under 18.'
        );
        return;
      }
    }

    const isStaff = isCoachOrAdmin(null, session.user);

    if (!isStaff && !normalizedCode) {
      setOnboardingError(
        `Please enter your PRG HP Camp access code (${PRG_CAMP_ACCESS_CODE}) to continue.`
      );
      return;
    }

    setOnboardingBusy(true);
    try {
      const codeCheck = await validateAccessCode(normalizedCode, {
        requirePrgCode: !isStaff,
      });
      if (!codeCheck.valid) {
        setOnboardingError(codeCheck.error || 'Invalid access code.');
        setOnboardingBusy(false);
        return;
      }

      const validatedAccessCode = codeCheck.accessCode;
      const resolvedCohortCode = codeCheck.cohortCode;
      const resolvedTier = codeCheck.accessTier;

      const basePayload = {
        id: session.user.id,
        email: session.user.email ?? '',
        first_name: cleanFirst,
        last_name: cleanLast,
        age: parsedAge,
        position: cleanPosition || null,
        cohort_code: resolvedCohortCode,
        access_tier: resolvedTier,
        popia_consent: true,
        popia_consent_at: new Date().toISOString(),
        video_analysis_consent: videoAnalysisConsent,
        guardian_consent: isMinor ? guardianConsent : false,
        guardian_name: isMinor ? guardianName.trim() : null,
        parent_email: isMinor ? parentEmail.trim() : null,
      };

      const extendedPayload = {
        ...basePayload,
        primary_sport: primarySport,
        position_role: cleanPosition || null,
        access_code: validatedAccessCode,
      };

      let { data: createdProfile, error: insertError } = await supabase
        .from('profiles')
        .insert(extendedPayload)
        .select()
        .single();

      // Resilient fallback if the new multi-sport columns haven't been migrated in Supabase yet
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

      if (insertError) {
        throw insertError;
      }

      const hydratedProfile: AthleteProfile = {
        ...(createdProfile as AthleteProfile),
        primary_sport: (createdProfile as AthleteProfile)?.primary_sport ?? primarySport,
        position_role: (createdProfile as AthleteProfile)?.position_role ?? (cleanPosition || null),
        access_code: (createdProfile as AthleteProfile)?.access_code ?? validatedAccessCode,
      };

      setProfile(hydratedProfile);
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
      setProfile(updatedProfile as AthleteProfile);
    } catch (err: any) {
      console.error('Failed to update POPIA consent:', err);
      setOnboardingError(err?.message || 'Unable to save consent. Please try again.');
    } finally {
      setOnboardingBusy(false);
    }
  };

  const handleUnlockPrgAccess = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session?.user || !profile) return;

    setUnlockError(null);
    setUnlockBusy(true);
    try {
      const codeCheck = await validateAccessCode(unlockCode, { requirePrgCode: true });
      if (!codeCheck.valid || !codeCheck.accessCode) {
        setUnlockError(
          codeCheck.error ||
            `Invalid PRG HP Camp access code. Only athletes with ${PRG_CAMP_ACCESS_CODE} can unlock this portal.`
        );
        setUnlockBusy(false);
        return;
      }

      const baseUpdate = {
        cohort_code: codeCheck.cohortCode,
        access_tier: codeCheck.accessTier,
      };
      const extendedUpdate = {
        ...baseUpdate,
        access_code: codeCheck.accessCode,
      };

      let { data: updatedProfile, error: updateError } = await supabase
        .from('profiles')
        .update(extendedUpdate)
        .eq('id', session.user.id)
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
          .eq('id', session.user.id)
          .select()
          .single();
        updatedProfile = retry.data;
        updateError = retry.error;
      }

      if (updateError) throw updateError;

      const hydratedProfile: AthleteProfile = {
        ...(updatedProfile as AthleteProfile),
        access_code: (updatedProfile as AthleteProfile)?.access_code ?? codeCheck.accessCode,
        cohort_code: (updatedProfile as AthleteProfile)?.cohort_code ?? codeCheck.cohortCode,
      };

      setProfile(hydratedProfile);
      setUnlockCode('');
      const rows = await fetchAssessments(session.user.id);
      setActiveTab(rows.length > 0 ? 'history' : 'spat');
    } catch (err: any) {
      console.error('Failed to unlock PRG camp access:', err);
      setUnlockError(err?.message || 'Unable to verify access code. Please try again.');
    } finally {
      setUnlockBusy(false);
    }
  };

  const handleSignOut = async () => {
    await signOutAndClearApexCache();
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

  const renderBrandMark = (sizeClass = 'w-11 h-11') =>
    !logoFailed ? (
      <div
        className={`${sizeClass} rounded-full bg-white overflow-hidden border-2 border-[#ceb888]/70 shadow-lg flex items-center justify-center p-1 shrink-0`}
      >
        <img
          src="/images/prg-logo.png"
          alt="PRG Logo"
          onError={() => setLogoFailed(true)}
          className="w-full h-full object-contain"
        />
      </div>
    ) : (
      <div
        className={`${sizeClass} rounded-full bg-[#162447] overflow-hidden border-2 border-[#ceb888]/70 shadow-lg flex items-center justify-center p-2 shrink-0`}
      >
        <ApexLogo className="w-full h-full text-white" />
      </div>
    );

  const prgPageBg =
    'bg-gradient-to-br from-[#0e1a36] via-[#142347] to-[#1e1020] text-white';

  // --- STATE 1: Initializing (Wait while authLoading or profileLoading before rendering consent/login) ---
  if (authLoading || (session && (profileLoading || !profileChecked))) {
    return (
      <div className={`min-h-screen ${prgPageBg} flex flex-col items-center justify-center px-4`}>
        <div className="flex flex-col items-center gap-4">
          {renderBrandMark('w-12 h-12')}
          <div className="w-6 h-6 border-2 border-[#ceb888]/30 border-t-[#ceb888] rounded-full animate-spin" />
          <p className="text-[11px] font-mono uppercase tracking-[0.25em] text-[#ceb888]">
            PRG HP Camp Portal
          </p>
        </div>
      </div>
    );
  }

  // --- STATE 2: Unauthenticated (Sign In / Sign Up) ---
  if (!session) {
    return (
      <div className={`min-h-screen ${prgPageBg} flex flex-col justify-center items-center px-4 py-10 relative overflow-hidden`}>
        {/* PRG Maroon & Gold Ambient Lighting */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(circle at 85% 10%, rgba(128, 0, 0, 0.34) 0%, transparent 45%), radial-gradient(circle at 15% 85%, rgba(206, 184, 136, 0.16) 0%, transparent 45%)',
          }}
        />

        <div className="w-full max-w-md relative z-10">
          {/* Header */}
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center mb-5">
              {renderBrandMark('w-20 h-20')}
            </div>
            <p className="text-[11px] font-mono uppercase tracking-[0.28em] text-[#ceb888] mb-2">
              Apex Sports &middot; Paul Roos Gymnasium
            </p>
            <h1 className="text-3xl font-black tracking-tight text-white">
              PRG HP Camp Portal
            </h1>
            <p className="text-sm text-slate-300 mt-2">
              Sign in to access your athlete profile and SPAT assessments.
            </p>
          </div>

          {/* Auth Card */}
          <div className="bg-[#162447]/90 backdrop-blur-md border border-[#ceb888]/25 rounded-3xl p-6 sm:p-8 shadow-2xl">
            {!isSupabaseConfigured && (
              <div className="mb-5 p-3.5 rounded-xl bg-[#2a121b] border border-[#800000] flex items-start gap-3 text-xs text-slate-200">
                <AlertCircle className="w-4 h-4 text-[#ceb888] shrink-0 mt-0.5" />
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
              <div className="mb-5 p-3.5 rounded-xl bg-[#2a121b] border border-[#800000] flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-[#ceb888] shrink-0 mt-0.5" />
                <p className="text-xs text-slate-100 leading-relaxed">{authError}</p>
              </div>
            )}

            {authNotice && (
              <div className="mb-5 p-3.5 rounded-xl bg-[#0e1935] border border-[#ceb888]/40 flex items-start gap-3">
                <CheckCircle className="w-4 h-4 text-[#ceb888] shrink-0 mt-0.5" />
                <p className="text-xs text-slate-100 leading-relaxed">{authNotice}</p>
              </div>
            )}

            {/* Primary Auth Action: Continue with Google */}
            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={authBusy}
              className="w-full py-3.5 px-4 rounded-xl bg-white text-[#0d1730] font-bold text-sm flex items-center justify-center gap-3 hover:bg-[#f5efe0] active:scale-[0.99] transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md"
            >
              {authBusy ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#0d1730]" />
              ) : (
                <GoogleMark />
              )}
              <span>Continue with Google</span>
            </button>

            {/* Divider */}
            <div className="relative my-6">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[#ceb888]/20" />
              </div>
              <div className="relative flex justify-center">
                <span className="bg-[#162447] px-3 text-[11px] font-mono uppercase tracking-widest text-[#ceb888]/80">
                  or with email
                </span>
              </div>
            </div>

            {/* Sign In / Create Account Switch */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0e1935] border border-[#ceb888]/20 mb-5">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signin');
                  setAuthError(null);
                  setAuthNotice(null);
                }}
                className={`py-2 rounded-lg text-xs font-bold uppercase tracking-wider transition-all ${
                  authMode === 'signin'
                    ? 'bg-[#800000] text-[#ceb888] border border-[#ceb888]/30'
                    : 'text-slate-300 hover:text-white'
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
                    ? 'bg-[#800000] text-[#ceb888] border border-[#ceb888]/30'
                    : 'text-slate-300 hover:text-white'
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
                  className="block text-[11px] font-mono uppercase tracking-widest text-[#ceb888] mb-1.5"
                >
                  Email
                </label>
                <div className="relative flex items-center bg-[#0e1935] border border-[#ceb888]/25 rounded-xl focus-within:border-[#ceb888] transition-colors">
                  <Mail className="w-4 h-4 text-[#ceb888]/70 ml-3.5 shrink-0" />
                  <input
                    id="prg-email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="athlete@example.com"
                    className="w-full bg-transparent px-3 py-3 text-base sm:text-sm text-white placeholder:text-slate-400/60 outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="prg-password"
                  className="block text-[11px] font-mono uppercase tracking-widest text-[#ceb888] mb-1.5"
                >
                  Password
                </label>
                <div className="relative flex items-center bg-[#0e1935] border border-[#ceb888]/25 rounded-xl focus-within:border-[#ceb888] transition-colors">
                  <Lock className="w-4 h-4 text-[#ceb888]/70 ml-3.5 shrink-0" />
                  <input
                    id="prg-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={authMode === 'signin' ? 'current-password' : 'new-password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={authMode === 'signup' ? 'Min. 6 characters' : 'Enter password'}
                    className="w-full bg-transparent px-3 py-3 text-base sm:text-sm text-white placeholder:text-slate-400/60 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="pr-3.5 text-slate-400 hover:text-[#ceb888] transition-colors"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-3.5 px-4 rounded-xl bg-[#800000] border border-[#ceb888]/40 text-white font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-[#9b1c1c] transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-[#800000]/25"
              >
                {authBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Please wait...</span>
                  </>
                ) : (
                  <>
                    <span>{authMode === 'signin' ? 'Sign In with Email' : 'Create Account'}</span>
                    <ArrowRight className="w-4 h-4 text-[#ceb888]" />
                  </>
                )}
              </button>
            </form>
          </div>

          <p className="text-center text-[11px] font-mono uppercase tracking-widest text-[#ceb888]/60 mt-6">
            Apex Sports &middot; PRG HP Camp
          </p>
        </div>
      </div>
    );
  }

  // --- STATE 3: First-Time Onboarding (Signed in, no row in public.profiles yet) ---
  if (!profile) {
    return (
      <div className={`min-h-screen ${prgPageBg} flex flex-col justify-center items-center px-4 py-10 relative overflow-hidden`}>
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(circle at 85% 10%, rgba(128, 0, 0, 0.3) 0%, transparent 45%), radial-gradient(circle at 15% 85%, rgba(206, 184, 136, 0.14) 0%, transparent 45%)',
          }}
        />
        <div className="w-full max-w-md relative z-10">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              {renderBrandMark('w-9 h-9')}
              <div>
                <p className="text-[10px] font-mono uppercase tracking-[0.24em] text-[#ceb888]">
                  PRG HP Camp Portal
                </p>
                <p className="text-xs text-slate-300 truncate max-w-[200px]">
                  {session.user.email}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#162447] border border-[#ceb888]/25 text-xs text-slate-200 hover:text-white hover:border-[#ceb888] transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>

          <div className="bg-[#162447]/90 backdrop-blur-md border border-[#ceb888]/25 rounded-3xl p-6 sm:p-8 shadow-2xl">
            <div className="mb-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0e1935] border border-[#ceb888]/30 text-[10px] font-mono uppercase tracking-widest text-[#ceb888] mb-3">
                <UserIcon className="w-3 h-3" />
                Athlete Setup
              </div>
              <h1 className="text-2xl font-black tracking-tight text-white">
                Complete Your Profile
              </h1>
              <p className="text-sm text-slate-300 mt-1">
                Set up your sport profile and optional club or camp code to enter the portal.
              </p>
            </div>

            {onboardingError && (
              <div className="mb-5 p-3.5 rounded-xl bg-[#2a121b] border border-[#800000] flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-[#ceb888] shrink-0 mt-0.5" />
                <p className="text-xs text-slate-100 leading-relaxed">{onboardingError}</p>
              </div>
            )}

            <form onSubmit={handleOnboardingSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="prg-first-name"
                    className="block text-[11px] font-mono uppercase tracking-widest text-[#ceb888] mb-1.5"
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
                    className="w-full bg-[#0e1935] border border-[#ceb888]/25 rounded-xl px-3.5 py-3 text-base sm:text-sm text-white placeholder:text-slate-400/60 outline-none focus:border-[#ceb888] transition-colors"
                  />
                </div>
                <div>
                  <label
                    htmlFor="prg-last-name"
                    className="block text-[11px] font-mono uppercase tracking-widest text-[#ceb888] mb-1.5"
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
                    className="w-full bg-[#0e1935] border border-[#ceb888]/25 rounded-xl px-3.5 py-3 text-base sm:text-sm text-white placeholder:text-slate-400/60 outline-none focus:border-[#ceb888] transition-colors"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="prg-age"
                    className="block text-[11px] font-mono uppercase tracking-widest text-[#ceb888] mb-1.5"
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
                    className="w-full bg-[#0e1935] border border-[#ceb888]/25 rounded-xl px-3.5 py-3 text-base sm:text-sm text-white placeholder:text-slate-400/60 outline-none focus:border-[#ceb888] transition-colors"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="prg-primary-sport"
                    className="block text-[11px] font-mono uppercase tracking-widest text-[#ceb888] mb-1.5"
                  >
                    Primary Sport
                  </label>
                  <select
                    id="prg-primary-sport"
                    required
                    value={primarySport}
                    onChange={(e) => setPrimarySport(e.target.value as PrimarySport)}
                    className="w-full bg-[#0e1935] border border-[#ceb888]/25 rounded-xl px-3.5 py-3 text-base sm:text-sm text-white outline-none focus:border-[#ceb888] transition-colors"
                  >
                    {PRIMARY_SPORT_OPTIONS.map((sportOption) => (
                      <option
                        key={sportOption}
                        value={sportOption}
                        className="bg-[#0e1935] text-white"
                      >
                        {sportOption}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="prg-position"
                  className="block text-[11px] font-mono uppercase tracking-widest text-[#ceb888] mb-1.5"
                >
                  Position / Specialty{' '}
                  <span className="text-slate-400 normal-case tracking-normal">(Optional)</span>
                </label>
                <input
                  id="prg-position"
                  type="text"
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                  placeholder={getSportPositionPlaceholder(primarySport)}
                  className="w-full bg-[#0e1935] border border-[#ceb888]/25 rounded-xl px-3.5 py-3 text-base sm:text-sm text-white placeholder:text-slate-400/60 outline-none focus:border-[#ceb888] transition-colors"
                />
                {primarySport === 'Field Hockey' && (
                  <p className="text-[11px] text-slate-400 mt-1.5">
                    Field Hockey Goalkeepers: enter <span className="text-slate-200 font-semibold">Goalkeeper</span> to unlock GK-specific Video Lab presets and Apex Membership eligibility.
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="prg-invite-code"
                  className="block text-[11px] font-mono uppercase tracking-widest text-[#ceb888] mb-1.5"
                >
                  PRG Camp Access Code{' '}
                  {isCoachOrAdmin(null, session.user) ? (
                    <span className="text-slate-400 normal-case tracking-normal">(Optional for Coach/Admin)</span>
                  ) : (
                    <span className="text-slate-300 normal-case tracking-normal">(Required)</span>
                  )}
                </label>
                <div className="relative flex items-center bg-[#0e1935] border border-[#ceb888]/25 rounded-xl focus-within:border-[#ceb888] transition-colors">
                  <ShieldCheck className="w-4 h-4 text-[#ceb888] ml-3.5 shrink-0" />
                  <input
                    id="prg-invite-code"
                    type="text"
                    required={!isCoachOrAdmin(null, session.user)}
                    value={inviteCode}
                    onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                    placeholder={EXAMPLE_ACCESS_CODE}
                    className="w-full bg-transparent px-3 py-3 text-base sm:text-sm font-mono uppercase tracking-wider text-white placeholder:text-slate-400/60 outline-none"
                  />
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5">
                  Enter your PRG HP Camp cohort code to unlock this portal. Not in the PRG camp?{' '}
                  <Link to="/portal" className="text-[#ceb888] underline underline-offset-4 hover:text-white">
                    Use the standard Athlete Portal
                  </Link>
                  .
                </p>
              </div>

              {/* POPIA & Minor Consent Gate */}
              <div className="pt-2 border-t border-[#ceb888]/20 space-y-3">
                <p className="text-[11px] font-mono uppercase tracking-widest text-[#ceb888]">
                  POPIA &amp; Data Consent
                </p>

                <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#0e1935]/90 border border-[#ceb888]/20 cursor-pointer hover:border-[#ceb888]/45 transition-colors">
                  <input
                    type="checkbox"
                    required
                    checked={popiaConsent}
                    onChange={(e) => setPopiaConsent(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#800000] rounded shrink-0"
                  />
                  <span className="text-xs text-slate-200 leading-relaxed">
                    <span className="text-[#ceb888] font-bold">Required:</span> I consent to Apex Sports processing my personal and performance data in accordance with POPIA (Protection of Personal Information Act) for coaching and assessment purposes.{' '}
                    <Link
                      to="/privacy"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#ceb888] underline underline-offset-4 hover:text-white font-semibold"
                    >
                      Read Privacy Policy
                    </Link>
                  </span>
                </label>

                <label className="flex items-start gap-3 p-3.5 rounded-xl bg-[#0e1935]/90 border border-[#ceb888]/20 cursor-pointer hover:border-[#ceb888]/45 transition-colors">
                  <input
                    type="checkbox"
                    checked={videoAnalysisConsent}
                    onChange={(e) => setVideoAnalysisConsent(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#800000] rounded shrink-0"
                  />
                  <span className="text-xs text-slate-200 leading-relaxed">
                    <span className="text-[#ceb888] font-bold">Required for Video Lab:</span> I consent to uploading and storing video footage securely for biomechanical / markerless screening analysis.
                  </span>
                </label>

                {age !== '' && Number(age) > 0 && Number(age) < 18 && (
                  <div className="p-4 rounded-2xl bg-[#1f1325]/90 border border-[#ceb888]/35 space-y-3.5">
                    <div>
                      <p className="text-[11px] font-mono uppercase tracking-widest text-[#ceb888]">
                        Minor Athlete &middot; Parent / Guardian Consent Required
                      </p>
                      <p className="text-xs text-slate-300 mt-1">
                        Because you are under 18, POPIA requires parent or legal guardian details and permission.
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor="prg-guardian-name"
                        className="block text-[11px] font-mono uppercase tracking-widest text-[#ceb888] mb-1.5"
                      >
                        Parent / Guardian Full Name
                      </label>
                      <input
                        id="prg-guardian-name"
                        type="text"
                        required
                        value={guardianName}
                        onChange={(e) => setGuardianName(e.target.value)}
                        placeholder="Full name of parent or guardian"
                        className="w-full bg-[#0e1935] border border-[#ceb888]/25 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-white placeholder:text-slate-400/60 outline-none focus:border-[#ceb888] transition-colors"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="prg-parent-email"
                        className="block text-[11px] font-mono uppercase tracking-widest text-[#ceb888] mb-1.5"
                      >
                        Parent / Guardian Email
                      </label>
                      <input
                        id="prg-parent-email"
                        type="email"
                        required
                        value={parentEmail}
                        onChange={(e) => setParentEmail(e.target.value)}
                        placeholder="parent@example.com"
                        className="w-full bg-[#0e1935] border border-[#ceb888]/25 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-white placeholder:text-slate-400/60 outline-none focus:border-[#ceb888] transition-colors"
                      />
                    </div>

                    <label className="flex items-start gap-3 p-3 rounded-xl bg-[#0e1935]/90 border border-[#ceb888]/25 cursor-pointer">
                      <input
                        type="checkbox"
                        required
                        checked={guardianConsent}
                        onChange={(e) => setGuardianConsent(e.target.checked)}
                        className="mt-0.5 w-4 h-4 accent-[#800000] rounded shrink-0"
                      />
                      <span className="text-xs text-slate-200 leading-relaxed">
                        <span className="text-[#ceb888] font-bold">Required:</span> I confirm that my parent or legal guardian has granted permission for Apex Sports to process my coaching, assessment, and video data under POPIA.
                      </span>
                    </label>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={
                  onboardingBusy ||
                  !popiaConsent ||
                  (age !== '' &&
                    Number(age) > 0 &&
                    Number(age) < 18 &&
                    (!guardianName.trim() || !parentEmail.trim() || !guardianConsent))
                }
                className="w-full mt-2 py-3.5 px-4 rounded-xl bg-[#800000] border border-[#ceb888]/45 text-white font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-[#9b1c1c] transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-[#800000]/25"
              >
                {onboardingBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying & Saving...</span>
                  </>
                ) : (
                  <>
                    <span>Continue to SPAT Assessment</span>
                    <ArrowRight className="w-4 h-4 text-[#ceb888]" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // --- STATE 3B: Existing Profile Missing POPIA / Age / Minor Guardian Consent ---
  if (profileNeedsPopiaConsent(profile)) {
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
      <div className={`min-h-screen ${prgPageBg} flex flex-col justify-center items-center px-4 py-10 relative overflow-hidden`}>
        <div className="w-full max-w-md relative z-10">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              {renderBrandMark('w-9 h-9')}
              <div>
                <p className="text-[10px] font-mono uppercase tracking-[0.24em] text-[#ceb888]">
                  PRG HP Camp Portal
                </p>
                <p className="text-xs text-slate-300 truncate max-w-[200px]">
                  {session.user.email}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#162447] border border-[#ceb888]/25 text-xs text-slate-200 hover:text-white hover:border-[#ceb888] transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>

          <div className="bg-[#162447]/90 backdrop-blur-md border border-[#ceb888]/25 rounded-3xl p-6 sm:p-8 shadow-2xl">
            <div className="mb-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0e1935] border border-[#ceb888]/30 text-[10px] font-mono uppercase tracking-widest text-[#ceb888] mb-3">
                <ShieldCheck className="w-3 h-3" />
                POPIA Compliance Update
              </div>
              <h1 className="text-2xl font-black tracking-tight text-white">
                Confirm Your Consent
              </h1>
              <p className="text-sm text-slate-300 mt-1">
                Before continuing to your portal, please confirm your age and POPIA data consent.
              </p>
            </div>

            {onboardingError && (
              <div className="mb-5 p-3.5 rounded-xl bg-[#2a121b] border border-[#800000] flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-[#ceb888] shrink-0 mt-0.5" />
                <p className="text-xs text-slate-100 leading-relaxed">{onboardingError}</p>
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
                theme="prg"
                idPrefix="prg-existing"
              />

              <button
                type="submit"
                disabled={onboardingBusy || !consentValid}
                className="w-full mt-2 py-3.5 px-4 rounded-xl bg-[#800000] border border-[#ceb888]/45 text-white font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-[#9b1c1c] transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-[#800000]/25"
              >
                {onboardingBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Saving Consent...</span>
                  </>
                ) : (
                  <>
                    <span>Save &amp; Continue to Portal</span>
                    <ArrowRight className="w-4 h-4 text-[#ceb888]" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // --- STATE 3C: PRG HP Camp Access Code Gate (Signed-in athlete without PRGHPCAMP2027 / PRG team membership and not Coach/Admin) ---
  if (!hasPrgTeamMembership && !hasPrgCampAccess(profile, session.user)) {
    return (
      <div className={`min-h-screen ${prgPageBg} flex flex-col justify-center items-center px-4 py-10 relative overflow-hidden`}>
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(circle at 85% 10%, rgba(128, 0, 0, 0.3) 0%, transparent 45%), radial-gradient(circle at 15% 85%, rgba(206, 184, 136, 0.14) 0%, transparent 45%)',
          }}
        />
        <div className="w-full max-w-md relative z-10">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-3">
              {renderBrandMark('w-9 h-9')}
              <div>
                <p className="text-[10px] font-mono uppercase tracking-[0.24em] text-[#ceb888]">
                  PRG HP Camp Portal
                </p>
                <p className="text-xs text-slate-300 truncate max-w-[200px]">
                  {session.user.email}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#162447] border border-[#ceb888]/25 text-xs text-slate-200 hover:text-white hover:border-[#ceb888] transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>

          <div className="bg-[#162447]/90 backdrop-blur-md border border-[#ceb888]/25 rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0e1935] border border-[#ceb888]/30 text-[10px] font-mono uppercase tracking-widest text-[#ceb888] mb-3">
                <Lock className="w-3 h-3" />
                Cohort Access Required
              </div>
              <h1 className="text-2xl font-black tracking-tight text-white">
                PRG HP Camp Gate
              </h1>
              <p className="text-sm text-slate-300 mt-1 leading-relaxed">
                This portal is reserved for Paul Roos Gymnasium HP Camp athletes. Enter your camp access code below to unlock it, or return to the standard Apex Athlete Portal.
              </p>
            </div>

            {unlockError && (
              <div className="p-3.5 rounded-xl bg-[#2a121b] border border-[#800000] flex items-start gap-3">
                <AlertCircle className="w-4 h-4 text-[#ceb888] shrink-0 mt-0.5" />
                <p className="text-xs text-slate-100 leading-relaxed">{unlockError}</p>
              </div>
            )}

            <form onSubmit={handleUnlockPrgAccess} className="space-y-4">
              <div>
                <label
                  htmlFor="prg-unlock-code"
                  className="block text-[11px] font-mono uppercase tracking-widest text-[#ceb888] mb-1.5"
                >
                  PRG Camp Access Code
                </label>
                <div className="relative flex items-center bg-[#0e1935] border border-[#ceb888]/25 rounded-xl focus-within:border-[#ceb888] transition-colors">
                  <ShieldCheck className="w-4 h-4 text-[#ceb888] ml-3.5 shrink-0" />
                  <input
                    id="prg-unlock-code"
                    type="text"
                    required
                    value={unlockCode}
                    onChange={(e) => setUnlockCode(e.target.value.toUpperCase())}
                    placeholder="Enter cohort code"
                    className="w-full bg-transparent px-3 py-3 text-base sm:text-sm font-mono uppercase tracking-wider text-white placeholder:text-slate-400/60 outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={unlockBusy || !unlockCode.trim()}
                className="w-full py-3.5 px-4 rounded-xl bg-[#800000] border border-[#ceb888]/45 text-white font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 hover:bg-[#9b1c1c] transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-[#800000]/25"
              >
                {unlockBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying Code...</span>
                  </>
                ) : (
                  <>
                    <span>Unlock PRG Camp Portal</span>
                    <ArrowRight className="w-4 h-4 text-[#ceb888]" />
                  </>
                )}
              </button>
            </form>

            <div className="pt-4 border-t border-[#ceb888]/20">
              <button
                type="button"
                onClick={handleOpenPrgApexPortal}
                className="w-full py-3 px-4 rounded-xl bg-[#0e1935] border border-[#ceb888]/25 text-slate-200 hover:text-white hover:border-[#ceb888] text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-colors"
              >
                <LayoutDashboard className="w-4 h-4 text-[#ceb888]" />
                <span>Go to Standard Athlete Portal</span>
              </button>
            </div>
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
  const resolvedCode = (profile.access_code || profile.cohort_code || '').trim();
  const isPrgCohort = isPrgProfile(profile);
  const resolvedSport = profile.primary_sport || 'Field Hockey';
  const resolvedRole = profile.position_role || profile.position || '';
  const gkEligible = isHockeyGoalkeeper(profile);
  const sportAssessments = getAssessmentPresetsForSport(resolvedSport).filter(
    (preset) => preset !== 'Other'
  );
  const eligiblePackages: { name: string; detail: string; to: string; badge: string }[] = [];

  return (
    <div className={`min-h-screen ${prgPageBg} flex flex-col relative`}>
      {/* Sticky PRG Navy / Maroon / Gold Top Bar */}
      <header className="sticky top-0 z-30 bg-[#0f1b38]/95 backdrop-blur-md border-b border-[#ceb888]/25">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {renderBrandMark('w-9 h-9 shrink-0')}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-sm sm:text-base font-black tracking-tight text-white truncate">
                  PRG HP Camp Portal
                </h1>
                {resolvedCode ? (
                  <span className="hidden sm:inline-block px-2 py-0.5 rounded bg-[#800000]/80 border border-[#ceb888]/40 text-[10px] font-mono uppercase tracking-wider text-[#ceb888]">
                    {resolvedCode}
                  </span>
                ) : (
                  !isPrgCohort && (
                    <span className="hidden sm:inline-block px-2 py-0.5 rounded bg-[#800000]/80 border border-[#ceb888]/40 text-[10px] font-mono uppercase tracking-wider text-[#ceb888]">
                      Coach / Admin
                    </span>
                  )
                )}
                {profile.primary_sport && (
                  <span className="hidden md:inline-block px-2 py-0.5 rounded bg-[#0e1935] border border-[#ceb888]/25 text-[10px] font-mono uppercase tracking-wider text-slate-200">
                    {profile.primary_sport}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300 truncate">
                {fullName}
                {profile.primary_sport ? ` · ${profile.primary_sport}` : ''}
                {resolvedRole ? ` · ${resolvedRole}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleOpenPrgApexPortal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#ceb888] text-[#0d1730] text-xs font-bold hover:bg-[#decba0] transition-colors shadow-sm"
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>Apex Portal</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#162447] border border-[#ceb888]/25 text-xs font-semibold text-slate-200 hover:text-white hover:border-[#ceb888] transition-colors shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="max-w-5xl mx-auto px-4 sm:px-6 border-t border-[#ceb888]/15">
          <div className="flex gap-2 py-2.5 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('checkin')}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider whitespace-nowrap transition-all ${
                activeTab === 'checkin'
                  ? 'bg-[#800000] text-[#ceb888] border border-[#ceb888]/45 shadow-md'
                  : 'bg-[#162447]/80 border border-[#ceb888]/20 text-slate-300 hover:text-white hover:border-[#ceb888]/40'
              }`}
            >
              <CheckCircle className="w-4 h-4" />
              <span>Daily Check-In</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('spat')}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider whitespace-nowrap transition-all ${
                activeTab === 'spat'
                  ? 'bg-[#800000] text-[#ceb888] border border-[#ceb888]/45 shadow-md'
                  : 'bg-[#162447]/80 border border-[#ceb888]/20 text-slate-300 hover:text-white hover:border-[#ceb888]/40'
              }`}
            >
              <Activity className="w-4 h-4" />
              <span>SPAT</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider whitespace-nowrap transition-all ${
                activeTab === 'history'
                  ? 'bg-[#800000] text-[#ceb888] border border-[#ceb888]/45 shadow-md'
                  : 'bg-[#162447]/80 border border-[#ceb888]/20 text-slate-300 hover:text-white hover:border-[#ceb888]/40'
              }`}
            >
              <History className="w-4 h-4" />
              <span>History</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                  activeTab === 'history'
                    ? 'bg-[#ceb888] text-[#0d1730] font-bold'
                    : 'bg-[#0e1935] text-[#ceb888]'
                }`}
              >
                {assessments.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('videolab')}
              className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider whitespace-nowrap transition-all ${
                activeTab === 'videolab'
                  ? 'bg-[#800000] text-[#ceb888] border border-[#ceb888]/45 shadow-md'
                  : 'bg-[#162447]/80 border border-[#ceb888]/20 text-slate-300 hover:text-white hover:border-[#ceb888]/40'
              }`}
            >
              <Video className="w-4 h-4" />
              <span>Video Lab</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        {/* Sport-Filtered Assessment & Eligibility Strip */}
        <section className="rounded-2xl bg-[#162447]/70 border border-[#ceb888]/20 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-mono uppercase tracking-widest text-[#ceb888]">
                {resolvedSport} Pathway{resolvedRole ? ` · ${resolvedRole}` : ''}
              </p>
              <p className="text-xs text-slate-300 mt-0.5">
                Recommended assessments for your sport profile (Video Lab defaults pre-selected).
              </p>
            </div>
            {gkEligible && (
              <span className="px-2.5 py-1 rounded-full bg-[#800000]/80 border border-[#ceb888]/45 text-[10px] font-mono uppercase tracking-wider text-[#ceb888]">
                Hockey GK Pathway
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('spat')}
              className="px-3 py-1.5 rounded-lg bg-[#0e1935] border border-[#ceb888]/30 text-[11px] font-semibold text-white hover:border-[#ceb888] transition-colors"
            >
              SPAT Mental Profile
            </button>
            {sportAssessments.slice(0, 4).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setActiveTab('videolab')}
                className="px-3 py-1.5 rounded-lg bg-[#0e1935] border border-[#ceb888]/20 text-[11px] font-medium text-slate-200 hover:text-white hover:border-[#ceb888]/60 transition-colors"
              >
                Video Lab: {preset}
              </button>
            ))}
          </div>

          {eligiblePackages.length > 0 && (
            <div className="pt-3 border-t border-[#ceb888]/15 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {eligiblePackages.map((pkg) => (
                <Link
                  key={pkg.name}
                  to={pkg.to}
                  className="p-3 rounded-xl bg-[#0e1935]/90 border border-[#ceb888]/20 hover:border-[#ceb888]/60 transition-colors flex flex-col justify-between gap-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">{pkg.name}</span>
                    <span className="px-1.5 py-0.5 rounded bg-[#162447] text-[9px] font-mono uppercase text-[#ceb888] shrink-0">
                      {pkg.badge}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug">{pkg.detail}</p>
                </Link>
              ))}
            </div>
          )}
        </section>

        {activeTab === 'checkin' ? (
          <DailyCheckIn athleteId={session.user.id} prgTheme />
        ) : activeTab === 'spat' ? (
          <SpatQuestionnaire
            athleteName={fullName}
            tier={profile.access_tier || 'pilot'}
            athleteId={session.user.id}
            prgTheme
            onSaved={handleAssessmentSaved}
            onViewHistory={() => {
              setActiveTab('history');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        ) : activeTab === 'videolab' ? (
          <PrivateVideoLab
            athleteId={session.user.id}
            prgTheme
            defaultSport={profile.primary_sport}
            defaultPositionRole={profile.position_role || profile.position}
            initialVideoConsent={profile.video_analysis_consent}
            onConsentUpdated={(consented) =>
              setProfile((prev) =>
                prev ? { ...prev, video_analysis_consent: consented } : prev
              )
            }
          />
        ) : (
          <div className="space-y-6">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-widest text-[#ceb888]">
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
              prgTheme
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
