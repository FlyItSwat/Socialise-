import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BarChart2,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Globe,
  Loader2,
  Lock,
  MapPin,
  Plus,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type {
  ActiveLocationState,
  ActivitySummary,
  AdaptiveRecommendationCard,
  ConnectionCandidate,
  GroupItem,
  UserProfile,
} from '../types.ts';
import { getAcceptedFriendIdSet } from '../utils/friendsGuard.ts';

const SNAPSHOT_STORAGE_KEY = 'socialise_activity_card_snapshots_v1';

export function cacheActivityCardSnapshot(activityId: number, card: AdaptiveRecommendationCard | null | undefined) {
  if (!activityId || !card || typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(SNAPSHOT_STORAGE_KEY);
    const map: Record<string, AdaptiveRecommendationCard> = raw ? JSON.parse(raw) : {};
    map[String(activityId)] = card;
    const keys = Object.keys(map);
    if (keys.length > 24) {
      delete map[keys[0]];
    }
    window.localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function getCachedActivityCardSnapshot(activityId: number): AdaptiveRecommendationCard | null {
  if (!activityId || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SNAPSHOT_STORAGE_KEY);
    const map: Record<string, AdaptiveRecommendationCard> = raw ? JSON.parse(raw) : {};
    return map[String(activityId)] ?? null;
  } catch {
    return null;
  }
}

export interface QuickPlanPrefill {
  title?: string;
  description?: string;
  category?: string;
  location?: string;
  date?: string;
  budgetPerPerson?: number;
  moodTags?: string[];
  startNow?: boolean;
  inviteeIds?: number[];
  groupId?: number | null;
  forcePrivate?: boolean;
  isSolo?: boolean;
  city?: string | null;
  lat?: number | null;
  lng?: number | null;
  placeId?: string | null;
  cardSnapshot?: AdaptiveRecommendationCard | null;
}

interface QuickPlanModalProps {
  isOpen: boolean;
  currentUser: UserProfile;
  activeLocation?: ActiveLocationState;
  activeOngoingPlan?: ActivitySummary | null;
  groups: GroupItem[];
  connections?: ConnectionCandidate[];
  prefill?: QuickPlanPrefill | null;
  onClose: () => void;
  onCreated: (createdActivity?: ActivitySummary) => Promise<void> | void;
}

const INSTANT_STARTERS = [
  { label: 'Chai & snack run', category: 'Food', locationSuffix: 'Corner Cafe', budget: 100 },
  { label: '5v5 Pickup Turf', category: 'Sports', locationSuffix: 'Local Turf / Court', budget: 150 },
  { label: 'Iced Coffee & Walk', category: 'Cafes', locationSuffix: 'Specialty Roastery', budget: 180 },
  { label: 'Uno / Catan Table', category: 'Gaming', locationSuffix: 'Common Lounge / Board Game Cafe', budget: 0 },
  { label: 'Co-Work Pomodoro Sprint', category: 'Cafes', locationSuffix: 'Quiet Study Cafe', budget: 120 },
  { label: 'Late-Night Food Hop', category: 'Food', locationSuffix: 'Night Food Street', budget: 250 },
];

const QUICK_CATEGORIES = ['Food', 'Cafes', 'Sports', 'Gaming', 'Music & Arts', 'Outdoors & Travel'];

function computeWhenValues(preset: 'now' | 'tonight' | 'tomorrow' | 'weekend'): {
  date: string;
  time: string;
  status: 'ongoing' | 'upcoming';
} {
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  if (preset === 'now') {
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    return { date: todayStr, time: `${hh}:${mm}`, status: 'ongoing' };
  }
  if (preset === 'tonight') {
    return { date: todayStr, time: '21:30', status: 'upcoming' };
  }
  if (preset === 'tomorrow') {
    const tmrw = new Date(now.getTime() + 86400000);
    return { date: tmrw.toISOString().slice(0, 10), time: '18:00', status: 'upcoming' };
  }
  // Upcoming Saturday/Sunday
  const day = now.getDay();
  const offsetDays = day === 6 ? 7 : (6 - day + 7) % 7 || 1;
  const wknd = new Date(now.getTime() + offsetDays * 86400000);
  return { date: wknd.toISOString().slice(0, 10), time: '17:00', status: 'upcoming' };
}

export function QuickPlanModal({
  isOpen,
  activeLocation,
  activeOngoingPlan = null,
  groups,
  connections = [],
  prefill,
  onClose,
  onCreated,
}: QuickPlanModalProps) {
  const defaultArea = activeLocation?.locality || activeLocation?.city || 'Central Plaza / Nearby Cafe';
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState(defaultArea);
  const [category, setCategory] = useState('Food');
  const [whenPreset, setWhenPreset] = useState<'now' | 'tonight' | 'tomorrow' | 'weekend' | 'custom_date'>('now');
  const [customDate, setCustomDate] = useState<string>('');
  const [visibility, setVisibility] = useState<'open_everyone' | 'friends_only' | 'friends_and_new'>('open_everyone');
  const [selectedGroupId, setSelectedGroupId] = useState<string>('');
  const [inviteeIds, setInviteeIds] = useState<number[]>([]);
  const [isSoloPlan, setIsSoloPlan] = useState<boolean>(false);
  const [budget, setBudget] = useState<number>(100);
  const [maxPeople, setMaxPeople] = useState<number>(6);
  const [note, setNote] = useState('');
  const [confirmReplaceLive, setConfirmReplaceLive] = useState(false);

  const [addPoll, setAddPoll] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('Which timing works best?');
  const [pollOptA, setPollOptA] = useState('In 30 mins');
  const [pollOptB, setPollOptB] = useState('Tonight 9:30 PM');
  const [showDetails, setShowDetails] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdPlan, setCreatedPlan] = useState<{ id: number; title: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const acceptedFriends = connections.filter((c) => c.connectionStatus === 'connected');
  const acceptedFriendSet = getAcceptedFriendIdSet(connections);

  useEffect(() => {
    if (!isOpen) return;
    setCreatedPlan(null);
    setCopied(false);
    setConfirmReplaceLive(false);
    const areaFallback = activeLocation?.locality || activeLocation?.city || 'Central Plaza / Nearby Cafe';
    if (prefill) {
      const soloRequested = Boolean(prefill.isSolo);
      const safeInvitees = soloRequested ? [] : (prefill.inviteeIds ?? []).filter((id) => acceptedFriendSet.has(id));
      setIsSoloPlan(soloRequested);
      setTitle(prefill.title || '');
      setLocation(prefill.location || areaFallback);
      setCategory(prefill.category || 'Food');
      setBudget(prefill.budgetPerPerson ?? 100);
      setNote(prefill.description || '');
      if (prefill.date && /^\d{4}-\d{2}-\d{2}$/.test(prefill.date)) {
        setCustomDate(prefill.date);
        setWhenPreset('custom_date');
      } else {
        setCustomDate('');
        setWhenPreset(prefill.startNow ? 'now' : 'tonight');
      }
      setSelectedGroupId(soloRequested ? '' : prefill.groupId ? String(prefill.groupId) : '');
      setInviteeIds(safeInvitees);
      const shouldBePrivate = Boolean(soloRequested || prefill.forcePrivate || prefill.groupId || safeInvitees.length);
      setVisibility(shouldBePrivate ? 'friends_only' : 'open_everyone');
      if (soloRequested) {
        setMaxPeople(1);
        setShowDetails(false);
      } else if (safeInvitees.length) {
        setMaxPeople(Math.max(2, 1 + safeInvitees.length));
        setShowDetails(true);
      } else if (prefill.groupId) {
        const grp = groups.find((g) => g.id === prefill.groupId);
        const activeLen = grp?.members.filter((m) => m.status === 'active').length || 4;
        setMaxPeople(Math.max(2, activeLen));
        setShowDetails(true);
      } else {
        setMaxPeople(6);
        setShowDetails(false);
      }
    } else {
      setIsSoloPlan(false);
      setTitle('');
      setLocation(areaFallback);
      setCategory('Food');
      setBudget(100);
      setNote('');
      setCustomDate('');
      setWhenPreset(activeOngoingPlan ? 'tonight' : 'now');
      setSelectedGroupId('');
      setInviteeIds([]);
      setVisibility('open_everyone');
      setMaxPeople(6);
      setAddPoll(false);
      setShowDetails(false);
    }
  }, [isOpen, prefill, groups, activeLocation?.locality, activeLocation?.city]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 3) {
      setError('Give your plan a quick title (at least 3 characters).');
      return;
    }

    const when =
      whenPreset === 'custom_date' && /^\d{4}-\d{2}-\d{2}$/.test(customDate)
        ? { date: customDate, time: '18:00', status: 'upcoming' as const }
        : computeWhenValues(whenPreset === 'custom_date' ? 'tonight' : whenPreset);

    if (when.status === 'ongoing' && activeOngoingPlan && !confirmReplaceLive) {
      setError(
        `You already have "${activeOngoingPlan.title}" live. Confirm below to wrap it up and go live with this plan, or pick a scheduled time.`
      );
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const resolvedLocation = location.trim() || defaultArea;
      const description =
        note.trim().length >= 5
          ? note.trim()
          : `Spontaneous ${category.toLowerCase()} plan at ${resolvedLocation}. Tap to join!`;

      const pollOptions = addPoll
        ? [pollOptA.trim(), pollOptB.trim()].filter(Boolean)
        : [];

      const res = await apiFetch<{ activity: ActivitySummary }>('/api/activities', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          description,
          category,
          moodTags: prefill?.moodTags ?? ['social', 'bored'],
          date: when.date,
          time: when.time,
          location: resolvedLocation,
          budgetPerPerson: budget,
          maxParticipants: isSoloPlan ? 1 : maxPeople,
          visibility: isSoloPlan ? 'friends_only' : visibility,
          joinPolicy: 'direct',
          openToNewPeople: isSoloPlan ? false : visibility !== 'friends_only',
          isOffCampus: Boolean(prefill?.placeId),
          isSolo: isSoloPlan,
          city: prefill?.city ?? activeLocation?.city ?? undefined,
          lat: prefill?.lat ?? activeLocation?.lat ?? undefined,
          lng: prefill?.lng ?? activeLocation?.lng ?? undefined,
          placeId: prefill?.placeId ?? undefined,
          cardSnapshot: prefill?.cardSnapshot ?? undefined,
          status: when.status,
          replaceExistingLive: when.status === 'ongoing' && confirmReplaceLive,
          groupId: isSoloPlan ? null : selectedGroupId ? Number(selectedGroupId) : null,
          inviteeIds: isSoloPlan ? [] : inviteeIds.filter((id) => acceptedFriendSet.has(id)),
          extraFriendIds:
            isSoloPlan || when.status !== 'ongoing' ? [] : inviteeIds.filter((id) => acceptedFriendSet.has(id)),
          initialPollQuestion: addPoll && pollOptions.length >= 2 ? pollQuestion.trim() || 'Quick vote' : undefined,
          initialPollOptions: addPoll && pollOptions.length >= 2 ? pollOptions : undefined,
        }),
      });
      if (res?.activity?.id && prefill?.cardSnapshot) {
        cacheActivityCardSnapshot(res.activity.id, prefill.cardSnapshot);
      }
      await onCreated(res.activity);
      if (when.status === 'ongoing') {
        onClose();
      } else {
        setCreatedPlan({ id: res.activity.id, title: res.activity.title });
      }
    } catch (err: any) {
      setError(err?.message || 'Could not publish plan.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyInvite = async () => {
    if (!createdPlan) return;
    const shareText = `Join my plan "${createdPlan.title}" on SOCIALISE! ${window.location.origin}/?plan=${createdPlan.id}`;
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(true);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[85] bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-6 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Start a spontaneous plan"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full sm:max-w-4xl max-h-[93dvh] flex flex-col overflow-hidden rounded-t-[2rem] sm:rounded-[2.5rem] border border-slate-200 shadow-2xl animate-spring-pop">
        {/* Midnight Navy Header */}
        <div className="px-7 sm:px-10 py-7 bg-[#0B132B] text-white flex items-start justify-between gap-4 shrink-0">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#FF4D29] flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Ready in 10 seconds</span>
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
              {createdPlan ? 'Plan is live!' : 'Start a spontaneous plan'}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close quick plan modal"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 text-white flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-7 sm:p-10 space-y-7">
        {createdPlan ? (
          <div className="space-y-5 py-2">
            <div className="rounded-3xl bg-[#F8F9FA] border border-slate-200/80 p-6 space-y-2.5">
              <div className="flex items-center gap-2 text-emerald-700 text-sm font-bold">
                <Check className="h-4 w-4" />
                <span>Plan published &amp; live</span>
              </div>
              <p className="font-display text-xl font-bold text-slate-900">{createdPlan.title}</p>
              <p className="text-sm text-slate-600 leading-relaxed">
                People can join immediately or vote if you included a decision poll.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={handleCopyInvite}
                className="flex-1 min-h-[50px] px-5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-bold text-slate-900 inline-flex items-center justify-center gap-2 press-scale"
              >
                {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4 text-[#FF4D29]" />}
                <span>{copied ? 'Invite link copied!' : 'Copy invite link'}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="flex-1 min-h-[50px] px-5 rounded-2xl bg-[#0B132B] hover:bg-slate-800 text-white text-sm font-bold press-scale"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleCreate} className="space-y-5">
            {/* 1-tap instant starters */}
            <div className="space-y-1.5">
              <span className="text-xs font-semibold text-slate-500">Quick starters</span>
              <div className="flex flex-wrap gap-1.5">
                {INSTANT_STARTERS.map((s) => (
                  <button
                    key={s.label}
                    type="button"
                    onClick={() => {
                      setTitle(s.label);
                      setCategory(s.category);
                      setLocation(
                        activeLocation?.locality
                          ? `${s.locationSuffix}, ${activeLocation.locality}`
                          : s.locationSuffix
                      );
                      setBudget(s.budget);
                    }}
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-semibold border transition-colors press-scale ${
                      title === s.label
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* What */}
            <div>
              <label htmlFor="quick-plan-title" className="block text-xs font-bold text-slate-700 mb-1">
                What are we doing?
              </label>
              <input
                id="quick-plan-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={100}
                placeholder="e.g., Cold coffee + Uno"
                required
                className="w-full min-h-[46px] rounded-2xl border border-slate-200 bg-slate-50/70 px-4 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#FF4D29]/25 focus:bg-white"
              />
            </div>

            {/* When */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">When?</label>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {[
                  { id: 'now', label: 'Right now' },
                  { id: 'tonight', label: 'Tonight' },
                  { id: 'tomorrow', label: 'Tomorrow' },
                  { id: 'weekend', label: 'Weekend' },
                  { id: 'custom_date', label: 'Pick date' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setWhenPreset(opt.id as any)}
                    className={`min-h-[40px] rounded-xl text-xs font-bold border transition-all press-scale flex items-center justify-center gap-1 ${
                      whenPreset === opt.id
                        ? 'border-[#FF4D29] bg-[#FF4D29]/10 text-[#E63E1C]'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    {opt.id === 'now' && <Clock className="h-3.5 w-3.5" />}
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
              {whenPreset === 'custom_date' && (
                <input
                  type="date"
                  value={customDate || new Date().toISOString().slice(0, 10)}
                  min={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => setCustomDate(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-900"
                />
              )}
              {whenPreset === 'now' && activeOngoingPlan && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/90 p-3 space-y-2">
                  <p className="text-xs text-amber-950 font-medium leading-relaxed">
                    You already have <span className="font-bold">&ldquo;{activeOngoingPlan.title}&rdquo;</span> live right now. Two plans cannot go live at once.
                  </p>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-amber-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={confirmReplaceLive}
                      onChange={(e) => setConfirmReplaceLive(e.target.checked)}
                      className="rounded border-amber-400 text-[#FF4D29]"
                    />
                    <span>Wrap up &ldquo;{activeOngoingPlan.title}&rdquo; and start this plan live instead</span>
                  </label>
                </div>
              )}
            </div>

            {/* Who can join — immediately visible (Solo locks privately with 0 squad) */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-slate-700">Who is going?</label>
              {isSoloPlan ? (
                <div className="rounded-2xl border border-slate-900 bg-slate-900 text-white px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Lock className="h-4 w-4 text-[#FF4D29] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white">Solo Mode · Just you (Private)</p>
                      <p className="text-[11px] text-slate-300">No squad attached and hidden from public open feeds.</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsSoloPlan(false);
                      setMaxPeople(4);
                    }}
                    className="min-h-[32px] px-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold whitespace-nowrap shrink-0"
                  >
                    Add friends
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'open_everyone', label: 'Open to all', Icon: Globe },
                      { id: 'friends_and_new', label: 'Friends + new', Icon: Users },
                      { id: 'friends_only', label: 'Friends only', Icon: Lock },
                    ].map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setVisibility(id as any);
                          setSelectedGroupId('');
                        }}
                        className={`min-h-[40px] px-2 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1.5 press-scale ${
                          !selectedGroupId && visibility === id
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{label}</span>
                      </button>
                    ))}
                  </div>

                  {groups.length > 0 && (
                    <select
                      value={selectedGroupId}
                      onChange={(e) => {
                        const nextVal = e.target.value;
                        setSelectedGroupId(nextVal);
                        if (nextVal) {
                          setVisibility('friends_only');
                        }
                      }}
                      aria-label="Or share with a squad"
                      className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700"
                    >
                      <option value="">Not tied to a specific squad (optional)</option>
                      {groups.map((g) => (
                        <option key={g.id} value={g.id}>
                          Squad: {g.name} ({g.members.length} members)
                        </option>
                      ))}
                    </select>
                  )}
                </>
              )}
            </div>

            {/* Optional Progressive Disclosure for Spot, Invited Friends & Poll */}
            <div className="pt-1 border-t border-slate-100 space-y-3">
              <button
                type="button"
                onClick={() => setShowDetails((v) => !v)}
                aria-expanded={showDetails}
                className="w-full min-h-[40px] px-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/80 text-xs font-semibold text-slate-700 flex items-center justify-between gap-2"
              >
                <span className="truncate">
                  {location} · {category} · {isSoloPlan ? 'Solo (1 person)' : `Up to ${maxPeople}`}
                  {isSoloPlan
                    ? ' · Private'
                    : selectedGroupId
                    ? ` · ${groups.find((g) => String(g.id) === selectedGroupId)?.name || 'Squad'}`
                    : visibility === 'friends_only'
                    ? ' · Friends only'
                    : ' · Open'}
                </span>
                <span className="inline-flex items-center gap-1 text-[#FF4D29] font-bold shrink-0">
                  <span>{showDetails ? 'Hide options' : 'Customize'}</span>
                  {showDetails ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </span>
              </button>

              {showDetails && (
                <div className="space-y-4 pt-1 animate-fade-in">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="quick-plan-where" className="block text-xs font-bold text-slate-700 mb-1">
                        Where?
                      </label>
                      <div className="relative">
                        <MapPin className="h-4 w-4 text-[#FF4D29] absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="quick-plan-where"
                          type="text"
                          value={location}
                          onChange={(e) => setLocation(e.target.value)}
                          maxLength={120}
                          placeholder="Neighborhood, cafe, or plaza"
                          className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#FF4D29]/25 focus:bg-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="quick-plan-category" className="block text-xs font-bold text-slate-700 mb-1">
                        Category
                      </label>
                      <select
                        id="quick-plan-category"
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-slate-50/70 px-3.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#FF4D29]/25"
                      >
                        {QUICK_CATEGORIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1.5">

                    {!selectedGroupId && (
                      <div className="pt-2 space-y-2">
                        <p className="text-xs font-bold text-slate-700">
                          Invite accepted friends ({inviteeIds.length} selected)
                        </p>
                        {acceptedFriends.length === 0 ? (
                          <p className="text-xs text-slate-500">
                            Only accepted friends can be invited directly — add friends on Discover first.
                          </p>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {acceptedFriends.map((f) => {
                              const picked = inviteeIds.includes(f.id);
                              return (
                                <button
                                  key={f.id}
                                  type="button"
                                  onClick={() =>
                                    setInviteeIds((prev) =>
                                      prev.includes(f.id)
                                        ? prev.filter((id) => id !== f.id)
                                        : [...prev, f.id]
                                    )
                                  }
                                  className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 ${
                                    picked
                                      ? 'bg-[#0B132B] border-[#0B132B] text-white'
                                      : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                                  }`}
                                >
                                  {picked && <Check className="h-3.5 w-3.5" />}
                                  <span>{f.name.split(' ')[0]}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setAddPoll((v) => !v)}
                      className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 press-scale ${
                        addPoll
                          ? 'border-[#FF4D29] bg-[#FF4D29]/10 text-[#E63E1C]'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <BarChart2 className="h-3.5 w-3.5" />
                      <span>{addPoll ? 'Remove quick poll' : 'Add decision poll'}</span>
                    </button>

                    <div className="flex items-center gap-2 text-xs text-slate-600">
                      <label htmlFor="quick-max-people" className="font-semibold">Spots:</label>
                      <select
                        id="quick-max-people"
                        value={maxPeople}
                        onChange={(e) => setMaxPeople(Number(e.target.value))}
                        className="min-h-[36px] rounded-xl border border-slate-200 bg-white px-2 text-xs font-bold text-slate-800"
                      >
                        {[2, 4, 6, 8, 12, 20].map((n) => (
                          <option key={n} value={n}>
                            Up to {n}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {addPoll && (
                    <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2.5">
                      <input
                        type="text"
                        value={pollQuestion}
                        onChange={(e) => setPollQuestion(e.target.value)}
                        placeholder="Decision question (e.g. Where should we meet?)"
                        className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={pollOptA}
                          onChange={(e) => setPollOptA(e.target.value)}
                          placeholder="Option 1"
                          className="w-full min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-800"
                        />
                        <input
                          type="text"
                          value={pollOptB}
                          onChange={(e) => setPollOptB(e.target.value)}
                          placeholder="Option 2"
                          className="w-full min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-800"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {error && (
              <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[50px] rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] disabled:opacity-60 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-sm press-scale"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Launching plan...</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  <span>{whenPreset === 'now' ? 'Go live right now' : 'Launch plan'}</span>
                </>
              )}
            </button>
          </form>
        )}
        </div>
      </div>
    </div>,
    document.body
  );
}
