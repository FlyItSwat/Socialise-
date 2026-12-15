import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpRight,
  Calendar,
  Camera,
  Eye,
  Flag,
  Globe2,
  Loader2,
  Lock,
  MapPin,
  Plus,
  Sparkles,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { apiFetch, readAndResizeImageFile } from '../lib/api.ts';
import { MemoryItem } from '../types.ts';
import { Avatar, SafeImage } from './BrandMark.tsx';

interface MemoryDetailModalProps {
  memory: MemoryItem;
  isEndedFlow?: boolean;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onOpenActivity: (activityId: number) => void;
  onOpenGroup?: (groupId: number) => void;
}

const STORY_REACTIONS = ['🔥', '❤️', '😂', '🙌'] as const;
const ENJOYED_TAG_OPTIONS = [
  'Interactive vibe',
  'Great food & drinks',
  'Easy on budget',
  'Great for the group',
] as const;
const AVOID_TAG_OPTIONS = [
  'Too crowded',
  'Skip restaurants next time',
  'Too pricey',
  'Too noisy',
] as const;

export function MemoryDetailModal({
  memory,
  isEndedFlow = false,
  onClose,
  onRefresh,
  onOpenActivity,
  onOpenGroup,
}: MemoryDetailModalProps) {
  const [captionDraft, setCaptionDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [storyBusy, setStoryBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [overallRating, setOverallRating] = useState<number>(5);
  const [venueRating, setVenueRating] = useState<number>(5);
  const [enjoyedTags, setEnjoyedTags] = useState<string[]>([]);
  const [avoidTags, setAvoidTags] = useState<string[]>([]);
  const [ratingBusy, setRatingBusy] = useState(false);
  const [ratingSavedInsight, setRatingSavedInsight] = useState<string | null>(null);

  const toggleTag = (list: string[], setList: React.Dispatch<React.SetStateAction<string[]>>, tag: string) => {
    setList(list.includes(tag) ? list.filter((t) => t !== tag) : [...list, tag]);
  };

  const handleSaveExperienceRating = async () => {
    setRatingBusy(true);
    setError(null);
    try {
      const data = await apiFetch<{ ok: boolean; insightText?: string }>('/api/experiences/rate', {
        method: 'POST',
        body: JSON.stringify({
          title: memory.title,
          venueName: memory.location || memory.title,
          category: memory.category || 'Social',
          groupId: memory.groupId,
          overallRating,
          venueRating,
          enjoyedTags,
          avoidTags,
          estimatedBudget: memory.budgetPerPerson || 0,
        }),
      });
      setRatingSavedInsight(
        data.insightText || `Saved ${overallRating}★ rating to your Socialise taste memory.`
      );
      await onRefresh();
    } catch (err: any) {
      setError(err?.message || 'Could not save experience rating.');
    } finally {
      setRatingBusy(false);
    }
  };

  const handleShareStory = async (visibility: 'private' | 'friends' | 'campus') => {
    setStoryBusy(true);
    setError(null);
    setFeedback(null);
    try {
      await apiFetch(`/api/memories/${memory.id}/share-story`, {
        method: 'POST',
        body: JSON.stringify({ visibility }),
      });
      setFeedback(
        visibility === 'private'
          ? 'Removed from public Stories — kept in your private scrapbook.'
          : visibility === 'friends'
          ? 'Shared to Friends Stories for 24 hours!'
          : 'Shared to Community Stories for 24 hours!'
      );
      await onRefresh();
    } catch (err: any) {
      setError(err.message || 'Could not update story sharing.');
    } finally {
      setStoryBusy(false);
    }
  };

  const handleReact = async (emoji: string) => {
    setStoryBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/memories/${memory.id}/react`, {
        method: 'POST',
        body: JSON.stringify({ emoji }),
      });
      await onRefresh();
    } catch (err: any) {
      setError(err.message || 'Could not react to story.');
    } finally {
      setStoryBusy(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const photoDataUrl = await readAndResizeImageFile(file, 1280, 0.82);
      await apiFetch(`/api/memories/${memory.id}/photos`, {
        method: 'POST',
        body: JSON.stringify({
          photoDataUrl,
          caption: captionDraft,
        }),
      });
      setCaptionDraft('');
      setFeedback('Photo added to this memory.');
      await onRefresh();
    } catch (err: any) {
      setError(err.message || 'Could not upload photo.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePhoto = async (photoId: number) => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/memory-photos/${photoId}`, { method: 'DELETE' });
      setFeedback('Photograph deleted.');
      await onRefresh();
    } catch (err: any) {
      setError(err.message || 'Could not delete photograph.');
    } finally {
      setBusy(false);
    }
  };

  const handleReportPhoto = async (photoId: number) => {
    try {
      await apiFetch('/api/reports', {
        method: 'POST',
        body: JSON.stringify({
          targetType: 'memory_photo',
          targetId: photoId,
          reason: 'Reported by participant for privacy or consent review.',
        }),
      });
      setFeedback('Photo reported for review.');
    } catch (err: any) {
      setError(err.message || 'Could not report photo.');
    }
  };

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const accent = memory.groupAccentColor || '#FF4D29';

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={`Memory: ${memory.title}`}
      onClick={onClose}
    >
      <div
        className="bg-white w-full sm:max-w-3xl max-h-[90dvh] rounded-3xl overflow-hidden flex flex-col shadow-2xl border border-slate-200/80 my-auto animate-spring-pop"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 tabular-nums truncate">
              {memory.activityDate}
              {memory.time ? ` · ${memory.time}` : ''}
              {memory.groupName ? ` · ${memory.groupName}` : ''}
              {memory.category ? ` · ${memory.category}` : ''}
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 mt-0.5 leading-snug">
              {memory.title}
            </h2>
          </div>

          <button
            type="button"
            aria-label="Close memory detail"
            onClick={onClose}
            className="min-h-[46px] min-w-[46px] rounded-2xl border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 shrink-0 press-scale"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
          {error && (
            <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}
          {feedback && (
            <div className="rounded-xl bg-teal-50 border border-teal-200 px-4 py-3 text-sm text-teal-800">
              {feedback}
            </div>
          )}

          {/* Story + Links back to Activity & Group */}
          <div className="space-y-4">
            {memory.caption && (
              <p className="text-base text-slate-700 leading-relaxed">{memory.caption}</p>
            )}

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600 tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                <span>{memory.activityDate}</span>
              </span>
              {memory.location && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  <span>{memory.location}</span>
                </span>
              )}
              {typeof memory.budgetPerPerson === 'number' && (
                <span>₹{memory.budgetPerPerson} / person</span>
              )}
              <span className="inline-flex items-center gap-1.5">
                {memory.storyVisibility === 'campus' ? (
                  <Globe2 className="h-3.5 w-3.5 text-[#FF4D29]" />
                ) : memory.storyVisibility === 'friends' ? (
                  <Sparkles className="h-3.5 w-3.5 text-[#FF4D29]" />
                ) : (
                  <Lock className="h-3.5 w-3.5 text-slate-400" />
                )}
                <span>
                  {memory.storyVisibility === 'campus'
                    ? 'Shared as Community Story'
                    : memory.storyVisibility === 'friends'
                    ? 'Shared to Friends Stories'
                    : 'Private scrapbook'}
                </span>
              </span>
            </div>

            {/* Instagram-style Story Sharing Controls & Reactions */}
            <div className="rounded-2xl border border-slate-200 bg-[#F8F9FA] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-[#FF4D29]" />
                    <span>Share memory as a 24h Story</span>
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Let your friends or nearby community view &amp; react like Instagram Stories.
                  </p>
                </div>
                {(memory.storyViewCount ?? 0) > 0 && (
                  <span className="text-xs font-semibold text-slate-700 inline-flex items-center gap-1 tabular-nums">
                    <Eye className="h-3.5 w-3.5 text-slate-500" />
                    <span>Seen by {memory.storyViewCount}</span>
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'private', label: 'Private' },
                    { id: 'friends', label: 'Friends (24h)' },
                    { id: 'campus', label: 'Community' },
                  ] as const
                ).map((opt) => {
                  const active = (memory.storyVisibility || 'private') === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={storyBusy || (opt.id !== 'private' && memory.photos.length === 0)}
                      aria-pressed={active}
                      onClick={() => handleShareStory(opt.id)}
                      className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-semibold transition-colors disabled:opacity-50 ${
                        active
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              {memory.photos.length === 0 && (
                <p className="text-[11px] text-amber-700 font-medium">
                  Snap at least 1 photo below first to unlock Story sharing.
                </p>
              )}

              {/* Reactions */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80">
                <div className="flex items-center gap-1.5">
                  {STORY_REACTIONS.map((emoji) => {
                    const count =
                      memory.reactionCounts?.find((r) => r.emoji === emoji)?.count ?? 0;
                    const mine = memory.myReaction === emoji;
                    return (
                      <button
                        key={emoji}
                        type="button"
                        disabled={storyBusy}
                        aria-pressed={mine}
                        onClick={() => handleReact(emoji)}
                        className={`min-h-[32px] px-2.5 rounded-full border text-xs font-semibold inline-flex items-center gap-1 ${
                          mine
                            ? 'bg-[#FF4D29] border-[#FF4D29] text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                        }`}
                      >
                        <span>{emoji}</span>
                        {count > 0 && <span className="tabular-nums">{count}</span>}
                      </button>
                    );
                  })}
                </div>
                {(memory.storyViews?.length ?? 0) > 0 && (
                  <div className="flex items-center -space-x-1.5">
                    {memory.storyViews!.slice(0, 5).map((v) => (
                      <Avatar key={v.userId} name={v.name} src={v.avatarUrl} size="xs" />
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Links back to original Activity & Group */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenActivity(memory.activityId);
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 bg-[#F8F9FA] hover:bg-slate-100 text-xs font-semibold text-slate-900 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <span>Open original plan</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>

              {memory.groupId && onOpenGroup && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenGroup(memory.groupId!);
                  }}
                  style={{ borderColor: accent }}
                  className="min-h-[40px] px-4 py-2 rounded-xl border bg-white hover:bg-slate-50 text-xs font-semibold text-slate-900 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Users className="h-3.5 w-3.5" style={{ color: accent }} />
                  <span>Open {memory.groupName || 'group'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Participants */}
          <div className="pt-4 border-t border-slate-100">
            <p className="text-xs font-semibold text-slate-700 mb-2.5">
              Who was there ({memory.participants.length})
            </p>
            <div className="flex flex-wrap gap-3">
              {memory.participants.map((p) => (
                <div key={p.userId} className="inline-flex items-center gap-2 text-xs text-slate-700">
                  <Avatar name={p.name} src={p.avatarUrl} size="xs" />
                  <span className="font-medium">{p.name}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Post-Experience Rating & Learning Loop */}
          <div className="pt-4 border-t border-slate-100">
            <div className="rounded-2xl border border-slate-200 bg-[#FAF9F6] p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    {isEndedFlow ? 'How did the outing go? Teach Socialise' : 'Rate this experience & venue'}
                  </p>
                  <p className="text-xs text-slate-500">
                    Your ratings tune future group recommendations and help steer clear of spots that fell flat.
                  </p>
                </div>
                {ratingSavedInsight && (
                  <span className="text-xs font-semibold text-emerald-700">Saved to Taste Memory</span>
                )}
              </div>

              {ratingSavedInsight && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-900 font-medium">
                  {ratingSavedInsight}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-700">Overall experience</p>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={`overall-${star}`}
                        type="button"
                        aria-label={`Rate overall experience ${star} stars`}
                        onClick={() => setOverallRating(star)}
                        className="min-h-[40px] min-w-[38px] rounded-xl border border-slate-200 bg-white flex items-center justify-center hover:border-[#FF4D29] transition-colors"
                      >
                        <Star
                          className={`h-4 w-4 ${
                            star <= overallRating ? 'fill-[#FF4D29] text-[#FF4D29]' : 'text-slate-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-slate-700 truncate">
                    Venue: {memory.location || memory.title}
                  </p>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={`venue-${star}`}
                        type="button"
                        aria-label={`Rate venue ${star} stars`}
                        onClick={() => setVenueRating(star)}
                        className="min-h-[40px] min-w-[38px] rounded-xl border border-slate-200 bg-white flex items-center justify-center hover:border-[#FF4D29] transition-colors"
                      >
                        <Star
                          className={`h-4 w-4 ${
                            star <= venueRating ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  What clicked
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {ENJOYED_TAG_OPTIONS.map((tag) => {
                    const active = enjoyedTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleTag(enjoyedTags, setEnjoyedTags, tag)}
                        className={`min-h-[34px] px-3 rounded-xl border text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Steer clear next time
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {AVOID_TAG_OPTIONS.map((tag) => {
                    const active = avoidTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleTag(avoidTags, setAvoidTags, tag)}
                        className={`min-h-[34px] px-3 rounded-xl border text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  disabled={ratingBusy}
                  onClick={handleSaveExperienceRating}
                  className="min-h-[42px] px-5 rounded-xl bg-[#0B132B] hover:bg-slate-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 disabled:opacity-50"
                >
                  {ratingBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                  <span>Save to Taste Memory</span>
                </button>
              </div>
            </div>
          </div>

          {/* 6-Slot Camera Moment Grid */}
          <div className="pt-4 border-t border-slate-100 space-y-4">
            {(isEndedFlow || memory.photos.length === 0) && (
              <div className="rounded-2xl bg-[#FF4D29]/10 border border-[#FF4D29]/30 px-4 py-3 text-xs text-slate-900 space-y-0.5">
                <p className="font-bold text-[#FF4D29]">
                  {isEndedFlow ? 'Activity ended — capture the moment!' : 'Mandatory camera memories'}
                </p>
                <p className="text-slate-700">
                  Tap <strong>Click photo #1</strong> below to snap 1–6 photos from this hangout, then share it as a 24h Story with friends!
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-700">
                Scrapbook camera roll ({memory.photos.length}/6 slots filled)
              </p>
              <input
                type="text"
                value={captionDraft}
                onChange={(e) => setCaptionDraft(e.target.value)}
                placeholder="Optional note for next photo..."
                className="w-full sm:w-64 min-h-[36px] rounded-xl border border-slate-200 bg-[#F8F9FA] px-3 text-xs text-slate-900"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
              {Array.from({ length: Math.max(6, memory.photos.length) }, (_, idx) => {
                const photo = memory.photos[idx];
                if (photo) {
                  return (
                    <figure
                      key={photo.id}
                      className="rounded-2xl border border-slate-200 bg-[#F8F9FA] overflow-hidden flex flex-col"
                    >
                      <div className="aspect-square bg-slate-100 overflow-hidden">
                        <SafeImage
                          src={photo.imageUrl}
                          alt={photo.caption || memory.title}
                          className="w-full h-full object-cover"
                          fallbackTitle="Memory photograph"
                        />
                      </div>
                      <figcaption className="p-2.5 flex-1 flex flex-col justify-between gap-1.5">
                        <p className="text-[11px] text-slate-800 leading-snug line-clamp-2">
                          {photo.caption || `Captured by ${photo.uploaderName}`}
                        </p>
                        <div className="flex items-center justify-between pt-1.5 border-t border-slate-200/70 text-[10px] text-slate-500">
                          <span className="truncate">{photo.uploaderName.split(' ')[0]}</span>
                          {photo.canDelete ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDeletePhoto(photo.id)}
                              className="text-red-600 hover:text-red-800 inline-flex items-center gap-0.5 font-medium"
                            >
                              <Trash2 className="h-3 w-3" />
                              <span>Delete</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleReportPhoto(photo.id)}
                              className="text-slate-400 hover:text-slate-700 inline-flex items-center gap-0.5"
                            >
                              <Flag className="h-3 w-3" />
                              <span>Report</span>
                            </button>
                          )}
                        </div>
                      </figcaption>
                    </figure>
                  );
                }

                const slotInputId = `modal-mem-slot-${memory.id}-${idx}`;
                return (
                  <label
                    key={`empty-slot-${idx}`}
                    htmlFor={slotInputId}
                    className="aspect-square rounded-2xl border-2 border-dashed border-slate-300 hover:border-[#FF4D29] bg-[#F8F9FA] hover:bg-[#FF4D29]/5 transition-colors flex flex-col items-center justify-center gap-1.5 cursor-pointer p-3 text-center"
                  >
                    <span className="h-10 w-10 rounded-full bg-white border border-slate-200 shadow-xs flex items-center justify-center text-[#FF4D29]">
                      {busy ? <Loader2 className="h-5 w-5 animate-spin" /> : <Plus className="h-5 w-5" strokeWidth={2.5} />}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1">
                      <Camera className="h-3 w-3 text-slate-400" />
                      <span>Click photo #{idx + 1}</span>
                    </span>
                    <input
                      id={slotInputId}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handlePhotoUpload}
                      className="sr-only"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
