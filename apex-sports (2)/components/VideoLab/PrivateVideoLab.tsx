import React, { useEffect, useState, useCallback, useRef } from 'react';
import * as tus from 'tus-js-client';
import {
  UploadCloud,
  Video,
  Trash2,
  Play,
  Lock,
  ShieldCheck,
  AlertCircle,
  CheckCircle,
  Loader2,
  RefreshCw,
  Film,
  Sparkles,
  FileVideo,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  supabase,
  supabaseUrl,
  supabaseAnonKey,
  VideoAnalysisRecord,
  AthleteProfile,
  getAssessmentPresetsForSport,
  getDefaultAssessmentForSport,
} from '../../lib/supabase';
import {
  PopiaConsentFields,
  PopiaConsentState,
  INITIAL_POPIA_CONSENT,
  isPopiaConsentValid,
  validatePopiaConsent,
  profileNeedsPopiaConsent,
  isMinorAge,
} from '../PopiaConsentFields';

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB
const TUS_CHUNK_SIZE_BYTES = 6 * 1024 * 1024; // 6 MB chunks (required by Supabase TUS)
const ALLOWED_MIME_TYPES = new Set(['video/mp4', 'video/quicktime', 'video/webm']);
const ALLOWED_EXTENSIONS = /\.(mp4|mov|webm)$/i;
const STORAGE_BUCKET = 'athlete-videos';
const SIGNED_URL_EXPIRY_SECONDS = 3600; // 1 hour

const SPORT_OPTIONS = [
  'Field Hockey',
  'Golf',
  'Padel',
  'Rugby',
  'General Performance',
  'Cricket',
  'Other',
] as const;

interface PrivateVideoLabProps {
  athleteId?: string;
  prgTheme?: boolean;
  defaultSport?: string | null;
  defaultPositionRole?: string | null;
  initialVideoConsent?: boolean | null;
  onConsentUpdated?: (consented: boolean) => void;
  onOpenInAnalyzer?: (video: VideoAnalysisRecord, signedUrl: string) => void;
}

const sanitizeFileName = (fileName: string): string => {
  const trimmed = fileName.trim();
  const lastDot = trimmed.lastIndexOf('.');
  const base = lastDot > 0 ? trimmed.slice(0, lastDot) : trimmed;
  const ext = lastDot > 0 ? trimmed.slice(lastDot).toLowerCase().replace(/[^a-z0-9.]/g, '') : '.mp4';
  const cleanBase = base
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'video';
  return `${cleanBase}${ext || '.mp4'}`;
};

