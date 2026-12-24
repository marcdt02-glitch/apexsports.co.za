import React, { useState, useEffect } from 'react';
import { Brain, Target, Compass, BookOpen, Calendar, Activity } from 'lucide-react';
import SpatQuestionnaire from '../../Mentorship/SpatQuestionnaire';
import SpatHistory from '../../Mentorship/SpatHistory';
import RoutineEditor from '../../Mentorship/RoutineEditor';
import ResourceLibrary from '../../Mentorship/ResourceLibrary';
import GoalSetting from '../../GoalSetting';

export type MentorshipTab = 'overview' | 'goals' | 'assessment' | 'routines' | 'library';

interface PortalMentorshipProps {
    athleteName: string;
    tier: string;
    initialTab?: MentorshipTab;
    prgTheme?: boolean;
}

const PortalMentorship: React.FC<PortalMentorshipProps> = ({
    athleteName,
    tier,
    initialTab = 'overview',
    prgTheme = false,
}) => {
    const [activeTab, setActiveTab] = useState<MentorshipTab>(initialTab);
    const [spatHistoryRefreshKey, setSpatHistoryRefreshKey] = useState(0);

    useEffect(() => {
        setActiveTab(initialTab);
    }, [initialTab]);

    const tabs = [
        { id: 'overview', label: 'Overview', icon: Compass },
        { id: 'goals', label: 'Goal Setting', icon: Target },
        { id: 'assessment', label: 'SPAT', icon: Activity },
        { id: 'routines', label: 'Routines', icon: Calendar },
        { id: 'library', label: 'Resources', icon: BookOpen },
    ];

    return (
        <div className="space-y-8">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4">
                <div>
                    <h2 className="text-3xl font-black text-white">Mentorship Portal</h2>
                    <p className="text-gray-400 mt-2">What's Next</p>
                </div>
            </div>

            {/* Tab Navigation */}
            <div className={prgTheme ? 'border-b border-[#ceb888]/20' : 'border-b border-neutral-800'}>
                <div className="flex gap-8 overflow-x-auto">
                    {tabs.map((tab) => (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id as MentorshipTab)}
                            className={`group flex items-center gap-2 py-4 border-b-2 transition-all ${activeTab === tab.id
                                ? prgTheme
                                    ? 'border-[#ceb888] text-white'
                                    : 'border-red-600 text-white'
                                : 'border-transparent text-slate-400 hover:text-white'
                                }`}
                        >
                            <tab.icon className={`w-5 h-5 ${activeTab === tab.id ? (prgTheme ? 'text-[#ceb888]' : 'text-red-500') : 'text-slate-400 group-hover:text-white'}`} />
                            <span className="font-bold uppercase tracking-widest text-sm whitespace-nowrap">{tab.label}</span>
                        </button>
                    ))}
                </div>
            </div>

            {/* Content Area */}
            <div className="min-h-[500px]">
                {/* TAB: OVERVIEW */}
                {activeTab === 'overview' && (
                    <div className="animate-fade-in space-y-8">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            <div className={`p-8 rounded-3xl border ${prgTheme ? 'bg-[#162447]/85 border-[#ceb888]/25' : 'bg-neutral-900/40 border-neutral-800'}`}>
                                <h3 className="text-xl font-bold text-white mb-4">Welcome to Your Mental Gym</h3>
                                <p className="text-slate-300 leading-relaxed mb-6">
                                    Train your mind with the same discipline you bring to match preparation.
                                    This portal provides you with the tools to assess your psychological skills,
                                    build elite habits, and access our library of mental performance resources.
                                </p>
                                <div className="flex items-center gap-4">
                                    <div className={`p-3 rounded-lg ${prgTheme ? 'bg-[#800000]/80 border border-[#ceb888]/30' : 'bg-neutral-800'}`}>
                                        <Target className={`w-6 h-6 ${prgTheme ? 'text-[#ceb888]' : 'text-red-500'}`} />
                                    </div>
                                    <div>
                                        <h4 className="text-white font-bold">Goal Setting</h4>
                                        <p className="text-xs text-slate-400">Locke & Latham Framework</p>
                                    </div>
                                </div>
                            </div>
                            <div className={`p-8 rounded-3xl border flex flex-col justify-center items-center text-center ${prgTheme ? 'bg-[#162447]/85 border-[#ceb888]/25' : 'bg-neutral-900/40 border-neutral-800'}`}>
                                <Activity className={`w-12 h-12 mb-4 ${prgTheme ? 'text-[#ceb888]' : 'text-blue-500'}`} />
                                <h3 className="text-xl font-bold text-white mb-2">SPAT Assessment</h3>
                                <p className="text-slate-300 text-sm mb-6">
                                    Take the "Sport Psychology Assessment Tool" to identify your mental strengths and growth areas.
                                </p>
                                <button
                                    onClick={() => setActiveTab('assessment')}
                                    className={`px-6 py-2.5 font-bold rounded-full transition-colors ${prgTheme ? 'bg-[#800000] text-[#ceb888] border border-[#ceb888]/40 hover:bg-[#9b1c1c]' : 'bg-white text-black hover:bg-gray-200'}`}
                                >
                                    Start Assessment
                                </button>
                            </div>
                        </div>
                        <SpatHistory
                            key={spatHistoryRefreshKey}
                            athleteName={athleteName}
                            tier={tier}
                            prgTheme={prgTheme}
                            onStartNew={() => setActiveTab('assessment')}
                        />
                    </div>
                )}

                {activeTab === 'goals' && (
                    <div className="animate-fade-in">
                        <GoalSetting athleteName={athleteName} tier={tier} />
                    </div>
                )}

                {/* TAB: SPAT (UNLOCKED) */}
                {activeTab === 'assessment' && (
                    <div className="animate-fade-in space-y-10">
                        <SpatQuestionnaire
                            athleteName={athleteName}
                            tier={tier}
                            prgTheme={prgTheme}
                            onSaved={() => setSpatHistoryRefreshKey((k) => k + 1)}
                            onViewHistory={() => setActiveTab('overview')}
                        />
                        <SpatHistory
                            key={spatHistoryRefreshKey}
                            athleteName={athleteName}
                            tier={tier}
                            prgTheme={prgTheme}
                        />
                    </div>
                )}

                {/* TAB: ROUTINES */}
                {activeTab === 'routines' && (
                    <div className="animate-fade-in">
                        <RoutineEditor athleteName={athleteName} tier={tier} />
                    </div>
                )}

                {/* TAB: LIBRARY */}
                {activeTab === 'library' && (
                    <div className="animate-fade-in">
                        <ResourceLibrary />
                    </div>
                )}
            </div>
        </div>
    );
};

export default PortalMentorship;
