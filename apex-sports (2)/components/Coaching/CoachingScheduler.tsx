import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
    Calendar,
    Save,
    Download,
    Plus,
    Trash2,
    CheckCircle,
    Clock,
    MapPin,
    Brain,
    Zap,
    Target,
    Activity,
    ChevronDown,
    ChevronUp,
    CalendarPlus,
    AlertCircle,
    Loader2,
    RefreshCw,
} from 'lucide-react';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { supabase, formatSupabaseError, getAuthenticatedUserId } from '../../lib/supabase';

// --- Types ---
type EventType = 'practice' | 'game';
type Pillar = 'psychological' | 'technical' | 'tactical' | 'physical';

interface EventGoals {
    psychological: string;
    technical: string;
    tactical: string;
    physical: string;
}

interface SportsEvent {
    id: string;
    date: string;
    time: string;
    type: EventType;
    opponent?: string;
    location: string;
    goals: EventGoals;
}

const INITIAL_GOALS: EventGoals = {
    psychological: '',
    technical: '',
    tactical: '',
    physical: '',
};

const PILLARS: { id: Pillar; label: string; icon: any; color: string }[] = [
    { id: 'psychological', label: 'Psychological', icon: Brain, color: 'text-pink-500' },
    { id: 'technical', label: 'Technical', icon: Zap, color: 'text-yellow-500' },
    { id: 'tactical', label: 'Tactical', icon: Target, color: 'text-blue-500' },
    { id: 'physical', label: 'Physical', icon: Activity, color: 'text-green-500' },
];

const normalizeGoals = (raw: any): EventGoals => ({
    psychological: typeof raw?.psychological === 'string' ? raw.psychological : '',
    technical: typeof raw?.technical === 'string' ? raw.technical : '',
    tactical: typeof raw?.tactical === 'string' ? raw.tactical : '',
    physical: typeof raw?.physical === 'string' ? raw.physical : '',
});

const mapRowToEvent = (row: any): SportsEvent => ({
    id: row.id,
    date: row.event_date || '',
    time: row.event_time || '',
    type: row.event_type === 'game' ? 'game' : 'practice',
    opponent: row.opponent || '',
    location: row.location || '',
    goals: normalizeGoals(row.goals),
});

