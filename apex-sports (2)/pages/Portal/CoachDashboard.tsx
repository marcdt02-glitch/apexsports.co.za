import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Users,
  AlertTriangle,
  Activity,
  TrendingUp,
  RefreshCw,
  LogOut,
  ShieldCheck,
  AlertCircle,
  Loader2,
  Flame,
  HeartPulse,
  ArrowLeft,
  Flag,
  Plus,
  Copy,
  Check,
  KeyRound,
  Link2,
  ArrowUpDown,
  Settings,
  X,
} from 'lucide-react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceArea,
  ReferenceLine,
  Legend,
} from 'recharts';
import {
  supabase,
  isSupabaseConfigured,
  AthleteProfile,
  WellnessLogRecord,
  SessionLogRecord,
  TeamRecord,
  PRIMARY_SPORT_OPTIONS,
  computeCompositeReadiness,
  isSuperAdminUser,
  readActiveTeamSession,
  writeActiveTeamSession,
  redeemTeamCode,
  formatSupabaseError,
  signOutAndClearApexCache,
} from '../../lib/supabase';

interface MyTeamSummary {
  team_id: string;
  team_name: string;
  sport: string;
  role: 'athlete' | 'coach';
  route_override: string | null;
}

interface TeamMembershipRow {
  team_id: string;
  user_id: string;
  role: 'athlete' | 'coach';
}

interface DailyChartPoint {
  date: string;
  label: string;
  dailyLoad: number;
  rolling7d: number;
  acwr: number | null;
  readiness: number | null;
  sleepPct: number | null;
  sorenessPct: number | null;
  fatiguePct: number | null;
  injuryFlag: boolean;
  injuryCount: number;
}

interface RosterRow {
  athleteId: string;
  name: string;
  email: string;
  sport: string;
  teamLabel: string;
  latestReadiness: number | null;
  latestWellnessDate: string | null;
  injuryFlag: boolean;
  injuryNote: string;
  load7d: number;
  acwr: number | null;
  isAcwrSpike: boolean;
  sessions7d: number;
}

const getLocalIsoDate = (daysAgo = 0): string => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

const formatAxisDate = (isoDate: string): string => {
  try {
    const d = new Date(`${isoDate}T00:00:00`);
    return d.toLocaleDateString('en-ZA', { day: '2-digit', month: 'short' });
  } catch {
    return isoDate;
  }
};

const buildDateSequence = (days: number): string[] => {
  const dates: string[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    dates.push(getLocalIsoDate(i));
  }
  return dates;
};

const generateTeamCodes = (teamName: string): { playerCode: string; coachCode: string } => {
  const cleaned = teamName
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, 10) || 'APEX';
  const suffix = String(Math.floor(100 + Math.random() * 900));
  return {
    playerCode: `${cleaned}${suffix}`,
    coachCode: `${cleaned.slice(0, 8)}COACH${suffix}`,
  };
};

const computeSeriesFromLogs = (
  wellnessLogs: WellnessLogRecord[],
  sessionLogs: SessionLogRecord[],
  athleteCount: number
): { points: DailyChartPoint[]; latestAcwr: number | null; load7dTotal: number } => {
  const allDates = buildDateSequence(42);
  const divisor = Math.max(1, athleteCount);

  const dailyLoadSumByDate: Record<string, number> = {};
  sessionLogs.forEach((s) => {
    const load =
      typeof s.session_load === 'number' ? s.session_load : s.rpe * s.duration_min;
    dailyLoadSumByDate[s.session_date] =
      (dailyLoadSumByDate[s.session_date] || 0) + load;
  });

  const wellnessByDate: Record<string, WellnessLogRecord[]> = {};
  wellnessLogs.forEach((w) => {
    if (!wellnessByDate[w.log_date]) wellnessByDate[w.log_date] = [];
    wellnessByDate[w.log_date].push(w);
  });

  const avgDailyLoads = allDates.map(
    (date) => (dailyLoadSumByDate[date] || 0) / divisor
  );

  const fullPoints: DailyChartPoint[] = allDates.map((date, idx) => {
    const dailyLoad = Math.round(avgDailyLoads[idx]);

    const acuteStart = Math.max(0, idx - 6);
    const acuteSlice = avgDailyLoads.slice(acuteStart, idx + 1);
    const acuteAvg =
      acuteSlice.reduce((sum, v) => sum + v, 0) / Math.max(1, acuteSlice.length);

    const chronicStart = Math.max(0, idx - 27);
    const chronicSlice = avgDailyLoads.slice(chronicStart, idx + 1);
    const chronicAvg =
      chronicSlice.reduce((sum, v) => sum + v, 0) / Math.max(1, chronicSlice.length);

    const acwr =
      chronicAvg > 0 ? Number((acuteAvg / chronicAvg).toFixed(2)) : null;

    const wList = wellnessByDate[date] || [];
    let readiness: number | null = null;
    let sleepPct: number | null = null;
    let sorenessPct: number | null = null;
    let fatiguePct: number | null = null;
    let injuryCount = 0;

    if (wList.length > 0) {
      readiness = Math.round(
        wList.reduce((acc, w) => acc + computeCompositeReadiness(w), 0) / wList.length
      );
      sleepPct = Math.round(
        wList.reduce((acc, w) => acc + (w.sleep_quality / 5) * 100, 0) / wList.length
      );
      sorenessPct = Math.round(
        wList.reduce((acc, w) => acc + (w.soreness / 5) * 100, 0) / wList.length
      );
      fatiguePct = Math.round(
        wList.reduce((acc, w) => acc + (w.fatigue / 5) * 100, 0) / wList.length
      );
      injuryCount = wList.filter((w) => w.injury_flag).length;
    }

    return {
      date,
      label: formatAxisDate(date),
      dailyLoad,
      rolling7d: Math.round(acuteAvg),
      acwr,
      readiness,
      sleepPct,
      sorenessPct,
      fatiguePct,
      injuryFlag: injuryCount > 0,
      injuryCount,
    };
  });

  const last14 = fullPoints.slice(-14);
  const last7Total = Math.round(
    avgDailyLoads.slice(-7).reduce((sum, v) => sum + v, 0)
  );
  const latestWithAcwr = [...last14].reverse().find((p) => p.acwr !== null);

  return {
    points: last14,
    latestAcwr: latestWithAcwr?.acwr ?? null,
    load7dTotal: last7Total,
  };
};

