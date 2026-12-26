import React, { useState, useEffect, useCallback } from 'react';
import {
    Book,
    Plus,
    Save,
    Trash2,
    Edit2,
    Search,
    Tag,
    Smile,
    Frown,
    Meh,
    AlertCircle,
    CheckCircle,
    Loader2,
} from 'lucide-react';
import { supabase, formatSupabaseError, getAuthenticatedUserId } from '../../lib/supabase';

interface JournalEntry {
    id: string;
    date: string;
    title: string;
    content: string;
    mood: 'great' | 'good' | 'neutral' | 'bad' | 'awful';
    tags: string[];
}

const mapRowToEntry = (row: any): JournalEntry => ({
    id: row.id,
    date: row.entry_date || new Date().toISOString().split('T')[0],
    title: row.title || '',
    content: row.content || '',
    mood: (['great', 'good', 'neutral', 'bad', 'awful'].includes(row.mood) ? row.mood : 'neutral') as JournalEntry['mood'],
    tags: Array.isArray(row.tags) ? row.tags : [],
});

export const PlayerJournal: React.FC = () => {
    const [entries, setEntries] = useState<JournalEntry[]>([]);
    const [selectedEntry, setSelectedEntry] = useState<JournalEntry | null>(null);
    const [isEditing, setIsEditing] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [savedMessage, setSavedMessage] = useState<string | null>(null);

    const [editData, setEditData] = useState<Partial<JournalEntry>>({
        date: new Date().toISOString().split('T')[0],
        title: '',
        content: '',
        mood: 'neutral',
        tags: [],
    });

    const [newTag, setNewTag] = useState('');

    const flashSaved = (msg: string) => {
        setSavedMessage(msg);
        window.setTimeout(() => {
            setSavedMessage((prev) => (prev === msg ? null : prev));
        }, 3000);
    };

    const fetchEntries = useCallback(async (selectId?: string | null) => {
        setLoading(true);
        setErrorMessage(null);
        try {
            const { userId, error: authErr } = await getAuthenticatedUserId();
            if (authErr || !userId) {
                setErrorMessage(authErr || 'Please sign in to load your journal entries.');
                setEntries([]);
                return;
            }

            const { data, error } = await supabase
                .from('player_journal_entries')
                .select('id, athlete_id, entry_date, title, content, mood, tags, created_at')
                .eq('athlete_id', userId)
                .order('entry_date', { ascending: false })
                .order('created_at', { ascending: false });

            if (error) {
                setErrorMessage(formatSupabaseError('player_journal_entries.select', error));
                return;
            }

            const mapped = (data || []).map(mapRowToEntry);
            setEntries(mapped);

            if (selectId) {
                const match = mapped.find((e) => e.id === selectId) || mapped[0] || null;
                setSelectedEntry(match);
                if (match) setEditData(match);
            } else {
                setSelectedEntry((prev) => {
                    if (prev && mapped.some((e) => e.id === prev.id)) {
                        return mapped.find((e) => e.id === prev.id) || null;
                    }
                    return mapped[0] || null;
                });
            }
        } catch (err: any) {
            setErrorMessage(formatSupabaseError('player_journal_entries.select.catch', err));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchEntries();
    }, [fetchEntries]);

    // --- Helpers ---
    const getMoodIcon = (mood: string) => {
        switch (mood) {
            case 'great':
                return <Smile className="w-5 h-5 text-green-400" />;
            case 'good':
                return <Smile className="w-5 h-5 text-green-600" />;
            case 'neutral':
                return <Meh className="w-5 h-5 text-yellow-500" />;
            case 'bad':
                return <Frown className="w-5 h-5 text-orange-500" />;
            case 'awful':
                return <AlertCircle className="w-5 h-5 text-red-500" />;
            default:
                return <Meh className="w-5 h-5" />;
        }
    };

    // --- Handlers ---
    const handleNewEntry = () => {
        setErrorMessage(null);
        setSavedMessage(null);
        const newData: Partial<JournalEntry> = {
            date: new Date().toISOString().split('T')[0],
            title: '',
            content: '',
            mood: 'neutral',
            tags: [],
        };
        setEditData(newData);
        setSelectedEntry(null);
        setIsEditing(true);
    };

    const handleSelectEntry = (entry: JournalEntry) => {
        setErrorMessage(null);
        setSelectedEntry(entry);
        setEditData(entry);
        setIsEditing(false);
    };

    const handleSave = async () => {
        setErrorMessage(null);
        setSavedMessage(null);

        const cleanTitle = (editData.title || '').trim();
        const cleanContent = (editData.content || '').trim();
        const cleanDate = editData.date || new Date().toISOString().split('T')[0];

        if (!cleanTitle || !cleanContent) {
            setErrorMessage('Please enter both a title and journal content before saving.');
            return;
        }

        setSaving(true);
        try {
            const { userId, error: authErr } = await getAuthenticatedUserId();
            if (authErr || !userId) {
                setErrorMessage(authErr || 'You must be signed in to save journal entries.');
                return;
            }

            const payload = {
                athlete_id: userId,
                entry_date: cleanDate,
                title: cleanTitle,
                content: cleanContent,
                mood: editData.mood || 'neutral',
                tags: editData.tags || [],
                updated_at: new Date().toISOString(),
            };

            let savedId: string | null = null;

            if (selectedEntry?.id) {
                const { data, error } = await supabase
                    .from('player_journal_entries')
                    .update(payload)
                    .eq('id', selectedEntry.id)
                    .eq('athlete_id', userId)
                    .select('id')
                    .single();

                if (error) {
                    setErrorMessage(formatSupabaseError('player_journal_entries.update', error));
                    return;
                }
                savedId = data?.id || selectedEntry.id;
            } else {
                const { data, error } = await supabase
                    .from('player_journal_entries')
                    .insert(payload)
                    .select('id')
                    .single();

                if (error) {
                    setErrorMessage(formatSupabaseError('player_journal_entries.insert', error));
                    return;
                }
                savedId = data?.id || null;
            }

            await fetchEntries(savedId);
            setIsEditing(false);
            flashSaved('Saved');
        } catch (err: any) {
            setErrorMessage(formatSupabaseError('player_journal_entries.save.catch', err));
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Delete this journal entry?')) return;

        setErrorMessage(null);
        setSavedMessage(null);
        setDeletingId(id);
        try {
            const { userId, error: authErr } = await getAuthenticatedUserId();
            if (authErr || !userId) {
                setErrorMessage(authErr || 'You must be signed in to delete journal entries.');
                return;
            }

            const { error } = await supabase
                .from('player_journal_entries')
                .delete()
                .eq('id', id)
                .eq('athlete_id', userId);

            if (error) {
                setErrorMessage(formatSupabaseError('player_journal_entries.delete', error));
                return;
            }

            if (selectedEntry?.id === id) {
                setSelectedEntry(null);
                setIsEditing(false);
            }
            await fetchEntries();
            flashSaved('Entry deleted');
        } catch (err: any) {
            setErrorMessage(formatSupabaseError('player_journal_entries.delete.catch', err));
        } finally {
            setDeletingId(null);
        }
    };

    const handleAddTag = () => {
        const cleanTag = newTag.trim();
        if (cleanTag && !editData.tags?.includes(cleanTag)) {
            setEditData({ ...editData, tags: [...(editData.tags || []), cleanTag] });
            setNewTag('');
        }
    };

    const handleRemoveTag = (tagToRemove: string) => {
        setEditData({ ...editData, tags: editData.tags?.filter((t) => t !== tagToRemove) });
    };

    const filteredEntries = entries.filter(
        (e) =>
            e.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
            e.content.toLowerCase().includes(searchQuery.toLowerCase()) ||
            e.tags.some((t) => t.toLowerCase().includes(searchQuery.toLowerCase()))
    );

    return (
        <div className="space-y-4">
            {errorMessage && (
                <div className="p-4 rounded-xl bg-red-950/60 border border-red-800/80 flex items-start gap-3 text-xs text-red-100">
                    <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                        <p className="font-bold text-red-200 uppercase tracking-wider">Journal Save / Sync Error</p>
                        <p className="leading-relaxed">{errorMessage}</p>
                    </div>
                </div>
            )}

            {savedMessage && (
                <div className="p-3 rounded-xl bg-green-950/60 border border-green-700/60 flex items-center gap-2 text-xs text-green-200 font-bold">
                    <CheckCircle className="w-4 h-4 text-green-400" />
                    <span>{savedMessage}</span>
                </div>
            )}

            <div className="flex flex-col md:flex-row min-h-[650px] md:h-[700px] bg-neutral-900 border border-neutral-800 rounded-3xl overflow-hidden animate-fade-in">
                {/* LEFT: Sidebar List */}
                <div className="w-full md:w-80 bg-black/40 border-r border-neutral-800 flex flex-col">
                    <div className="p-4 border-b border-neutral-800">
                        <button
                            type="button"
                            onClick={handleNewEntry}
                            className="w-full flex items-center justify-center gap-2 bg-white hover:bg-neutral-200 text-black py-3 rounded-xl font-bold uppercase tracking-wider text-xs transition-colors mb-4"
                        >
                            <Plus className="w-4 h-4" /> New Entry
                        </button>
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                            <input
                                type="text"
                                placeholder="Search journal..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full bg-neutral-800 text-white pl-9 pr-4 py-2 rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-white placeholder-neutral-600"
                            />
                        </div>
                    </div>
                    <div className="flex-1 overflow-y-auto p-2 space-y-2">
                        {loading ? (
                            <div className="text-center py-10 text-gray-500 text-xs flex flex-col items-center gap-2">
                                <Loader2 className="w-5 h-5 animate-spin text-white" />
                                <span>Loading journal...</span>
                            </div>
                        ) : (
                            <>
                                {filteredEntries.map((entry) => (
                                    <div
                                        key={entry.id}
                                        onClick={() => handleSelectEntry(entry)}
                                        className={`p-4 rounded-xl cursor-pointer transition-all border ${
                                            selectedEntry?.id === entry.id
                                                ? 'bg-neutral-800 border-neutral-600'
                                                : 'bg-transparent border-transparent hover:bg-neutral-800/50'
                                        }`}
                                    >
                                        <div className="flex justify-between items-start mb-1">
                                            <span className="text-[10px] font-mono text-gray-500">
                                                {new Date(`${entry.date}T00:00:00`).toLocaleDateString()}
                                            </span>
                                            {getMoodIcon(entry.mood)}
                                        </div>
                                        <h4 className="text-sm font-bold text-white line-clamp-1 mb-1">
                                            {entry.title}
                                        </h4>
                                        <p className="text-xs text-gray-500 line-clamp-2">
                                            {entry.content}
                                        </p>
                                    </div>
                                ))}
                                {filteredEntries.length === 0 && (
                                    <div className="text-center py-10 text-gray-600 text-xs">
                                        No entries yet. Click &ldquo;New Entry&rdquo; to start.
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                </div>

                {/* RIGHT: Editor / View */}
                <div className="flex-1 flex flex-col bg-[#0a0a0a]">
                    {isEditing ? (
                        <div className="flex-1 flex flex-col p-6 md:p-8 animate-fade-in">
                            <div className="flex justify-between items-center mb-6">
                                <h2 className="text-xl font-black text-white uppercase tracking-tight">
                                    {selectedEntry ? 'Edit Entry' : 'New Entry'}
                                </h2>
                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        disabled={saving}
                                        onClick={() => {
                                            setIsEditing(false);
                                            setErrorMessage(null);
                                            if (!selectedEntry) setSelectedEntry(entries[0] || null);
                                        }}
                                        className="px-4 py-2 text-gray-400 hover:text-white text-xs font-bold uppercase"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="button"
                                        disabled={saving}
                                        onClick={handleSave}
                                        className="flex items-center gap-2 px-6 py-2 bg-white text-black rounded-lg hover:bg-gray-200 text-xs font-bold uppercase disabled:opacity-50"
                                    >
                                        {saving ? (
                                            <>
                                                <Loader2 className="w-4 h-4 animate-spin" />
                                                <span>Saving...</span>
                                            </>
                                        ) : (
                                            <>
                                                <Save className="w-4 h-4" />
                                                <span>Save</span>
                                            </>
                                        )}
                                    </button>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4 mb-4">
                                <div>
                                    <label className="text-xs text-gray-500 mb-1 block">Date</label>
                                    <input
                                        type="date"
                                        value={editData.date}
                                        onChange={(e) => setEditData({ ...editData, date: e.target.value })}
                                        className="w-full bg-neutral-900 border border-neutral-800 text-white rounded-lg px-4 py-3 focus:outline-none focus:border-white"
                                    />
                                </div>
                                <div>
                                    <label className="text-xs text-gray-500 mb-1 block">Mood</label>
                                    <select
                                        value={editData.mood}
                                        onChange={(e) =>
                                            setEditData({ ...editData, mood: e.target.value as any })
                                        }
                                        className="w-full bg-neutral-900 border border-neutral-800 text-white rounded-lg px-4 py-3 focus:outline-none focus:border-white"
                                    >
                                        <option value="great">Great</option>
                                        <option value="good">Good</option>
                                        <option value="neutral">Neutral</option>
                                        <option value="bad">Bad</option>
                                        <option value="awful">Awful</option>
                                    </select>
                                </div>
                            </div>

                            <div className="mb-4">
                                <input
                                    type="text"
                                    placeholder="Entry Title"
                                    value={editData.title}
                                    onChange={(e) => setEditData({ ...editData, title: e.target.value })}
                                    className="w-full bg-transparent text-2xl font-bold text-white placeholder-neutral-700 border-none focus:outline-none p-0 mb-2"
                                />
                            </div>

                            <div className="flex-1 mb-4">
                                <textarea
                                    placeholder="Write your thoughts..."
                                    value={editData.content}
                                    onChange={(e) =>
                                        setEditData({ ...editData, content: e.target.value })
                                    }
                                    className="w-full h-full min-h-[220px] bg-neutral-900/50 p-4 rounded-xl text-gray-300 placeholder-neutral-700 resize-none focus:outline-none focus:bg-neutral-900 transition-colors leading-relaxed"
                                />
                            </div>

                            <div className="flex items-center gap-2 flex-wrap">
                                <div className="flex flex-wrap gap-2">
                                    {editData.tags?.map((tag) => (
                                        <span
                                            key={tag}
                                            className="bg-neutral-800 text-gray-300 px-2 py-1 rounded-md text-xs flex items-center gap-1"
                                        >
                                            #{tag}
                                            <button
                                                type="button"
                                                onClick={() => handleRemoveTag(tag)}
                                                className="hover:text-red-500"
                                            >
                                                <Tag className="w-3 h-3" />
                                            </button>
                                        </span>
                                    ))}
                                </div>
                                <input
                                    type="text"
                                    placeholder="+ Tag (Enter)"
                                    value={newTag}
                                    onChange={(e) => setNewTag(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            handleAddTag();
                                        }
                                    }}
                                    className="bg-transparent text-xs text-white placeholder-gray-600 focus:outline-none w-28"
                                />
                            </div>
                        </div>
                    ) : selectedEntry ? (
                        <div className="flex-1 flex flex-col p-6 md:p-10 animate-fade-in overflow-y-auto">
                            <div className="flex justify-between items-start mb-8">
                                <div>
                                    <div className="flex items-center gap-3 mb-2">
                                        <span className="text-xs font-mono text-blue-400 bg-blue-500/10 px-2 py-1 rounded border border-blue-500/20">
                                            {new Date(`${selectedEntry.date}T00:00:00`).toLocaleDateString(
                                                undefined,
                                                {
                                                    weekday: 'long',
                                                    year: 'numeric',
                                                    month: 'long',
                                                    day: 'numeric',
                                                }
                                            )}
                                        </span>
                                        <div className="flex items-center gap-1 bg-neutral-800 px-2 py-1 rounded text-xs text-gray-300">
                                            {getMoodIcon(selectedEntry.mood)}{' '}
                                            <span className="capitalize">{selectedEntry.mood}</span>
                                        </div>
                                    </div>
                                    <h1 className="text-3xl font-black text-white">
                                        {selectedEntry.title}
                                    </h1>
                                </div>
                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setEditData(selectedEntry);
                                            setIsEditing(true);
                                        }}
                                        className="p-2 text-gray-400 hover:text-white hover:bg-neutral-800 rounded-lg transition-colors"
                                        title="Edit entry"
                                    >
                                        <Edit2 className="w-5 h-5" />
                                    </button>
                                    <button
                                        type="button"
                                        disabled={deletingId === selectedEntry.id}
                                        onClick={() => handleDelete(selectedEntry.id)}
                                        className="p-2 text-gray-400 hover:text-red-500 hover:bg-neutral-800 rounded-lg transition-colors disabled:opacity-40"
                                        title="Delete entry"
                                    >
                                        {deletingId === selectedEntry.id ? (
                                            <Loader2 className="w-5 h-5 animate-spin" />
                                        ) : (
                                            <Trash2 className="w-5 h-5" />
                                        )}
                                    </button>
                                </div>
                            </div>

                            <div className="prose prose-invert max-w-none text-gray-300 leading-relaxed whitespace-pre-wrap">
                                {selectedEntry.content}
                            </div>

                            <div className="mt-8 pt-8 border-t border-neutral-800 flex flex-wrap gap-2">
                                {selectedEntry.tags.map((tag) => (
                                    <span key={tag} className="text-xs font-mono text-gray-500">
                                        #{tag}
                                    </span>
                                ))}
                            </div>
                        </div>
                    ) : (
                        <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-neutral-600">
                            <Book className="w-16 h-16 mb-4 opacity-20" />
                            <p>Select an entry or create a new one.</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
