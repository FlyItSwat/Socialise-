import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Loader2,
  MapPin,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { MemoryItem } from '../types.ts';
import { playClickSound, playNotificationSound } from '../utils/soundEffects.ts';
import { Avatar, SafeImage } from './BrandMark.tsx';

interface StoryViewerModalProps {
  stories: MemoryItem[];
  initialIndex: number;
  currentUserId: number;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onOpenMemory?: (memoryId: number) => void;
  onShowToast?: (msg: string) => void;
}

const REACTION_EMOJIS = ['🔥', '❤️', '😂', '🙌'] as const;

export function StoryViewerModal({
  stories,
  initialIndex,
  currentUserId,
  onClose,
  onRefresh,
  onOpenMemory,
  onShowToast,
}: StoryViewerModalProps) {
  const [storyIdx, setStoryIdx] = useState(() =>
    Math.max(0, Math.min(initialIndex, Math.max(0, stories.length - 1)))
  );
  const [photoIdx, setPhotoIdx] = useState(0);
  const [showViewers, setShowViewers] = useState(false);
  const [paused, setPaused] = useState(false);
  const [reactBusy, setReactBusy] = useState(false);
  const [localReaction, setLocalReaction] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replyFocused, setReplyFocused] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);
  const [replySentLabel, setReplySentLabel] = useState<string | null>(null);
  const [replyError, setReplyError] = useState<string | null>(null);

  const viewedIdsRef = useRef<Set<number>>(new Set());

  const activeStory = stories[storyIdx] ?? null;
  const photos = useMemo(() => activeStory?.photos ?? [], [activeStory]);
  const activePhoto = photos[photoIdx] ?? photos[0] ?? null;

  useEffect(() => {
    setPhotoIdx(0);
    setShowViewers(false);
    setLocalReaction(activeStory?.myReaction ?? null);
    setReplyText('');
    setReplySentLabel(null);
    setReplyError(null);
  }, [storyIdx, activeStory?.id, activeStory?.myReaction]);

  // Mark story viewed in backend when opened
  useEffect(() => {
    if (!activeStory) return;
    if (viewedIdsRef.current.has(activeStory.id)) return;
    viewedIdsRef.current.add(activeStory.id);

    apiFetch(`/api/memories/${activeStory.id}/view`, {
      method: 'POST',
      body: JSON.stringify({}),
    })
      .then(() => {
        if (!activeStory.hasViewedStory) {
          onRefresh();
        }
      })
      .catch(() => {});
  }, [activeStory?.id]);

  // Auto-advance photos / stories cleanly (pause while replying)
  useEffect(() => {
    if (
      !activeStory ||
      paused ||
      showViewers ||
      replyFocused ||
      sendingReply ||
      Boolean(replySentLabel) ||
      Boolean(replyText.trim())
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      if (photoIdx + 1 < photos.length) {
        setPhotoIdx((p) => p + 1);
      } else if (storyIdx + 1 < stories.length) {
        setStoryIdx((s) => s + 1);
      } else {
        onClose();
      }
    }, 5500);
    return () => window.clearTimeout(timer);
  }, [
    activeStory,
    paused,
    showViewers,
    replyFocused,
    sendingReply,
    replySentLabel,
    replyText,
    photoIdx,
    photos.length,
    storyIdx,
    stories.length,
    onClose,
  ]);

  if (!activeStory) return null;

  const goPrev = () => {
    if (photoIdx > 0) {
      setPhotoIdx((p) => p - 1);
    } else if (storyIdx > 0) {
      setStoryIdx((s) => s - 1);
    }
  };

  const goNext = () => {
    if (photoIdx + 1 < photos.length) {
      setPhotoIdx((p) => p + 1);
    } else if (storyIdx + 1 < stories.length) {
      setStoryIdx((s) => s + 1);
    } else {
      onClose();
    }
  };

  const handleReact = async (emoji: string) => {
    if (reactBusy) return;
    setReactBusy(true);
    const optimistic = localReaction === emoji ? null : emoji;
    setLocalReaction(optimistic);
    try {
      await apiFetch<{ myReaction: string | null }>(`/api/memories/${activeStory.id}/react`, {
        method: 'POST',
        body: JSON.stringify({ emoji }),
      });
      await onRefresh();
    } catch {
      setLocalReaction(activeStory.myReaction ?? null);
    } finally {
      setReactBusy(false);
    }
  };

  const creatorName =
    activeStory.storyCreatorName || activeStory.participants[0]?.name || 'Member';
  const creatorAvatar =
    activeStory.storyCreatorAvatar ?? activeStory.participants[0]?.avatarUrl ?? null;

  const dmRecipient = (() => {
    if (activeStory.storyCreatorId) {
      if (activeStory.storyCreatorId === currentUserId) return null;
      return {
        id: activeStory.storyCreatorId,
        name: creatorName,
      };
    }
    const fallbackParticipant = activeStory.participants.find(
      (p) => p.userId !== currentUserId
    );
    return fallbackParticipant
      ? { id: fallbackParticipant.userId, name: fallbackParticipant.name }
      : null;
  })();

  const handleSendDmReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dmRecipient || sendingReply) return;
    const trimmed = replyText.trim();
    if (!trimmed) return;

    playClickSound();
    setSendingReply(true);
    setReplyError(null);
    setReplySentLabel(null);
    try {
      const dmPayload = `Replied to your story "${activeStory.title}": ${trimmed}`.slice(0, 1000);
      await apiFetch(`/api/dm/${dmRecipient.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content: dmPayload }),
      });
      setReplyText('');
      const firstName = dmRecipient.name.split(' ')[0];
      setReplySentLabel(`Sent privately to ${firstName}'s DMs`);
      playNotificationSound();
      onShowToast?.(`Story reply sent privately to ${firstName} in Messages!`);
    } catch (err: any) {
      setReplyError(err?.message || 'Could not send story reply.');
    } finally {
      setSendingReply(false);
    }
  };

  const reactionCountMap = new Map(
    (activeStory.reactionCounts ?? []).map((r) => [r.emoji, r.count])
  );
  const canSeeViewers =
    activeStory.storyCreatorId === currentUserId || activeStory.isMyActivity;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Story: ${activeStory.title}`}
      className="fixed inset-0 z-50 bg-slate-950/95 backdrop-blur-md flex items-center justify-center p-0 sm:p-4"
    >
      <div
        className="relative w-full h-full sm:h-[88vh] sm:max-w-md bg-slate-900 sm:rounded-3xl overflow-hidden flex flex-col justify-between shadow-2xl border border-slate-800"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        {/* Background Photo */}
        <div className="absolute inset-0 bg-slate-900">
          {activePhoto ? (
            <SafeImage
              src={activePhoto.imageUrl}
              alt={activePhoto.caption || activeStory.title}
              className="w-full h-full object-cover"
              fallbackTitle={activeStory.title}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-slate-400 text-sm">
              No photo in this story
            </div>
          )}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-black/80 via-black/40 to-transparent"
          />
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-black/90 via-black/55 to-transparent"
          />
        </div>

        {/* Left / Right Tap Navigation Zones */}
        <button
          type="button"
          aria-label="Previous story photo"
          onClick={goPrev}
          className="absolute inset-y-20 left-0 w-1/3 z-10 focus:outline-none"
        />
        <button
          type="button"
          aria-label="Next story photo"
          onClick={goNext}
          className="absolute inset-y-20 right-0 w-2/3 z-10 focus:outline-none"
        />

        {/* Top Progress Bars & Author Header */}
        <div className="relative z-20 p-3.5 sm:p-4 space-y-3">
          <div className="flex items-center gap-1">
            {photos.map((ph, idx) => (
              <div
                key={ph.id}
                className="flex-1 h-1 rounded-full bg-white/25 overflow-hidden"
              >
                <div
                  className={`h-full transition-all duration-300 ${
                    idx < photoIdx
                      ? 'w-full bg-white'
                      : idx === photoIdx
                      ? 'w-full bg-[#FF4D29]'
                      : 'w-0'
                  }`}
                />
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <Avatar name={creatorName} src={creatorAvatar} size="sm" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-bold text-white truncate">{creatorName}</p>
                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-white/15 text-amber-200 shrink-0">
                    {activeStory.storyVisibility === 'campus' ? 'Community' : 'Friends'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 truncate tabular-nums">
                  {activeStory.groupName ? `${activeStory.groupName} · ` : ''}
                  {activeStory.activityDate}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {storyIdx > 0 && (
                <button
                  type="button"
                  aria-label="Previous story"
                  onClick={() => setStoryIdx((s) => Math.max(0, s - 1))}
                  className="h-8 w-8 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              )}
              {storyIdx + 1 < stories.length && (
                <button
                  type="button"
                  aria-label="Next story"
                  onClick={() => setStoryIdx((s) => Math.min(stories.length - 1, s + 1))}
                  className="h-8 w-8 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                aria-label="Close story viewer"
                onClick={onClose}
                className="h-8 w-8 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Caption + Reactions + Viewers */}
        <div className="relative z-20 p-4 space-y-3">
          <div className="space-y-1">
            <h2 className="font-display text-lg font-bold text-white leading-snug">
              {activeStory.title}
            </h2>
            {(activePhoto?.caption || activeStory.caption) && (
              <p className="text-xs sm:text-sm text-slate-100 leading-relaxed line-clamp-3">
                {activePhoto?.caption || activeStory.caption}
              </p>
            )}
            {activeStory.location && (
              <p className="text-[11px] text-slate-300 inline-flex items-center gap-1 pt-0.5">
                <MapPin className="h-3 w-3 text-[#FF6B4A]" />
                <span>{activeStory.location}</span>
              </p>
            )}
          </div>

          {/* Reactions Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/15">
            <div className="flex items-center gap-1.5">
              {REACTION_EMOJIS.map((emoji) => {
                const isMine = localReaction === emoji;
                const serverCount = reactionCountMap.get(emoji) ?? 0;
                const displayCount =
                  serverCount +
                  (isMine && activeStory.myReaction !== emoji
                    ? 1
                    : !isMine && activeStory.myReaction === emoji
                    ? -1
                    : 0);
                return (
                  <button
                    key={emoji}
                    type="button"
                    aria-label={`React with ${emoji}`}
                    aria-pressed={isMine}
                    onClick={() => handleReact(emoji)}
                    className={`min-h-[36px] px-2.5 rounded-full border text-xs font-semibold inline-flex items-center gap-1 transition-colors ${
                      isMine
                        ? 'bg-[#FF4D29] border-[#FF4D29] text-white'
                        : 'bg-black/45 border-white/20 text-white hover:bg-black/70'
                    }`}
                  >
                    <span>{emoji}</span>
                    {displayCount > 0 && (
                      <span className="text-[11px] tabular-nums">{displayCount}</span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              {canSeeViewers && (
                <button
                  type="button"
                  onClick={() => setShowViewers((v) => !v)}
                  className="min-h-[36px] px-3 rounded-full bg-black/45 border border-white/20 text-xs font-semibold text-white inline-flex items-center gap-1.5"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span className="tabular-nums">{activeStory.storyViewCount ?? 0}</span>
                </button>
              )}

              {activeStory.isMyActivity && onOpenMemory && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenMemory(activeStory.id);
                  }}
                  className="min-h-[36px] px-3 rounded-full bg-white text-slate-900 text-xs font-semibold inline-flex items-center gap-1"
                >
                  <Sparkles className="h-3 w-3 text-[#FF4D29]" />
                  <span>Open</span>
                </button>
              )}
            </div>
          </div>

          {showViewers && canSeeViewers && (
            <div className="rounded-2xl bg-slate-950/95 border border-slate-700 p-3 space-y-2 max-h-40 overflow-y-auto">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-white">
                  Seen by {activeStory.storyViews?.length ?? 0}
                </p>
                <button
                  type="button"
                  onClick={() => setShowViewers(false)}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  Hide
                </button>
              </div>
              {(activeStory.storyViews?.length ?? 0) === 0 ? (
                <p className="text-xs text-slate-400">No story views yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {activeStory.storyViews?.map((v) => (
                    <div key={v.userId} className="flex items-center gap-2 text-xs text-slate-200">
                      <Avatar name={v.name} src={v.avatarUrl} size="xs" />
                      <span className="font-medium truncate">{v.name}</span>
                      <span className="text-slate-400 text-[11px] truncate">@{v.username}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Direct Message Reply Input */}
          {dmRecipient && (
            <div className="space-y-1.5 pt-1">
              {replySentLabel && (
                <p className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-semibold">
                  <Check className="h-3.5 w-3.5" />
                  <span>{replySentLabel}</span>
                </p>
              )}
              {replyError && (
                <p className="text-xs font-semibold text-rose-300">{replyError}</p>
              )}
              <form onSubmit={handleSendDmReply} className="flex items-center gap-2">
                <input
                  type="text"
                  value={replyText}
                  onFocus={() => setReplyFocused(true)}
                  onBlur={() => setReplyFocused(false)}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`Reply privately to ${dmRecipient.name.split(' ')[0]}...`}
                  className="flex-1 min-h-[44px] rounded-full bg-white/15 border border-white/25 px-4 text-xs sm:text-sm text-white placeholder:text-white/65 focus:outline-none focus:ring-2 focus:ring-[#FF4D29] focus:bg-black/55"
                />
                <button
                  type="submit"
                  aria-label="Send private DM reply"
                  disabled={!replyText.trim() || sendingReply}
                  className="min-h-[44px] min-w-[44px] rounded-full bg-[#FF4D29] hover:bg-[#E63E1C] disabled:opacity-45 text-white flex items-center justify-center shrink-0 press-scale shadow-md"
                >
                  {sendingReply ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
