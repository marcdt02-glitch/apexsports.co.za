import React, { useEffect, useState, useRef } from 'react';
import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
} from 'recharts';
import {
  Calendar,
  TrendingUp,
  Activity,
  ChevronRight,
  Download,
  Image as ImageIcon,
  RefreshCw,
  Plus,
  AlertCircle,
} from 'lucide-react';
import {
  supabase,
  fetchSpatAssessmentsForAthlete,
  getAssessmentTimestamp,
  SpatAssessmentRecord,
  SpatSubscaleScores,
} from '../../lib/supabase';
import { downloadSpatDiagramPng, downloadSpatReportPdf } from '../../utils/spatExport';

const SUBSCALE_LABELS: Record<keyof SpatSubscaleScores, string> = {
  FCW: 'Freedom From Worry',
  GS: 'Goal Setting',
  V: 'Visualization',
  CCF: 'Confidence',
  CCN: 'Concentration',
};

const SUBSCALE_SHORT: Record<keyof SpatSubscaleScores, string> = {
  FCW: 'Worry Free',
  GS: 'Goal Setting',
  V: 'Visualization',
  CCF: 'Confidence',
  CCN: 'Concentration',
};

interface SpatHistoryProps {
  athleteId?: string;
  athleteName?: string;
  tier?: string;
  assessments?: SpatAssessmentRecord[];
  loading?: boolean;
  error?: string | null;
  monochrome?: boolean;
  prgTheme?: boolean;
  onStartNew?: () => void;
  onRefresh?: () => void;
}

