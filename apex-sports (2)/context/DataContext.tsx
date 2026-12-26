import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { AthleteData, parseAthleteData, MOCK_CSV_DATA } from '../utils/dataEngine';
import { fetchAthleteFromGoogle } from '../utils/googleIntegration';
import { supabase, isSupabaseConfigured, AthleteProfile, isPrgProfile, clearApexCachedStorage } from '../lib/supabase';

const buildPrgAthleteFromProfile = (profile: AthleteProfile): AthleteData => {
    const fullName =
        [profile.first_name, profile.last_name].filter(Boolean).join(' ') ||
        profile.email ||
        'Athlete';

    const activeCode = (profile.access_code || profile.cohort_code || '').trim();
    const isPrgCohort = isPrgProfile(profile);
    const resolvedRole = profile.position_role || profile.position || '';
    const noteParts = [
        profile.primary_sport ? `Sport: ${profile.primary_sport}` : '',
        resolvedRole ? `Position: ${resolvedRole}` : '',
        activeCode ? `Code: ${activeCode}` : '',
    ].filter(Boolean);

    return {
        id: profile.id,
        name: fullName,
        email: profile.email || '',
        date: profile.created_at || new Date().toISOString(),
        parentConsent: 'Yes',
        package: activeCode || (profile.primary_sport ? `Apex Lab · ${profile.primary_sport}` : 'Apex Lab'),
        productTier: isPrgCohort ? 'PRG' : 'Standard',
        accountActive: 'YES',
        paymentStatus: 'Active',
        waiverStatus: 'Signed',
        membershipType: isPrgCohort ? 'PRG' : 'Standard',
        readinessScore: 0,
        groinTimeToMax: 0,
        movementQualityScore: 0,
        imtpPeakForce: 0,
        imtpRfd200: 0,
        peakForceAsymmetry: 0,
        hamstringQuadLeft: 0,
        hamstringQuadRight: 0,
        kneeExtensionLeft: 0,
        kneeExtensionRight: 0,
        hipAbductionLeft: 0,
        hipAbductionRight: 0,
        shoulderInternalRotationLeft: 0,
        shoulderInternalRotationRight: 0,
        neckExtension: 0,
        ankleRomLeft: 0,
        ankleRomRight: 0,
        shoulderRomLeft: 0,
        shoulderRomRight: 0,
        adductionStrengthLeft: 0,
        adductionStrengthRight: 0,
        scoreHamstring: 0,
        scoreQuad: 0,
        scoreAdduction: 0,
        scoreAnkle: 0,
        scoreShoulder: 0,
        scoreNeck: 0,
        sleep: 0,
        stress: 0,
        soreness: 0,
        baselineJump: 0,
        dailyLoad: 0,
        acwr: 0,
        s2Duration: 0,
        bodyWeight: 0,
        groinSqueeze: 0,
        valdProfileId: '',
        moveHealth: { lastExercises: [] },
        access: {
            isFullAccess: false,
            isCampUser: true,
            showMentorship: true,
            showReports: false,
            showStrengthDials: false,
            showWellnessHistory: false,
        },
        clinicalNotes: noteParts.length > 0 ? noteParts.join(' · ') : undefined,
    };
};

// Enhanced Athlete Interface for Google Integration
export interface Athlete {
    id: string; // Internal ID or generated
    name: string;
    email: string;
    packageType: 'Camp' | 'Elite' | 'Pro'; // Navigation Guard

    // Scores
    scorePerformance: number;
    scoreScreening: number;
    scoreReadiness: number;

    // Radar Data (Nullable)
    hamstringQuadLeft?: number;
    hamstringQuadRight?: number;
    scoreAdduction?: number;
    scoreAnkle?: number;
    scoreShoulder?: number;
    scoreNeck?: number;

    // VALD Specific
    imtpPeakForce?: number;
    peakForceAsymmetry?: number;

    // Daily
    sRPE?: number;
    sleep?: number;

    // Meta
    focusArea?: string;
    membershipType?: 'Standard' | 'PRG'; // NEW: Tenant/Role Support
}

interface DataContextType {
    data: AthleteData[];
    refreshData: (csvContent: string) => void;
    getAthlete: (id: string) => AthleteData | undefined;
    fetchAndAddAthlete: (emailOrId: string, pin?: string) => Promise<AthleteData | null>;
    upsertSupabasePrgAthlete: (profile: AthleteProfile) => AthleteData;
}

