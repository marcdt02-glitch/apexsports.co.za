import React, { useState, useEffect, useCallback } from 'react';
import {
  Sun,
  Flame,
  CheckCircle,
  AlertCircle,
  AlertTriangle,
  Loader2,
  RefreshCw,
  Clock,
  Activity,
  Moon,
} from 'lucide-react';
import {
  supabase,
  WellnessLogRecord,
  SessionLogRecord,
  computeCompositeReadiness,
  formatSupabaseError,
  getAuthenticatedUserId,
} from '../../lib/supabase';

interface DailyCheckInProps {
  athleteId?: string;
  prgTheme?: boolean;
}

const SESSION_TYPES = ['Pitch', 'Gym', 'Match', 'Conditioning', 'Recovery'] as const;
const DURATION_PRESETS = [30, 45, 60, 75, 90, 120] as const;
const SLEEP_HOUR_PRESETS = [6, 7, 7.5, 8, 9] as const;

const RPE_SCALE: { value: number; label: string }[] = [
  { value: 1, label: 'Rest' },
  { value: 2, label: 'Very Easy' },
  { value: 3, label: 'Easy' },
  { value: 4, label: 'Moderate' },
  { value: 5, label: 'Somewhat Hard' },
  { value: 6, label: 'Hard' },
  { value: 7, label: 'Very Hard' },
  { value: 8, label: 'Intense' },
  { value: 9, label: 'Near Max' },
  { value: 10, label: 'Max Effort' },
];

const WELLNESS_METRICS: {
  key: 'sleep_quality' | 'soreness' | 'fatigue' | 'stress' | 'mood';
  label: string;
  lowAnchor: string;
  highAnchor: string;
}[] = [
  { key: 'sleep_quality', label: 'Sleep Quality', lowAnchor: 'Poor', highAnchor: 'Deep & Restful' },
  { key: 'soreness', label: 'Soreness', lowAnchor: 'Very Sore', highAnchor: 'Fresh' },
  { key: 'fatigue', label: 'Fatigue', lowAnchor: 'Exhausted', highAnchor: 'Energized' },
  { key: 'stress', label: 'Stress', lowAnchor: 'High Stress', highAnchor: 'Calm' },
  { key: 'mood', label: 'Mood', lowAnchor: 'Low', highAnchor: 'Peak' },
];

const getLocalIsoDate = (daysAgo = 0): string => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const formatShortDate = (isoDate: string): string => {
  try {
    const parsed = new Date(`${isoDate}T00:00:00`);
    return parsed.toLocaleDateString('en-ZA', {
      weekday: 'short',
      day: '2-digit',
      month: 'short',
    });
  } catch {
    return isoDate;
  }
};

