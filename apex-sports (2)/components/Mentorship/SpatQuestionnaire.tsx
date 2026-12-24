import React, { useState, useRef } from 'react';
import { Radar, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer } from 'recharts';
import { Download, Image as ImageIcon, ChevronRight, CheckCircle, AlertCircle, RefreshCw, Loader2 } from 'lucide-react';
import { supabase, SpatAssessmentRecord, SpatSubscaleScores } from '../../lib/supabase';
import { downloadSpatDiagramPng, downloadSpatReportPdf } from '../../utils/spatExport';

// --- DATA & CONFIG ---

type Category = 'FCW' | 'GS' | 'V' | 'CCF' | 'CCN';

const CATEGORIES: Record<Category, string> = {
    FCW: 'Freedom From Worry',
    GS: 'Goal Setting',
    V: 'Visualization',
    CCF: 'Confidence',
    CCN: 'Concentration'
};

// Questions Mapped to Categories
// FCW: 1, 6, 11, 16, 21, 26, 31, 36
// GS: 2, 7, 12, 17, 22, 27, 32, 37
// V: 3, 8, 13, 18, 23, 28, 33, 38
// CCF: 4, 9, 14, 19, 24, 29, 34, 39
// CCN: 5, 10, 15, 20, 25, 30, 35, 40

interface Question {
    id: number;
    textEn: string;
    textAf: string;
    category: Category;
    isReverse: boolean; // True if "Agree" = Bad (Worry, Distraction, etc.)
}