export const CoachingScheduler: React.FC = () => {
    const [events, setEvents] = useState<SportsEvent[]>([]);
    const [loading, setLoading] = useState(true);
    const [savingNew, setSavingNew] = useState(false);
    const [savingEventId, setSavingEventId] = useState<string | null>(null);
    const [deletingEventId, setDeletingEventId] = useState<string | null>(null);
    const [dirtyEventIds, setDirtyEventIds] = useState<Record<string, boolean>>({});
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [savedMessage, setSavedMessage] = useState<string | null>(null);

    const [isAdding, setIsAdding] = useState(false);
    const [newEvent, setNewEvent] = useState<Partial<SportsEvent>>({
        date: new Date().toISOString().split('T')[0],
        time: '16:00',
        type: 'practice',
        location: '',
        opponent: '',
        goals: { ...INITIAL_GOALS },
    });

    const [expandedEventId, setExpandedEventId] = useState<string | null>(null);
    const printRef = useRef<HTMLDivElement>(null);

    const flashSaved = (msg: string) => {
        setSavedMessage(msg);
        window.setTimeout(() => {
            setSavedMessage((prev) => (prev === msg ? null : prev));
        }, 3000);
    };

    const fetchSchedule = useCallback(async () => {
        setLoading(true);
        setErrorMessage(null);
        try {
            const { userId, error: authErr } = await getAuthenticatedUserId();
            if (authErr || !userId) {
                setErrorMessage(authErr || 'Please sign in to load your schedule.');
                setEvents([]);
                return;
            }

            const { data, error } = await supabase
                .from('athlete_schedules')
                .select('id, athlete_id, event_date, event_time, event_type, opponent, location, goals')
                .eq('athlete_id', userId)
                .order('event_date', { ascending: true })
                .order('event_time', { ascending: true });

            if (error) {
                setErrorMessage(formatSupabaseError('athlete_schedules.select', error));
                return;
            }

            setEvents((data || []).map(mapRowToEvent));
        } catch (err: any) {
            setErrorMessage(formatSupabaseError('athlete_schedules.select.catch', err));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchSchedule();
    }, [fetchSchedule]);

    // --- Handlers ---

    const handleAddEvent = async () => {
        setErrorMessage(null);
        setSavedMessage(null);

        if (!newEvent.date || !newEvent.type) {
            setErrorMessage('Please select a date and session type before adding to your schedule.');
            return;
        }

        setSavingNew(true);
        try {
            const { userId, error: authErr } = await getAuthenticatedUserId();
            if (authErr || !userId) {
                setErrorMessage(authErr || 'You must be signed in to save a session.');
                return;
            }

            const payload = {
                athlete_id: userId,
                event_date: newEvent.date,
                event_time: newEvent.time || '',
                event_type: newEvent.type as EventType,
                opponent: newEvent.type === 'game' ? (newEvent.opponent || '').trim() : '',
                location: (newEvent.location || '').trim(),
                goals: normalizeGoals(newEvent.goals),
                updated_at: new Date().toISOString(),
            };

            const { data, error } = await supabase
                .from('athlete_schedules')
                .insert(payload)
                .select('id, athlete_id, event_date, event_time, event_type, opponent, location, goals')
                .single();

            if (error) {
                setErrorMessage(formatSupabaseError('athlete_schedules.insert', error));
                return;
            }

            await fetchSchedule();
            if (data?.id) {
                setExpandedEventId(data.id);
            }
            setIsAdding(false);
            setNewEvent({
                date: new Date().toISOString().split('T')[0],
                time: '16:00',
                type: 'practice',
                location: '',
                opponent: '',
                goals: { ...INITIAL_GOALS },
            });
            flashSaved('Saved to schedule');
        } catch (err: any) {
            setErrorMessage(formatSupabaseError('athlete_schedules.insert.catch', err));
        } finally {
            setSavingNew(false);
        }
    };

    const handleSaveEventGoals = async (event: SportsEvent) => {
        setErrorMessage(null);
        setSavedMessage(null);
        setSavingEventId(event.id);
        try {
            const { userId, error: authErr } = await getAuthenticatedUserId();
            if (authErr || !userId) {
                setErrorMessage(authErr || 'You must be signed in to save session goals.');
                return;
            }

            const { data, error } = await supabase
                .from('athlete_schedules')
                .update({
                    goals: normalizeGoals(event.goals),
                    updated_at: new Date().toISOString(),
                })
                .eq('id', event.id)
                .eq('athlete_id', userId)
                .select('id')
                .single();

            if (error) {
                setErrorMessage(formatSupabaseError('athlete_schedules.update', error));
                return;
            }

            if (!data) {
                setErrorMessage('Schedule session could not be updated. Check permissions or refresh.');
                return;
            }

            setDirtyEventIds((prev) => ({ ...prev, [event.id]: false }));
            await fetchSchedule();
            flashSaved('Saved');
        } catch (err: any) {
            setErrorMessage(formatSupabaseError('athlete_schedules.update.catch', err));
        } finally {
            setSavingEventId(null);
        }
    };

    const handleDeleteEvent = async (id: string) => {
        if (!confirm('Are you sure you want to delete this session?')) return;

        setErrorMessage(null);
        setSavedMessage(null);
        setDeletingEventId(id);
        try {
            const { userId, error: authErr } = await getAuthenticatedUserId();
            if (authErr || !userId) {
                setErrorMessage(authErr || 'You must be signed in to delete a session.');
                return;
            }

            const { error } = await supabase
                .from('athlete_schedules')
                .delete()
                .eq('id', id)
                .eq('athlete_id', userId);

            if (error) {
                setErrorMessage(formatSupabaseError('athlete_schedules.delete', error));
                return;
            }

            if (expandedEventId === id) {
                setExpandedEventId(null);
            }
            await fetchSchedule();
            flashSaved('Session removed');
        } catch (err: any) {
            setErrorMessage(formatSupabaseError('athlete_schedules.delete.catch', err));
        } finally {
            setDeletingEventId(null);
        }
    };

    const handleGoalChange = (eventId: string, pillar: Pillar, value: string) => {
        setEvents((prev) =>
            prev.map((e) => {
                if (e.id === eventId) {
                    return { ...e, goals: { ...e.goals, [pillar]: value } };
                }
                return e;
            })
        );
        setDirtyEventIds((prev) => ({ ...prev, [eventId]: true }));
    };

    const generatePDF = async () => {
        if (!printRef.current) return;

        const pdf = new jsPDF({
            orientation: 'p',
            unit: 'px',
            format: 'a4',
        });

        const canvas = await html2canvas(printRef.current, {
            scale: 2,
            backgroundColor: '#000000',
            useCORS: true,
        });

        const imgData = canvas.toDataURL('image/png');
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = pdf.internal.pageSize.getHeight();
        const imgProps = pdf.getImageProperties(imgData);
        const ratio = imgProps.width / imgProps.height;
        const imgHeight = pdfWidth / ratio;

        pdf.setFillColor(0, 0, 0);
        pdf.rect(0, 0, pdfWidth, pdfHeight, 'F');

        let heightLeft = imgHeight;
        let position = 0;

        pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, imgHeight);
        heightLeft -= pdfHeight;

        while (heightLeft >= 0) {
            position = heightLeft - imgHeight;
            pdf.addPage();
            pdf.setFillColor(0, 0, 0);
            pdf.rect(0, 0, pdfWidth, pdfHeight, 'F');
            pdf.addImage(imgData, 'PNG', 0, position, pdfWidth, imgHeight);
            heightLeft -= pdfHeight;
        }

        pdf.save(`Apex_Schedule_Goals_${new Date().toISOString().split('T')[0]}.pdf`);
    };

    const addToGoogleCalendar = (event: SportsEvent) => {
        const title = encodeURIComponent(
            event.type === 'game' ? `Match vs ${event.opponent || 'TBA'}` : 'Training Session'
        );
        const location = encodeURIComponent(event.location || '');
        const details = encodeURIComponent(
            `Goals:\n- PSYCH: ${event.goals.psychological}\n- TECH: ${event.goals.technical}\n- TAC: ${event.goals.tactical}\n- PHYS: ${event.goals.physical}`
        );

        const timeValue = event.time || '09:00';
        const start = new Date(`${event.date}T${timeValue}`);
        const end = new Date(start.getTime() + 90 * 60 * 1000);

        const formatTime = (date: Date) => date.toISOString().replace(/-|:|\.\d+/g, '');
        const dates = `${formatTime(start)}/${formatTime(end)}`;

        const url = `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${title}&details=${details}&location=${location}&dates=${dates}`;
        window.open(url, '_blank');
    };

    // --- Render Helpers ---

    const renderEventCard = (event: SportsEvent, isPrint = false) => {
        const isGame = event.type === 'game';
        const isExpanded = expandedEventId === event.id || isPrint;
        const isSavingThis = savingEventId === event.id;
        const isDeletingThis = deletingEventId === event.id;
        const isDirty = Boolean(dirtyEventIds[event.id]);

        const parsedDate = new Date(`${event.date}T00:00:00`);
        const monthLabel = isNaN(parsedDate.getTime())
            ? '---'
            : parsedDate.toLocaleDateString('en-US', { month: 'short' });
        const dayLabel = isNaN(parsedDate.getTime()) ? '--' : parsedDate.getDate();

        return (
            <div
                key={event.id}
                className={`bg-neutral-900 border border-neutral-800 rounded-2xl overflow-hidden mb-6 ${!isPrint ? 'hover:border-neutral-700 transition-colors' : ''}`}
            >
                {/* Header */}
                <div
                    className="p-6 cursor-pointer flex items-center justify-between"
                    onClick={() => !isPrint && setExpandedEventId(isExpanded ? null : event.id)}
                >
                    <div className="flex items-center gap-6">
                        <div className="flex flex-col items-center justify-center bg-neutral-800 w-16 h-16 rounded-xl border border-neutral-700">
                            <span className="text-xs text-gray-500 uppercase font-bold">{monthLabel}</span>
                            <span className="text-2xl font-black text-white">{dayLabel}</span>
                        </div>

                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <span
                                    className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${
                                        isGame
                                            ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                                            : 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                                    }`}
                                >
                                    {isGame ? 'Match Day' : 'Practice'}
                                </span>
                                {event.time && (
                                    <span className="text-gray-500 text-xs flex items-center gap-1">
                                        <Clock className="w-3 h-3" /> {event.time}
                                    </span>
                                )}
                                {isDirty && !isPrint && (
                                    <span className="text-[10px] font-mono uppercase px-2 py-0.5 rounded bg-yellow-500/15 text-yellow-300 border border-yellow-500/30">
                                        Unsaved
                                    </span>
                                )}
                            </div>
                            <h3 className="text-lg font-bold text-white flex items-center gap-2">
                                {isGame ? (event.opponent ? `vs ${event.opponent}` : 'Match Day') : 'Training Session'}
                            </h3>
                            <div className="flex items-center gap-1 text-xs text-gray-400 mt-1">
                                <MapPin className="w-3 h-3" />
                                {event.location || 'TBA'}
                            </div>
                        </div>
                    </div>

                    {!isPrint && (
                        <div className="flex items-center gap-4">
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    addToGoogleCalendar(event);
                                }}
                                className="p-2 text-neutral-500 hover:text-blue-400 transition-colors"
                                title="Add to Google Calendar"
                            >
                                <CalendarPlus className="w-4 h-4" />
                            </button>
                            <button
                                type="button"
                                disabled={isDeletingThis}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteEvent(event.id);
                                }}
                                className="p-2 text-neutral-500 hover:text-red-500 transition-colors disabled:opacity-40"
                                title="Delete session"
                            >
                                {isDeletingThis ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                    <Trash2 className="w-4 h-4" />
                                )}
                            </button>
                            {isExpanded ? (
                                <ChevronUp className="w-5 h-5 text-gray-500" />
                            ) : (
                                <ChevronDown className="w-5 h-5 text-gray-500" />
                            )}
                        </div>
                    )}
                </div>

                {/* Goals Section */}
                {isExpanded && (
                    <div className="px-6 pb-6 animate-fade-in">
                        <div className="border-t border-neutral-800 pt-6">
                            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                                <div className="flex items-center gap-2">
                                    <Target className="w-4 h-4 text-purple-500" />
                                    <h4 className="text-sm font-bold text-white uppercase tracking-wider">
                                        Session Goals
                                    </h4>
                                </div>
                                {!isPrint && (
                                    <button
                                        type="button"
                                        disabled={isSavingThis}
                                        onClick={() => handleSaveEventGoals(event)}
                                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white text-black hover:bg-neutral-200 text-xs font-bold uppercase tracking-wider transition-colors disabled:opacity-50"
                                    >
                                        {isSavingThis ? (
                                            <>
                                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                <span>Saving...</span>
                                            </>
                                        ) : (
                                            <>
                                                <Save className="w-3.5 h-3.5" />
                                                <span>Save Goals</span>
                                            </>
                                        )}
                                    </button>
                                )}
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {PILLARS.map((pillar) => (
                                    <div key={pillar.id} className="bg-black/50 p-4 rounded-xl border border-neutral-800">
                                        <div className="flex items-center gap-2 mb-2">
                                            <pillar.icon className={`w-3 h-3 ${pillar.color}`} />
                                            <span className="text-xs font-bold text-gray-400 uppercase">
                                                {pillar.label}
                                            </span>
                                        </div>
                                        {isPrint ? (
                                            <p className="text-sm text-gray-200">
                                                {event.goals[pillar.id] || 'No goal set.'}
                                            </p>
                                        ) : (
                                            <textarea
                                                value={event.goals[pillar.id]}
                                                onChange={(e) =>
                                                    handleGoalChange(event.id, pillar.id, e.target.value)
                                                }
                                                placeholder={`Set ${pillar.label.toLowerCase()} goal...`}
                                                className="w-full bg-transparent text-sm text-white placeholder-neutral-700 resize-none focus:outline-none h-14"
                                            />
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}
            </div>
        );
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-wrap justify-between items-end gap-4">
                <div>
                    <h2 className="text-2xl font-black text-white uppercase tracking-tight">
                        Athlete Schedule
                    </h2>
                    <p className="text-gray-400 text-sm">
                        Manage practices, games, and performance goals — synced across devices.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    {savedMessage && (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-950/60 border border-green-700/60 text-green-300 text-xs font-bold">
                            <CheckCircle className="w-3.5 h-3.5" />
                            {savedMessage}
                        </span>
                    )}
                    <button
                        type="button"
                        onClick={fetchSchedule}
                        disabled={loading}
                        className="flex items-center gap-1.5 px-3 py-2 bg-neutral-900 border border-neutral-800 text-neutral-300 hover:text-white rounded-lg transition-colors text-xs font-bold uppercase"
                        title="Refresh from Supabase"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setIsAdding(!isAdding);
                            setErrorMessage(null);
                        }}
                        className="flex items-center gap-2 px-4 py-2 bg-neutral-800 text-white rounded-lg hover:bg-neutral-700 transition-colors text-xs font-bold uppercase"
                    >
                        <Plus className="w-4 h-4" /> Add Event
                    </button>
                    <button
                        type="button"
                        onClick={generatePDF}
                        className="flex items-center gap-2 px-4 py-2 bg-white text-black rounded-lg hover:bg-gray-200 transition-colors text-xs font-bold uppercase"
                    >
                        <Download className="w-4 h-4" /> Download PDF
                    </button>
                </div>
            </div>

            {/* Inline Supabase Error Banner */}
            {errorMessage && (
                <div className="p-4 rounded-xl bg-red-950/60 border border-red-800/80 flex items-start gap-3 text-xs text-red-100">
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                        <p className="font-bold text-red-200 uppercase tracking-wider">Schedule Save / Sync Error</p>
                        <p className="leading-relaxed">{errorMessage}</p>
                    </div>
                </div>
            )}

            {/* Add Event Form */}
            {isAdding && (
                <div className="bg-neutral-900/50 border border-neutral-800 p-6 rounded-2xl animate-fade-in">
                    <h3 className="text-sm font-bold text-white uppercase mb-4">New Session</h3>
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
                        <div className="space-y-1">
                            <label className="text-xs text-gray-500">Date</label>
                            <input
                                type="date"
                                value={newEvent.date}
                                onChange={(e) => setNewEvent({ ...newEvent, date: e.target.value })}
                                className="w-full bg-black border border-neutral-800 text-white px-3 py-2 rounded-lg focus:outline-none focus:border-white"
                            />
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs text-gray-500">Time</label>
                            <input
                                type="time"
                                value={newEvent.time}
                                onChange={(e) => setNewEvent({ ...newEvent, time: e.target.value })}
                                className="w-full bg-black border border-neutral-800 text-white px-3 py-2 rounded-lg focus:outline-none focus:border-white"
                            />
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs text-gray-500">Type</label>
                            <select
                                value={newEvent.type}
                                onChange={(e) =>
                                    setNewEvent({ ...newEvent, type: e.target.value as EventType })
                                }
                                className="w-full bg-black border border-neutral-800 text-white px-3 py-2 rounded-lg focus:outline-none focus:border-white"
                            >
                                <option value="practice">Practice</option>
                                <option value="game">Game / Match</option>
                            </select>
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs text-gray-500">Location</label>
                            <input
                                type="text"
                                placeholder="e.g. Main Pitch"
                                value={newEvent.location}
                                onChange={(e) =>
                                    setNewEvent({ ...newEvent, location: e.target.value })
                                }
                                className="w-full bg-black border border-neutral-800 text-white px-3 py-2 rounded-lg focus:outline-none focus:border-white"
                            />
                        </div>
                    </div>
                    {newEvent.type === 'game' && (
                        <div className="mb-4 space-y-1">
                            <label className="text-xs text-gray-500">Opponent</label>
                            <input
                                type="text"
                                placeholder="e.g. Stellenbosch FC"
                                value={newEvent.opponent}
                                onChange={(e) =>
                                    setNewEvent({ ...newEvent, opponent: e.target.value })
                                }
                                className="w-full bg-black border border-neutral-800 text-white px-3 py-2 rounded-lg focus:outline-none focus:border-white"
                            />
                        </div>
                    )}
                    <div className="flex justify-end gap-2">
                        <button
                            type="button"
                            disabled={savingNew}
                            onClick={() => setIsAdding(false)}
                            className="px-4 py-2 text-gray-400 hover:text-white text-xs font-bold uppercase"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            disabled={savingNew}
                            onClick={handleAddEvent}
                            className="inline-flex items-center gap-2 px-6 py-2 bg-white hover:bg-neutral-200 text-black rounded-lg text-xs font-bold uppercase disabled:opacity-50"
                        >
                            {savingNew ? (
                                <>
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    <span>Saving...</span>
                                </>
                            ) : (
                                <>
                                    <Save className="w-3.5 h-3.5" />
                                    <span>Add to Schedule</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>
            )}

            {/* List */}
            <div className="space-y-6 min-h-[400px]">
                {loading ? (
                    <div className="text-center py-20 border border-neutral-800 rounded-2xl">
                        <Loader2 className="w-6 h-6 animate-spin text-white mx-auto mb-3" />
                        <p className="text-xs font-mono uppercase tracking-widest text-gray-500">
                            Loading Schedule...
                        </p>
                    </div>
                ) : events.length === 0 ? (
                    <div className="text-center py-20 border border-dashed border-neutral-800 rounded-2xl">
                        <Calendar className="w-12 h-12 text-neutral-800 mx-auto mb-4" />
                        <p className="text-gray-500">No sessions scheduled yet. Click &ldquo;Add Event&rdquo; above.</p>
                    </div>
                ) : (
                    events.map((event) => renderEventCard(event))
                )}
            </div>

            {/* Hidden Print Area */}
            <div className="hidden">
                <div ref={printRef} className="bg-black text-white p-8 min-h-screen w-[800px]">
                    <div className="flex justify-between items-center mb-10 border-b border-white/20 pb-6">
                        <div className="flex items-center gap-6">
                            <img src="/images/logo.png" alt="Apex Logo" className="w-16 h-16 object-contain" />
                            <div>
                                <h1 className="text-3xl font-black uppercase">Schedule &amp; Goals</h1>
                                <p className="text-gray-400">APEX Performance</p>
                            </div>
                        </div>
                        <div className="text-right">
                            <p className="text-sm font-bold">{new Date().toLocaleDateString()}</p>
                        </div>
                    </div>
                    <div className="space-y-8">{events.map((event) => renderEventCard(event, true))}</div>
                </div>
            </div>
        </div>
    );
};