const CoachDashboard: React.FC = () => {
  const navigate = useNavigate();

  // Auth & Team Scope State
  const [authChecking, setAuthChecking] = useState(true);
  const [signedInUserId, setSignedInUserId] = useState<string | null>(null);
  const [coachProfile, setCoachProfile] = useState<AthleteProfile | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [isAuthorizedCoach, setIsAuthorizedCoach] = useState(false);
  const [activeTeamId, setActiveTeamId] = useState<string>('');
  const [activeTeamName, setActiveTeamName] = useState<string>('Select Team');

  // Coach Profile / Settings ("Add Squad Code") State
  const [showCoachSettings, setShowCoachSettings] = useState(false);
  const [addSquadCode, setAddSquadCode] = useState('');
  const [addingSquad, setAddingSquad] = useState(false);
  const [addSquadError, setAddSquadError] = useState<string | null>(null);
  const [addSquadSuccess, setAddSquadSuccess] = useState<string | null>(null);

  // Team & Telemetry Data
  const [allTeams, setAllTeams] = useState<TeamRecord[]>([]);
  const [coachedTeams, setCoachedTeams] = useState<MyTeamSummary[]>([]);
  const [profiles, setProfiles] = useState<AthleteProfile[]>([]);
  const [wellnessLogs, setWellnessLogs] = useState<WellnessLogRecord[]>([]);
  const [sessionLogs, setSessionLogs] = useState<SessionLogRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [selectedAthleteId, setSelectedAthleteId] = useState<string>('SQUAD');
  const [sortBy, setSortBy] = useState<'priority' | 'name' | 'readiness' | 'load7d' | 'acwr' | 'lastCheckIn'>('priority');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  const toggleSort = (col: 'name' | 'readiness' | 'load7d' | 'acwr' | 'lastCheckIn') => {
    if (sortBy === col) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir(col === 'name' ? 'asc' : 'desc');
    }
  };

  // Super Admin "Teams & Codes" Creator State
  const [newTeamName, setNewTeamName] = useState('');
  const [newTeamSport, setNewTeamSport] = useState<string>(PRIMARY_SPORT_OPTIONS[0]);
  const [newPlayerCode, setNewPlayerCode] = useState('');
  const [newCoachCode, setNewCoachCode] = useState('');
  const [newRouteOverride, setNewRouteOverride] = useState('');
  const [creatingTeam, setCreatingTeam] = useState(false);
  const [teamCreateError, setTeamCreateError] = useState<string | null>(null);
  const [teamCreateSuccess, setTeamCreateSuccess] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const inviteBaseUrl = 'https://apexsports.co.za/login?code=';

  const copyToClipboard = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 2500);
    } catch {
      window.prompt('Copy invite link:', text);
    }
  };

  const fetchScopedCoachData = useCallback(
    async (scopeTeamId: string, superAdminFlag: boolean) => {
      setLoadingData(true);
      setFetchError(null);
      try {
        const sinceDate = getLocalIsoDate(42);
        const errs: string[] = [];

        // Super Admin: refresh public.teams list for "Teams & Codes" & team switcher
        if (superAdminFlag) {
          const { data: teamsData, error: teamsErr } = await supabase
            .from('teams')
            .select('*')
            .order('created_at', { ascending: true });
          if (teamsErr) {
            errs.push(formatSupabaseError('teams.select', teamsErr));
          } else {
            setAllTeams((teamsData as TeamRecord[]) || []);
          }
        }

        // Never query or blend cross-team data; require a single selected team ID
        if (!scopeTeamId) {
          setProfiles([]);
          setWellnessLogs([]);
          setSessionLogs([]);
          if (errs.length > 0) setFetchError(errs.join(' | '));
          return;
        }

        // Fetch memberships strictly scoped to the selected team
        const { data: membershipRows, error: membershipErr } = await supabase
          .from('team_memberships')
          .select('team_id, user_id, role')
          .eq('team_id', scopeTeamId);

        if (membershipErr) {
          errs.push(formatSupabaseError('team_memberships.select', membershipErr));
        }

        const athleteIdsForTeam = Array.from(
          new Set(
            ((membershipRows as TeamMembershipRow[]) || [])
              .filter((m) => m.role === 'athlete')
              .map((m) => m.user_id)
          )
        );

        // If the selected team has 0 athletes yet, clear state cleanly
        if (athleteIdsForTeam.length === 0) {
          setProfiles([]);
          setWellnessLogs([]);
          setSessionLogs([]);
          if (errs.length > 0) setFetchError(errs.join(' | '));
          return;
        }

        const [profilesRes, wellnessRes, sessionsRes] = await Promise.all([
          supabase
            .from('profiles')
            .select('*')
            .in('id', athleteIdsForTeam)
            .order('first_name', { ascending: true }),
          supabase
            .from('wellness_logs')
            .select('*')
            .in('athlete_id', athleteIdsForTeam)
            .gte('log_date', sinceDate)
            .order('log_date', { ascending: false }),
          supabase
            .from('session_logs')
            .select('*')
            .in('athlete_id', athleteIdsForTeam)
            .gte('session_date', sinceDate)
            .order('session_date', { ascending: false }),
        ]);

        if (profilesRes.error) {
          errs.push(formatSupabaseError('profiles.select(coach)', profilesRes.error));
        } else {
          setProfiles((profilesRes.data as AthleteProfile[]) || []);
        }

        if (wellnessRes.error) {
          errs.push(formatSupabaseError('wellness_logs.select(coach)', wellnessRes.error));
        } else {
          setWellnessLogs((wellnessRes.data as WellnessLogRecord[]) || []);
        }

        if (sessionsRes.error) {
          errs.push(formatSupabaseError('session_logs.select(coach)', sessionsRes.error));
        } else {
          setSessionLogs((sessionsRes.data as SessionLogRecord[]) || []);
        }

        if (errs.length > 0) {
          setFetchError(errs.join(' | '));
        }
      } catch (err: any) {
        setFetchError(formatSupabaseError('coach_dashboard.fetch.catch', err));
      } finally {
        setLoadingData(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setAuthChecking(false);
      return;
    }

    let mounted = true;
    const init = async () => {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!mounted) return;
        if (!session?.user) {
          setSignedInUserId(null);
          setIsAuthorizedCoach(false);
          setAuthChecking(false);
          return;
        }

        setSignedInUserId(session.user.id);
        const { data: myProfile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', session.user.id)
          .maybeSingle();

        if (!mounted) return;
        const prof = (myProfile as AthleteProfile | null) || null;
        setCoachProfile(prof);
        const superAdmin = isSuperAdminUser(prof);
        setIsSuperAdmin(superAdmin);

        // Fetch teams strictly from auth.uid()'s own rows in public.team_memberships (never returns codes)
        const { data: myTeamsData } = await supabase.rpc('get_my_teams');
        if (!mounted) return;
        const myCoachTeams = ((myTeamsData as MyTeamSummary[]) || []).filter(
          (t) => t.role === 'coach'
        );
        setCoachedTeams(myCoachTeams);

        const storedTeam = readActiveTeamSession();
        const hasCoachAccess = superAdmin || myCoachTeams.length > 0;
        setIsAuthorizedCoach(hasCoachAccess);
        setAuthChecking(false);

        if (!hasCoachAccess) return;

        let initialTeamId = '';
        let initialTeamName = 'No Teams Yet';

        if (superAdmin) {
          const { data: teamsData, error: teamsErr } = await supabase
            .from('teams')
            .select('*')
            .order('created_at', { ascending: true });
          if (!mounted) return;
          if (teamsErr) {
            setFetchError(formatSupabaseError('teams.select', teamsErr));
          }
          const teamsList = (teamsData as TeamRecord[]) || [];
          setAllTeams(teamsList);

          // Always default to a single individual team (saved session match or first team e.g. PRG HP Camp 2027)
          const matchedStored = storedTeam?.team_id
            ? teamsList.find((t) => t.id === storedTeam.team_id)
            : null;
          const resolvedTeam = matchedStored || teamsList[0] || null;

          if (resolvedTeam) {
            initialTeamId = resolvedTeam.id;
            initialTeamName = resolvedTeam.name;
            writeActiveTeamSession({
              team_id: resolvedTeam.id,
              team_name: resolvedTeam.name,
              role: 'coach',
              route_override: resolvedTeam.route_override,
              code: storedTeam?.code,
            });
          }
        } else {
          // Non-super-admin coaches MUST be strictly scoped to their own coached team_id
          const verifiedStored = storedTeam
            ? myCoachTeams.find((t) => t.team_id === storedTeam.team_id)
            : null;
          const resolvedTeam = verifiedStored || myCoachTeams[0] || null;
          if (!resolvedTeam) {
            setIsAuthorizedCoach(false);
            return;
          }
          initialTeamId = resolvedTeam.team_id;
          initialTeamName = resolvedTeam.team_name;
          writeActiveTeamSession({
            team_id: resolvedTeam.team_id,
            team_name: resolvedTeam.team_name,
            role: 'coach',
            route_override: resolvedTeam.route_override,
            code: storedTeam?.code,
          });
        }

        setActiveTeamId(initialTeamId);
        setActiveTeamName(initialTeamName);
        await fetchScopedCoachData(initialTeamId, superAdmin);
      } catch (err: any) {
        if (mounted) {
          setFetchError(formatSupabaseError('coach_dashboard.auth', err));
          setAuthChecking(false);
        }
      }
    };

    init();
    return () => {
      mounted = false;
    };
  }, [fetchScopedCoachData]);

  const handleTeamSwitch = async (nextTeamId: string) => {
    if (!nextTeamId) return;

    if (isSuperAdmin) {
      const matched = allTeams.find((t) => t.id === nextTeamId);
      if (!matched) return;
      setSelectedAthleteId('SQUAD');
      setActiveTeamId(matched.id);
      setActiveTeamName(matched.name);
      writeActiveTeamSession({
        team_id: matched.id,
        team_name: matched.name,
        role: 'coach',
        route_override: matched.route_override,
      });
      await fetchScopedCoachData(matched.id, true);
      return;
    }

    // Regular coaches may ONLY switch between squads in their own team_memberships (role = 'coach')
    const matchedCoachTeam = coachedTeams.find((t) => t.team_id === nextTeamId);
    if (!matchedCoachTeam) return;

    setSelectedAthleteId('SQUAD');
    setActiveTeamId(matchedCoachTeam.team_id);
    setActiveTeamName(matchedCoachTeam.team_name);
    writeActiveTeamSession({
      team_id: matchedCoachTeam.team_id,
      team_name: matchedCoachTeam.team_name,
      role: 'coach',
      route_override: matchedCoachTeam.route_override,
    });
    await fetchScopedCoachData(matchedCoachTeam.team_id, false);
  };

  const handleAddSquadCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddSquadError(null);
    setAddSquadSuccess(null);

    const cleaned = addSquadCode.trim().toUpperCase();
    if (!cleaned) {
      setAddSquadError('Please enter a valid coach squad code.');
      return;
    }

    setAddingSquad(true);
    try {
      const res = await redeemTeamCode(cleaned);
      if (res.error || !res.data) {
        setAddSquadError(
          res.error || 'Invalid coach code. Please check the code with Apex Sports.'
        );
        return;
      }

      if (res.data.role !== 'coach') {
        setAddSquadError(
          'Invalid coach code. Please enter a valid coach squad code (player codes cannot be used here).'
        );
        return;
      }

      // Refresh strictly from auth.uid()'s own team_memberships via get_my_teams()
      const { data: myTeamsData } = await supabase.rpc('get_my_teams');
      const updatedCoachTeams = ((myTeamsData as MyTeamSummary[]) || []).filter(
        (t) => t.role === 'coach'
      );
      setCoachedTeams(updatedCoachTeams);

      setSelectedAthleteId('SQUAD');
      setActiveTeamId(res.data.team_id);
      setActiveTeamName(res.data.team_name);
      writeActiveTeamSession({
        team_id: res.data.team_id,
        team_name: res.data.team_name,
        role: 'coach',
        route_override: res.data.route_override,
      });

      setAddSquadCode('');
      setAddSquadSuccess(`Added "${res.data.team_name}" to your coached squads ✓`);
      await fetchScopedCoachData(res.data.team_id, isSuperAdmin);
    } catch (err: any) {
      setAddSquadError(formatSupabaseError('redeem_team_code.add_squad', err));
    } finally {
      setAddingSquad(false);
    }
  };

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setTeamCreateError(null);
    setTeamCreateSuccess(null);

    const cleanName = newTeamName.trim();
    const generated = generateTeamCodes(cleanName);
    const cleanPlayerCode = (newPlayerCode.trim() || generated.playerCode).toUpperCase();
    const cleanCoachCode = (newCoachCode.trim() || generated.coachCode).toUpperCase();
    const cleanRouteOverride = newRouteOverride.trim() || null;

    if (!cleanName) {
      setTeamCreateError('Please enter a Team / Client Name.');
      return;
    }

    if (cleanPlayerCode.length < 4 || cleanCoachCode.length < 4) {
      setTeamCreateError('Player code and coach code must each be at least 4 characters.');
      return;
    }

    if (cleanPlayerCode === cleanCoachCode) {
      setTeamCreateError('Player code and coach code must be different.');
      return;
    }

    setCreatingTeam(true);
    try {
      const { data, error } = await supabase
        .from('teams')
        .insert({
          name: cleanName,
          sport: newTeamSport,
          player_code: cleanPlayerCode,
          coach_code: cleanCoachCode,
          route_override: cleanRouteOverride,
        })
        .select('*')
        .single();

      if (error) {
        setTeamCreateError(formatSupabaseError('teams.insert', error));
        return;
      }

      const created = data as TeamRecord;
      setAllTeams((prev) => [...prev.filter((t) => t.id !== created.id), created]);
      if (!activeTeamId) {
        setActiveTeamId(created.id);
        setActiveTeamName(created.name);
        writeActiveTeamSession({
          team_id: created.id,
          team_name: created.name,
          role: 'coach',
          route_override: created.route_override,
        });
        await fetchScopedCoachData(created.id, true);
      }
      setNewTeamName('');
      setNewPlayerCode('');
      setNewCoachCode('');
      setNewRouteOverride('');
      setTeamCreateSuccess(
        `Created "${created.name}" — Player: ${created.player_code} · Coach: ${created.coach_code}`
      );
    } catch (err: any) {
      setTeamCreateError(formatSupabaseError('teams.insert.catch', err));
    } finally {
      setCreatingTeam(false);
    }
  };

  // Build per-athlete roster stats strictly for the single selected team
  const rosterRows: RosterRow[] = useMemo(() => {
    const sevenDaysAgo = getLocalIsoDate(6);

    return profiles
      .map((p) => {
        const myWellness = wellnessLogs.filter((w) => w.athlete_id === p.id);
        const mySessions = sessionLogs.filter((s) => s.athlete_id === p.id);
        const latestW = myWellness[0] || null;
        const recentInjury = myWellness.find(
          (w) => w.log_date >= sevenDaysAgo && w.injury_flag
        );
        const sessions7d = mySessions.filter((s) => s.session_date >= sevenDaysAgo);
        const { latestAcwr, load7dTotal } = computeSeriesFromLogs(
          myWellness,
          mySessions,
          1
        );

        const fullName =
          [p.first_name, p.last_name].filter(Boolean).join(' ') || p.email || 'Athlete';

        return {
          athleteId: p.id,
          name: fullName,
          email: p.email,
          sport: p.primary_sport || 'General',
          teamLabel: activeTeamName,
          latestReadiness: latestW ? computeCompositeReadiness(latestW) : null,
          latestWellnessDate: latestW?.log_date || null,
          injuryFlag: Boolean(recentInjury),
          injuryNote: recentInjury?.notes || '',
          load7d: load7dTotal,
          acwr: latestAcwr,
          isAcwrSpike: latestAcwr !== null && latestAcwr > 1.5,
          sessions7d: sessions7d.length,
        };
      })
      .sort((a, b) => {
        const dir = sortDir === 'asc' ? 1 : -1;
        if (sortBy === 'name') return a.name.localeCompare(b.name) * dir;
        if (sortBy === 'readiness') {
          const rA = a.latestReadiness ?? -1;
          const rB = b.latestReadiness ?? -1;
          return (rA - rB) * dir;
        }
        if (sortBy === 'load7d') return (a.load7d - b.load7d) * dir;
        if (sortBy === 'acwr') {
          const cA = a.acwr ?? -1;
          const cB = b.acwr ?? -1;
          return (cA - cB) * dir;
        }
        if (sortBy === 'lastCheckIn') {
          const dA = a.latestWellnessDate || '';
          const dB = b.latestWellnessDate || '';
          return dA.localeCompare(dB) * dir;
        }
        // Default priority sort: Injury Flags -> ACWR Spikes -> Lowest Readiness
        if (a.injuryFlag !== b.injuryFlag) return a.injuryFlag ? -1 : 1;
        if (a.isAcwrSpike !== b.isAcwrSpike) return a.isAcwrSpike ? -1 : 1;
        const rA = a.latestReadiness ?? 999;
        const rB = b.latestReadiness ?? 999;
        return rA - rB;
      });
  }, [profiles, wellnessLogs, sessionLogs, activeTeamName, sortBy, sortDir]);

  // Squad average KPIs (or selected athlete values when filtered)
  const kpiStats = useMemo(() => {
    if (selectedAthleteId !== 'SQUAD') {
      const target = rosterRows.find((r) => r.athleteId === selectedAthleteId);
      return {
        avg7dLoad: target ? target.load7d : 0,
        avgAcwr: target ? target.acwr : null,
      };
    }

    const withLoad = rosterRows.filter((r) => r.load7d > 0);
    const avg7dLoad =
      withLoad.length > 0
        ? Math.round(withLoad.reduce((sum, r) => sum + r.load7d, 0) / withLoad.length)
        : 0;

    const withAcwr = rosterRows.filter((r) => r.acwr !== null);
    const avgAcwr =
      withAcwr.length > 0
        ? Number(
            (
              withAcwr.reduce((sum, r) => sum + (r.acwr || 0), 0) / withAcwr.length
            ).toFixed(2)
          )
        : null;

    return { avg7dLoad, avgAcwr };
  }, [rosterRows, selectedAthleteId]);

  // Active logs for the 3 charts (Squad Average vs Selected Athlete)
  const chartScope = useMemo(() => {
    const profileIdSet = new Set(profiles.map((p) => p.id));

    if (selectedAthleteId !== 'SQUAD' && profileIdSet.has(selectedAthleteId)) {
      const w = wellnessLogs.filter((item) => item.athlete_id === selectedAthleteId);
      const s = sessionLogs.filter((item) => item.athlete_id === selectedAthleteId);
      const selected = profiles.find((p) => p.id === selectedAthleteId);
      const name = selected
        ? [selected.first_name, selected.last_name].filter(Boolean).join(' ') || selected.email
        : 'Selected Athlete';
      return {
        label: name,
        ...computeSeriesFromLogs(w, s, 1),
      };
    }

    const activeSessionAthletes = new Set(sessionLogs.map((item) => item.athlete_id)).size;
    return {
      label: `${activeTeamName} Average`,
      ...computeSeriesFromLogs(
        wellnessLogs,
        sessionLogs,
        Math.max(1, activeSessionAthletes)
      ),
    };
  }, [profiles, wellnessLogs, sessionLogs, selectedAthleteId, activeTeamName]);

  const todayIso = getLocalIsoDate(0);
  const checkInsToday = useMemo(
    () => wellnessLogs.filter((w) => w.log_date === todayIso).length,
    [wellnessLogs, todayIso]
  );

  const activeInjuryRows = rosterRows.filter((r) => r.injuryFlag);
  const activeSpikeRows = rosterRows.filter((r) => r.isAcwrSpike);

  const handleSignOut = async () => {
    await signOutAndClearApexCache();
    navigate('/login', { replace: true });
  };

  // --- Loading ---
  if (authChecking) {
    return (
      <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center px-4">
        <Loader2 className="w-6 h-6 animate-spin text-white mb-3" />
        <p className="text-xs font-mono uppercase tracking-[0.25em] text-neutral-400">
          Loading Coach Command Center...
        </p>
      </div>
    );
  }

  // --- Unauthenticated ---
  if (!signedInUserId) {
    return (
      <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center px-4">
        <div className="max-w-md w-full bg-neutral-950 border border-neutral-800 rounded-3xl p-8 text-center space-y-5">
          <img src="/images/logo.png" alt="Apex Sports" className="w-12 h-12 object-contain mx-auto" />
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.25em] text-neutral-400">
              Coach &amp; Admin Access
            </p>
            <h1 className="text-2xl font-black mt-1">Sign In Required</h1>
            <p className="text-sm text-neutral-400 mt-2">
              Sign in at <code className="text-white">/login</code> with your team coach code to access your squad dashboard.
            </p>
          </div>
          <Link
            to="/login"
            className="w-full py-3.5 px-5 rounded-xl bg-white text-black font-bold text-xs uppercase tracking-widest inline-flex items-center justify-center hover:bg-neutral-200 transition-colors"
          >
            Go to Portal Sign In
          </Link>
        </div>
      </div>
    );
  }

  // --- Non-Coach Access Denied ---
  if (!isAuthorizedCoach) {
    return (
      <div className="min-h-screen bg-black text-white flex flex-col items-center justify-center px-4">
        <div className="max-w-md w-full bg-neutral-950 border border-neutral-800 rounded-3xl p-8 text-center space-y-5">
          <ShieldCheck className="w-10 h-10 text-neutral-400 mx-auto" />
          <div>
            <h1 className="text-2xl font-black">Coach Access Restricted</h1>
            <p className="text-sm text-neutral-400 mt-2 leading-relaxed">
              The <code className="text-white">/coach</code> dashboard is restricted to verified team coaches and super admins.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <Link
              to={`/portal/${signedInUserId}`}
              className="w-full py-3 px-4 rounded-xl bg-white text-black font-bold text-xs uppercase tracking-widest hover:bg-neutral-200 transition-colors"
            >
              Return to Athlete Portal
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full py-3 px-4 rounded-xl bg-neutral-900 border border-neutral-800 text-neutral-300 hover:text-white text-xs font-bold uppercase tracking-widest transition-colors"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-white font-sans">
      {/* Sticky Monochrome Top Bar */}
      <header className="sticky top-0 z-30 bg-black/95 backdrop-blur-md border-b border-neutral-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img src="/images/logo.png" alt="Apex Sports" className="w-9 h-9 object-contain" />
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-[10px] font-mono uppercase tracking-[0.25em] text-neutral-400">
                  Coach Command Center
                </p>
                <span className="px-2 py-0.5 rounded bg-white text-black text-[10px] font-mono font-bold uppercase">
                  {activeTeamName}
                </span>
                {isSuperAdmin && (
                  <span className="px-2 py-0.5 rounded bg-neutral-900 border border-neutral-700 text-[10px] font-mono uppercase text-neutral-300">
                    Super Admin
                  </span>
                )}
              </div>
              <h1 className="text-lg sm:text-xl font-black uppercase tracking-tight text-white mt-0.5">
                {activeTeamName}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setShowCoachSettings((prev) => !prev);
                setAddSquadError(null);
                setAddSquadSuccess(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold uppercase tracking-wider transition-colors ${
                showCoachSettings
                  ? 'bg-white text-black border-white'
                  : 'bg-neutral-900 border-neutral-800 text-neutral-200 hover:text-white hover:border-neutral-600'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Settings</span>
            </button>
            <button
              type="button"
              onClick={() => fetchScopedCoachData(activeTeamId, isSuperAdmin)}
              disabled={loadingData}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-neutral-900 border border-neutral-800 text-xs font-bold uppercase tracking-wider text-neutral-200 hover:text-white hover:border-neutral-600 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <Link
              to="/"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-neutral-900 border border-neutral-800 text-xs font-bold uppercase tracking-wider text-neutral-300 hover:text-white transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Site</span>
            </Link>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-neutral-900 border border-neutral-800 text-xs font-bold uppercase tracking-wider text-neutral-300 hover:text-white transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Error Banner */}
        {fetchError && (
          <div className="p-4 rounded-2xl bg-red-950/60 border border-red-800/80 flex items-start gap-3 text-xs text-red-100">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-red-200 uppercase tracking-wider">
                Supabase Query Error
              </p>
              <p className="mt-0.5 leading-relaxed">{fetchError}</p>
            </div>
          </div>
        )}

        {/* Coach Profile / Settings & "Add Squad Code" Panel */}
        {showCoachSettings && (
          <section className="bg-neutral-950 border border-neutral-800 rounded-3xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-neutral-800 pb-4">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-[0.25em] text-neutral-400">
                  Coach Profile &amp; Squad Access
                </p>
                <h2 className="text-lg font-black uppercase tracking-tight text-white mt-0.5">
                  {[coachProfile?.first_name, coachProfile?.last_name].filter(Boolean).join(' ') ||
                    coachProfile?.email ||
                    'Coach Account'}
                </h2>
                {coachProfile?.email && (
                  <p className="text-xs text-neutral-400 mt-0.5">{coachProfile.email}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowCoachSettings(false)}
                aria-label="Close coach settings"
                className="p-2 rounded-xl bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-white hover:border-neutral-600 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Attached Squads List (strictly from auth.uid()'s team_memberships — zero codes shown) */}
              <div className="space-y-2.5">
                <p className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">
                  Your Attached Squads ({coachedTeams.length})
                </p>
                {coachedTeams.length === 0 ? (
                  <p className="text-xs text-neutral-500 bg-black border border-neutral-800 rounded-2xl p-4">
                    {isSuperAdmin
                      ? 'Super Admin account — you can switch across all teams from the Team Switcher.'
                      : 'No squads attached yet. Enter a coach squad code to attach your team.'}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {coachedTeams.map((squad) => {
                      const isCurrent = activeTeamId === squad.team_id;
                      return (
                        <div
                          key={squad.team_id}
                          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border ${
                            isCurrent
                              ? 'bg-white/10 border-white/40'
                              : 'bg-black border-neutral-800'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-white truncate">
                              {squad.team_name}
                            </p>
                            <p className="text-[11px] text-neutral-400">{squad.sport}</p>
                          </div>
                          {isCurrent ? (
                            <span className="px-2.5 py-1 rounded-lg bg-white text-black text-[10px] font-mono font-bold uppercase shrink-0">
                              Active
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleTeamSwitch(squad.team_id)}
                              className="px-2.5 py-1 rounded-lg bg-neutral-900 border border-neutral-700 text-[10px] font-bold uppercase tracking-wider text-neutral-200 hover:border-white hover:text-white shrink-0"
                            >
                              Switch
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Add Squad Code Form (requires valid coach_code via redeem_team_code) */}
              <form
                onSubmit={handleAddSquadCode}
                className="bg-black border border-neutral-800 rounded-2xl p-5 space-y-3.5 self-start"
              >
                <div>
                  <label
                    htmlFor="coach-add-squad-code"
                    className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-2"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    Add Squad Code
                  </label>
                  <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                    Coaching multiple age groups? Enter an authorized <strong className="text-neutral-200">coach code</strong> to attach another squad to your switcher. Player codes are not accepted.
                  </p>
                </div>

                {addSquadError && (
                  <div className="p-3 rounded-xl bg-red-950/60 border border-red-800/80 flex items-start gap-2 text-xs text-red-100">
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    <span>{addSquadError}</span>
                  </div>
                )}

                {addSquadSuccess && (
                  <div className="p-3 rounded-xl bg-emerald-950/60 border border-emerald-700/70 flex items-center gap-2 text-xs text-emerald-200 font-bold">
                    <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>{addSquadSuccess}</span>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    id="coach-add-squad-code"
                    type="text"
                    value={addSquadCode}
                    onChange={(e) => setAddSquadCode(e.target.value.toUpperCase())}
                    placeholder="e.g. BLOEMHOFCOACHU16"
                    autoCapitalize="characters"
                    spellCheck={false}
                    className="flex-1 bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm font-mono uppercase text-white placeholder:text-neutral-600 outline-none focus:border-white"
                  />
                  <button
                    type="submit"
                    disabled={addingSquad}
                    className="px-5 py-2.5 rounded-xl bg-white text-black hover:bg-neutral-200 text-xs font-black uppercase tracking-widest inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 shrink-0"
                  >
                    {addingSquad ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Adding...</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Squad</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </section>
        )}

        {/* Team Scope & Athlete Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 bg-neutral-950 border border-neutral-800 rounded-2xl p-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <label
              htmlFor="coach-team-switcher"
              className="text-[10px] font-mono uppercase tracking-widest text-neutral-500"
            >
              {isSuperAdmin ? 'Team Switcher:' : 'My Squads:'}
            </label>
            {isSuperAdmin ? (
              allTeams.length > 0 ? (
                <select
                  id="coach-team-switcher"
                  value={activeTeamId}
                  onChange={(e) => handleTeamSwitch(e.target.value)}
                  className="bg-black border border-neutral-700 rounded-xl px-3.5 py-2 text-xs font-bold text-white outline-none focus:border-white"
                >
                  {allTeams.map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.name} ({team.sport})
                    </option>
                  ))}
                </select>
              ) : (
                <span className="px-3 py-1.5 rounded-lg bg-neutral-900 border border-neutral-700 text-xs font-bold text-neutral-300">
                  No Teams Created Yet
                </span>
              )
            ) : coachedTeams.length > 1 ? (
              <select
                id="coach-team-switcher"
                value={activeTeamId}
                onChange={(e) => handleTeamSwitch(e.target.value)}
                className="bg-black border border-neutral-700 rounded-xl px-3.5 py-2 text-xs font-bold text-white outline-none focus:border-white"
              >
                {coachedTeams.map((team) => (
                  <option key={team.team_id} value={team.team_id}>
                    {team.team_name} ({team.sport})
                  </option>
                ))}
              </select>
            ) : (
              <span className="px-3 py-1.5 rounded-lg bg-white text-black text-xs font-bold uppercase tracking-wider">
                {activeTeamName}
              </span>
            )}
            {!isSuperAdmin && (
              <button
                type="button"
                onClick={() => {
                  setShowCoachSettings(true);
                  setAddSquadError(null);
                  setAddSquadSuccess(null);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-neutral-900 border border-neutral-800 text-[11px] font-bold text-neutral-300 hover:text-white hover:border-neutral-600 transition-colors"
              >
                <Plus className="w-3 h-3" />
                <span>Add Squad</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="coach-athlete-select"
              className="text-[10px] font-mono uppercase tracking-widest text-neutral-500"
            >
              Viewing:
            </label>
            <select
              id="coach-athlete-select"
              value={selectedAthleteId}
              onChange={(e) => setSelectedAthleteId(e.target.value)}
              className="bg-black border border-neutral-700 rounded-xl px-3 py-2 text-xs font-bold text-white outline-none focus:border-white"
            >
              <option value="SQUAD">Squad Average ({profiles.length})</option>
              {rosterRows.map((row) => (
                <option key={row.athleteId} value={row.athleteId}>
                  {row.name} ({row.sport})
                </option>
              ))}
            </select>
            {selectedAthleteId !== 'SQUAD' && (
              <button
                type="button"
                onClick={() => setSelectedAthleteId('SQUAD')}
                className="px-2.5 py-2 rounded-xl bg-neutral-900 border border-neutral-700 text-[11px] font-bold text-neutral-300 hover:text-white"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-5">
            <p className="text-[10px] font-mono uppercase tracking-widest text-neutral-500 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" />
              Active Athletes
            </p>
            <p className="text-3xl font-black text-white mt-2">{profiles.length}</p>
            <p className="text-xs text-neutral-400 mt-1">{checkInsToday} checked in today</p>
          </div>

          <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-5">
            <p className="text-[10px] font-mono uppercase tracking-widest text-neutral-500 flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5" />
              Avg 7-Day Load (AU)
            </p>
            <p className="text-3xl font-black text-white mt-2">
              {kpiStats.avg7dLoad.toLocaleString()}{' '}
              <span className="text-sm font-mono text-neutral-500">AU</span>
            </p>
            <p className="text-xs text-neutral-400 mt-1 truncate">{chartScope.label}</p>
          </div>

          <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-5">
            <p className="text-[10px] font-mono uppercase tracking-widest text-neutral-500 flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5" />
              Avg ACWR
            </p>
            <div className="flex items-baseline gap-2 mt-2">
              <p
                className={`text-3xl font-black ${
                  kpiStats.avgAcwr === null
                    ? 'text-neutral-500'
                    : kpiStats.avgAcwr > 1.5
                    ? 'text-red-500'
                    : kpiStats.avgAcwr >= 0.8 && kpiStats.avgAcwr <= 1.3
                    ? 'text-emerald-400'
                    : 'text-amber-300'
                }`}
              >
                {kpiStats.avgAcwr !== null ? kpiStats.avgAcwr.toFixed(2) : '—'}
              </p>
              {kpiStats.avgAcwr !== null && kpiStats.avgAcwr > 1.5 && (
                <span className="px-2 py-0.5 rounded bg-red-600/25 border border-red-500 text-[10px] font-bold uppercase text-red-300">
                  Spike &gt; 1.5
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-400 mt-1">
              Optimal: 0.8–1.3 &middot; {activeSpikeRows.length} spike(s)
            </p>
          </div>

          <div
            className={`rounded-2xl p-5 border ${
              activeInjuryRows.length > 0
                ? 'bg-red-950/35 border-red-800/80'
                : 'bg-neutral-950 border-neutral-800'
            }`}
          >
            <p className="text-[10px] font-mono uppercase tracking-widest text-neutral-400 flex items-center gap-1.5">
              <Flag
                className={`w-3.5 h-3.5 ${
                  activeInjuryRows.length > 0 ? 'text-red-400' : 'text-neutral-500'
                }`}
              />
              Injury / Niggle Flags (7d)
            </p>
            <p
              className={`text-3xl font-black mt-2 ${
                activeInjuryRows.length > 0 ? 'text-red-400' : 'text-white'
              }`}
            >
              {activeInjuryRows.length}
            </p>
            <p className="text-xs text-neutral-400 mt-1 truncate">
              {activeInjuryRows.length > 0
                ? activeInjuryRows.map((r) => r.name).join(', ')
                : 'No active red flags'}
            </p>
          </div>
        </div>

        {/* Active Red Flags Banner */}
        {(activeInjuryRows.length > 0 || activeSpikeRows.length > 0) && (
          <div className="bg-red-950/30 border border-red-800/70 rounded-2xl p-5 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-red-300">
              <AlertTriangle className="w-4 h-4 text-red-400" />
              <span>Coach Action Flags</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {activeInjuryRows.map((row) => (
                <button
                  key={`inj-${row.athleteId}`}
                  type="button"
                  onClick={() => setSelectedAthleteId(row.athleteId)}
                  className="px-3 py-1.5 rounded-xl bg-red-950/80 border border-red-700 text-xs text-red-100 hover:border-red-400 transition-colors text-left"
                >
                  <strong className="text-white">{row.name}</strong> &middot; Injury Flag
                  {row.injuryNote ? ` — "${row.injuryNote}"` : ''}
                </button>
              ))}
              {activeSpikeRows.map((row) => (
                <button
                  key={`acwr-${row.athleteId}`}
                  type="button"
                  onClick={() => setSelectedAthleteId(row.athleteId)}
                  className="px-3 py-1.5 rounded-xl bg-amber-950/70 border border-amber-700 text-xs text-amber-100 hover:border-amber-400 transition-colors"
                >
                  <strong className="text-white">{row.name}</strong> &middot; ACWR Spike (
                  {row.acwr?.toFixed(2)})
                </button>
              ))}
            </div>
          </div>
        )}

        {/* LIVE RECHARTS ANALYTICS GRID */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* GRAPH 1: sRPE Training Load */}
          <div className="bg-neutral-950 border border-neutral-800 rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">
                  {chartScope.label} &middot; Last 14 Days
                </p>
                <h2 className="text-lg font-black text-white uppercase tracking-tight flex items-center gap-2 mt-0.5">
                  <Flame className="w-4 h-4 text-white" />
                  sRPE Training Load
                </h2>
              </div>
              <span className="text-[10px] font-mono text-neutral-400">
                Daily Bar + 7d Rolling Line (AU)
              </span>
            </div>

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartScope.points} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#262626" vertical={false} />
                  <XAxis dataKey="label" stroke="#737373" fontSize={11} tickLine={false} />
                  <YAxis stroke="#737373" fontSize={11} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0a0a0a',
                      border: '1px solid #404040',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: '#fff',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar
                    dataKey="dailyLoad"
                    name="Daily sRPE Load (AU)"
                    fill="#ffffff"
                    fillOpacity={0.85}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                  />
                  <Line
                    type="monotone"
                    dataKey="rolling7d"
                    name="7-Day Rolling Avg (AU)"
                    stroke="#38bdf8"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: '#38bdf8' }}
                    activeDot={{ r: 5 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* GRAPH 2: ACWR */}
          <div className="bg-neutral-950 border border-neutral-800 rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">
                  {chartScope.label} &middot; 7d Acute : 28d Chronic
                </p>
                <h2 className="text-lg font-black text-white uppercase tracking-tight flex items-center gap-2 mt-0.5">
                  <TrendingUp className="w-4 h-4 text-white" />
                  ACWR Workload Ratio
                </h2>
              </div>
              <div className="flex items-center gap-2 text-[10px] font-mono">
                <span className="px-2 py-0.5 rounded bg-emerald-950/80 border border-emerald-700/60 text-emerald-300">
                  0.8–1.3 Optimal
                </span>
                <span className="px-2 py-0.5 rounded bg-red-950/80 border border-red-700/60 text-red-300">
                  &gt;1.5 Spike
                </span>
              </div>
            </div>

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartScope.points} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#262626" vertical={false} />
                  <XAxis dataKey="label" stroke="#737373" fontSize={11} tickLine={false} />
                  <YAxis domain={[0, 2.2]} stroke="#737373" fontSize={11} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0a0a0a',
                      border: '1px solid #404040',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: '#fff',
                    }}
                  />
                  <ReferenceArea
                    y1={0.8}
                    y2={1.3}
                    shape={(props: any) => (
                      <rect
                        x={props.x}
                        y={props.y}
                        width={props.width}
                        height={props.height}
                        fill="#10b981"
                        fillOpacity={0.14}
                      />
                    )}
                  />
                  <ReferenceLine
                    y={1.5}
                    stroke="#ef4444"
                    strokeDasharray="4 4"
                    label={{
                      value: 'Spike > 1.5',
                      position: 'insideTopRight',
                      fill: '#f87171',
                      fontSize: 10,
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="acwr"
                    name="ACWR"
                    stroke="#ffffff"
                    strokeWidth={2.5}
                    connectNulls
                    dot={(props: any) => {
                      const { cx, cy, payload } = props;
                      if (cx == null || cy == null || payload?.acwr == null) return <g key={`empty-${props.index}`} />;
                      const isSpike = payload.acwr > 1.5;
                      const isOptimal = payload.acwr >= 0.8 && payload.acwr <= 1.3;
                      return (
                        <circle
                          key={`acwr-dot-${payload.date}`}
                          cx={cx}
                          cy={cy}
                          r={isSpike ? 6 : 3.5}
                          fill={isSpike ? '#ef4444' : isOptimal ? '#34d399' : '#fbbf24'}
                          stroke="#000"
                          strokeWidth={1.5}
                        />
                      );
                    }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* GRAPH 3: Wellness Readiness Trend */}
          <div className="lg:col-span-2 bg-neutral-950 border border-neutral-800 rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">
                  {chartScope.label} &middot; Morning Wellness Composite
                </p>
                <h2 className="text-lg font-black text-white uppercase tracking-tight flex items-center gap-2 mt-0.5">
                  <HeartPulse className="w-4 h-4 text-white" />
                  Wellness Readiness Trend
                </h2>
              </div>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-red-950/70 border border-red-700/70 text-[10px] font-mono text-red-300">
                <span className="w-2 h-2 rounded-full bg-red-500" />
                Red Dot = Injury / Niggle Flag
              </span>
            </div>

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartScope.points} margin={{ top: 10, right: 16, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#262626" vertical={false} />
                  <XAxis dataKey="label" stroke="#737373" fontSize={11} tickLine={false} />
                  <YAxis domain={[0, 100]} unit="%" stroke="#737373" fontSize={11} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0a0a0a',
                      border: '1px solid #404040',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: '#fff',
                    }}
                    formatter={(val: any, name: any, item: any) => {
                      if (name === 'Composite Readiness' && item?.payload?.injuryFlag) {
                        return [`${val}% (⚠ Injury Flag: ${item.payload.injuryCount})`, name];
                      }
                      return [`${val}%`, name];
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Line
                    type="monotone"
                    dataKey="readiness"
                    name="Composite Readiness"
                    stroke="#ffffff"
                    strokeWidth={3}
                    connectNulls
                    dot={(props: any) => {
                      const { cx, cy, payload } = props;
                      if (cx == null || cy == null || payload?.readiness == null) {
                        return <g key={`w-empty-${props.index}`} />;
                      }
                      if (payload.injuryFlag) {
                        return (
                          <g key={`inj-dot-${payload.date}`}>
                            <circle cx={cx} cy={cy} r={8} fill="#ef4444" fillOpacity={0.28} />
                            <circle cx={cx} cy={cy} r={5} fill="#ef4444" stroke="#ffffff" strokeWidth={1.5} />
                          </g>
                        );
                      }
                      return (
                        <circle
                          key={`w-dot-${payload.date}`}
                          cx={cx}
                          cy={cy}
                          r={3.5}
                          fill="#ffffff"
                          stroke="#000000"
                          strokeWidth={1.5}
                        />
                      );
                    }}
                  />
                  <Line type="monotone" dataKey="sleepPct" name="Sleep" stroke="#60a5fa" strokeWidth={1.5} strokeDasharray="3 3" dot={false} connectNulls />
                  <Line type="monotone" dataKey="sorenessPct" name="Freshness (Soreness)" stroke="#fbbf24" strokeWidth={1.5} strokeDasharray="3 3" dot={false} connectNulls />
                  <Line type="monotone" dataKey="fatiguePct" name="Energy (Fatigue)" stroke="#a78bfa" strokeWidth={1.5} strokeDasharray="3 3" dot={false} connectNulls />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* LIVE DAILY READINESS ROSTER */}
        <div className="bg-neutral-950 border border-neutral-800 rounded-3xl overflow-hidden">
          <div className="p-6 border-b border-neutral-800 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-black uppercase tracking-tight flex items-center gap-2.5">
              <Activity className="w-5 h-5 text-white" />
              {activeTeamName} — Daily Readiness Roster
            </h2>
            <span className="text-[11px] font-mono text-neutral-500">
              Click any athlete row to scope charts
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-black text-neutral-500 text-[10px] font-mono uppercase tracking-widest border-b border-neutral-800">
                <tr>
                  <th className="px-6 py-3.5">
                    <button type="button" onClick={() => toggleSort('name')} className="inline-flex items-center gap-1 hover:text-white transition-colors uppercase">
                      <span>Athlete</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-6 py-3.5">Team / Sport</th>
                  <th className="px-6 py-3.5 text-center">
                    <button type="button" onClick={() => toggleSort('readiness')} className="inline-flex items-center gap-1 hover:text-white transition-colors uppercase">
                      <span>Readiness</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-6 py-3.5 text-center">
                    <button type="button" onClick={() => toggleSort('load7d')} className="inline-flex items-center gap-1 hover:text-white transition-colors uppercase">
                      <span>7d Load</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-6 py-3.5 text-center">
                    <button type="button" onClick={() => toggleSort('acwr')} className="inline-flex items-center gap-1 hover:text-white transition-colors uppercase">
                      <span>ACWR</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="px-6 py-3.5">Flags</th>
                  <th className="px-6 py-3.5 text-right">
                    <button type="button" onClick={() => toggleSort('lastCheckIn')} className="inline-flex items-center gap-1 hover:text-white transition-colors uppercase">
                      <span>Last Check-In</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-900 text-sm">
                {loadingData && rosterRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-12 text-center text-neutral-500 text-xs font-mono">
                      <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-white" />
                      Syncing athletes from Supabase...
                    </td>
                  </tr>
                ) : rosterRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-12 text-center text-neutral-500 text-xs">
                      {isSuperAdmin
                        ? `No athletes have joined ${activeTeamName} yet. Share the team player invite link below.`
                        : `No athletes have joined ${activeTeamName} yet.`}
                    </td>
                  </tr>
                ) : (
                  rosterRows.map((row) => {
                    const isSelected = selectedAthleteId === row.athleteId;
                    return (
                      <tr
                        key={row.athleteId}
                        onClick={() =>
                          setSelectedAthleteId(isSelected ? 'SQUAD' : row.athleteId)
                        }
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-white/10' : 'hover:bg-neutral-900/70'
                        }`}
                      >
                        <td className="px-6 py-4">
                          <p className="font-bold text-white">{row.name}</p>
                          <p className="text-xs text-neutral-500">{row.email}</p>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded bg-neutral-900 border border-neutral-800 text-[10px] font-mono uppercase text-neutral-300">
                              {row.teamLabel}
                            </span>
                            <span className="text-xs text-neutral-400">{row.sport}</span>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-center">
                          {row.latestReadiness !== null ? (
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black border border-neutral-800 font-mono text-xs font-bold ${
                                row.latestReadiness >= 80
                                  ? 'text-emerald-400'
                                  : row.latestReadiness >= 65
                                  ? 'text-amber-300'
                                  : 'text-red-400'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  row.latestReadiness >= 80
                                    ? 'bg-emerald-400'
                                    : row.latestReadiness >= 65
                                    ? 'bg-amber-300'
                                    : 'bg-red-500'
                                }`}
                              />
                              {row.latestReadiness}%
                            </span>
                          ) : (
                            <span className="text-xs text-neutral-600 font-mono">—</span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-center font-mono text-xs text-white">
                          {row.load7d > 0 ? `${row.load7d} AU` : '—'}
                        </td>
                        <td className="px-6 py-4 text-center">
                          {row.acwr !== null ? (
                            <span
                              className={`px-2 py-0.5 rounded font-mono text-xs font-bold ${
                                row.isAcwrSpike
                                  ? 'bg-red-600/25 border border-red-500 text-red-300'
                                  : row.acwr >= 0.8 && row.acwr <= 1.3
                                  ? 'bg-emerald-950/80 border border-emerald-700/60 text-emerald-300'
                                  : 'bg-amber-950/70 border border-amber-700/60 text-amber-300'
                              }`}
                            >
                              {row.acwr.toFixed(2)}
                            </span>
                          ) : (
                            <span className="text-xs text-neutral-600 font-mono">—</span>
                          )}
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex flex-wrap gap-1.5">
                            {row.injuryFlag && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-600/25 border border-red-500 text-[10px] font-bold uppercase text-red-300">
                                <AlertTriangle className="w-3 h-3" />
                                Injury Flag
                              </span>
                            )}
                            {row.isAcwrSpike && (
                              <span className="px-2 py-0.5 rounded bg-amber-600/25 border border-amber-500 text-[10px] font-bold uppercase text-amber-200">
                                Spike &gt; 1.5
                              </span>
                            )}
                            {!row.injuryFlag && !row.isAcwrSpike && (
                              <span className="text-xs text-neutral-600">Clear</span>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4 text-right font-mono text-xs text-neutral-400">
                          {row.latestWellnessDate ? formatAxisDate(row.latestWellnessDate) : 'No logs'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* SUPER ADMIN ONLY: TEAMS & CODES CREATOR */}
        {isSuperAdmin && (
          <section className="bg-neutral-950 border border-neutral-800 rounded-3xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4 border-b border-neutral-800 pb-5">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-[0.25em] text-neutral-400 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5" />
                  Super Admin Control
                </p>
                <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-white mt-1">
                  Teams &amp; Codes
                </h2>
                <p className="text-xs text-neutral-400 mt-1">
                  Create client schools/clubs with unique player &amp; coach codes and one-click invite links.
                </p>
              </div>
              <span className="text-xs font-mono text-neutral-500">
                {allTeams.length} active team(s)
              </span>
            </div>

            {teamCreateError && (
              <div className="p-3.5 rounded-xl bg-red-950/60 border border-red-800/80 flex items-start gap-2.5 text-xs text-red-100">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                <span>{teamCreateError}</span>
              </div>
            )}

            {teamCreateSuccess && (
              <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-700/70 flex items-center gap-2.5 text-xs text-emerald-200 font-bold">
                <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{teamCreateSuccess}</span>
              </div>
            )}

            {/* Create New Team Form */}
            <form
              onSubmit={handleCreateTeam}
              className="bg-black border border-neutral-800 rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-widest text-white flex items-center gap-2">
                  <Plus className="w-4 h-4" />
                  Create New Client / Team
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    const next = generateTeamCodes(newTeamName || 'APEX');
                    setNewPlayerCode(next.playerCode);
                    setNewCoachCode(next.coachCode);
                  }}
                  className="text-[11px] font-mono uppercase tracking-wider text-neutral-400 hover:text-white underline underline-offset-4"
                >
                  Auto-Generate Codes
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="lg:col-span-2">
                  <label className="block text-[10px] font-mono uppercase tracking-widest text-neutral-500 mb-1">
                    Team / Client Name
                  </label>
                  <input
                    type="text"
                    required
                    value={newTeamName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewTeamName(val);
                      if (!newPlayerCode && !newCoachCode && val.trim().length >= 3) {
                        const gen = generateTeamCodes(val);
                        setNewPlayerCode(gen.playerCode);
                        setNewCoachCode(gen.coachCode);
                      }
                    }}
                    placeholder="e.g. Bloemhof U19 Hockey"
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-600 outline-none focus:border-white"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-widest text-neutral-500 mb-1">
                    Sport
                  </label>
                  <select
                    value={newTeamSport}
                    onChange={(e) => setNewTeamSport(e.target.value)}
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none focus:border-white"
                  >
                    {[...PRIMARY_SPORT_OPTIONS, 'Cricket'].map((sportOpt) => (
                      <option key={sportOpt} value={sportOpt} className="bg-black text-white">
                        {sportOpt}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-widest text-neutral-500 mb-1">
                    Player Code
                  </label>
                  <input
                    type="text"
                    value={newPlayerCode}
                    onChange={(e) => setNewPlayerCode(e.target.value.toUpperCase())}
                    placeholder="Auto-generated"
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm font-mono uppercase text-white placeholder:text-neutral-600 outline-none focus:border-white"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-widest text-neutral-500 mb-1">
                    Coach Code
                  </label>
                  <input
                    type="text"
                    value={newCoachCode}
                    onChange={(e) => setNewCoachCode(e.target.value.toUpperCase())}
                    placeholder="Auto-generated"
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm font-mono uppercase text-white placeholder:text-neutral-600 outline-none focus:border-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
                <div className="w-full sm:w-64">
                  <label className="block text-[10px] font-mono uppercase tracking-widest text-neutral-500 mb-1">
                    Route Override (Optional)
                  </label>
                  <input
                    type="text"
                    value={newRouteOverride}
                    onChange={(e) => setNewRouteOverride(e.target.value)}
                    placeholder="Leave blank for /portal (e.g. /prg)"
                    className="w-full bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2 text-xs font-mono text-white placeholder:text-neutral-600 outline-none focus:border-white"
                  />
                </div>

                <button
                  type="submit"
                  disabled={creatingTeam}
                  className="px-6 py-2.5 rounded-xl bg-white text-black hover:bg-neutral-200 text-xs font-black uppercase tracking-widest inline-flex items-center gap-2 transition-colors disabled:opacity-50"
                >
                  {creatingTeam ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Creating...</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4" />
                      <span>Create Team &amp; Codes</span>
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* Existing Teams List with Copyable Invite Links */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {allTeams.map((team) => {
                const playerInvite = `${inviteBaseUrl}${encodeURIComponent(team.player_code)}`;
                const coachInvite = `${inviteBaseUrl}${encodeURIComponent(team.coach_code)}`;
                return (
                  <div
                    key={team.id}
                    className="bg-black border border-neutral-800 rounded-2xl p-5 space-y-4 hover:border-neutral-700 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-black text-white">{team.name}</h3>
                        <p className="text-xs text-neutral-400 mt-0.5">
                          {team.sport}
                          {team.route_override ? ` · Route: ${team.route_override}` : ' · Route: /portal'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleTeamSwitch(team.id)}
                        className="px-2.5 py-1 rounded-lg bg-neutral-900 border border-neutral-700 text-[10px] font-bold uppercase tracking-wider text-neutral-200 hover:border-white hover:text-white"
                      >
                        View Team
                      </button>
                    </div>

                    <div className="space-y-2.5 text-xs">
                      {/* Player Invite */}
                      <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">
                            Player Code
                          </p>
                          <p className="font-mono font-bold text-white">{team.player_code}</p>
                          <p className="text-[10px] font-mono text-neutral-500 truncate mt-0.5">
                            {playerInvite}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(playerInvite, `p-${team.id}`)}
                          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-black hover:bg-neutral-200 text-[10px] font-bold uppercase tracking-wider"
                        >
                          {copiedKey === `p-${team.id}` ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Link2 className="w-3.5 h-3.5" />
                              <span>Copy Link</span>
                            </>
                          )}
                        </button>
                      </div>

                      {/* Coach Invite */}
                      <div className="p-3 rounded-xl bg-neutral-950 border border-neutral-800 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[10px] font-mono uppercase tracking-widest text-neutral-500">
                            Coach Code
                          </p>
                          <p className="font-mono font-bold text-white">{team.coach_code}</p>
                          <p className="text-[10px] font-mono text-neutral-500 truncate mt-0.5">
                            {coachInvite}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(coachInvite, `c-${team.id}`)}
                          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-neutral-900 border border-neutral-700 text-white hover:border-white text-[10px] font-bold uppercase tracking-wider"
                        >
                          {copiedKey === `c-${team.id}` ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy Link</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
};

export default CoachDashboard;