const QUESTIONS: Question[] = [
    { id: 1, textEn: "I worry about making mistakes", textAf: "Ek bekommer my dat ek foute sal maak", category: 'FCW', isReverse: true },
    { id: 2, textEn: "I, myself, set my goals", textAf: "Ek stel self my doelwitte", category: 'GS', isReverse: false },
    { id: 3, textEn: "I visualise my sport just before going into competitions", textAf: "Ek visualiseer my sport net voordat ŉ kompetisie begin", category: 'V', isReverse: false },
    { id: 4, textEn: "I look forward to important competitions", textAf: "Ek sien uit na belangrike kompetisies", category: 'CCF', isReverse: false },
    { id: 5, textEn: "When a competition is not going well, my concentration is easily distracted", textAf: "Wanneer ‘n kompetisie nie so goed gaan nie word my konsentrasie maklik ontwrig", category: 'CCN', isReverse: true },

    { id: 6, textEn: "Before a competition I am concerned that I may not do as well as I could", textAf: "Ek is bekommerd dat ek nie so goed sal doen as wat ek kan nie", category: 'FCW', isReverse: true },
    { id: 7, textEn: "I set realistic, but challenging goals", textAf: "Ek stel realistiese maar uitdagende doewitte", category: 'GS', isReverse: false },
    { id: 8, textEn: "I find it easy to visualise clear mental pictures", textAf: "Ek vind dit maklik om ŉ duidelike prentjie te visualiseer", category: 'V', isReverse: false },
    { id: 9, textEn: "I enjoy the challenges of important competitions", textAf: "Ek geniet die uitdagings", category: 'CCF', isReverse: false },
    { id: 10, textEn: "I can effectively block out negative thoughts", textAf: "Ek kan negatiewe gedagtes effektief blokkeer", category: 'CCN', isReverse: false },

    { id: 11, textEn: "Before I compete, I worry about not performing well", textAf: "Voor ek deelneem, is ek bekommerd dat ek nie goed sal vaar nie", category: 'FCW', isReverse: true },
    { id: 12, textEn: "I set very specific goals for myself daily or weekly", textAf: "Op ‘n daaglikse of weeklikse basis stel ek spesifieke doelwitte", category: 'GS', isReverse: false },
    { id: 13, textEn: "I visualise my sport in my imagination during practice", textAf: "Ek visualiseer my sport tydens oefensessies", category: 'V', isReverse: false },
    { id: 14, textEn: "Before competitions I am confident I can meet challenges", textAf: "Voor kompetisies is ek vol vertroue dat ek die uitdagings kan hanteer", category: 'CCF', isReverse: false },
    { id: 15, textEn: "I have trouble concentrating during important competitions", textAf: "Ek het probleme om te konsentreer", category: 'CCN', isReverse: true },

    { id: 16, textEn: "I have doubts about my ability in sport", textAf: "Ek twyfel oor my sportvermoë", category: 'FCW', isReverse: true },
    { id: 17, textEn: "I set specific goals for each practice session", textAf: "Ek stel spesifieke doelwitte vir elke oefensessie", category: 'GS', isReverse: false },
    { id: 18, textEn: "I use visualisation just before a competition", textAf: "Ek maak gebruik van visualisering net voor die begin", category: 'V', isReverse: false },
    { id: 19, textEn: "I can control my nervousness", textAf: "Ek kan my senuagtigheid beheer", category: 'CCF', isReverse: false },
    { id: 20, textEn: "My thoughts interfere with my performance", textAf: "My gedagtes meng in met my prestasie", category: 'CCN', isReverse: true },

    { id: 21, textEn: "I am concerned that others will be disappointed", textAf: "Ek is bekommerd dat ander mense teleurgesteld sal wees", category: 'FCW', isReverse: true },
    { id: 22, textEn: "I monitor the progress towards my goals", textAf: "Ek monitor my vordering oppad na my doelwitte", category: 'GS', isReverse: false },
    { id: 23, textEn: "I visualise my sport during competitions", textAf: "Ek visualiseer my sport tydens kompetisies", category: 'V', isReverse: false },
    { id: 24, textEn: "Before competitions I am confident I will perform well", textAf: "Voor kompetisies is ek vol vetroue dat ek goed sal presteer", category: 'CCF', isReverse: false },
    { id: 25, textEn: "My concentration lets me down", textAf: "My konsentrasie laat my in die steek", category: 'CCN', isReverse: true },

    { id: 26, textEn: "I feel threatened by important competitions", textAf: "Ek ervaar belangrike kompetisies as bedreigend", category: 'FCW', isReverse: true },
    { id: 27, textEn: "My goals all have deadlines", textAf: "Al my doelwitte het teikendatums", category: 'GS', isReverse: false },
    { id: 28, textEn: "I can clearly visualise my future performances", textAf: "Ek kan duidelik my toekomstige sportvertoning visualiseer", category: 'V', isReverse: false },
    { id: 29, textEn: "The more important the competition, the more enjoyable it is", textAf: "Hoe belangriker die kompetisie, hoe meer geniet ek dit", category: 'CCF', isReverse: false },
    { id: 30, textEn: "I continue to concentrate well even after making a mistake", textAf: "Ek hou aan om goed te konsentreer selfs as ek ‘n fout maak", category: 'CCN', isReverse: false },

    { id: 31, textEn: "I experience thoughts of failure", textAf: "Ek ervaar gedagtes van mislukking", category: 'FCW', isReverse: true },
    { id: 32, textEn: "My specific goals lead me to my long-term goal", textAf: "My spesifieke doelwitte lei my na my langtermyndoel", category: 'GS', isReverse: false },
    { id: 33, textEn: "I set aside specific times to practise visualisation", textAf: "Ek reserveer spesifieke tye om my sport in my verbeelding te beoefen", category: 'V', isReverse: false },
    { id: 34, textEn: "I can handle unexpected stress", textAf: "Ek kan onverwagte stres hanteer", category: 'CCF', isReverse: false },
    { id: 35, textEn: "Unexpected things disrupt my concentration", textAf: "Onverwagte gebeure ontwrig my konsentrasie", category: 'CCN', isReverse: true },

    { id: 36, textEn: "I worry about failing", textAf: "Ek is bekommerd dat ek sal misluk", category: 'FCW', isReverse: true },
    { id: 37, textEn: "I set specific goals for every competition", textAf: "Ek stel spesifieke doelwitte vir elke kompetisie", category: 'GS', isReverse: false },
    { id: 38, textEn: "I can clearly visualise my previous performances", textAf: "Ek kan my vorige sportvertonings duidelik visualiseer", category: 'V', isReverse: false },
    { id: 39, textEn: "I am confident I can handle the pressure", textAf: "Ek het die vertroue dat ek die druk kan hanteer", category: 'CCF', isReverse: false },
    { id: 40, textEn: "I can quickly refocus my concentration after distraction", textAf: "Ek kan vinnig my konsentrasie herfokus", category: 'CCN', isReverse: false }
];