const formatBytes = (bytes: number): string => {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const formatDate = (iso?: string): string => {
  if (!iso) return 'Just now';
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

const resolveInitialSport = (candidate?: string | null): string => {
  if (candidate && (SPORT_OPTIONS as readonly string[]).includes(candidate)) {
    return candidate;
  }
  return SPORT_OPTIONS[0];
};

const PrivateVideoLab: React.FC<PrivateVideoLabProps> = ({
  athleteId,
  prgTheme = true,
  defaultSport,
  defaultPositionRole,
  initialVideoConsent,
  onConsentUpdated,
  onOpenInAnalyzer,
}) => {
  const [resolvedUserId, setResolvedUserId] = useState<string | null>(athleteId || null);
  const [hasConsent, setHasConsent] = useState<boolean>(Boolean(initialVideoConsent));
  const [consentState, setConsentState] = useState<PopiaConsentState>(INITIAL_POPIA_CONSENT);
  const [savingConsent, setSavingConsent] = useState<boolean>(false);
  const [consentLoading, setConsentLoading] = useState<boolean>(true);
  const [profileSport, setProfileSport] = useState<string | null>(defaultSport || null);
  const [profileRole, setProfileRole] = useState<string | null>(defaultPositionRole || null);
  const sportManuallyChangedRef = useRef<boolean>(false);

  // Videos & Signed URLs
  const [videos, setVideos] = useState<VideoAnalysisRecord[]>([]);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [loadingList, setLoadingList] = useState<boolean>(true);
  const [listError, setListError] = useState<string | null>(null);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [playbackDecodeIssue, setPlaybackDecodeIssue] = useState<boolean>(false);
  const [dismissedPlaybackHint, setDismissedPlaybackHint] = useState<boolean>(false);

  // Upload Form State
  const initialSportValue = resolveInitialSport(defaultSport);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [sport, setSport] = useState<string>(initialSportValue);
  const [assessmentPreset, setAssessmentPreset] = useState<string>(
    getDefaultAssessmentForSport(initialSportValue, defaultPositionRole)
  );
  const [customAssessment, setCustomAssessment] = useState('');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [bytesUploaded, setBytesUploaded] = useState<number>(0);
  const [bytesTotal, setBytesTotal] = useState<number>(0);
  const [uploadStage, setUploadStage] = useState<string>('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);

  // Delete State
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeTusUploadRef = useRef<tus.Upload | null>(null);

  // Abort any in-flight TUS upload if component unmounts
  useEffect(() => {
    return () => {
      activeTusUploadRef.current?.abort();
      activeTusUploadRef.current = null;
    };
  }, []);

  // Resolve authenticated Supabase user & video consent
  useEffect(() => {
    let active = true;
    const resolveAuthAndConsent = async () => {
      try {
        let uid = athleteId || null;
        if (!uid) {
          const {
            data: { user },
          } = await supabase.auth.getUser();
          uid = user?.id || null;
        }
        if (!active) return;
        setResolvedUserId(uid);

        if (uid) {
          setConsentLoading(true);
          const { data } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', uid)
            .maybeSingle();
          if (active) {
            const prof = (data as AthleteProfile | null) || null;
            const fullConsentOk = Boolean(
              prof &&
                prof.video_analysis_consent &&
                !profileNeedsPopiaConsent(prof)
            );
            setHasConsent(fullConsentOk);
            setConsentState({
              age: prof?.age != null ? String(prof.age) : '',
              popiaConsent: Boolean(prof?.popia_consent),
              videoAnalysisConsent: Boolean(prof?.video_analysis_consent),
              guardianName: prof?.guardian_name || '',
              parentEmail: prof?.parent_email || '',
              guardianConsent: Boolean(prof?.guardian_consent),
            });
            const resolvedSportFromProfile = defaultSport || prof?.primary_sport || null;
            const resolvedRoleFromProfile = defaultPositionRole || prof?.position_role || prof?.position || null;
            setProfileSport(resolvedSportFromProfile);
            setProfileRole(resolvedRoleFromProfile);
            if (!sportManuallyChangedRef.current && resolvedSportFromProfile) {
              const matchedSport = resolveInitialSport(resolvedSportFromProfile);
              setSport(matchedSport);
              setAssessmentPreset(getDefaultAssessmentForSport(matchedSport, resolvedRoleFromProfile));
            }
            setConsentLoading(false);
          }
        } else {
          setConsentLoading(false);
        }
      } catch (err) {
        console.error('Failed to resolve Video Lab user:', err);
        if (active) setConsentLoading(false);
      }
    };

    resolveAuthAndConsent();
    return () => {
      active = false;
    };
  }, [athleteId, initialVideoConsent, defaultSport, defaultPositionRole]);

  // Keep sport & default assessment synced if parent passes updated defaultSport
  useEffect(() => {
    if (!defaultSport || sportManuallyChangedRef.current) return;
    const matched = resolveInitialSport(defaultSport);
    setProfileSport(defaultSport);
    setProfileRole(defaultPositionRole || null);
    setSport(matched);
    setAssessmentPreset(getDefaultAssessmentForSport(matched, defaultPositionRole));
  }, [defaultSport, defaultPositionRole]);

  // Reset per-video decode hint when switching active clip
  useEffect(() => {
    setPlaybackDecodeIssue(false);
    setDismissedPlaybackHint(false);
  }, [activeVideoId]);

  const generateSignedUrlsForVideos = useCallback(async (records: VideoAnalysisRecord[]) => {
    const entries = await Promise.all(
      records.map(async (video) => {
        if (!video.storage_path) return [video.id, ''] as const;
        const { data, error } = await supabase.storage
          .from(STORAGE_BUCKET)
          .createSignedUrl(video.storage_path, SIGNED_URL_EXPIRY_SECONDS);
        if (error || !data?.signedUrl) {
          console.error(`Signed URL failed for ${video.storage_path}:`, error);
          return [video.id, ''] as const;
        }
        return [video.id, data.signedUrl] as const;
      })
    );

    const map: Record<string, string> = {};
    entries.forEach(([id, url]) => {
      if (url) map[id] = url;
    });
    setSignedUrls(map);
  }, []);

  const fetchVideos = useCallback(
    async (userId: string) => {
      setLoadingList(true);
      setListError(null);
      try {
        let { data, error } = await supabase
          .from('video_analyses')
          .select('*')
          .eq('athlete_id', userId)
          .order('created_at', { ascending: false });

        if (error) {
          // Resilient fallback if created_at column is absent
          const fallback = await supabase
            .from('video_analyses')
            .select('*')
            .eq('athlete_id', userId);
          if (fallback.error) throw fallback.error;
          data = fallback.data;
        }

        const records = (data as VideoAnalysisRecord[]) || [];
        setVideos(records);
        if (records.length > 0) {
          setActiveVideoId((prev) =>
            prev && records.some((v) => v.id === prev) ? prev : records[0].id
          );
          await generateSignedUrlsForVideos(records);
        } else {
          setActiveVideoId(null);
          setSignedUrls({});
        }
      } catch (err: any) {
        console.error('Error fetching video_analyses:', err);
        setListError(err?.message || 'Unable to load your uploaded videos.');
      } finally {
        setLoadingList(false);
      }
    },
    [generateSignedUrlsForVideos]
  );

  useEffect(() => {
    if (resolvedUserId) {
      fetchVideos(resolvedUserId);
    } else {
      setLoadingList(false);
    }
  }, [resolvedUserId, fetchVideos]);

  const handleGrantConsent = async () => {
    if (!resolvedUserId || savingConsent) return;

    const validationError = validatePopiaConsent(consentState, {
      requireAge: true,
      requireVideoConsent: true,
    });
    if (validationError) {
      setUploadError(validationError);
      return;
    }

    const parsedAge = Number(consentState.age);
    const minor = isMinorAge(parsedAge);

    setSavingConsent(true);
    setUploadError(null);
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          age: parsedAge,
          popia_consent: true,
          popia_consent_at: new Date().toISOString(),
          video_analysis_consent: true,
          guardian_consent: minor ? consentState.guardianConsent : false,
          guardian_name: minor ? consentState.guardianName.trim() : null,
          parent_email: minor ? consentState.parentEmail.trim() : null,
        })
        .eq('id', resolvedUserId);

      if (error) throw error;
      setHasConsent(true);
      onConsentUpdated?.(true);
    } catch (err: any) {
      console.error('Failed to save video analysis consent:', err);
      setUploadError(err?.message || 'Unable to save video analysis consent.');
    } finally {
      setSavingConsent(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    setUploadSuccess(null);
    const file = e.target.files?.[0];
    if (!file) {
      setSelectedFile(null);
      return;
    }

    const mimeValid = file.type ? ALLOWED_MIME_TYPES.has(file.type) : false;
    const extValid = ALLOWED_EXTENSIONS.test(file.name);
    if (!mimeValid && !extValid) {
      setUploadError('Unsupported format. Please upload an MP4, MOV (QuickTime), or WebM video.');
      setSelectedFile(null);
      e.target.value = '';
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setUploadError(
        `File is too large (${formatBytes(file.size)}). Maximum allowed size is 50 MB.`
      );
      setSelectedFile(null);
      e.target.value = '';
      return;
    }

    setSelectedFile(file);
    if (!title.trim()) {
      const suggested = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
      setTitle(suggested);
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolvedUserId || !selectedFile || uploading) return;

    const cleanTitle = title.trim();
    const resolvedAssessmentType =
      assessmentPreset === 'Other' ? customAssessment.trim() : assessmentPreset;

    if (!cleanTitle) {
      setUploadError('Please enter a title for your video.');
      return;
    }
    if (!resolvedAssessmentType) {
      setUploadError('Please specify the assessment type.');
      return;
    }

    setUploading(true);
    setUploadError(null);
    setUploadSuccess(null);
    setUploadProgress(0);
    setBytesUploaded(0);
    setBytesTotal(selectedFile.size);
    setUploadStage('Uploading in 6 MB resumable chunks...');

    const sanitized = sanitizeFileName(selectedFile.name);
    const storagePath = `${resolvedUserId}/${Date.now()}-${sanitized}`;

    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.access_token) {
        throw new Error('Your session has expired. Please sign in again to upload videos.');
      }

      if (!supabaseUrl) {
        throw new Error('Supabase URL is not configured.');
      }

      const contentType =
        selectedFile.type && ALLOWED_MIME_TYPES.has(selectedFile.type)
          ? selectedFile.type
          : selectedFile.name.toLowerCase().endsWith('.mov')
          ? 'video/quicktime'
          : selectedFile.name.toLowerCase().endsWith('.webm')
          ? 'video/webm'
          : 'video/mp4';

      const resumableEndpoint = `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/upload/resumable`;

      await new Promise<void>((resolve, reject) => {
        const upload = new tus.Upload(selectedFile, {
          endpoint: resumableEndpoint,
          retryDelays: [0, 3000, 5000, 10000, 20000],
          headers: {
            authorization: `Bearer ${session.access_token}`,
            apikey: supabaseAnonKey,
            'x-upsert': 'false',
          },
          uploadDataDuringCreation: true,
          removeFingerprintOnSuccess: true,
          metadata: {
            bucketName: STORAGE_BUCKET,
            objectName: storagePath,
            contentType,
            cacheControl: '3600',
          },
          chunkSize: TUS_CHUNK_SIZE_BYTES,
          onError: (err) => {
            activeTusUploadRef.current = null;
            reject(err);
          },
          onProgress: (uploaded, total) => {
            setBytesUploaded(uploaded);
            setBytesTotal(total);
            const pct = total > 0 ? Math.min(100, Math.round((uploaded / total) * 100)) : 0;
            setUploadProgress(pct);
          },
          onSuccess: () => {
            activeTusUploadRef.current = null;
            setBytesUploaded(selectedFile.size);
            setBytesTotal(selectedFile.size);
            setUploadProgress(100);
            resolve();
          },
        });

        activeTusUploadRef.current = upload;
        upload
          .findPreviousUploads()
          .then((previousUploads) => {
            if (previousUploads.length > 0) {
              upload.resumeFromPreviousUpload(previousUploads[0]);
            }
            upload.start();
          })
          .catch(() => {
            upload.start();
          });
      });

      setUploadStage('Saving video analysis record...');

      const { data: insertedRow, error: dbError } = await supabase
        .from('video_analyses')
        .insert({
          athlete_id: resolvedUserId,
          title: cleanTitle,
          storage_path: storagePath,
          sport,
          assessment_type: resolvedAssessmentType,
          status: 'uploaded',
        })
        .select()
        .single();

      if (dbError) {
        // Roll back orphaned storage object if DB insert fails
        await supabase.storage.from(STORAGE_BUCKET).remove([storagePath]).catch(() => {});
        throw dbError;
      }

      const newRecord = insertedRow as VideoAnalysisRecord;
      setUploadProgress(100);
      setUploadStage('Upload complete');

      const { data: signedData } = await supabase.storage
        .from(STORAGE_BUCKET)
        .createSignedUrl(newRecord.storage_path, SIGNED_URL_EXPIRY_SECONDS);

      setVideos((prev) => [newRecord, ...prev]);
      if (signedData?.signedUrl) {
        setSignedUrls((prev) => ({ ...prev, [newRecord.id]: signedData.signedUrl }));
      }
      setActiveVideoId(newRecord.id);

      // Reset form
      setSelectedFile(null);
      setTitle('');
      setCustomAssessment('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setUploadSuccess(`"${newRecord.title}" uploaded securely in full native quality.`);
    } catch (err: any) {
      activeTusUploadRef.current = null;
      console.error('Video upload failed:', err);
      setUploadError(err?.message || 'Video upload failed. Please try again.');
    } finally {
      setUploading(false);
      setTimeout(() => {
        setUploadProgress(0);
        setBytesUploaded(0);
        setBytesTotal(0);
        setUploadStage('');
      }, 900);
    }
  };

  const handleDeleteVideo = async (video: VideoAnalysisRecord) => {
    if (!resolvedUserId || deletingId) return;
    setDeletingId(video.id);
    setListError(null);
    try {
      const { error: storageError } = await supabase.storage
        .from(STORAGE_BUCKET)
        .remove([video.storage_path]);

      if (storageError) {
        console.warn('Storage delete warning:', storageError);
      }

      const { error: dbError } = await supabase
        .from('video_analyses')
        .delete()
        .eq('id', video.id)
        .eq('athlete_id', resolvedUserId);

      if (dbError) throw dbError;

      setVideos((prev) => {
        const next = prev.filter((item) => item.id !== video.id);
        if (activeVideoId === video.id) {
          setActiveVideoId(next[0]?.id ?? null);
        }
        return next;
      });
      setSignedUrls((prev) => {
        const next = { ...prev };
        delete next[video.id];
        return next;
      });
      setConfirmDeleteId(null);
    } catch (err: any) {
      console.error('Failed to delete video:', err);
      setListError(err?.message || 'Could not delete video. Please try again.');
    } finally {
      setDeletingId(null);
    }
  };

  const activeVideo = videos.find((v) => v.id === activeVideoId) || videos[0] || null;
  const activeSignedUrl = activeVideo ? signedUrls[activeVideo.id] : undefined;
  const availableAssessmentPresets = getAssessmentPresetsForSport(sport);
  const isActiveClipMov = Boolean(activeVideo?.storage_path?.toLowerCase().endsWith('.mov'));
  const showActiveCodecHint = !dismissedPlaybackHint && (isActiveClipMov || playbackDecodeIssue);

  const cardSurface = prgTheme
    ? 'bg-[#162447]/85 border-[#ceb888]/25'
    : 'bg-neutral-950 border-neutral-800';
  const inputSurface = prgTheme
    ? 'bg-[#0e1935] border-[#ceb888]/25 focus:border-[#ceb888]'
    : 'bg-black border-neutral-800 focus:border-white';
  const labelAccent = prgTheme ? 'text-[#ceb888]' : 'text-neutral-400';

  if (!resolvedUserId) {
    return (
      <div className={`${cardSurface} border rounded-3xl p-8 text-center space-y-3`}>
        <Lock className={`w-8 h-8 mx-auto ${prgTheme ? 'text-[#ceb888]' : 'text-neutral-400'}`} />
        <h3 className="text-lg font-bold text-white">Sign In Required for Private Video Lab</h3>
        <p className="text-sm text-slate-300 max-w-md mx-auto">
          {prgTheme
            ? 'Sign in via the PRG HP Camp Portal to upload and play back encrypted private biomechanics videos across devices.'
            : 'Sign in via the Athlete Portal to upload and play back encrypted private biomechanics videos across devices.'}
        </p>
        <Link
          to={prgTheme ? '/prg' : '/portal'}
          className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-xs font-bold uppercase tracking-wider ${
            prgTheme
              ? 'bg-[#800000] text-[#ceb888] border border-[#ceb888]/40 hover:bg-[#9b1c1c]'
              : 'bg-white text-black hover:bg-neutral-200'
          }`}
        >
          Go to Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className={`text-[11px] font-mono uppercase tracking-widest ${labelAccent}`}>
            Private Encrypted Storage &middot; Signed Playback
          </p>
          <h2 className="text-2xl sm:text-3xl font-black text-white mt-1 flex items-center gap-2.5">
            <Video className={`w-6 h-6 ${prgTheme ? 'text-[#ceb888]' : 'text-white'}`} />
            Private Video Lab
          </h2>
        </div>
        <div
          className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-[11px] font-mono uppercase tracking-wider ${
            prgTheme
              ? 'bg-[#0e1935] border-[#ceb888]/30 text-[#ceb888]'
              : 'bg-neutral-950 border-neutral-800 text-neutral-300'
          }`}
        >
          <Lock className="w-3.5 h-3.5" />
          <span>Private Bucket &middot; Max 50 MB</span>
        </div>
      </div>

      {/* Consent Gate if athlete hasn't opted in to Video Lab yet */}
      {!consentLoading && !hasConsent ? (
        <div className={`${cardSurface} border rounded-3xl p-6 sm:p-8 space-y-5`}>
          <div className="flex items-start gap-3">
            <ShieldCheck className={`w-6 h-6 shrink-0 mt-0.5 ${prgTheme ? 'text-[#ceb888]' : 'text-white'}`} />
            <div>
              <h3 className="text-lg font-bold text-white">Video Analysis Consent Required</h3>
              <p className="text-sm text-slate-300 mt-1 leading-relaxed">
                Before uploading footage to your private Video Lab vault, please confirm your consent under POPIA. Videos are stored privately with expiring signed URLs and can be deleted anytime.
              </p>
            </div>
          </div>

          {uploadError && (
            <div className="p-3.5 rounded-xl bg-[#2a121b] border border-[#800000] flex items-start gap-2.5 text-xs text-slate-100">
              <AlertCircle className="w-4 h-4 text-[#ceb888] shrink-0 mt-0.5" />
              <span>{uploadError}</span>
            </div>
          )}

          <PopiaConsentFields
            value={consentState}
            onChange={setConsentState}
            showAgeInput
            showVideoConsent
            requireVideoConsent
            theme={prgTheme ? 'prg' : 'dark'}
            idPrefix="video-lab-consent"
          />

          <button
            type="button"
            disabled={
              !isPopiaConsentValid(consentState, { requireAge: true, requireVideoConsent: true }) ||
              savingConsent
            }
            onClick={handleGrantConsent}
            className={`px-6 py-3 rounded-xl font-bold text-xs uppercase tracking-wider inline-flex items-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
              prgTheme
                ? 'bg-[#800000] text-white border border-[#ceb888]/40 hover:bg-[#9b1c1c]'
                : 'bg-white text-black hover:bg-neutral-200'
            }`}
          >
            {savingConsent ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Saving Consent...</span>
              </>
            ) : (
              <>
                <ShieldCheck className="w-4 h-4 text-[#ceb888]" />
                <span>Enable Private Video Lab</span>
              </>
            )}
          </button>
        </div>
      ) : (
        /* Upload Form */
        <form
          onSubmit={handleUpload}
          className={`${cardSurface} border rounded-3xl p-5 sm:p-6 space-y-5`}
        >
          <div className="space-y-2">
            <div>
              <h3 className="text-base font-bold text-white">Upload Analysis Clip</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Native MP4, MOV (QuickTime), or WebM &middot; up to 50 MB &middot; 6 MB resumable chunks
              </p>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-black/35 border border-white/15 text-xs text-slate-200 leading-relaxed">
              <strong className="text-white">Recording Tip:</strong> Record <span className="text-white font-semibold">15&ndash;30 second clips in 1080p</span> for the fastest uploads and clearest markerless screening quality. Native resolution is preserved without lossy compression.
            </div>
          </div>

          {uploadError && (
            <div className="p-3.5 rounded-xl bg-[#2a121b] border border-[#800000] flex items-start gap-2.5 text-xs text-slate-100">
              <AlertCircle className="w-4 h-4 text-[#ceb888] shrink-0 mt-0.5" />
              <span>{uploadError}</span>
            </div>
          )}

          {uploadSuccess && (
            <div className="p-3.5 rounded-xl bg-[#0e1935] border border-[#ceb888]/40 flex items-start gap-2.5 text-xs text-slate-100">
              <CheckCircle className="w-4 h-4 text-[#ceb888] shrink-0 mt-0.5" />
              <span>{uploadSuccess}</span>
            </div>
          )}

          {/* File Picker */}
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
              onChange={handleFileChange}
              disabled={uploading}
              className="hidden"
              id="private-video-file"
            />
            {!selectedFile ? (
              <label
                htmlFor="private-video-file"
                className={`flex flex-col items-center justify-center gap-2 p-6 rounded-2xl border-2 border-dashed cursor-pointer transition-colors ${
                  prgTheme
                    ? 'border-[#ceb888]/30 bg-[#0e1935]/70 hover:border-[#ceb888]/70'
                    : 'border-neutral-700 bg-black hover:border-white/50'
                }`}
              >
                <UploadCloud className={`w-8 h-8 ${prgTheme ? 'text-[#ceb888]' : 'text-neutral-300'}`} />
                <span className="text-sm font-bold text-white">Tap to choose a video file</span>
                <span className="text-xs text-slate-400">
                  MP4, MOV, or WebM &middot; Max 50 MB
                </span>
              </label>
            ) : (
              <div
                className={`flex items-center justify-between gap-3 p-4 rounded-2xl border ${
                  prgTheme
                    ? 'bg-[#0e1935] border-[#ceb888]/40'
                    : 'bg-black border-neutral-700'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <FileVideo className={`w-6 h-6 shrink-0 ${prgTheme ? 'text-[#ceb888]' : 'text-white'}`} />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{selectedFile.name}</p>
                    <p className="text-xs text-slate-400">
                      {formatBytes(selectedFile.size)} &middot; {selectedFile.type || 'video'}
                    </p>
                  </div>
                </div>
                {!uploading && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFile(null);
                      if (fileInputRef.current) fileInputRef.current.value = '';
                    }}
                    aria-label="Remove selected file"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Metadata Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="video-title"
                className={`block text-[11px] font-mono uppercase tracking-widest mb-1.5 ${labelAccent}`}
              >
                Title
              </label>
              <input
                id="video-title"
                type="text"
                required
                disabled={uploading}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Drag Flick - Side View"
                className={`w-full border rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400/60 outline-none transition-colors ${inputSurface}`}
              />
            </div>

            <div>
              <label
                htmlFor="video-sport"
                className={`block text-[11px] font-mono uppercase tracking-widest mb-1.5 ${labelAccent}`}
              >
                Sport
                {profileSport && sport === profileSport && (
                  <span className="ml-1.5 text-[9px] text-slate-400 normal-case tracking-normal">
                    (Default)
                  </span>
                )}
              </label>
              <select
                id="video-sport"
                disabled={uploading}
                value={sport}
                onChange={(e) => {
                  const nextSport = e.target.value;
                  sportManuallyChangedRef.current = true;
                  setSport(nextSport);
                  const nextPresets = getAssessmentPresetsForSport(nextSport);
                  if (!nextPresets.includes(assessmentPreset)) {
                    setAssessmentPreset(getDefaultAssessmentForSport(nextSport, profileRole));
                  }
                }}
                className={`w-full border rounded-xl px-3.5 py-2.5 text-sm text-white outline-none transition-colors ${inputSurface}`}
              >
                {SPORT_OPTIONS.map((option) => (
                  <option key={option} value={option} className="bg-[#0e1935] text-white">
                    {option}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="video-assessment-type"
                className={`block text-[11px] font-mono uppercase tracking-widest mb-1.5 ${labelAccent}`}
              >
                Assessment Type
              </label>
              <select
                id="video-assessment-type"
                disabled={uploading}
                value={assessmentPreset}
                onChange={(e) => setAssessmentPreset(e.target.value)}
                className={`w-full border rounded-xl px-3.5 py-2.5 text-sm text-white outline-none transition-colors ${inputSurface}`}
              >
                {availableAssessmentPresets.map((preset) => (
                  <option key={preset} value={preset} className="bg-[#0e1935] text-white">
                    {preset}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {assessmentPreset === 'Other' && (
            <div>
              <label
                htmlFor="video-assessment-custom"
                className={`block text-[11px] font-mono uppercase tracking-widest mb-1.5 ${labelAccent}`}
              >
                Custom Assessment Type
              </label>
              <input
                id="video-assessment-custom"
                type="text"
                required
                disabled={uploading}
                value={customAssessment}
                onChange={(e) => setCustomAssessment(e.target.value)}
                placeholder="Enter assessment type"
                className={`w-full border rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400/60 outline-none transition-colors ${inputSurface}`}
              />
            </div>
          )}

          {/* Monochrome Real-Time Resumable Progress Bar */}
          {uploading && (
            <div className="p-4 rounded-2xl bg-black border border-neutral-800 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                <span className="flex items-center gap-2 text-white">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                  {uploadStage || 'Uploading...'}
                </span>
                <span className="text-neutral-300">
                  {formatBytes(bytesUploaded)} / {formatBytes(bytesTotal || selectedFile?.size || 0)} &middot;{' '}
                  <strong className="text-white">{uploadProgress}%</strong>
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-neutral-900 border border-neutral-700 overflow-hidden">
                <div
                  className="h-full bg-white transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={!selectedFile || uploading}
              className={`w-full sm:w-auto px-6 py-3 rounded-xl font-bold text-xs uppercase tracking-wider inline-flex items-center justify-center gap-2 transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                prgTheme
                  ? 'bg-[#800000] text-white border border-[#ceb888]/45 hover:bg-[#9b1c1c]'
                  : 'bg-white text-black hover:bg-neutral-200'
              }`}
            >
              {uploading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Uploading...</span>
                </>
              ) : (
                <>
                  <UploadCloud className="w-4 h-4 text-[#ceb888]" />
                  <span>Upload Secure Video</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}

      {/* Uploaded Videos Library + Secure Signed Player */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold uppercase tracking-widest text-white">
            My Uploaded Videos ({videos.length})
          </h3>
          <button
            type="button"
            onClick={() => resolvedUserId && fetchVideos(resolvedUserId)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
              prgTheme
                ? 'bg-[#162447] border-[#ceb888]/25 text-[#ceb888] hover:border-[#ceb888]'
                : 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:text-white'
            }`}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {listError && (
          <div className="p-4 rounded-2xl bg-[#2a121b] border border-[#800000] flex items-start gap-3 text-xs text-slate-100">
            <AlertCircle className="w-4 h-4 text-[#ceb888] shrink-0 mt-0.5" />
            <span>{listError}</span>
          </div>
        )}

        {loadingList ? (
          <div className={`${cardSurface} border rounded-2xl p-10 text-center`}>
            <Loader2 className="w-6 h-6 animate-spin mx-auto text-[#ceb888] mb-3" />
            <p className="text-xs font-mono uppercase tracking-widest text-slate-400">
              Loading Private Videos...
            </p>
          </div>
        ) : videos.length === 0 ? (
          <div className={`${cardSurface} border rounded-2xl p-10 text-center space-y-2`}>
            <Film className={`w-8 h-8 mx-auto ${prgTheme ? 'text-[#ceb888]/60' : 'text-neutral-500'}`} />
            <p className="text-sm font-bold text-white">No Videos Uploaded Yet</p>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              Upload your first training or screening clip above to play it securely from any device.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Active Video Player */}
            {activeVideo && (
              <div className={`lg:col-span-7 ${cardSurface} border rounded-2xl p-4 sm:p-5 space-y-4`}>
                <div className="w-full rounded-xl overflow-hidden bg-black border border-[#ceb888]/20 flex items-center justify-center">
                  {activeSignedUrl ? (
                    <video
                      key={activeSignedUrl}
                      src={activeSignedUrl}
                      controls
                      playsInline
                      preload="auto"
                      onLoadedMetadata={(e) => {
                        if (e.currentTarget.videoWidth === 0) {
                          setPlaybackDecodeIssue(true);
                        }
                      }}
                      onError={() => setPlaybackDecodeIssue(true)}
                      className="w-full h-auto max-h-[65vh] object-contain bg-black"
                    />
                  ) : (
                    <div className="text-center p-6 space-y-2">
                      <AlertCircle className="w-6 h-6 text-[#ceb888] mx-auto" />
                      <p className="text-xs text-slate-300">
                        Signed playback URL unavailable. Click Refresh to generate a new secure link.
                      </p>
                    </div>
                  )}
                </div>

                {showActiveCodecHint && (
                  <div className="px-3.5 py-2 rounded-xl bg-black/50 border border-white/15 flex items-start justify-between gap-3 text-[11px] text-slate-300 leading-relaxed">
                    <span>
                      {playbackDecodeIssue
                        ? 'This browser had trouble decoding this clip’s codec. Re-export or record as '
                        : 'Heads up: .mov / HEVC clips can decode softly in desktop Chrome. For sharpest playback, upload '}
                      <strong className="text-white">.mp4 (H.264, 1080p)</strong>.
                    </span>
                    <button
                      type="button"
                      onClick={() => setDismissedPlaybackHint(true)}
                      className="text-slate-400 hover:text-white shrink-0"
                      aria-label="Dismiss playback codec tip"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <h4 className="text-lg font-black text-white">{activeVideo.title}</h4>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                      <span className="px-2 py-0.5 rounded bg-[#0e1935] border border-[#ceb888]/25 text-[#ceb888]">
                        {activeVideo.sport}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#0e1935] border border-[#ceb888]/20 text-slate-200">
                        {activeVideo.assessment_type}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#800000]/70 border border-[#ceb888]/30 text-white uppercase">
                        {activeVideo.status}
                      </span>
                      <span className="text-slate-400">{formatDate(activeVideo.created_at)}</span>
                    </div>
                  </div>

                  {onOpenInAnalyzer && activeSignedUrl && (
                    <button
                      type="button"
                      onClick={() => onOpenInAnalyzer(activeVideo, activeSignedUrl)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#ceb888] text-[#0d1730] text-xs font-bold hover:bg-[#decba0] transition-colors"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Open in Frame Analyzer</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Video List */}
            <div className={`lg:col-span-5 ${cardSurface} border rounded-2xl p-4 space-y-2.5 max-h-[460px] overflow-y-auto`}>
              {videos.map((video) => {
                const isSelected = activeVideo?.id === video.id;
                const isConfirming = confirmDeleteId === video.id;
                const isDeleting = deletingId === video.id;

                return (
                  <div
                    key={video.id}
                    className={`rounded-xl border p-3.5 transition-all ${
                      isSelected
                        ? prgTheme
                          ? 'bg-[#800000] border-[#ceb888] text-white'
                          : 'bg-white text-black border-white'
                        : prgTheme
                        ? 'bg-[#0e1935] border-[#ceb888]/20 text-white hover:border-[#ceb888]/50'
                        : 'bg-black border-neutral-800 text-white hover:border-neutral-600'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveVideoId(video.id)}
                        className="flex items-start gap-2.5 text-left min-w-0 flex-1"
                      >
                        <Play
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            isSelected
                              ? prgTheme ? 'text-[#ceb888]' : 'text-black'
                              : prgTheme ? 'text-[#ceb888]/70' : 'text-neutral-400'
                          }`}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-bold truncate">{video.title}</p>
                          <p
                            className={`text-[11px] font-mono truncate mt-0.5 ${
                              isSelected
                                ? prgTheme ? 'text-[#f1e5c8]' : 'text-neutral-700'
                                : 'text-slate-400'
                            }`}
                          >
                            {video.sport} &middot; {video.assessment_type}
                          </p>
                          <p
                            className={`text-[10px] mt-1 ${
                              isSelected
                                ? prgTheme ? 'text-slate-200' : 'text-neutral-600'
                                : 'text-slate-500'
                            }`}
                          >
                            {formatDate(video.created_at)} &middot; {video.status}
                          </p>
                        </div>
                      </button>

                      {/* Delete Controls */}
                      <div className="shrink-0 flex items-center gap-1">
                        {isConfirming ? (
                          <>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => handleDeleteVideo(video)}
                              className="px-2.5 py-1 rounded-lg bg-red-600 text-white text-[10px] font-bold uppercase hover:bg-red-500 disabled:opacity-50"
                            >
                              {isDeleting ? '...' : 'Confirm'}
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded-lg bg-black/40 text-white text-[10px] font-bold uppercase hover:bg-black/60"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(video.id)}
                            title="Delete video"
                            aria-label={`Delete ${video.title}`}
                            className={`p-1.5 rounded-lg transition-colors ${
                              isSelected
                                ? prgTheme
                                  ? 'text-[#f1e5c8] hover:bg-black/25'
                                  : 'text-neutral-700 hover:bg-black/10'
                                : 'text-slate-400 hover:text-red-400 hover:bg-white/5'
                            }`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PrivateVideoLab;
