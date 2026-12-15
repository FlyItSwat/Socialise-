import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Clock,
  Loader2,
  MapPin,
  MessageCircle,
  Plus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { PartnerCategory, PartnerRequestItem, UserProfile } from '../types.ts';
import {
  formatRelativeTimeShort,
  getPartnerSpotStatus,
  PARTNER_CATEGORIES,
} from '../utils/campusHelpers.ts';
import { Avatar } from './BrandMark.tsx';

interface FindPartnerPanelProps {
  currentUser: UserProfile;
  onOpenChat?: (peerId: number) => void;
  onViewStudentProfile?: (userId: number) => void;
  onShowToast?: (msg: string) => void;
}

const LOCATION_PRESETS: Record<PartnerCategory, string[]> = {
  gym: ['Local Gym / Fitness Club', 'Outdoor Calisthenics Park'],
  football: ['Floodlit Turf Arena', 'Local Park Football Pitch'],
  studying: ['Quiet Public Library', 'Corner Work Cafe', 'Study Lounge'],
  eating: ['Neighborhood Cafe', 'Street Food Strip', 'Local Diner'],
  badminton: ['Indoor Badminton Court 1', 'Sports Complex Hall'],
  gaming: ['Board-Game Cafe', 'Neighborhood Lounge'],
  other: ['Central Plaza Lawn', 'Local Park Gate'],
};

const TIME_PRESETS = ['Right Now', 'This Evening (6 PM)', 'Tonight (9 PM)', 'Tomorrow Morning'];

