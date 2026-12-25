import React from 'react';
import { Link } from 'react-router-dom';
import type { AthleteProfile } from '../lib/supabase';

export interface PopiaConsentState {
  age: string;
  popiaConsent: boolean;
  videoAnalysisConsent: boolean;
  guardianName: string;
  parentEmail: string;
  guardianConsent: boolean;
}

export const INITIAL_POPIA_CONSENT: PopiaConsentState = {
  age: '',
  popiaConsent: false,
  videoAnalysisConsent: false,
  guardianName: '',
  parentEmail: '',
  guardianConsent: false,
};

export const isMinorAge = (ageValue: string | number | null | undefined): boolean => {
  if (ageValue === '' || ageValue === null || ageValue === undefined) return false;
  const parsed = Number(ageValue);
  return Number.isFinite(parsed) && parsed > 0 && parsed < 18;
};

export const validatePopiaConsent = (
  state: PopiaConsentState,
  options: { requireAge?: boolean; requireVideoConsent?: boolean } = {}
): string | null => {
  const { requireAge = true, requireVideoConsent = false } = options;

  if (requireAge) {
    const parsedAge = Number(state.age);
    if (!state.age || !Number.isFinite(parsedAge) || parsedAge < 8 || parsedAge > 80) {
      return 'Please enter a valid athlete age (8–80).';
    }
  }

  if (!state.popiaConsent) {
    return 'Please accept the POPIA data processing consent to continue.';
  }

  if (requireVideoConsent && !state.videoAnalysisConsent) {
    return 'Video analysis consent is required to upload and store video footage.';
  }

  if (isMinorAge(state.age)) {
    if (!state.guardianName.trim() || !state.parentEmail.trim()) {
      return 'Athletes under 18 must provide a Parent/Guardian full name and email address.';
    }
    if (!state.guardianConsent) {
      return 'Parent/Guardian permission confirmation is required for athletes under 18.';
    }
  }

  return null;
};

export const isPopiaConsentValid = (
  state: PopiaConsentState,
  options: { requireAge?: boolean; requireVideoConsent?: boolean } = {}
): boolean => validatePopiaConsent(state, options) === null;

export const profileNeedsPopiaConsent = (profile?: AthleteProfile | null): boolean => {
  if (!profile) return false;
  if (!profile.popia_consent) return true;
  if (profile.age === null || profile.age === undefined) return true;
  if (isMinorAge(profile.age)) {
    if (!profile.guardian_consent || !profile.guardian_name?.trim() || !profile.parent_email?.trim()) {
      return true;
    }
  }
  return false;
};

interface PopiaConsentFieldsProps {
  value: PopiaConsentState;
  onChange: (next: PopiaConsentState) => void;
  showAgeInput?: boolean;
  showVideoConsent?: boolean;
  requireVideoConsent?: boolean;
  theme?: 'prg' | 'dark';
  idPrefix?: string;
}