const formatDate = (iso: string) => {
  try {
    return new Date(iso).toLocaleDateString('en-ZA', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
};

const formatDateTime = (iso: string) => {
  try {
    return new Date(iso).toLocaleString('en-ZA', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
};

const SpatHistory: React.FC<SpatHistoryProps> = ({
  athleteId,
  athleteName = 'Athlete',
  tier = 'pilot',
  assessments: externalAssessments,
  loading: externalLoading,
  error: externalError,
  monochrome = false,
  prgTheme = false,
  onStartNew,
  onRefresh,
}) => {
  const [internalAssessments, setInternalAssessments] = useState<SpatAssessmentRecord[]>([]);
  const [internalLoading, setInternalLoading] = useState<boolean>(!externalAssessments);
  const [internalError, setInternalError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hasSupabaseUser, setHasSupabaseUser] = useState<boolean>(Boolean(athleteId || externalAssessments));
  const chartRef = useRef<HTMLDivElement>(null);

  const isControlled = externalAssessments !== undefined;
  const assessments = isControlled ? externalAssessments : internalAssessments;
  const isLoading = isControlled ? Boolean(externalLoading) : internalLoading;
  const error = isControlled ? (externalError ?? null) : internalError;

  const fetchHistory = async () => {
    if (isControlled) {
      onRefresh?.();
      return;
    }

    setInternalLoading(true);
    setInternalError(null);
    try {
      let targetUserId = athleteId;
      if (!targetUserId) {
        const {
          data: { user },
        } = await supabase.auth.getUser();
        targetUserId = user?.id;
      }

      if (!targetUserId) {
        setHasSupabaseUser(false);
        setInternalAssessments([]);
        return;
      }

      setHasSupabaseUser(true);
      const { data, error: fetchError } = await fetchSpatAssessmentsForAthlete(targetUserId);

      if (fetchError) {
        throw new Error(fetchError);
      }

      setInternalAssessments(data);
    } catch (err: any) {
      console.error('Failed to load SPAT history:', err);
      setInternalError(err?.message || 'Unable to load saved SPAT assessments.');
    } finally {
      setInternalLoading(false);
    }
  };

  useEffect(() => {
    if (!isControlled) {
      fetchHistory();
    }
  }, [athleteId, isControlled]);

  useEffect(() => {
    if (assessments.length > 0 && (!selectedId || !assessments.some((a) => a.id === selectedId))) {
      setSelectedId(assessments[0].id);
    } else if (assessments.length === 0) {
      setSelectedId(null);
    }
  }, [assessments, selectedId]);

  const selected = assessments.find((a) => a.id === selectedId) || assessments[0] || null;
  const latest = assessments[0] || null;
  const previous = assessments[1] || null;
  const scoreDelta =
    latest && previous ? Number(latest.total_score) - Number(previous.total_score) : null;
  const bestScore =
    assessments.length > 0
      ? Math.max(...assessments.map((a) => Number(a.total_score) || 0))
      : 0;

  const handleSaveDiagramPng = async () => {
    if (!chartRef.current || !selected) return;
    try {
      await downloadSpatDiagramPng(chartRef.current, {
        athleteName,
        dateLabel: formatDate(getAssessmentTimestamp(selected)),
        tier,
        scores: selected.subscale_scores,
        totalScore: Number(selected.total_score) || 0,
      });
    } catch (err) {
      console.error('Failed to save diagram PNG:', err);
    }
  };

  const handleDownloadPDF = async () => {
    if (!chartRef.current || !selected) return;
    try {
      await downloadSpatReportPdf(chartRef.current, {
        athleteName,
        dateLabel: formatDate(getAssessmentTimestamp(selected)),
        tier,
        scores: selected.subscale_scores,
        totalScore: Number(selected.total_score) || 0,
      });
    } catch (err) {
      console.error('Failed to download PDF:', err);
    }
  };

  if (!isControlled && !hasSupabaseUser && !isLoading) {
    return null;
  }

  if (isLoading) {
    return (
      <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-8 text-center">
        <div className="w-6 h-6 border-2 border-white/20 border-t-white rounded-full animate-spin mx-auto mb-3" />
        <p className="text-xs uppercase tracking-widest text-neutral-400 font-mono">
          Loading SPAT History...
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-white shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-white">Could not load SPAT history</p>
            <p className="text-xs text-neutral-400 mt-1">{error}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={fetchHistory}
          className="px-4 py-2 rounded-full bg-white text-black text-xs font-bold uppercase tracking-wider hover:bg-neutral-200 transition-colors"
        >
          Retry
        </button>
      </div>
    );
  }

  if (assessments.length === 0) {
    return (
      <div className="bg-neutral-950 border border-neutral-800 rounded-2xl p-8 sm:p-10 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-neutral-900 border border-neutral-800 flex items-center justify-center mx-auto">
          <Activity className="w-6 h-6 text-white" />
        </div>
        <div className="space-y-1">
          <h3 className="text-lg font-bold text-white">No SPAT Assessments Yet</h3>
          <p className="text-sm text-neutral-400 max-w-md mx-auto">
            Complete your first 40-question Sport Psychology Assessment Tool to generate your baseline mental performance profile.
          </p>
        </div>
        {onStartNew && (
          <button
            type="button"
            onClick={onStartNew}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white text-black font-bold text-sm hover:bg-neutral-200 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Start SPAT Assessment
          </button>
        )}
      </div>
    );
  }

  const selectedScores = selected?.subscale_scores || {
    FCW: 0,
    GS: 0,
    V: 0,
    CCF: 0,
    CCN: 0,
  };

  const radarData = (Object.keys(SUBSCALE_SHORT) as Array<keyof SpatSubscaleScores>).map((key) => ({
    subject: SUBSCALE_SHORT[key],
    A: Number(selectedScores[key]) || 0,
    fullMark: 48,
  }));

  const accentStroke = prgTheme ? '#ceb888' : monochrome ? '#ffffff' : '#ef4444';
  const accentFill = prgTheme ? '#800000' : monochrome ? '#ffffff' : '#ef4444';
  const cardSurface = prgTheme
    ? 'bg-[#162447]/85 border-[#ceb888]/25'
    : 'bg-neutral-950 border-neutral-800';
  const innerSurface = prgTheme
    ? 'bg-[#0e1935] border-[#ceb888]/20'
    : 'bg-black border-neutral-800';
  const labelAccent = prgTheme ? 'text-[#ceb888]' : 'text-neutral-500';

  return (
    <div className="space-y-6">
      {/* Summary Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className={`${cardSurface} border rounded-2xl p-4 sm:p-5`}>
          <p className={`text-[10px] font-mono uppercase tracking-widest ${labelAccent}`}>
            Completed
          </p>
          <p className="text-2xl sm:text-3xl font-black text-white mt-1">
            {assessments.length}
          </p>
        </div>
        <div className={`${cardSurface} border rounded-2xl p-4 sm:p-5`}>
          <p className={`text-[10px] font-mono uppercase tracking-widest ${labelAccent}`}>
            Latest Total
          </p>
          <p className="text-2xl sm:text-3xl font-black text-white mt-1">
            {latest?.total_score ?? 0}
            <span className="text-xs font-medium text-slate-400 ml-1">/ 240</span>
          </p>
        </div>
        <div className={`${cardSurface} border rounded-2xl p-4 sm:p-5`}>
          <p className={`text-[10px] font-mono uppercase tracking-widest ${labelAccent}`}>
            Personal Best
          </p>
          <p className="text-2xl sm:text-3xl font-black text-white mt-1">
            {bestScore}
            <span className="text-xs font-medium text-slate-400 ml-1">/ 240</span>
          </p>
        </div>
        <div className={`${cardSurface} border rounded-2xl p-4 sm:p-5`}>
          <p className={`text-[10px] font-mono uppercase tracking-widest ${labelAccent}`}>
            Last Change
          </p>
          <p className="text-2xl sm:text-3xl font-black text-white mt-1 flex items-center gap-1">
            {scoreDelta === null ? (
              <span className="text-slate-400 text-lg">Baseline</span>
            ) : (
              <>
                <TrendingUp className={`w-4 h-4 ${prgTheme ? 'text-[#ceb888]' : 'text-neutral-400'}`} />
                {scoreDelta > 0 ? `+${scoreDelta}` : scoreDelta}
              </>
            )}
          </p>
        </div>
      </div>

      {/* Main Split: Selected Assessment Profile + History List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Selected Detail Card */}
        {selected && (
          <div className="lg:col-span-7 space-y-4">
            <div
              ref={chartRef}
              className={`${cardSurface} border rounded-2xl p-5 sm:p-6`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <p className={`text-[10px] font-mono uppercase tracking-widest ${labelAccent}`}>
                    Selected Profile
                  </p>
                  <h3 className="text-lg sm:text-xl font-black text-white">
                    {formatDateTime(getAssessmentTimestamp(selected))}
                  </h3>
                </div>
                <div className={`px-3.5 py-1.5 rounded-full font-black text-sm ${
                  prgTheme
                    ? 'bg-[#800000] text-[#ceb888] border border-[#ceb888]/40'
                    : 'bg-white text-black'
                }`}>
                  {selected.total_score} / 240
                </div>
              </div>

              <div className="h-[290px] sm:h-[340px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart cx="50%" cy="50%" outerRadius="74%" data={radarData}>
                    <PolarGrid stroke={prgTheme ? '#2c4070' : '#262626'} />
                    <PolarAngleAxis
                      dataKey="subject"
                      tick={{ fill: prgTheme ? '#f1e5c8' : '#e5e5e5', fontSize: 11, fontWeight: 700 }}
                    />
                    <PolarRadiusAxis angle={30} domain={[0, 48]} tick={false} axisLine={false} />
                    <Radar
                      name="SPAT Score"
                      dataKey="A"
                      stroke={accentStroke}
                      strokeWidth={2.5}
                      fill={accentFill}
                      fillOpacity={prgTheme ? 0.48 : monochrome ? 0.2 : 0.35}
                    />
                  </RadarChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mt-4">
                {(Object.keys(SUBSCALE_LABELS) as Array<keyof SpatSubscaleScores>).map((key) => {
                  const val = Number(selectedScores[key]) || 0;
                  return (
                    <div
                      key={key}
                      className={`p-3 rounded-xl border text-center ${innerSurface}`}
                    >
                      <div className={`text-[10px] font-mono uppercase tracking-wider truncate ${labelAccent}`}>
                        {key}
                      </div>
                      <div className="text-xl font-black text-white mt-0.5">{val}</div>
                      <div className="text-[10px] text-slate-400">/ 48</div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleSaveDiagramPng}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-bold uppercase tracking-wider transition-colors ${
                    prgTheme
                      ? 'bg-[#ceb888] text-[#0d1730] hover:bg-[#decba0]'
                      : 'bg-white text-black hover:bg-neutral-200'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  Save Diagram PNG
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPDF}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-bold uppercase tracking-wider transition-colors ${
                    prgTheme
                      ? 'bg-[#162447] border border-[#ceb888]/30 text-white hover:bg-[#1e3160]'
                      : 'bg-neutral-900 border border-neutral-800 text-white hover:bg-neutral-800'
                  }`}
                >
                  <Download className="w-3.5 h-3.5" />
                  Download PDF
                </button>
              </div>
              {onStartNew && (
                <button
                  type="button"
                  onClick={onStartNew}
                  className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold uppercase tracking-wider transition-colors ${
                    prgTheme
                      ? 'bg-[#800000] border border-[#ceb888]/40 text-white hover:bg-[#9b1c1c]'
                      : 'bg-neutral-900 border border-neutral-700 text-white hover:bg-neutral-800'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  New SPAT Assessment
                </button>
              )}
            </div>
          </div>
        )}

        {/* Saved Attempts List */}
        <div className={`lg:col-span-5 ${cardSurface} border rounded-2xl p-5 flex flex-col`}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold uppercase tracking-widest text-white">
                Saved History
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Synced across all devices
              </p>
            </div>
            <button
              type="button"
              onClick={fetchHistory}
              title="Refresh history"
              className={`p-2 rounded-lg border transition-colors ${
                prgTheme
                  ? 'border-[#ceb888]/25 text-[#ceb888] hover:bg-[#1e3160]'
                  : 'border-neutral-800 text-neutral-400 hover:text-white hover:border-neutral-700'
              }`}
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-2.5 overflow-y-auto max-h-[440px] pr-1">
            {assessments.map((item, idx) => {
              const isSelected = selected?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full text-left p-4 rounded-xl border transition-all ${
                    isSelected
                      ? prgTheme
                        ? 'bg-[#800000] text-white border-[#ceb888]'
                        : 'bg-white text-black border-white'
                      : prgTheme
                      ? 'bg-[#0e1935] border-[#ceb888]/20 text-white hover:border-[#ceb888]/50'
                      : 'bg-black border-neutral-800 text-white hover:border-neutral-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Calendar
                        className={`w-4 h-4 shrink-0 ${
                          isSelected
                            ? prgTheme ? 'text-[#ceb888]' : 'text-black'
                            : prgTheme ? 'text-[#ceb888]/70' : 'text-neutral-500'
                        }`}
                      />
                      <span className="text-xs font-bold truncate">
                        {formatDate(getAssessmentTimestamp(item))}
                      </span>
                      {idx === 0 && (
                        <span
                          className={`text-[10px] font-mono uppercase px-1.5 py-0.5 rounded ${
                            isSelected
                              ? prgTheme
                                ? 'bg-[#ceb888] text-[#0d1730] font-bold'
                                : 'bg-black text-white'
                              : prgTheme
                              ? 'bg-[#162447] text-[#ceb888] border border-[#ceb888]/30'
                              : 'bg-neutral-900 text-neutral-300 border border-neutral-700'
                          }`}
                        >
                          Latest
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-base font-black">{item.total_score}</span>
                      <span
                        className={`text-[10px] ${
                          isSelected
                            ? prgTheme ? 'text-[#ceb888]' : 'text-neutral-700'
                            : 'text-slate-400'
                        }`}
                      >
                        /240
                      </span>
                      <ChevronRight
                        className={`w-4 h-4 ${
                          isSelected
                            ? prgTheme ? 'text-[#ceb888]' : 'text-black'
                            : 'text-slate-500'
                        }`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-5 gap-1.5 mt-3">
                    {(Object.keys(SUBSCALE_LABELS) as Array<keyof SpatSubscaleScores>).map((k) => (
                      <div
                        key={k}
                        className={`text-center py-1 rounded-md text-[10px] font-mono ${
                          isSelected
                            ? prgTheme
                              ? 'bg-black/25 text-white'
                              : 'bg-black/10 text-black'
                            : prgTheme
                            ? 'bg-[#162447] text-slate-200'
                            : 'bg-neutral-900 text-neutral-400'
                        }`}
                      >
                        <div className="opacity-75">{k}</div>
                        <div className="font-bold">
                          {item.subscale_scores?.[k] ?? 0}
                        </div>
                      </div>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

export default SpatHistory;