interface SpatProps {
    athleteName: string;
    tier: string;
    athleteId?: string;
    monochrome?: boolean;
    prgTheme?: boolean;
    onSaved?: (record: SpatAssessmentRecord) => void;
    onViewHistory?: () => void;
}

const SpatQuestionnaire: React.FC<SpatProps> = ({
    athleteName,
    tier,
    athleteId,
    monochrome = false,
    prgTheme = false,
    onSaved,
    onViewHistory,
}) => {
    const [answers, setAnswers] = useState<Record<number, number>>({});
    const [showResults, setShowResults] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [saveStatus, setSaveStatus] = useState<'idle' | 'saved' | 'error'>('idle');
    const [saveError, setSaveError] = useState<string | null>(null);
    const chartRef = useRef<HTMLDivElement>(null);

    const completedCount = Object.keys(answers).length;
    const progress = (completedCount / 40) * 100;

    const handleAnswer = (qId: number, value: number) => {
        setAnswers(prev => ({ ...prev, [qId]: value }));
    };

    const calculateScore = (cat: Category) => {
        return QUESTIONS.filter(q => q.category === cat).reduce((sum, q) => {
            const val = answers[q.id] ?? 0;
            // REVERSE SCORING for Negative Items
            // 0 => 6, 1 => 5, 2 => 4, 3 => 3, 4 => 2, 5 => 1, 6 => 0
            const score = q.isReverse ? (6 - val) : val;
            return sum + score;
        }, 0);
    };

    const scores: SpatSubscaleScores = {
        FCW: calculateScore('FCW'),
        GS: calculateScore('GS'),
        V: calculateScore('V'),
        CCF: calculateScore('CCF'),
        CCN: calculateScore('CCN')
    };

    const totalScore = scores.FCW + scores.GS + scores.V + scores.CCF + scores.CCN;

    const radarData = [
        { subject: 'Worry Free', A: scores.FCW, fullMark: 48 },
        { subject: 'Goal Setting', A: scores.GS, fullMark: 48 },
        { subject: 'Visualization', A: scores.V, fullMark: 48 },
        { subject: 'Confidence', A: scores.CCF, fullMark: 48 },
        { subject: 'Concentration', A: scores.CCN, fullMark: 48 }
    ];

    const persistAssessment = async () => {
        setIsSaving(true);
        setSaveError(null);

        try {
            let resolvedUserId = athleteId;
            if (!resolvedUserId) {
                const { data: { user } } = await supabase.auth.getUser();
                resolvedUserId = user?.id;
            }

            if (!resolvedUserId) {
                setSaveStatus('idle');
                return;
            }

            const rawResponses: Record<string, number> = {};
            Object.entries(answers).forEach(([qId, val]) => {
                rawResponses[String(qId)] = Number(val);
            });

            const { data, error } = await supabase
                .from('spat_assessments')
                .insert({
                    athlete_id: resolvedUserId,
                    raw_responses: rawResponses,
                    subscale_scores: scores,
                    total_score: totalScore,
                })
                .select()
                .single();

            if (error) {
                throw error;
            }

            setSaveStatus('saved');
            if (data) {
                onSaved?.(data as SpatAssessmentRecord);
            }
        } catch (err: any) {
            console.error('Failed to save SPAT assessment:', err);
            setSaveStatus('error');
            setSaveError(err?.message || 'Could not save assessment to Supabase.');
        } finally {
            setIsSaving(false);
        }
    };

    const handleSubmitAssessment = async () => {
        if (completedCount < 40 || isSaving) return;
        await persistAssessment();
        setShowResults(true);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleSaveDiagramPng = async () => {
        if (!chartRef.current) return;
        try {
            await downloadSpatDiagramPng(chartRef.current, {
                athleteName,
                tier,
                scores,
                totalScore,
            });
        } catch (err) {
            console.error('Failed to save diagram PNG:', err);
        }
    };

    const handleDownloadPDF = async () => {
        if (!chartRef.current) return;
        try {
            await downloadSpatReportPdf(chartRef.current, {
                athleteName,
                tier,
                scores,
                totalScore,
            });
        } catch (err) {
            console.error('Failed to download PDF:', err);
        }
    };

    if (showResults) {
        return (
            <div className="space-y-6 sm:space-y-8 animate-in fade-in zoom-in duration-500">
                {saveStatus === 'saved' && (
                    <div className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl text-xs ${
                        prgTheme
                            ? 'bg-[#162447]/90 border border-[#ceb888]/30 text-slate-200'
                            : 'bg-neutral-950 border border-neutral-800 text-neutral-300'
                    }`}>
                        <div className="flex items-center gap-2">
                            <CheckCircle className={`w-4 h-4 shrink-0 ${prgTheme ? 'text-[#ceb888]' : 'text-white'}`} />
                            <span>Assessment saved to your profile and synced across devices.</span>
                        </div>
                        {onViewHistory && (
                            <button
                                type="button"
                                onClick={onViewHistory}
                                className={`font-bold underline underline-offset-4 shrink-0 ${
                                    prgTheme ? 'text-[#ceb888] hover:text-white' : 'text-white hover:text-neutral-300'
                                }`}
                            >
                                View History
                            </button>
                        )}
                    </div>
                )}

                {saveStatus === 'error' && (
                    <div className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl text-xs ${
                        prgTheme
                            ? 'bg-[#2a121b] border border-[#800000] text-slate-100'
                            : 'bg-neutral-950 border border-neutral-700 text-neutral-200'
                    }`}>
                        <div className="flex items-start gap-2">
                            <AlertCircle className={`w-4 h-4 shrink-0 mt-0.5 ${prgTheme ? 'text-[#ceb888]' : 'text-white'}`} />
                            <div>
                                <p className="font-bold text-white">Results computed, but cloud save failed</p>
                                <p className="text-slate-300 mt-0.5">{saveError}</p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={persistAssessment}
                            disabled={isSaving}
                            className="px-4 py-2 rounded-full bg-[#ceb888] text-[#0d1730] font-bold uppercase tracking-wider text-xs hover:bg-[#decba0] transition-colors disabled:opacity-50 shrink-0"
                        >
                            {isSaving ? 'Retrying...' : 'Retry Save'}
                        </button>
                    </div>
                )}

                <div ref={chartRef} className={`p-6 sm:p-8 rounded-3xl border text-center ${
                    prgTheme
                        ? 'bg-[#132042]/95 border-[#ceb888]/25 shadow-xl'
                        : 'bg-black border-neutral-800'
                }`}>
                    <h2 className="text-2xl sm:text-3xl font-black text-white mb-2">Mental Performance Profile</h2>
                    <p className="text-slate-300 text-sm mb-4">Based on the BIG-5 Sport Psych Assessment Tool</p>

                    <div className={`inline-flex items-baseline gap-2 px-5 py-2 rounded-full border mb-6 ${
                        prgTheme
                            ? 'bg-[#0e1935] border-[#ceb888]/35'
                            : 'bg-neutral-950 border-neutral-800'
                    }`}>
                        <span className={`text-[11px] font-mono uppercase tracking-widest ${prgTheme ? 'text-[#ceb888]' : 'text-neutral-400'}`}>Total Score</span>
                        <span className="text-2xl font-black text-white">{totalScore}</span>
                        <span className="text-xs text-slate-400">/ 240</span>
                    </div>

                    <div className="h-[320px] sm:h-[400px] w-full max-w-2xl mx-auto">
                        <ResponsiveContainer width="100%" height="100%">
                            <RadarChart cx="50%" cy="50%" outerRadius="78%" data={radarData}>
                                <PolarGrid stroke={prgTheme ? '#2c4070' : '#333'} />
                                <PolarAngleAxis dataKey="subject" tick={{ fill: prgTheme ? '#f1e5c8' : 'white', fontSize: 12, fontWeight: 'bold' }} />
                                <PolarRadiusAxis angle={30} domain={[0, 48]} tick={false} axisLine={false} />
                                <Radar
                                    name="Athlete"
                                    dataKey="A"
                                    stroke={prgTheme ? '#ceb888' : monochrome ? '#ffffff' : '#ef4444'}
                                    strokeWidth={3}
                                    fill={prgTheme ? '#800000' : monochrome ? '#ffffff' : '#ef4444'}
                                    fillOpacity={prgTheme ? 0.5 : monochrome ? 0.25 : 0.4}
                                />
                            </RadarChart>
                        </ResponsiveContainer>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4 mt-8">
                        {Object.entries(scores).map(([key, score]) => (
                            <div
                                key={key}
                                className={`p-4 rounded-xl border ${
                                    prgTheme
                                        ? 'bg-[#0e1935] border-[#ceb888]/25'
                                        : monochrome
                                        ? 'bg-neutral-950 border-neutral-800'
                                        : score > 36
                                        ? 'bg-green-900/20 border-green-800'
                                        : score < 20
                                        ? 'bg-red-900/20 border-red-800'
                                        : 'bg-neutral-900 border-neutral-800'
                                }`}
                            >
                                <div className={`text-[11px] uppercase tracking-widest mb-1 ${prgTheme ? 'text-[#ceb888]' : 'text-gray-500'}`}>{CATEGORIES[key as Category]}</div>
                                <div
                                    className={`text-2xl font-black ${
                                        prgTheme || monochrome
                                            ? 'text-white'
                                            : score > 36
                                            ? 'text-green-500'
                                            : score < 20
                                            ? 'text-red-500'
                                            : 'text-white'
                                    }`}
                                >
                                    {score}
                                    <span className="text-xs font-normal text-slate-400 ml-1">/48</span>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="flex flex-wrap justify-center gap-3 sm:gap-4">
                    <button
                        type="button"
                        onClick={() => {
                            setAnswers({});
                            setShowResults(false);
                            setSaveStatus('idle');
                            setSaveError(null);
                        }}
                        className={`flex items-center gap-2 px-6 py-3 rounded-full font-bold text-sm transition-colors ${
                            prgTheme
                                ? 'bg-[#162447] border border-[#ceb888]/30 text-white hover:bg-[#1e3160]'
                                : 'bg-neutral-900 border border-neutral-800 text-white hover:bg-neutral-800'
                        }`}
                    >
                        <RefreshCw className="w-4 h-4" />
                        Retake Assessment
                    </button>
                    {onViewHistory && (
                        <button
                            type="button"
                            onClick={onViewHistory}
                            className={`flex items-center gap-2 px-6 py-3 rounded-full font-bold text-sm transition-colors ${
                                prgTheme
                                    ? 'bg-[#800000] text-white border border-[#ceb888]/40 hover:bg-[#9b1c1c]'
                                    : 'bg-white text-black hover:bg-neutral-200'
                            }`}
                        >
                            View Saved History
                        </button>
                    )}
                    <div className="flex gap-2">
                        <button type="button" onClick={handleSaveDiagramPng} className={`flex items-center gap-2 px-5 py-3 rounded-full font-bold transition-colors text-xs ${
                            prgTheme
                                ? 'bg-[#ceb888] text-[#0d1730] hover:bg-[#decba0]'
                                : 'bg-white text-black hover:bg-neutral-200'
                        }`}>
                            <ImageIcon className="w-4 h-4" /> Save Diagram PNG
                        </button>
                        <button type="button" onClick={handleDownloadPDF} className={`flex items-center gap-2 px-5 py-3 rounded-full font-bold transition-colors text-xs ${
                            prgTheme
                                ? 'bg-[#162447] border border-[#ceb888]/30 text-white hover:bg-[#1e3160]'
                                : 'bg-neutral-900 border border-neutral-800 text-white hover:bg-neutral-800'
                        }`}>
                            <Download className="w-4 h-4" /> Download PDF
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="max-w-4xl mx-auto">
            <div className="mb-8">
                <h2 className="text-2xl font-bold text-white mb-2">SPAT Assessment</h2>
                <p className="text-slate-300 text-sm">Read each statement and indicate how it applies to you in important competitions.</p>

                {/* Progress Bar */}
                <div className={`mt-6 h-2.5 rounded-full overflow-hidden border ${
                    prgTheme
                        ? 'bg-[#0e1935] border-[#ceb888]/25'
                        : 'bg-neutral-900 border-neutral-800'
                }`}>
                    <div
                        className={`h-full transition-all duration-300 ${
                            prgTheme
                                ? 'bg-gradient-to-r from-[#800000] via-[#b91c1c] to-[#ceb888]'
                                : monochrome
                                ? 'bg-white'
                                : 'bg-red-600'
                        }`}
                        style={{ width: `${progress}%` }}
                    />
                </div>
                <div className={`flex justify-between mt-2 text-xs font-mono ${prgTheme ? 'text-[#ceb888]' : 'text-gray-500'}`}>
                    <span>{completedCount} / 40 Completed</span>
                    <span>{Math.round(progress)}%</span>
                </div>
            </div>

            <div className="space-y-4 sm:space-y-6">
                {QUESTIONS.map((q) => (
                    <div
                        key={q.id}
                        className={`p-5 sm:p-6 rounded-2xl border transition-colors ${
                            prgTheme
                                ? 'bg-[#162447]/85 border-[#ceb888]/20 hover:border-[#ceb888]/45'
                                : 'bg-neutral-950 border-neutral-800 hover:border-neutral-700'
                        }`}
                    >
                        <div className="flex flex-col md:flex-row gap-3 justify-between items-start md:items-center mb-5">
                            <div>
                                <span className={`text-xs font-mono font-bold mb-1 block ${prgTheme ? 'text-[#ceb888]' : 'text-gray-500'}`}>Q{q.id}</span>
                                <p className="text-white font-medium text-base sm:text-lg">{q.textEn}</p>
                                <p className={`text-xs sm:text-sm italic mt-1 ${prgTheme ? 'text-slate-300/80' : 'text-gray-500'}`}>{q.textAf}</p>
                            </div>
                            {answers[q.id] !== undefined && (
                                <CheckCircle className={`w-5 h-5 flex-shrink-0 ${prgTheme ? 'text-[#ceb888]' : monochrome ? 'text-white' : 'text-green-500'}`} />
                            )}
                        </div>

                        {/* Likert Scale */}
                        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                            {[0, 1, 2, 3, 4, 5, 6].map((val) => (
                                <button
                                    key={val}
                                    type="button"
                                    onClick={() => handleAnswer(q.id, val)}
                                    className={`h-11 sm:h-10 rounded-lg font-bold text-sm transition-all ${
                                        answers[q.id] === val
                                            ? prgTheme
                                                ? 'bg-[#ceb888] text-[#0d1730] scale-105 shadow-lg shadow-[#ceb888]/20'
                                                : 'bg-white text-black scale-105 shadow-lg'
                                            : prgTheme
                                            ? 'bg-[#0e1935] border border-[#ceb888]/20 text-slate-300 hover:bg-[#1e3160] hover:text-white'
                                            : 'bg-neutral-900 border border-neutral-800 text-gray-400 hover:bg-neutral-800 hover:text-white'
                                    }`}
                                >
                                    {val}
                                </button>
                            ))}
                        </div>
                        <div className={`flex justify-between mt-2 text-[10px] uppercase tracking-wider font-bold ${prgTheme ? 'text-slate-400' : 'text-gray-500'}`}>
                            <span>Strongly Disagree</span>
                            <span>Strongly Agree</span>
                        </div>
                    </div>
                ))}
            </div>

            <div className="mt-10 sm:mt-12 flex justify-end">
                <button
                    type="button"
                    onClick={handleSubmitAssessment}
                    disabled={completedCount < 40 || isSaving}
                    className={`w-full sm:w-auto flex items-center justify-center gap-2 px-8 py-4 rounded-full font-bold text-base sm:text-lg transition-all ${completedCount === 40 && !isSaving
                        ? prgTheme
                            ? 'bg-[#800000] text-white border border-[#ceb888]/50 hover:bg-[#9b1c1c] hover:scale-[1.02] shadow-xl shadow-[#800000]/30'
                            : monochrome
                            ? 'bg-white text-black hover:bg-neutral-200 hover:scale-[1.02]'
                            : 'bg-red-600 text-white hover:bg-red-700 hover:scale-105 shadow-xl shadow-red-900/20'
                        : prgTheme
                        ? 'bg-[#162447]/60 border border-[#ceb888]/15 text-slate-400 cursor-not-allowed'
                        : 'bg-neutral-900 border border-neutral-800 text-gray-500 cursor-not-allowed'
                        }`}
                >
                    {isSaving ? (
                        <>
                            <Loader2 className="w-5 h-5 animate-spin" />
                            Saving Assessment...
                        </>
                    ) : completedCount < 40 ? (
                        `Answer All Questions (${40 - completedCount} left)`
                    ) : (
                        <>
                            Save & View Analysis
                            <ChevronRight className="w-5 h-5" />
                        </>
                    )}
                </button>
            </div>
        </div>
    );
};

export default SpatQuestionnaire;