const DataContext = createContext<DataContextType | undefined>(undefined);

export const DataProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [data, setData] = useState<AthleteData[]>([]);
    const [loading, setLoading] = useState(false);

    const upsertSupabasePrgAthlete = useCallback((profile: AthleteProfile): AthleteData => {
        const mapped = buildPrgAthleteFromProfile(profile);
        setData(prev => {
            const exists = prev.some(
                a => a.id.toLowerCase() === mapped.id.toLowerCase()
            );
            const updatedData = exists
                ? prev.map(a => (a.id.toLowerCase() === mapped.id.toLowerCase() ? { ...a, ...mapped } : a))
                : [...prev, mapped];
            localStorage.setItem('apex_athlete_data', JSON.stringify(updatedData));
            return updatedData;
        });
        return mapped;
    }, []);

    // Load initial data (Mock or Local)
    useEffect(() => {
        const stored = localStorage.getItem('apex_athlete_data');
        if (stored) {
            setData(JSON.parse(stored));
        } else {
            const parsed = parseAthleteData(MOCK_CSV_DATA);
            setData(parsed);
        }
    }, []);

    // Hydrate PRG athlete record from active Supabase session so /portal/:athleteId works across devices
    useEffect(() => {
        if (!isSupabaseConfigured) return;

        let active = true;
        const syncProfile = async (userId: string) => {
            try {
                const { data: profile, error } = await supabase
                    .from('profiles')
                    .select('*')
                    .eq('id', userId)
                    .maybeSingle();

                if (!error && profile && active) {
                    upsertSupabasePrgAthlete(profile as AthleteProfile);
                }
            } catch (err) {
                console.error('Failed to hydrate Supabase PRG profile:', err);
            }
        };

        supabase.auth.getSession().then(({ data: { session } }) => {
            if (session?.user && active) {
                syncProfile(session.user.id);
            }
        });

        const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
            if (event === 'SIGNED_OUT' && active) {
                clearApexCachedStorage();
                setData(parseAthleteData(MOCK_CSV_DATA));
                return;
            }
            if (session?.user && active) {
                syncProfile(session.user.id);
            }
        });

        return () => {
            active = false;
            subscription.unsubscribe();
        };
    }, [upsertSupabasePrgAthlete]);

    const refreshData = (csvContent: string) => {
        const parsed = parseAthleteData(csvContent);
        setData(parsed);
        localStorage.setItem('apex_athlete_data', JSON.stringify(parsed));
    };

    const getAthlete = (idOrEmail: string): AthleteData | undefined => {
        // Search by ID or Email
        const searchTerm = idOrEmail.toLowerCase().trim();
        return data.find(a =>
            a.id.toLowerCase() === searchTerm ||
            (a.email && a.email.toLowerCase() === searchTerm)
        );
    };

    const fetchAndAddAthlete = async (email: string, pin: string): Promise<AthleteData | null> => {
        try {
            console.log("Fetching athlete:", email);
            const athlete = await fetchAthleteFromGoogle(email, pin);

            if (athlete) {
                // Determine ID based on email to ensure consistent URL
                const safeId = email.replace(/[^a-zA-Z0-9]/g, '-').toLowerCase();
                athlete.id = safeId;

                // MOCK: Force PRG Membership for testing if not present
                if (!athlete.membershipType) {
                    athlete.membershipType = 'PRG';
                }

                setData(prev => {
                    // Check if exists
                    const exists = prev.find(a => a.id === safeId);
                    let updatedData;
                    if (exists) {
                        updatedData = prev.map(a => a.id === safeId ? athlete : a);
                    } else {
                        updatedData = [...prev, athlete];
                    }
                    localStorage.setItem('apex_athlete_data', JSON.stringify(updatedData));
                    return updatedData;
                });
                return athlete;
            }
            return null;
        } catch (error) {
            console.error("Context Fetch Error:", error);
            throw error;
        }
    };

    return (
        <DataContext.Provider value={{ data, refreshData, getAthlete, fetchAndAddAthlete, upsertSupabasePrgAthlete }}>
            {children}
        </DataContext.Provider>
    );
};

export const useData = () => {
    const context = useContext(DataContext);
    if (context === undefined) {
        throw new Error('useData must be used within a DataProvider');
    }
    return context;
};