export function FindPartnerPanel({
  currentUser,
  onOpenChat,
  onViewStudentProfile,
  onShowToast,
}: FindPartnerPanelProps) {
  const [categoryFilter, setCategoryFilter] = useState<PartnerCategory | 'all'>('all');
  const [requests, setRequests] = useState<PartnerRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Create Modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newCategory, setNewCategory] = useState<PartnerCategory>('gym');
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newLocation, setNewLocation] = useState('Local Fitness Club');
  const [newTimeSlot, setNewTimeSlot] = useState('This Evening (6 PM)');
  const [newSpotsTotal, setNewSpotsTotal] = useState(1);
  const [submitting, setSubmitting] = useState(false);

  const loadRequests = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ requests: PartnerRequestItem[] }>(
        `/api/partner-requests?category=${encodeURIComponent(categoryFilter)}`
      );
      setRequests(res.requests ?? []);
    } catch (err: any) {
      setError(err?.message || 'Could not load partner requests');
    } finally {
      setLoading(false);
    }
  }, [categoryFilter]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const handleSelectNewCategory = (cat: PartnerCategory) => {
    setNewCategory(cat);
    const preset = LOCATION_PRESETS[cat]?.[0];
    if (preset) setNewLocation(preset);
  };

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newTitle.trim().length < 3) {
      setError('Please write a brief title (at least 3 characters).');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await apiFetch('/api/partner-requests', {
        method: 'POST',
        body: JSON.stringify({
          activityCategory: newCategory,
          title: newTitle.trim(),
          description: newDescription.trim(),
          location: newLocation.trim() || 'Nearby Spot',
          timeSlot: newTimeSlot.trim() || 'Today',
          spotsTotal: newSpotsTotal,
        }),
      });
      setNewTitle('');
      setNewDescription('');
      setShowCreateModal(false);
      onShowToast?.('Partner request posted! People nearby can now team up.');
      await loadRequests();
    } catch (err: any) {
      setError(err?.message || 'Could not create partner request');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoin = async (reqItem: PartnerRequestItem) => {
    setBusyId(reqItem.id);
    setError(null);
    try {
      await apiFetch(`/api/partner-requests/${reqItem.id}/join`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      onShowToast?.(`Teamed up with ${reqItem.creatorName.split(' ')[0]}! Sent a quick DM to coordinate.`);
      await loadRequests();
    } catch (err: any) {
      setError(err?.message || 'Could not team up right now');
    } finally {
      setBusyId(null);
    }
  };

  const handleLeave = async (reqItem: PartnerRequestItem) => {
    setBusyId(reqItem.id);
    setError(null);
    try {
      await apiFetch(`/api/partner-requests/${reqItem.id}/leave`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      await loadRequests();
    } catch (err: any) {
      setError(err?.message || 'Could not leave request');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Unboxed Header & Category Strip */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-lg">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
              Find a Partner
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
              Team up right now with someone on campus for gym, football, studying, eating, or badminton.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="min-h-[44px] px-5 rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 press-scale shadow-xs shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Post Request</span>
          </button>
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {PARTNER_CATEGORIES.map((cat) => {
            const active = categoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors press-scale ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-white border border-slate-200/90 text-slate-700 hover:border-slate-400'
                }`}
              >
                <span>{cat.emoji}</span>
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {error && (
        <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs sm:text-sm text-red-700 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-red-500">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Partner Requests Grid */}
      {loading ? (
        <div className="p-12 text-center bg-white border border-slate-200 rounded-3xl space-y-3">
          <Loader2 className="h-7 w-7 animate-spin text-[#FF4D29] mx-auto" />
          <p className="text-xs font-semibold text-slate-500">Finding campus partners...</p>
        </div>
      ) : requests.length === 0 ? (
        <div className="p-10 text-center bg-white border border-slate-200 rounded-3xl space-y-3">
          <p className="font-display text-lg font-bold text-slate-900">
            No open partner requests here yet
          </p>
          <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto">
            Post a quick request for gym, football, studying, or grabbing food—your campus crew gets notified immediately.
          </p>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="min-h-[44px] px-5 rounded-2xl bg-slate-900 text-white text-xs sm:text-sm font-bold press-scale"
          >
            Post Partner Request
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {requests.map((item) => {
            const catMeta = PARTNER_CATEGORIES.find((c) => c.id === item.activityCategory) ?? PARTNER_CATEGORIES[6];
            const spotStatus = getPartnerSpotStatus(item);
            const isBusy = busyId === item.id;

            return (
              <article
                key={item.id}
                className="bg-white border border-slate-200/90 rounded-3xl p-5 shadow-xs flex flex-col justify-between gap-4 hover:shadow-sm transition-shadow"
              >
                <div className="space-y-3">
                  {/* Creator & Unboxed Metadata */}
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onViewStudentProfile?.(item.creatorId)}
                      className="flex items-center gap-3 min-w-0 text-left group"
                    >
                      <Avatar name={item.creatorName} src={item.creatorAvatarUrl} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 group-hover:text-[#FF4D29] truncate">
                          {item.creatorName}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {item.creatorBatch} · {formatRelativeTimeShort(item.createdAt)}
                        </p>
                      </div>
                    </button>

                    <span className="text-xs font-bold text-slate-800 shrink-0">
                      {catMeta.emoji} {catMeta.label}
                    </span>
                  </div>

                  {/* Title & Details */}
                  <div className="space-y-1.5">
                    <h3 className="font-display text-lg font-bold text-slate-900 leading-snug">
                      {item.title}
                    </h3>
                    {item.description && (
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        {item.description}
                      </p>
                    )}
                  </div>

                  {/* Location & Time */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-[#FF4D29] shrink-0" />
                      <span>{item.location.replace(/^📍\s*/, '')}</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                      <span>{item.timeSlot}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-800 tabular-nums">
                      <Users className="h-3.5 w-3.5 text-teal-600 shrink-0" />
                      <span>{spotStatus.label}</span>
                    </span>
                  </div>
                </div>

                {/* Actions Footer */}
                <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100">
                  <div className="flex items-center gap-2 min-w-0">
                    {item.joinedUsers.length > 0 ? (
                      <div className="flex items-center -space-x-2">
                        {item.joinedUsers.slice(0, 3).map((ju) => (
                          <Avatar key={ju.userId} name={ju.name} src={ju.avatarUrl} size="xs" />
                        ))}
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">Be the first to team up</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {item.isCreator ? (
                      <span className="min-h-[42px] px-3.5 rounded-xl bg-slate-100 text-slate-600 text-xs font-bold inline-flex items-center">
                        Your Request
                      </span>
                    ) : item.hasJoined ? (
                      <>
                        {onOpenChat && (
                          <button
                            type="button"
                            onClick={() => onOpenChat(item.creatorId)}
                            className="min-h-[42px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 press-scale"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            <span>Chat</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleLeave(item)}
                          className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 press-scale"
                        >
                          {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Leave'}
                        </button>
                      </>
                    ) : (
                      <>
                        {onOpenChat && (
                          <button
                            type="button"
                            aria-label={`Message ${item.creatorName}`}
                            onClick={() => onOpenChat(item.creatorId)}
                            className="min-h-[42px] min-w-[42px] rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 flex items-center justify-center press-scale"
                          >
                            <MessageCircle className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy || spotStatus.isFull}
                          onClick={() => handleJoin(item)}
                          className="min-h-[42px] px-4 rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 press-scale"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : spotStatus.isFull ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : (
                            <UserPlus className="h-3.5 w-3.5" />
                          )}
                          <span>{spotStatus.isFull ? 'Matched' : 'Team Up'}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Popup Modal: Post Partner Request */}
      {showCreateModal &&
        createPortal(
          <div
            className="fixed inset-0 z-[80] bg-slate-900/65 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
            onClick={() => setShowCreateModal(false)}
          >
            <div
              className="bg-white rounded-3xl border border-slate-200 max-w-lg w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl animate-spring-pop"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-5 sm:p-6 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="font-display text-xl font-bold text-slate-900">
                    Post Partner Request
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Looking for someone for gym, football, studying, or eating?
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close partner request modal"
                  onClick={() => setShowCreateModal(false)}
                  className="min-h-[44px] min-w-[44px] rounded-2xl border border-slate-200 text-slate-500 hover:text-slate-900 flex items-center justify-center"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleCreateRequest} className="p-5 sm:p-6 overflow-y-auto space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-2">
                    Activity Type
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {PARTNER_CATEGORIES.filter((c) => c.id !== 'all').map((cat) => {
                      const active = newCategory === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => handleSelectNewCategory(cat.id as PartnerCategory)}
                          className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all ${
                            active
                              ? 'border-[#FF4D29] bg-[#FF4D29]/10 text-[#FF4D29]'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <span>{cat.emoji}</span>
                          <span>{cat.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    What are you doing?
                  </label>
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    maxLength={90}
                    placeholder="e.g., Need a gym spotter for push day / Study buddy at Library"
                    className="w-full min-h-[46px] rounded-2xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#FF4D29]/25"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Campus Spot
                    </label>
                    <input
                      type="text"
                      value={newLocation}
                      onChange={(e) => setNewLocation(e.target.value)}
                      className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      When?
                    </label>
                    <input
                      type="text"
                      value={newTimeSlot}
                      onChange={(e) => setNewTimeSlot(e.target.value)}
                      className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {TIME_PRESETS.map((tp) => (
                    <button
                      key={tp}
                      type="button"
                      onClick={() => setNewTimeSlot(tp)}
                      className="min-h-[32px] px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-semibold text-slate-700"
                    >
                      {tp}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Partners Needed: <span className="tabular-nums text-[#FF4D29]">{newSpotsTotal}</span>
                  </label>
                  <input
                    type="range"
                    min={1}
                    max={6}
                    value={newSpotsTotal}
                    onChange={(e) => setNewSpotsTotal(Number(e.target.value))}
                    className="w-full accent-[#FF4D29]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Quick Note (optional)
                  </label>
                  <textarea
                    rows={2}
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    maxLength={240}
                    placeholder="Skill level, pace, or anything partners should know..."
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-900 resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting || newTitle.trim().length < 3}
                  className="w-full min-h-[48px] rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] disabled:opacity-50 text-white text-sm font-bold inline-flex items-center justify-center gap-2 press-scale shadow-sm"
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                  <span>Post Partner Request</span>
                </button>
              </form>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
