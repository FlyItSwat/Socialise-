import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  CheckSquare,
  Film,
  Loader2,
  MapPin,
  Plus,
  Trash2,
  UserPlus,
  Video,
  X,
  Zap,
} from 'lucide-react';
import { apiFetch, readAndResizeImageFile } from '../lib/api.ts';
import type {
  ActivitySummary,
  ConnectionCandidate,
  LiveActivitySnap,
  StudentSummary,
} from '../types.ts';
import { playCameraShutterSound } from '../utils/soundEffects.ts';
import { Avatar } from './BrandMark.tsx';
import { SixPhotoCameraGrid, type DraftMemoryPhoto } from './SixPhotoCameraGrid.tsx';

interface LiveActivityFloatingButtonProps {
  ongoingActivities: ActivitySummary[];
  students: StudentSummary[];
  connections: ConnectionCandidate[];
  currentUserId: number;
  onOpenActivity: (activityId: number) => void;
  onEndActivity: (activityId: number, memoryId: number, photos?: DraftMemoryPhoto[]) => Promise<void>;
  onCancelActivity?: (activityId: number) => Promise<void>;
  onRefresh: () => Promise<void>;
}

export const OngoingActivityBar = LiveActivityFloatingButton;

export function LiveActivityFloatingButton({
  ongoingActivities,
  students,
  connections,
  currentUserId,
  onOpenActivity,
  onEndActivity,
  onCancelActivity,
  onRefresh,
}: LiveActivityFloatingButtonProps) {
  const quickSnapInputId = useId();
  const [showChecklistModal, setShowChecklistModal] = useState(false);
  const [showAddFriends, setShowAddFriends] = useState(false);
  const [selectedFriendIds, setSelectedFriendIds] = useState<number[]>([]);
  const [friendSearch, setFriendSearch] = useState('');
  const [addingFriends, setAddingFriends] = useState(false);
  const [ending, setEnding] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showSnapModal, setShowSnapModal] = useState(false);
  const [draftPhotos, setDraftPhotos] = useState<DraftMemoryPhoto[]>([]);

  // Continuous live snaps persisted mid-plan
  const [liveSnaps, setLiveSnaps] = useState<LiveActivitySnap[]>([]);
  const [loadingSnaps, setLoadingSnaps] = useState(false);
  const [uploadingSnap, setUploadingSnap] = useState(false);
  const [pendingSnapCaption, setPendingSnapCaption] = useState('');
  const [showLiveViewfinder, setShowLiveViewfinder] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Challenge checklist state (shown only for group/squad live plans)
  const [completedChallenges, setCompletedChallenges] = useState<Record<string, boolean>>({});

  // Single live plan rule: always focus the active live plan
  const active = ongoingActivities[0];
  const activeId = active?.id ?? null;

  const stopLiveCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setShowLiveViewfinder(false);
  };

  useEffect(() => {
    return () => {
      stopLiveCamera();
    };
  }, []);

  useEffect(() => {
    if (!activeId) {
      setLiveSnaps([]);
      return;
    }
    let cancelled = false;
    setLoadingSnaps(true);
    apiFetch<{ snaps: LiveActivitySnap[] }>(`/api/activities/${activeId}/snaps`)
      .then((res) => {
        if (!cancelled) {
          setLiveSnaps(Array.isArray(res.snaps) ? res.snaps : []);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingSnaps(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeId]);

  useEffect(() => {
    if (!showChecklistModal && !showSnapModal) {
      stopLiveCamera();
      return;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopLiveCamera();
        setShowChecklistModal(false);
        setShowSnapModal(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [showChecklistModal, showSnapModal]);

  useEffect(() => {
    setConfirmCancel(false);
  }, [activeId]);

  if (!active) return null;

  const isOrganiser = active.organiserId === currentUserId;
  const isSolo =
    active.maxParticipants === 1 ||
    active.visibility === 'solo' ||
    (active.participantsPreview?.length || 1) <= 1;

  const challengeItems = (active as any).sideQuestChallenges || [
    { id: 'c1', title: 'Everyone shares one underrated song', done: false },
    { id: 'c2', title: 'Tell a 60-second unexpected story', done: false },
    { id: 'c3', title: 'Discover one new hidden spot together', done: false },
  ];

  const invitablePeople = [...students, ...connections].filter(
    (p: any) =>
      p.id !== currentUserId &&
      (p.name?.toLowerCase().includes(friendSearch.toLowerCase()) ||
        p.university?.toLowerCase().includes(friendSearch.toLowerCase()))
  );

  const completedCount = challengeItems.filter(
    (c: any) => completedChallenges[c.id] || c.done
  ).length;
  const progressPct = Math.round((completedCount / Math.max(1, challengeItems.length)) * 100);

  const persistSnapDataUrl = async (dataUrl: string, captionText?: string) => {
    setUploadingSnap(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ snap: LiveActivitySnap }>(
        `/api/activities/${active.id}/snap-photo`,
        {
          method: 'POST',
          body: JSON.stringify({
            photoDataUrl: dataUrl,
            caption: (captionText ?? pendingSnapCaption).trim(),
          }),
        }
      );
      if (res?.snap) {
        setLiveSnaps((prev) => [...prev, res.snap]);
        setPendingSnapCaption('');
        setNotice('Photo saved to this live outing.');
      }
    } catch (err: any) {
      setError(err?.message || 'Could not save photo.');
    } finally {
      setUploadingSnap(false);
    }
  };

  const handleQuickFileSnap = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    setUploadingSnap(true);
    setError(null);
    try {
      playCameraShutterSound();
      for (const file of files.slice(0, 4)) {
        const resized = await readAndResizeImageFile(file, 1280, 0.85);
        await persistSnapDataUrl(resized, pendingSnapCaption);
      }
      if (!showChecklistModal) {
        setShowChecklistModal(true);
      }
    } catch (err: any) {
      setError(err?.message || 'Could not capture photo.');
    } finally {
      setUploadingSnap(false);
    }
  };

  const openQuickViewfinder = async () => {
    setError(null);
    if (!navigator?.mediaDevices?.getUserMedia) {
      setError('Camera viewfinder unavailable in this browser frame — use the upload shot button instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
        audio: false,
      });
      streamRef.current = stream;
      setShowLiveViewfinder(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 80);
    } catch {
      setError('Camera access was declined. Pick a photo from your device instead.');
    }
  };

  const captureFromLiveViewfinder = async () => {
    const video = videoRef.current;
    if (!video) return;
    playCameraShutterSound();
    const width = video.videoWidth || 1080;
    const height = video.videoHeight || 810;
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    await persistSnapDataUrl(dataUrl, pendingSnapCaption);
    stopLiveCamera();
  };

  const handleDeleteLiveSnap = async (photoId: number) => {
    setError(null);
    try {
      await apiFetch(`/api/activities/${active.id}/snaps/${photoId}`, { method: 'DELETE' });
      setLiveSnaps((prev) => prev.filter((p) => p.id !== photoId));
    } catch (err: any) {
      setError(err?.message || 'Could not remove photo.');
    }
  };

  const handleAddFriendsSubmit = async () => {
    if (selectedFriendIds.length === 0) return;
    setAddingFriends(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ addedCount: number }>(
        `/api/activities/${active.id}/add-friends`,
        {
          method: 'POST',
          body: JSON.stringify({ friendIds: selectedFriendIds }),
        }
      );
      setSelectedFriendIds([]);
      setShowAddFriends(false);
      setNotice(
        res.addedCount > 0
          ? `Added ${res.addedCount} friends to "${active.title}".`
          : 'Selected friends are already in this activity.'
      );
      await onRefresh();
    } catch (err: any) {
      setError(err.message || 'Could not add friends.');
    } finally {
      setAddingFriends(false);
    }
  };

  const totalCapturedCount = liveSnaps.length + draftPhotos.length;

  const handleCompleteWithPhotos = async () => {
    if (totalCapturedCount < 1) {
      setError('Capture at least 1 photo from this hangout before saving to Memory Lane.');
      return;
    }
    setEnding(true);
    setError(null);
    try {
      const res = await apiFetch<{ ok: boolean; memoryId: number }>(
        `/api/activities/${active.id}/end`,
        { method: 'POST', body: JSON.stringify({ photos: draftPhotos }) }
      );
      setShowSnapModal(false);
      setShowChecklistModal(false);
      await onEndActivity(active.id, res.memoryId, draftPhotos);
    } catch (err: any) {
      setError(err.message || 'Could not end activity.');
    } finally {
      setEnding(false);
    }
  };

  const handleCancelOrLeaveClick = async () => {
    setCancelling(true);
    setError(null);
    try {
      if (isOrganiser) {
        await apiFetch(`/api/activities/${active.id}/cancel`, {
          method: 'POST',
          body: JSON.stringify({}),
        });
      } else {
        await apiFetch(`/api/activities/${active.id}/leave`, {
          method: 'POST',
          body: JSON.stringify({}),
        });
      }
      setConfirmCancel(false);
      setShowChecklistModal(false);
      if (onCancelActivity) {
        await onCancelActivity(active.id);
      } else {
        await onRefresh();
      }
    } catch (err: any) {
      setError(err.message || (isOrganiser ? 'Could not cancel activity.' : 'Could not leave activity.'));
    } finally {
      setCancelling(false);
    }
  };

  return (
    <>
      {/* Hidden quick file input bound to the bottom-right quick-snap button */}
      <input
        id={quickSnapInputId}
        type="file"
        accept="image/*"
        capture="environment"
        multiple
        onChange={handleQuickFileSnap}
        className="sr-only"
      />

      {/* Bottom-Right Live Plan Circle + Quick Camera Trigger */}
      <div className="fixed bottom-20 md:bottom-6 right-5 z-40 flex items-center gap-2.5 animate-fade-in">
        <label
          htmlFor={quickSnapInputId}
          title="Snap photo for your live hangout"
          aria-label="Snap live hangout photo"
          className="h-11 px-3.5 rounded-full bg-white hover:bg-slate-50 text-slate-900 border border-slate-200 shadow-lg flex items-center gap-1.5 text-xs font-semibold cursor-pointer press-scale"
        >
          {uploadingSnap ? (
            <Loader2 className="h-4 w-4 text-[#FF4D29] animate-spin" />
          ) : (
            <Camera className="h-4 w-4 text-[#FF4D29]" />
          )}
          <span className="hidden sm:inline">Snap</span>
          {liveSnaps.length > 0 && (
            <span className="text-[11px] font-bold text-[#FF4D29] tabular-nums">
              ({liveSnaps.length})
            </span>
          )}
        </label>

        <button
          type="button"
          onClick={() => setShowChecklistModal(true)}
          aria-label="Open live hangout drawer and photo roll"
          data-testid="live-plan-fab"
          className="relative h-14 w-14 rounded-full bg-[#0B132B] hover:bg-slate-900 text-white shadow-xl flex items-center justify-center border-2 border-[#FF4D29] press-scale transition-transform hover:scale-105"
        >
          <Zap className="h-5 w-5 text-[#FF4D29] fill-[#FF4D29]" />
          {liveSnaps.length > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-[#FF4D29] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
              {liveSnaps.length}
            </span>
          )}
        </button>
      </div>

      {/* Live Outing Drawer Modal */}
      {showChecklistModal &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Live outing and photo capture"
            className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6 bg-slate-950/70 backdrop-blur-sm overflow-y-auto animate-fade-in"
            onClick={() => setShowChecklistModal(false)}
          >
            <div
              className="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl p-6 sm:p-8 space-y-6 my-auto max-h-[92dvh] overflow-y-auto border border-slate-200 animate-spring-pop text-slate-900"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[#FF4D29]">
                    Live outing · {isSolo ? 'Solo session' : `${active.participantCount} going`}
                  </p>
                  <h2 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
                    {active.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    <span>{active.location}</span>
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close live outing modal"
                  onClick={() => setShowChecklistModal(false)}
                  className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-colors shrink-0"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {error && (
                <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
                  {error}
                </div>
              )}
              {notice && (
                <div className="rounded-xl bg-teal-50 border border-teal-200 px-4 py-3 text-xs text-teal-800">
                  {notice}
                </div>
              )}

              {/* Continuous Photo Roll During Hangout */}
              <div className="space-y-3 rounded-2xl bg-[#FAF9F6] p-4 sm:p-5 border border-slate-200/80">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <Film className="h-4 w-4 text-[#FF4D29]" />
                      <span>Outing Camera Roll</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Snap photos any time during the hangout — they save straight into your memory.
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-slate-600 tabular-nums">
                    {liveSnaps.length} snapped
                  </span>
                </div>

                {/* Live camera viewfinder if opened */}
                {showLiveViewfinder && (
                  <div className="rounded-2xl overflow-hidden bg-slate-950 p-2.5 space-y-2.5">
                    <div className="aspect-[4/3] w-full rounded-xl overflow-hidden bg-black">
                      <video ref={videoRef} playsInline muted autoPlay className="w-full h-full object-cover" />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={stopLiveCamera}
                        className="min-h-[40px] px-3.5 rounded-xl bg-white/10 text-white text-xs font-semibold"
                      >
                        Close camera
                      </button>
                      <button
                        type="button"
                        disabled={uploadingSnap}
                        onClick={captureFromLiveViewfinder}
                        className="min-h-[40px] px-5 rounded-xl bg-[#FF4D29] text-white text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        {uploadingSnap ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
                        <span>Capture Shot</span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={pendingSnapCaption}
                    onChange={(e) => setPendingSnapCaption(e.target.value)}
                    placeholder="Optional caption for your next snap..."
                    className="flex-1 min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#FF4D29]/20"
                  />
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => (showLiveViewfinder ? stopLiveCamera() : openQuickViewfinder())}
                      className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Video className="h-3.5 w-3.5 text-[#FF4D29]" />
                      <span>{showLiveViewfinder ? 'Hide cam' : 'Camera'}</span>
                    </button>
                    <label
                      htmlFor={quickSnapInputId}
                      className="min-h-[42px] px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      {uploadingSnap ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                      <span>Upload snap</span>
                    </label>
                  </div>
                </div>

                {loadingSnaps ? (
                  <p className="text-xs text-slate-400">Loading snapped moments...</p>
                ) : liveSnaps.length > 0 ? (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5 pt-1">
                    {liveSnaps.map((snap) => (
                      <div
                        key={snap.id}
                        className="group relative aspect-square rounded-xl overflow-hidden border border-slate-200 bg-white"
                      >
                        <img
                          src={snap.imageUrl}
                          alt={snap.caption || 'Live hangout moment'}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        {snap.canDelete && (
                          <button
                            type="button"
                            aria-label="Remove live photo"
                            onClick={() => handleDeleteLiveSnap(snap.id)}
                            className="absolute top-1.5 right-1.5 h-6 w-6 rounded-full bg-slate-950/75 hover:bg-red-600 text-white flex items-center justify-center opacity-90 transition-colors"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    No shots snapped yet — capture candid moments anytime before wrapping up.
                  </p>
                )}
              </div>

              {isSolo ? (
                <div className="space-y-1.5 px-1">
                  <p className="text-xs font-semibold text-slate-800">Solo Session</p>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Private outing just for you. Snap photos whenever you want and wrap up whenever you&apos;re done.
                  </p>
                </div>
              ) : (
                <>
                  {/* Group Challenge Checklist (only shown for group/squad hangouts) */}
                  <div className="space-y-3 rounded-2xl bg-[#FAF9F6] p-4 sm:p-5 border border-slate-200/80">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                        <CheckSquare className="h-4 w-4 text-[#FF4D29]" />
                        <span>Group Checklist</span>
                      </h3>
                      <span className="text-xs font-semibold text-slate-500 tabular-nums">
                        {completedCount}/{challengeItems.length} ({progressPct}%)
                      </span>
                    </div>

                    <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                      <div
                        className="bg-[#FF4D29] h-full transition-all duration-300"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>

                    <div className="space-y-2 pt-1">
                      {challengeItems.map((item: any) => {
                        const isDone = completedChallenges[item.id] || item.done;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() =>
                              setCompletedChallenges((prev) => ({ ...prev, [item.id]: !isDone }))
                            }
                            className={`w-full min-h-[42px] px-3.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors ${
                              isDone
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-950 line-through opacity-85'
                                : 'bg-white border-slate-200 text-slate-800 hover:border-slate-300'
                            }`}
                          >
                            <span className="text-xs sm:text-sm font-medium">{item.title}</span>
                            <span
                              className={`h-5 w-5 rounded-md border flex items-center justify-center shrink-0 ${
                                isDone ? 'bg-emerald-600 border-emerald-600 text-white' : 'border-slate-300'
                              }`}
                            >
                              {isDone && <CheckSquare className="h-3.5 w-3.5" />}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Squad Members */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-slate-700">
                        People Going ({active.participantCount})
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setShowAddFriends((v) => !v);
                          setError(null);
                        }}
                        className="min-h-[36px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <UserPlus className="h-3.5 w-3.5 text-[#FF4D29]" />
                        <span>Invite friend</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
                      {(active.participantsPreview ?? []).map((p) => (
                        <div
                          key={p.userId}
                          className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-100 font-medium text-slate-800"
                        >
                          <Avatar name={p.name} src={p.avatarUrl} size="xs" />
                          <span>{p.name.split(' ')[0]}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {/* Add Friends Drawer */}
              {showAddFriends && !isSolo && (
                <div className="rounded-2xl bg-[#FAF9F6] border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-slate-900">Invite friends</p>
                    <button
                      type="button"
                      onClick={() => setShowAddFriends(false)}
                      className="text-slate-500 hover:text-slate-800 text-xs font-semibold"
                    >
                      Done
                    </button>
                  </div>
                  <input
                    type="text"
                    value={friendSearch}
                    onChange={(e) => setFriendSearch(e.target.value)}
                    placeholder="Search connected friends..."
                    className="w-full min-h-[40px] rounded-xl bg-white border border-slate-200 px-3 text-xs text-slate-900"
                  />
                  {invitablePeople.length === 0 ? (
                    <p className="text-xs text-slate-500">No extra friends found.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                      {invitablePeople.map((p) => {
                        const picked = selectedFriendIds.includes(p.id);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() =>
                              setSelectedFriendIds((prev) =>
                                prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                              )
                            }
                            className={`min-h-[36px] px-3 py-1 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 ${
                              picked
                                ? 'bg-[#FF4D29] border-[#FF4D29] text-white'
                                : 'bg-white border-slate-200 text-slate-700'
                            }`}
                          >
                            <Avatar name={p.name} src={p.avatarUrl} size="xs" />
                            <span>{p.name.split(' ')[0]}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {selectedFriendIds.length > 0 && (
                    <button
                      type="button"
                      disabled={addingFriends}
                      onClick={handleAddFriendsSubmit}
                      className="w-full min-h-[40px] rounded-xl bg-[#FF4D29] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                    >
                      {addingFriends && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <span>Send invites ({selectedFriendIds.length})</span>
                    </button>
                  )}
                </div>
              )}

              {/* Footer Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowChecklistModal(false);
                    onOpenActivity(active.id);
                  }}
                  className="min-h-[42px] px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold"
                >
                  View plan details
                </button>

                <div className="flex items-center gap-2.5">
                  {confirmCancel ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={cancelling}
                        onClick={handleCancelOrLeaveClick}
                        className="min-h-[42px] px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold inline-flex items-center gap-1 disabled:opacity-60"
                      >
                        {cancelling && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        <span>Confirm {isOrganiser ? 'cancel' : 'leave'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmCancel(false)}
                        className="min-h-[42px] px-3 text-xs font-semibold text-slate-600"
                      >
                        Keep
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmCancel(true)}
                      className="min-h-[42px] px-3.5 rounded-xl text-slate-500 hover:text-red-700 hover:bg-red-50 text-xs font-semibold transition-colors"
                    >
                      {isOrganiser ? 'Cancel plan' : 'Leave'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setDraftPhotos([]);
                      setShowSnapModal(true);
                    }}
                    className="min-h-[44px] px-5 rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2"
                  >
                    <Camera className="h-4 w-4" />
                    <span>
                      {liveSnaps.length > 0
                        ? `Wrap up (${liveSnaps.length} saved)`
                        : 'End & Snap Photos'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Wrap Up & Finalize Memory Photos Modal */}
      {showSnapModal &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="snap-photos-title"
            className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-6 bg-slate-950/75 backdrop-blur-sm overflow-y-auto animate-fade-in"
            onClick={() => setShowSnapModal(false)}
          >
            <div
              className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl p-6 sm:p-8 space-y-6 my-auto max-h-[92dvh] overflow-y-auto border border-slate-200 animate-spring-pop text-slate-900"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 id="snap-photos-title" className="font-display font-bold text-xl sm:text-2xl text-slate-900">
                    Wrap up &amp; save to Memory Lane
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 mt-1">
                    {liveSnaps.length > 0
                      ? `You already snapped ${liveSnaps.length} live photo${liveSnaps.length === 1 ? '' : 's'} during "${active.title}". Add more below or save right away.`
                      : `Snap 1 to 6 photos from "${active.title}" before finishing.`}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close photo capture modal"
                  onClick={() => setShowSnapModal(false)}
                  className="w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-colors shrink-0"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {liveSnaps.length > 0 && (
                <div className="rounded-2xl bg-[#FAF9F6] border border-slate-200/80 p-3.5 space-y-2">
                  <p className="text-xs font-semibold text-slate-700 tabular-nums">
                    Already snapped during hangout ({liveSnaps.length})
                  </p>
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {liveSnaps.map((s) => (
                      <img
                        key={s.id}
                        src={s.imageUrl}
                        alt={s.caption || 'Saved hangout shot'}
                        referrerPolicy="no-referrer"
                        className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
                      />
                    ))}
                  </div>
                </div>
              )}

              <SixPhotoCameraGrid
                photos={draftPhotos}
                onChange={setDraftPhotos}
                maxPhotos={Math.max(1, 6 - Math.min(5, liveSnaps.length))}
                mandatory={liveSnaps.length === 0}
              />

              <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-600 tabular-nums">
                  {totalCapturedCount} photo{totalCapturedCount === 1 ? '' : 's'} total ready
                </p>
                <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
                  <button
                    type="button"
                    onClick={() => setShowSnapModal(false)}
                    className="min-h-[42px] px-4 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900"
                  >
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={ending || totalCapturedCount < 1}
                    onClick={handleCompleteWithPhotos}
                    className="min-h-[44px] px-6 rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-sm font-bold inline-flex items-center gap-2 disabled:opacity-50"
                  >
                    {ending && <Loader2 className="h-4 w-4 animate-spin" />}
                    <Camera className="h-4 w-4" />
                    <span>Complete &amp; Save Memory</span>
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