export const PopiaConsentFields: React.FC<PopiaConsentFieldsProps> = ({
  value,
  onChange,
  showAgeInput = true,
  showVideoConsent = true,
  requireVideoConsent = false,
  theme = 'dark',
  idPrefix = 'popia',
}) => {
  const isPrg = theme === 'prg';
  const minor = isMinorAge(value.age);

  const labelClass = isPrg
    ? 'block text-[11px] font-mono uppercase tracking-widest text-[#ceb888] mb-1.5'
    : 'block text-[11px] font-mono uppercase tracking-widest text-neutral-400 mb-1.5';

  const inputClass = isPrg
    ? 'w-full bg-[#0e1935] border border-[#ceb888]/25 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-white placeholder:text-slate-400/60 outline-none focus:border-[#ceb888] transition-colors'
    : 'w-full bg-black border border-neutral-700 rounded-xl px-3.5 py-2.5 text-base sm:text-sm text-white placeholder:text-neutral-600 outline-none focus:border-white transition-colors';

  const checkboxCardClass = isPrg
    ? 'flex items-start gap-3 p-3.5 rounded-xl bg-[#0e1935]/90 border border-[#ceb888]/20 cursor-pointer hover:border-[#ceb888]/45 transition-colors'
    : 'flex items-start gap-3 p-3.5 rounded-xl bg-black/80 border border-neutral-800 cursor-pointer hover:border-neutral-600 transition-colors';

  const minorBoxClass = isPrg
    ? 'p-4 rounded-2xl bg-[#1f1325]/90 border border-[#ceb888]/35 space-y-3.5'
    : 'p-4 rounded-2xl bg-neutral-950 border border-white/25 space-y-3.5';

  const accentText = isPrg ? 'text-[#ceb888]' : 'text-white';
  const checkboxAccent = isPrg ? 'accent-[#800000]' : 'accent-white';

  const update = (patch: Partial<PopiaConsentState>) => {
    onChange({ ...value, ...patch });
  };

  return (
    <div className={`pt-2 border-t ${isPrg ? 'border-[#ceb888]/20' : 'border-neutral-800'} space-y-3`}>
      <p className={`text-[11px] font-mono uppercase tracking-widest ${accentText}`}>
        Age &amp; POPIA Data Consent
      </p>

      {showAgeInput && (
        <div>
          <label htmlFor={`${idPrefix}-age`} className={labelClass}>
            Athlete Age
          </label>
          <input
            id={`${idPrefix}-age`}
            type="number"
            inputMode="numeric"
            min={8}
            max={80}
            required
            value={value.age}
            onChange={(e) => update({ age: e.target.value })}
            placeholder="e.g. 17"
            className={inputClass}
          />
        </div>
      )}

      <label className={checkboxCardClass}>
        <input
          type="checkbox"
          required
          checked={value.popiaConsent}
          onChange={(e) => update({ popiaConsent: e.target.checked })}
          className={`mt-0.5 w-4 h-4 ${checkboxAccent} rounded shrink-0`}
        />
        <span className="text-xs text-slate-200 leading-relaxed">
          <span className={`${accentText} font-bold`}>Required:</span> I consent to Apex Sports processing my personal and performance data in accordance with POPIA (Protection of Personal Information Act) for coaching and assessment purposes.{' '}
          <Link
            to="/privacy"
            target="_blank"
            rel="noopener noreferrer"
            className={`${accentText} underline underline-offset-4 hover:text-white font-semibold`}
          >
            Read Privacy Policy
          </Link>
        </span>
      </label>

      {showVideoConsent && (
        <label className={checkboxCardClass}>
          <input
            type="checkbox"
            required={requireVideoConsent}
            checked={value.videoAnalysisConsent}
            onChange={(e) => update({ videoAnalysisConsent: e.target.checked })}
            className={`mt-0.5 w-4 h-4 ${checkboxAccent} rounded shrink-0`}
          />
          <span className="text-xs text-slate-200 leading-relaxed">
            <span className={`${accentText} font-bold`}>Required for Video Lab:</span> I consent to uploading and storing video footage securely for biomechanical / markerless screening analysis.
          </span>
        </label>
      )}

      {minor && (
        <div className={minorBoxClass}>
          <div>
            <p className={`text-[11px] font-mono uppercase tracking-widest ${accentText}`}>
              Minor Athlete (&lt; 18) &middot; Parent / Guardian Consent Required
            </p>
            <p className="text-xs text-slate-300 mt-1">
              Because the athlete is under 18, POPIA requires parent or legal guardian details and permission.
            </p>
          </div>

          <div>
            <label htmlFor={`${idPrefix}-guardian-name`} className={labelClass}>
              Parent / Guardian Full Name
            </label>
            <input
              id={`${idPrefix}-guardian-name`}
              type="text"
              required
              value={value.guardianName}
              onChange={(e) => update({ guardianName: e.target.value })}
              placeholder="Full name of parent or guardian"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor={`${idPrefix}-parent-email`} className={labelClass}>
              Parent / Guardian Email
            </label>
            <input
              id={`${idPrefix}-parent-email`}
              type="email"
              required
              value={value.parentEmail}
              onChange={(e) => update({ parentEmail: e.target.value })}
              placeholder="parent@example.com"
              className={inputClass}
            />
          </div>

          <label className={checkboxCardClass}>
            <input
              type="checkbox"
              required
              checked={value.guardianConsent}
              onChange={(e) => update({ guardianConsent: e.target.checked })}
              className={`mt-0.5 w-4 h-4 ${checkboxAccent} rounded shrink-0`}
            />
            <span className="text-xs text-slate-200 leading-relaxed">
              <span className={`${accentText} font-bold`}>Required:</span> I confirm that my parent or legal guardian has granted permission for Apex Sports to process my coaching, assessment, and video data under POPIA.
            </span>
          </label>
        </div>
      )}
    </div>
  );
};

export default PopiaConsentFields;
