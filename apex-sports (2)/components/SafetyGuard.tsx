import React, { useEffect, useState } from 'react';
import { ShieldAlert, FileSignature, Lock, ShieldCheck, Loader2, AlertCircle } from 'lucide-react';
import { AthleteData } from '../utils/dataEngine';
import { supabase, isSupabaseConfigured, AthleteProfile } from '../lib/supabase';
import {
  PopiaConsentFields,
  PopiaConsentState,
  INITIAL_POPIA_CONSENT,
  isPopiaConsentValid,
  validatePopiaConsent,
  profileNeedsPopiaConsent,
  isMinorAge,
} from './PopiaConsentFields';

interface SafetyGuardProps {
  athlete: AthleteData;
  children: React.ReactNode;
}

const SafetyGuard: React.FC<SafetyGuardProps> = ({ athlete, children }) => {
  const [supabaseUserId, setSupabaseUserId] = useState<string | null>(null);
  const [profile, setProfile] = useState<AthleteProfile | null>(null);
  const [checkingConsent, setCheckingConsent] = useState<boolean>(isSupabaseConfigured);
  const [consentState, setConsentState] = useState<PopiaConsentState>(INITIAL_POPIA_CONSENT);
  const [savingConsent, setSavingConsent] = useState(false);
  const [consentError, setConsentError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setCheckingConsent(false);
      return;
    }

    let active = true;
    const loadConsent = async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!session?.user || !active) {
          if (active) setCheckingConsent(false);
          return;
        }

        setSupabaseUserId(session.user.id);

        const { data } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', session.user.id)
          .maybeSingle();

        if (!active) return;

        if (data) {
          const loaded = data as AthleteProfile;
          setProfile(loaded);
          setConsentState({
            age: loaded.age != null ? String(loaded.age) : '',
            popiaConsent: Boolean(loaded.popia_consent),
            videoAnalysisConsent: Boolean(loaded.video_analysis_consent),
            guardianName: loaded.guardian_name || '',
            parentEmail: loaded.parent_email || '',
            guardianConsent: Boolean(loaded.guardian_consent),
          });
        }
      } catch (err) {
        console.error('SafetyGuard consent lookup failed:', err);
      } finally {
        if (active) setCheckingConsent(false);
      }
    };

    loadConsent();
    return () => {
      active = false;
    };
  }, [athlete.id]);

  const handleSaveSupabaseConsent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabaseUserId || savingConsent) return;

    setConsentError(null);
    const err = validatePopiaConsent(consentState, { requireAge: true });
    if (err) {
      setConsentError(err);
      return;
    }

    const parsedAge = Number(consentState.age);
    const minor = isMinorAge(parsedAge);

    setSavingConsent(true);
    try {
      const { data: updated, error } = await supabase
        .from('profiles')
        .update({
          age: parsedAge,
          popia_consent: true,
          popia_consent_at: new Date().toISOString(),
          video_analysis_consent: consentState.videoAnalysisConsent,
          guardian_consent: minor ? consentState.guardianConsent : false,
          guardian_name: minor ? consentState.guardianName.trim() : null,
          parent_email: minor ? consentState.parentEmail.trim() : null,
        })
        .eq('id', supabaseUserId)
        .select()
        .single();

      if (error) throw error;
      setProfile(updated as AthleteProfile);
    } catch (saveErr: any) {
      console.error('Failed to save POPIA consent in SafetyGuard:', saveErr);
      setConsentError(saveErr?.message || 'Unable to save consent. Please try again.');
    } finally {
      setSavingConsent(false);
    }
  };

  // 1. Payment Gate (Highest Priority)
  // v17.2: Check Account Active status (Permissive by default)
  // Only block if explicitly 'NO' or 'FALSE'
  const status = (athlete.accountActive || '').trim().toUpperCase();
  const isBlocked = status === 'NO' || status === 'FALSE';

  if (isBlocked) {
    return (
      <div className="fixed inset-0 z-50 bg-black/95 flex flex-col items-center justify-center p-6 text-center">
        <div className="bg-neutral-900 border border-neutral-800 rounded-3xl p-12 max-w-lg">
          <div className="w-20 h-20 bg-neutral-800 rounded-full flex items-center justify-center mx-auto mb-6">
            <Lock className="w-10 h-10 text-red-500" />
          </div>
          <h1 className="text-3xl font-black text-white mb-4">Account Inactive</h1>
          <p className="text-gray-400 mb-8">
            Your account is currently inactive. To restore access to the APEX Athlete Portal, please complete your subscription payment.
          </p>
          <a
            href="mailto:admin@apexsports.co.za?subject=Account Reactivation Request"
            className="bg-red-600 text-white font-bold py-4 px-8 rounded-xl hover:bg-red-500 transition-colors uppercase tracking-widest inline-flex items-center gap-2"
          >
            Contact to Reactivate
          </a>
        </div>
      </div>
    );
  }

  // 2. Legal / Waiver Gate
  if (athlete.waiverStatus && athlete.waiverStatus.toLowerCase() !== 'signed') {
    return (
      <div className="fixed inset-0 z-50 bg-black/95 flex flex-col items-center justify-center p-6 text-center">
        <div className="bg-blue-950/20 border-2 border-blue-600 rounded-3xl p-12 max-w-2xl backdrop-blur-md">
          <div className="w-24 h-24 bg-blue-600 rounded-full flex items-center justify-center mx-auto mb-8 animate-pulse">
            <FileSignature className="w-12 h-12 text-white" />
          </div>
          <h1 className="text-4xl font-black text-white uppercase mb-6">Waiver Required</h1>
          <p className="text-lg text-blue-200 mb-8">
            For your safety, we require a signed liability waiver before you can access your performance data.
          </p>
          <a
            href="mailto:admin@apexsports.co.za?subject=Digital%20Waiver%20Request"
            className="bg-white text-black font-bold py-4 px-8 rounded-xl hover:bg-gray-200 transition-colors uppercase tracking-widest"
          >
            Request Digital Waiver
          </a>
        </div>
      </div>
    );
  }

  // 3. Supabase POPIA & Minor Guardian Consent Gate (for authenticated portal athletes)
  if (!checkingConsent && profile && profileNeedsPopiaConsent(profile)) {
    const isPrg = athlete.membershipType === 'PRG';
    const valid = isPopiaConsentValid(consentState, { requireAge: true });

    return (
      <div
        className={`min-h-screen flex items-center justify-center p-4 sm:p-6 ${
          isPrg
            ? 'bg-gradient-to-br from-[#0e1a36] via-[#142347] to-[#1e1020]'
            : 'bg-black'
        }`}
      >
        <div
          className={`w-full max-w-lg rounded-3xl p-6 sm:p-8 border shadow-2xl ${
            isPrg
              ? 'bg-[#162447]/95 border-[#ceb888]/30'
              : 'bg-neutral-950 border-neutral-800'
          }`}
        >
          <div className="mb-5">
            <div
              className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-[10px] font-mono uppercase tracking-widest mb-3 border ${
                isPrg
                  ? 'bg-[#0e1935] border-[#ceb888]/30 text-[#ceb888]'
                  : 'bg-black border-neutral-700 text-neutral-300'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              POPIA &amp; Minor Safety Guard
            </div>
            <h1 className="text-2xl font-black text-white">Consent Required to Continue</h1>
            <p className="text-sm text-slate-300 mt-1">
              Please confirm your age and POPIA data processing consent before accessing your athlete portal.
            </p>
          </div>

          {consentError && (
            <div className="mb-4 p-3.5 rounded-xl bg-[#2a121b] border border-[#800000] flex items-start gap-2.5 text-xs text-slate-100">
              <AlertCircle className="w-4 h-4 text-[#ceb888] shrink-0 mt-0.5" />
              <span>{consentError}</span>
            </div>
          )}

          <form onSubmit={handleSaveSupabaseConsent} className="space-y-4">
            <PopiaConsentFields
              value={consentState}
              onChange={setConsentState}
              showAgeInput
              showVideoConsent
              theme={isPrg ? 'prg' : 'dark'}
              idPrefix="safety-guard"
            />

            <button
              type="submit"
              disabled={!valid || savingConsent}
              className={`w-full py-3.5 px-4 rounded-xl font-bold text-sm uppercase tracking-wider flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                isPrg
                  ? 'bg-[#800000] text-white border border-[#ceb888]/45 hover:bg-[#9b1c1c]'
                  : 'bg-white text-black hover:bg-neutral-200'
              }`}
            >
              {savingConsent ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving Consent...</span>
                </>
              ) : (
                <span>Confirm &amp; Enter Portal</span>
              )}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // 4. Legacy Sheet Consent Gate (non-Supabase athletes without parentConsent = Yes)
  const hasConsent = String(athlete.parentConsent || '').toLowerCase() === 'yes';

  if (!hasConsent) {
    return (
      <div className="fixed inset-0 z-50 bg-black/95 flex flex-col items-center justify-center p-6 text-center">
        <div className="bg-red-950/20 border-2 border-red-600 rounded-3xl p-12 max-w-2xl backdrop-blur-md">
          <div className="w-24 h-24 bg-red-600 rounded-full flex items-center justify-center mx-auto mb-8 animate-pulse">
            <ShieldAlert className="w-12 h-12 text-white" />
          </div>

          <h1 className="text-4xl md:text-5xl font-black text-white uppercase mb-6 tracking-tighter">
            Access Restricted
          </h1>

          <div className="space-y-6 text-gray-300 text-lg">
            <p className="font-bold text-xl text-red-500">
              POPIA / Minor Safety Guard Active
            </p>
            <p>
              We cannot display performance data for this athlete because
              <span className="text-white font-bold"> Parent Consent </span>
              has not been verified in our system.
            </p>
            <p className="text-sm border-t border-red-900/50 pt-6 mt-6">
              Required Action: A legal guardian must sign the APEX Consent Framework.
            </p>
          </div>

          <a
            href="mailto:admin@apexsports.co.za?subject=Consent Verification Request"
            className="mt-10 inline-flex items-center gap-3 bg-white text-black font-bold py-4 px-8 rounded-xl hover:bg-gray-200 transition-colors uppercase tracking-widest"
          >
            <FileSignature className="w-5 h-5" />
            Request Verification
          </a>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

export default SafetyGuard;