export const DailyCheckIn: React.FC<DailyCheckInProps> = ({ athleteId, prgTheme = false }) => {
  const today = getLocalIsoDate(0);

  // Mobile form switcher (on lg+ both forms sit side by side)
  const [mobileSection, setMobileSection] = useState<'wellness' | 'session'>('wellness');

  // Morning Wellness Form State
  const [logDate, setLogDate] = useState<string>(today);
  const [sleepQuality, setSleepQuality] = useState<number>(4);
  const [sleepHours, setSleepHours] = useState<string>('8');
  const [soreness, setSoreness] = useState<number>(4);
  const [fatigue, setFatigue] = useState<number>(4);
  const [stress, setStress] = useState<number>(4);
  const [mood, setMood] = useState<number>(4);
  const [injuryFlag, setInjuryFlag] = useState<boolean>(false);
  const [wellnessNotes, setWellnessNotes] = useState<string>('');
  const [savingWellness, setSavingWellness] = useState<boolean>(false);
  const [wellnessSaved, setWellnessSaved] = useState<boolean>(false);
  const [wellnessError, setWellnessError] = useState<string | null>(null);

  // Post-Session RPE Form State
  const [sessionDate, setSessionDate] = useState<string>(today);
  const [sessionType, setSessionType] = useState<(typeof SESSION_TYPES)[number]>('Pitch');
  const [durationMin, setDurationMin] = useState<number>(60);
  const [rpe, setRpe] = useState<number>(6);
  const [sessionNotes, setSessionNotes] = useState<string>('');
  const [savingSession, setSavingSession] = useState<boolean>(false);
  const [sessionSaved, setSessionSaved] = useState<boolean>(false);
  const [sessionError, setSessionError] = useState<string | null>(null);

  // Last 7 Days History
  const [recentWellness, setRecentWellness] = useState<WellnessLogRecord[]>([]);
  const [recentSessions, setRecentSessions] = useState<SessionLogRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState<boolean>(true);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const liveReadiness = computeCompositeReadiness({
    sleep_quality: sleepQuality,
    soreness,
    fatigue,
    stress,
    mood,
  });

  const liveSessionLoad = Math.max(0, Math.round(durationMin * rpe));
  const selectedRpeLabel = RPE_SCALE.find((item) => item.value === rpe)?.label || '';

  const fetchRecentLogs = useCallback(async () => {
    setLoadingHistory(true);
    setHistoryError(null);
    try {
      let uid = athleteId || null;
      if (!uid) {
        const auth = await getAuthenticatedUserId();
        if (auth.error || !auth.userId) {
          setHistoryError(auth.error || 'Sign in to view and save your check-ins.');
          setRecentWellness([]);
          setRecentSessions([]);
          return;
        }
        uid = auth.userId;
      }

      const sevenDaysAgo = getLocalIsoDate(6);

      const [wellnessRes, sessionRes] = await Promise.all([
        supabase
          .from('wellness_logs')
          .select('*')
          .eq('athlete_id', uid)
          .gte('log_date', sevenDaysAgo)
          .order('log_date', { ascending: false }),
        supabase
          .from('session_logs')
          .select('*')
          .eq('athlete_id', uid)
          .gte('session_date', sevenDaysAgo)
          .order('session_date', { ascending: false })
          .order('created_at', { ascending: false }),
      ]);

      const errors: string[] = [];
      if (wellnessRes.error) {
        errors.push(formatSupabaseError('wellness_logs.select', wellnessRes.error));
      } else {
        setRecentWellness((wellnessRes.data as WellnessLogRecord[]) || []);
      }

      if (sessionRes.error) {
        errors.push(formatSupabaseError('session_logs.select', sessionRes.error));
      } else {
        setRecentSessions((sessionRes.data as SessionLogRecord[]) || []);
      }

      if (errors.length > 0) {
        setHistoryError(errors.join(' | '));
      }
    } catch (err: any) {
      setHistoryError(formatSupabaseError('daily_check_in.fetch.catch', err));
    } finally {
      setLoadingHistory(false);
    }
  }, [athleteId]);

  useEffect(() => {
    fetchRecentLogs();
  }, [fetchRecentLogs]);

  const handleWellnessSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWellnessError(null);
    setWellnessSaved(false);
    setSavingWellness(true);

    try {
      const auth = await getAuthenticatedUserId();
      if (auth.error || !auth.userId) {
        setWellnessError(auth.error || 'Please sign in to log your morning wellness.');
        return;
      }

      const parsedSleepHours =
        sleepHours.trim() === '' ? null : Number(sleepHours);
      if (
        parsedSleepHours !== null &&
        (!Number.isFinite(parsedSleepHours) || parsedSleepHours < 0 || parsedSleepHours > 24)
      ) {
        setWellnessError('Please enter valid sleep hours between 0 and 24.');
        return;
      }

      const payload = {
        athlete_id: auth.userId,
        log_date: logDate || today,
        sleep_quality: sleepQuality,
        sleep_hours: parsedSleepHours,
        soreness,
        fatigue,
        stress,
        mood,
        injury_flag: injuryFlag,
        notes: wellnessNotes.trim(),
      };

      const { error } = await supabase
        .from('wellness_logs')
        .upsert(payload, { onConflict: 'athlete_id,log_date' })
        .select('id')
        .single();

      if (error) {
        setWellnessError(formatSupabaseError('wellness_logs.upsert', error));
        return;
      }

      setWellnessSaved(true);
      setWellnessNotes('');
      await fetchRecentLogs();
      window.setTimeout(() => setWellnessSaved(false), 3500);
    } catch (err: any) {
      setWellnessError(formatSupabaseError('wellness_logs.upsert.catch', err));
    } finally {
      setSavingWellness(false);
    }
  };

  const handleSessionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSessionError(null);
    setSessionSaved(false);

    if (!Number.isFinite(durationMin) || durationMin <= 0 || durationMin > 480) {
      setSessionError('Please enter a valid session duration (1–480 minutes).');
      return;
    }

    setSavingSession(true);
    try {
      const auth = await getAuthenticatedUserId();
      if (auth.error || !auth.userId) {
        setSessionError(auth.error || 'Please sign in to log your session.');
        return;
      }

      const payload = {
        athlete_id: auth.userId,
        session_date: sessionDate || today,
        session_type: sessionType,
        duration_min: Math.round(durationMin),
        rpe,
        notes: sessionNotes.trim(),
      };

      const { error } = await supabase
        .from('session_logs')
        .insert(payload)
        .select('id')
        .single();

      if (error) {
        setSessionError(formatSupabaseError('session_logs.insert', error));
        return;
      }

      setSessionSaved(true);
      setSessionNotes('');
      await fetchRecentLogs();
      window.setTimeout(() => setSessionSaved(false), 3500);
    } catch (err: any) {
      setSessionError(formatSupabaseError('session_logs.insert.catch', err));
    } finally {
      setSavingSession(false);
    }
  };

  const metricValues: Record<(typeof WELLNESS_METRICS)[number]['key'], number> = {
    sleep_quality: sleepQuality,
    soreness,
    fatigue,
    stress,
    mood,
  };

  const setMetricValue = (
    key: (typeof WELLNESS_METRICS)[number]['key'],
    val: number
  ) => {
    if (key === 'sleep_quality') setSleepQuality(val);
    else if (key === 'soreness') setSoreness(val);
    else if (key === 'fatigue') setFatigue(val);
    else if (key === 'stress') setStress(val);
    else setMood(val);
  };

  const cardSurface = prgTheme
    ? 'bg-[#162447]/85 border-[#ceb888]/25'
    : 'bg-neutral-950 border-neutral-800';
  const subSurface = prgTheme
    ? 'bg-[#0e1935] border-[#ceb888]/20'
    : 'bg-black border-neutral-800';
  const accentLabel = prgTheme ? 'text-[#ceb888]' : 'text-neutral-400';
  const activeChip = prgTheme
    ? 'bg-[#800000] text-[#ceb888] border-[#ceb888]'
    : 'bg-white text-black border-white';
  const idleChip = prgTheme
    ? 'bg-[#0e1935] text-slate-300 border-[#ceb888]/20 hover:border-[#ceb888]/60 hover:text-white'
    : 'bg-black text-neutral-300 border-neutral-800 hover:border-neutral-600 hover:text-white';
  const primaryButton = prgTheme
    ? 'bg-[#800000] border border-[#ceb888]/45 text-white hover:bg-[#9b1c1c]'
    : 'bg-white text-black hover:bg-neutral-200';

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className={`text-[11px] font-mono uppercase tracking-[0.24em] ${accentLabel}`}>
            30-Second Daily Telemetry
          </p>
          <h2 className="text-2xl sm:text-3xl font-black text-white mt-1 tracking-tight">
            Daily Check-In
          </h2>
          <p className="text-sm text-neutral-400 mt-1">
            Tap in your morning readiness and post-session RPE — syncs directly to your coach dashboard.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchRecentLogs}
          disabled={loadingHistory}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold uppercase tracking-wider transition-colors ${idleChip}`}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingHistory ? 'animate-spin' : ''}`} />
          <span>Sync</span>
        </button>
      </div>

      {/* Mobile Form Switcher */}
      <div className={`grid grid-cols-2 gap-1 p-1 rounded-2xl border lg:hidden ${subSurface}`}>
        <button
          type="button"
          onClick={() => setMobileSection('wellness')}
          className={`py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-all ${
            mobileSection === 'wellness' ? activeChip : 'text-neutral-400'
          }`}
        >
          <Sun className="w-4 h-4" />
          <span>Morning Wellness</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileSection('session')}
          className={`py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-all ${
            mobileSection === 'session' ? activeChip : 'text-neutral-400'
          }`}
        >
          <Flame className="w-4 h-4" />
          <span>Post-Session RPE</span>
        </button>
      </div>

      {/* Two Quick Check-In Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* CARD 1: MORNING WELLNESS */}
        <form
          onSubmit={handleWellnessSubmit}
          className={`${cardSurface} border rounded-3xl p-5 sm:p-6 space-y-5 ${
            mobileSection === 'wellness' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Sun className={`w-5 h-5 ${prgTheme ? 'text-[#ceb888]' : 'text-white'}`} />
                <h3 className="text-lg font-black text-white uppercase tracking-tight">
                  Morning Wellness
                </h3>
              </div>
              <p className="text-xs text-neutral-400 mt-0.5">
                Rate 1 (low/poor) to 5 (optimal/fresh)
              </p>
            </div>
            <div className={`px-3 py-1.5 rounded-xl border text-right ${subSurface}`}>
              <p className="text-[9px] font-mono uppercase tracking-widest text-neutral-400">
                Readiness
              </p>
              <p className="text-lg font-black text-white leading-none mt-0.5">
                {liveReadiness}%
              </p>
            </div>
          </div>

          {wellnessError && (
            <div className="p-3.5 rounded-xl bg-red-950/60 border border-red-800/80 flex items-start gap-2.5 text-xs text-red-100">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{wellnessError}</span>
            </div>
          )}

          {wellnessSaved && (
            <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-700/70 flex items-center gap-2 text-xs text-emerald-200 font-bold">
              <CheckCircle className="w-4 h-4 text-emerald-400" />
              <span>Logged ✓ Morning wellness saved to Supabase.</span>
            </div>
          )}

          {/* Date */}
          <div>
            <label
              htmlFor="checkin-wellness-date"
              className={`block text-[10px] font-mono uppercase tracking-widest mb-1.5 ${accentLabel}`}
            >
              Date
            </label>
            <input
              id="checkin-wellness-date"
              type="date"
              value={logDate}
              onChange={(e) => setLogDate(e.target.value)}
              className={`w-full border rounded-xl px-3.5 py-2.5 text-sm text-white outline-none focus:border-white transition-colors ${subSurface}`}
            />
          </div>

          {/* 1–5 Tap Selectors */}
          <div className="space-y-4">
            {WELLNESS_METRICS.map((metric) => {
              const current = metricValues[metric.key];
              return (
                <div key={metric.key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white">{metric.label}</span>
                    <span className="text-[10px] font-mono text-neutral-400">
                      1 {metric.lowAnchor} &rarr; 5 {metric.highAnchor}
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {[1, 2, 3, 4, 5].map((num) => {
                      const active = current === num;
                      return (
                        <button
                          key={num}
                          type="button"
                          onClick={() => setMetricValue(metric.key, num)}
                          className={`py-2.5 rounded-xl border font-black text-sm transition-all active:scale-95 ${
                            active ? activeChip : idleChip
                          }`}
                        >
                          {num}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Sleep Hours Quick Chips + Input */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="checkin-sleep-hours"
                className={`text-[10px] font-mono uppercase tracking-widest flex items-center gap-1.5 ${accentLabel}`}
              >
                <Moon className="w-3 h-3" />
                <span>Sleep Hours (Optional)</span>
              </label>
              <span className="text-xs font-mono text-white font-bold">
                {sleepHours ? `${sleepHours} hrs` : '—'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {SLEEP_HOUR_PRESETS.map((hrs) => {
                const active = sleepHours === String(hrs);
                return (
                  <button
                    key={hrs}
                    type="button"
                    onClick={() => setSleepHours(String(hrs))}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors ${
                      active ? activeChip : idleChip
                    }`}
                  >
                    {hrs}h
                  </button>
                );
              })}
              <input
                id="checkin-sleep-hours"
                type="number"
                step="0.5"
                min="0"
                max="24"
                value={sleepHours}
                onChange={(e) => setSleepHours(e.target.value)}
                placeholder="hrs"
                className={`w-20 border rounded-lg px-2.5 py-1.5 text-xs text-white font-mono outline-none focus:border-white ${subSurface}`}
              />
            </div>
          </div>

          {/* Injury / Niggle Toggle */}
          <div
            className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 transition-colors ${
              injuryFlag
                ? 'bg-red-950/50 border-red-700/80'
                : `${subSurface}`
            }`}
          >
            <div className="flex items-center gap-2.5">
              <AlertTriangle
                className={`w-4 h-4 shrink-0 ${
                  injuryFlag ? 'text-red-400' : 'text-neutral-500'
                }`}
              />
              <div>
                <p className="text-xs font-bold text-white">Injury / Niggle Flag</p>
                <p className="text-[11px] text-neutral-400">
                  Toggle on to alert your coach immediately
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={injuryFlag}
              onClick={() => setInjuryFlag((prev) => !prev)}
              className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
                injuryFlag ? 'bg-red-600' : 'bg-neutral-800'
              }`}
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                  injuryFlag ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Optional Notes */}
          <div>
            <label
              htmlFor="checkin-wellness-notes"
              className={`block text-[10px] font-mono uppercase tracking-widest mb-1.5 ${accentLabel}`}
            >
              Notes (Optional)
            </label>
            <textarea
              id="checkin-wellness-notes"
              rows={2}
              value={wellnessNotes}
              onChange={(e) => setWellnessNotes(e.target.value)}
              placeholder={
                injuryFlag
                  ? 'Describe location / severity of niggle...'
                  : 'Tight hamstrings, late travel, exam week...'
              }
              className={`w-full border rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 outline-none focus:border-white resize-none ${subSurface}`}
            />
          </div>

          <button
            type="submit"
            disabled={savingWellness}
            className={`w-full py-3.5 px-4 rounded-xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 transition-all disabled:opacity-50 ${primaryButton}`}
          >
            {savingWellness ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Logging...</span>
              </>
            ) : wellnessSaved ? (
              <>
                <CheckCircle className="w-4 h-4" />
                <span>Logged ✓</span>
              </>
            ) : (
              <span>Log Morning Wellness</span>
            )}
          </button>
        </form>

        {/* CARD 2: POST-SESSION RPE LOG */}
        <form
          onSubmit={handleSessionSubmit}
          className={`${cardSurface} border rounded-3xl p-5 sm:p-6 space-y-5 ${
            mobileSection === 'session' ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Flame className={`w-5 h-5 ${prgTheme ? 'text-[#ceb888]' : 'text-white'}`} />
                <h3 className="text-lg font-black text-white uppercase tracking-tight">
                  Post-Session Log
                </h3>
              </div>
              <p className="text-xs text-neutral-400 mt-0.5">
                Log session type, duration, and perceived exertion
              </p>
            </div>
            <div className={`px-3 py-1.5 rounded-xl border text-right ${subSurface}`}>
              <p className="text-[9px] font-mono uppercase tracking-widest text-neutral-400">
                Session Load
              </p>
              <p className="text-lg font-black text-white leading-none mt-0.5">
                {liveSessionLoad} <span className="text-[10px] font-mono text-neutral-400">AU</span>
              </p>
            </div>
          </div>

          {sessionError && (
            <div className="p-3.5 rounded-xl bg-red-950/60 border border-red-800/80 flex items-start gap-2.5 text-xs text-red-100">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span className="leading-relaxed">{sessionError}</span>
            </div>
          )}

          {sessionSaved && (
            <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-700/70 flex items-center gap-2 text-xs text-emerald-200 font-bold">
              <CheckCircle className="w-4 h-4 text-emerald-400" />
              <span>Logged ✓ Session RPE saved to Supabase.</span>
            </div>
          )}

          {/* Session Date */}
          <div>
            <label
              htmlFor="checkin-session-date"
              className={`block text-[10px] font-mono uppercase tracking-widest mb-1.5 ${accentLabel}`}
            >
              Session Date
            </label>
            <input
              id="checkin-session-date"
              type="date"
              value={sessionDate}
              onChange={(e) => setSessionDate(e.target.value)}
              className={`w-full border rounded-xl px-3.5 py-2.5 text-sm text-white outline-none focus:border-white transition-colors ${subSurface}`}
            />
          </div>

          {/* Session Type Chips */}
          <div className="space-y-2">
            <p className={`text-[10px] font-mono uppercase tracking-widest ${accentLabel}`}>
              Session Type
            </p>
            <div className="flex flex-wrap gap-2">
              {SESSION_TYPES.map((type) => {
                const active = sessionType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setSessionType(type)}
                    className={`px-3.5 py-2 rounded-xl border text-xs font-bold uppercase tracking-wider transition-all active:scale-95 ${
                      active ? activeChip : idleChip
                    }`}
                  >
                    {type}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Duration Quick Presets + Slider + Numeric */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="checkin-duration"
                className={`text-[10px] font-mono uppercase tracking-widest flex items-center gap-1.5 ${accentLabel}`}
              >
                <Clock className="w-3 h-3" />
                <span>Duration (Minutes)</span>
              </label>
              <span className="text-sm font-mono font-black text-white">
                {durationMin} min
              </span>
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {DURATION_PRESETS.map((mins) => {
                const active = durationMin === mins;
                return (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setDurationMin(mins)}
                    className={`py-2 rounded-lg border text-xs font-bold transition-colors ${
                      active ? activeChip : idleChip
                    }`}
                  >
                    {mins}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={10}
                max={180}
                step={5}
                value={Math.min(180, Math.max(10, durationMin))}
                onChange={(e) => setDurationMin(Number(e.target.value))}
                className="flex-1 accent-white cursor-pointer"
              />
              <input
                id="checkin-duration"
                type="number"
                min={1}
                max={480}
                value={durationMin}
                onChange={(e) => setDurationMin(Math.max(0, Number(e.target.value)))}
                className={`w-20 border rounded-lg px-2.5 py-1.5 text-xs font-mono text-white text-center outline-none focus:border-white ${subSurface}`}
              />
            </div>
          </div>

          {/* 1–10 RPE Scale with Labels */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className={`text-[10px] font-mono uppercase tracking-widest ${accentLabel}`}>
                Session RPE (1–10)
              </span>
              <span className="text-xs font-bold text-white">
                {rpe}/10 &middot; {selectedRpeLabel}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {RPE_SCALE.map((item) => {
                const active = rpe === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setRpe(item.value)}
                    className={`py-2 px-1 rounded-xl border transition-all active:scale-95 flex flex-col items-center justify-center ${
                      active ? activeChip : idleChip
                    }`}
                  >
                    <span className="text-sm font-black leading-none">{item.value}</span>
                    <span className="text-[9px] font-medium mt-1 opacity-80 truncate max-w-full">
                      {item.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Live Load Preview Banner */}
          <div className={`p-3.5 rounded-2xl border flex items-center justify-between ${subSurface}`}>
            <div>
              <p className="text-[10px] font-mono uppercase tracking-widest text-neutral-400">
                Computed sRPE Training Load
              </p>
              <p className="text-xs text-neutral-300 mt-0.5">
                RPE {rpe} &times; {durationMin} min ({sessionType})
              </p>
            </div>
            <div className="text-right">
              <span className="text-2xl font-black text-white">{liveSessionLoad}</span>
              <span className="text-xs font-mono text-neutral-400 ml-1">AU</span>
            </div>
          </div>

          {/* Optional Session Notes */}
          <div>
            <label
              htmlFor="checkin-session-notes"
              className={`block text-[10px] font-mono uppercase tracking-widest mb-1.5 ${accentLabel}`}
            >
              Notes (Optional)
            </label>
            <textarea
              id="checkin-session-notes"
              rows={2}
              value={sessionNotes}
              onChange={(e) => setSessionNotes(e.target.value)}
              placeholder="High-speed sprints, heavy lower-body lift, match minutes..."
              className={`w-full border rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 outline-none focus:border-white resize-none ${subSurface}`}
            />
          </div>

          <button
            type="submit"
            disabled={savingSession}
            className={`w-full py-3.5 px-4 rounded-xl font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 transition-all disabled:opacity-50 ${primaryButton}`}
          >
            {savingSession ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Logging...</span>
              </>
            ) : sessionSaved ? (
              <>
                <CheckCircle className="w-4 h-4" />
                <span>Logged ✓</span>
              </>
            ) : (
              <span>Log Session RPE</span>
            )}
          </button>
        </form>
      </div>

      {/* Last 7 Days Logged Entries */}
      <div className={`${cardSurface} border rounded-3xl p-5 sm:p-6 space-y-5`}>
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className={`text-[10px] font-mono uppercase tracking-widest ${accentLabel}`}>
              Last 7 Days
            </p>
            <h3 className="text-lg font-black text-white mt-0.5">
              Recent Check-Ins &amp; Session Load
            </h3>
          </div>
          <span className="text-xs font-mono text-neutral-400">
            {recentWellness.length} wellness &middot; {recentSessions.length} sessions
          </span>
        </div>

        {historyError && (
          <div className="p-3.5 rounded-xl bg-red-950/60 border border-red-800/80 flex items-start gap-2.5 text-xs text-red-100">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span className="leading-relaxed">{historyError}</span>
          </div>
        )}

        {loadingHistory ? (
          <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs font-mono text-neutral-400">
            <Loader2 className="w-5 h-5 animate-spin text-white" />
            <span>Loading last 7 days...</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Wellness Last 7 Days */}
            <div className="space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-neutral-300 flex items-center gap-2">
                <Sun className="w-3.5 h-3.5" />
                Morning Wellness ({recentWellness.length})
              </p>
              {recentWellness.length === 0 ? (
                <div className={`p-5 rounded-2xl border border-dashed text-center text-xs text-neutral-500 ${subSurface}`}>
                  No wellness logs in the last 7 days.
                </div>
              ) : (
                recentWellness.map((entry) => {
                  const score = computeCompositeReadiness(entry);
                  return (
                    <div
                      key={entry.id}
                      className={`p-3.5 rounded-2xl border space-y-2 ${subSurface}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-white">
                            {formatShortDate(entry.log_date)}
                          </span>
                          {entry.sleep_hours != null && (
                            <span className="text-[11px] font-mono text-neutral-400">
                              {entry.sleep_hours}h sleep
                            </span>
                          )}
                          {entry.injury_flag && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-600/25 border border-red-500/60 text-[10px] font-bold uppercase text-red-300">
                              <AlertTriangle className="w-3 h-3" />
                              Injury Flag
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-sm font-black font-mono ${
                            score >= 80
                              ? 'text-emerald-400'
                              : score >= 65
                              ? 'text-amber-300'
                              : 'text-red-400'
                          }`}
                        >
                          {score}%
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 text-[10px] font-mono text-neutral-400">
                        <span className="px-2 py-0.5 rounded bg-white/5">Sleep {entry.sleep_quality}/5</span>
                        <span className="px-2 py-0.5 rounded bg-white/5">Sore {entry.soreness}/5</span>
                        <span className="px-2 py-0.5 rounded bg-white/5">Fatigue {entry.fatigue}/5</span>
                        <span className="px-2 py-0.5 rounded bg-white/5">Stress {entry.stress}/5</span>
                        <span className="px-2 py-0.5 rounded bg-white/5">Mood {entry.mood}/5</span>
                      </div>
                      {entry.notes && (
                        <p className="text-xs text-neutral-300 leading-relaxed">{entry.notes}</p>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Session RPE Last 7 Days */}
            <div className="space-y-2.5">
              <p className="text-xs font-bold uppercase tracking-wider text-neutral-300 flex items-center gap-2">
                <Activity className="w-3.5 h-3.5" />
                Session RPE Logs ({recentSessions.length})
              </p>
              {recentSessions.length === 0 ? (
                <div className={`p-5 rounded-2xl border border-dashed text-center text-xs text-neutral-500 ${subSurface}`}>
                  No sessions logged in the last 7 days.
                </div>
              ) : (
                recentSessions.map((entry) => {
                  const load =
                    typeof entry.session_load === 'number'
                      ? entry.session_load
                      : entry.rpe * entry.duration_min;
                  return (
                    <div
                      key={entry.id}
                      className={`p-3.5 rounded-2xl border space-y-1.5 ${subSurface}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-white">
                            {formatShortDate(entry.session_date)}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-white/10 text-[10px] font-bold uppercase tracking-wider text-white">
                            {entry.session_type}
                          </span>
                          <span className="text-[11px] font-mono text-neutral-400">
                            {entry.duration_min} min &middot; RPE {entry.rpe}/10
                          </span>
                        </div>
                        <span className="text-sm font-black font-mono text-white shrink-0">
                          {load} <span className="text-[10px] text-neutral-400">AU</span>
                        </span>
                      </div>
                      {entry.notes && (
                        <p className="text-xs text-neutral-300 leading-relaxed">{entry.notes}</p>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default DailyCheckIn;
