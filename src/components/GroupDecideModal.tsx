import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Check,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  ThumbsUp,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type {
  ActiveLocationState,
  AdaptiveRecommendationCard,
  GroupCompromiseMember,
  GroupCompromiseReport,
  GroupItem,
  StudentSummary,
  UserProfile,
} from '../types.ts';
import { resolveGroupCompromise } from '../utils/planningEngine.ts';

interface GroupDecideModalProps {
  isOpen: boolean;
  currentUser: UserProfile;
  groups: GroupItem[];
  friends: StudentSummary[];
  activeLocation: ActiveLocationState;
  initialGroupId: number | null;
  initialCards: AdaptiveRecommendationCard[];
  onClose: () => void;
  onLockInCard: (
    card: AdaptiveRecommendationCard,
    meta: { groupId: number | null; inviteeIds: number[] }
  ) => void;
  onApplyCardsToHome: (
    cards: AdaptiveRecommendationCard[],
    compromise: GroupCompromiseReport | null
  ) => void;
  onShowToast?: (msg: string) => void;
}

type VoteChoice = 'interested' | 'alternative' | 'dealbreaker';

const MOOD_CHOICES = ['Social', 'Hungry', 'Bored', 'Competitive', 'Adventurous'];
const DEALBREAKER_OPTIONS = [
  { id: '', label: 'Any OK' },
  { id: 'restaurant', label: 'No restaurants' },
  { id: 'bar', label: 'No bars' },
  { id: 'mall', label: 'No malls' },
  { id: 'cafe', label: 'No cafes' },
];

export function GroupDecideModal({
  isOpen,
  currentUser,
  groups,
  friends,
  activeLocation,
  initialGroupId,
  initialCards,
  onClose,
  onLockInCard,
  onApplyCardsToHome,
  onShowToast,
}: GroupDecideModalProps) {
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(initialGroupId);
  const [selectedFriendIds, setSelectedFriendIds] = useState<number[]>([]);
  const [members, setMembers] = useState<GroupCompromiseMember[]>([
    {
      userId: currentUser.id,
      name: currentUser.name.split(' ')[0] || 'You',
      mood: 'Social',
      budgetMax: currentUser.budgetPreference ?? 350,
      interests: currentUser.interests ?? [],
      dealbreakers: [],
      indoorOutdoor: 'any',
    },
    {
      name: 'Friend 2',
      mood: 'Hungry',
      budgetMax: 300,
      interests: ['cafes', 'games'],
      dealbreakers: [],
      indoorOutdoor: 'any',
    },
  ]);

  const [cards, setCards] = useState<AdaptiveRecommendationCard[]>(initialCards.slice(0, 3));
  const [compromise, setCompromise] = useState<GroupCompromiseReport | null>(null);
  const [votesByKey, setVotesByKey] = useState<Record<string, VoteChoice>>({});
  const [negotiateKey, setNegotiateKey] = useState<string | null>(null);
  const [objectionDraft, setObjectionDraft] = useState('');
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [negotiating, setNegotiating] = useState(false);
  const [sharingSession, setSharingSession] = useState(false);
  const [sessionSharedId, setSessionSharedId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setCards(initialCards.slice(0, 3));
    setSelectedGroupId(initialGroupId);
    setSessionSharedId(null);
    setError(null);
  }, [isOpen, initialCards, initialGroupId]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const liveCompromisePreview = useMemo(() => resolveGroupCompromise(members), [members]);

  if (!isOpen) return null;

  const toggleFriend = (friend: StudentSummary) => {
    setSelectedGroupId(null);
    const exists = selectedFriendIds.includes(friend.id);
    const nextIds = exists
      ? selectedFriendIds.filter((id) => id !== friend.id)
      : [...selectedFriendIds, friend.id].slice(0, 5);
    setSelectedFriendIds(nextIds);

    setMembers((prev) => {
      const meRow = prev[0];
      const friendRows: GroupCompromiseMember[] = nextIds.map((fid) => {
        const existingRow = prev.find((m) => m.userId === fid);
        if (existingRow) return existingRow;
        const st = friends.find((f) => f.id === fid);
        return {
          userId: fid,
          name: st?.name.split(' ')[0] || 'Friend',
          mood: 'Social',
          budgetMax: 300,
          interests: st?.interests?.slice(0, 3) ?? [],
          dealbreakers: [],
          indoorOutdoor: 'any',
        };
      });
      return friendRows.length > 0 ? [meRow, ...friendRows] : [meRow];
    });
  };

  const addGuestMember = () => {
    if (members.length >= 6) return;
    setMembers((prev) => [
      ...prev,
      {
        name: `Friend ${prev.length + 1}`,
        mood: 'Bored',
        budgetMax: 300,
        interests: [],
        dealbreakers: [],
        indoorOutdoor: 'any',
      },
    ]);
  };

  const updateMember = (idx: number, patch: Partial<GroupCompromiseMember>) => {
    setMembers((prev) => prev.map((m, i) => (i === idx ? { ...m, ...patch } : m)));
  };

  const removeMember = (idx: number) => {
    if (idx === 0 || members.length <= 2) return;
    const target = members[idx];
    if (target.userId) {
      setSelectedFriendIds((prev) => prev.filter((id) => id !== target.userId));
    }
    setMembers((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleGenerateConsensusDeck = async () => {
    setLoadingPlan(true);
    setError(null);
    try {
      const res = await apiFetch<{
        cards: AdaptiveRecommendationCard[];
        groupCompromise?: GroupCompromiseReport | null;
        limitationNotice?: string | null;
      }>('/api/recommendations/adaptive', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'with_people',
          mood: members[0]?.mood || 'Social',
          budgetMax: liveCompromisePreview.effectiveBudgetCap ?? 300,
          indoorOutdoor: liveCompromisePreview.requiredSetting,
          excludedCategories: liveCompromisePreview.hardExclusions,
          groupId: selectedGroupId,
          friendIds: selectedGroupId ? [] : selectedFriendIds,
          groupMembers: members,
          locationContext: {
            city: activeLocation.city,
            locality: activeLocation.locality,
            label: activeLocation.label,
            lat: activeLocation.lat,
            lng: activeLocation.lng,
            radiusKm: 8,
          },
        }),
      });
      const nextCards = (res.cards ?? []).slice(0, 3);
      setCards(nextCards);
      setCompromise(res.groupCompromise ?? liveCompromisePreview);
      onApplyCardsToHome(nextCards, res.groupCompromise ?? liveCompromisePreview);
      if (res.limitationNotice) {
        onShowToast?.(res.limitationNotice);
      }
    } catch (err: any) {
      setError(err?.message || 'Could not compute group compromise options.');
    } finally {
      setLoadingPlan(false);
    }
  };

  const handleVote = (cardKey: string, choice: VoteChoice) => {
    setVotesByKey((prev) => ({ ...prev, [cardKey]: choice }));
    if (choice === 'dealbreaker') {
      setNegotiateKey(cardKey);
      setObjectionDraft('');
    } else if (negotiateKey === cardKey) {
      setNegotiateKey(null);
    }
  };

  const handleNegotiateCard = async (card: AdaptiveRecommendationCard) => {
    if (!objectionDraft.trim()) return;
    setNegotiating(true);
    setError(null);
    try {
      const res = await apiFetch<{
        updatedCard: AdaptiveRecommendationCard;
        negotiationSummary: string;
      }>('/api/ai/negotiate-plan', {
        method: 'POST',
        body: JSON.stringify({
          card,
          objection: objectionDraft.trim(),
          locality: activeLocation.locality,
          city: activeLocation.city,
          lat: activeLocation.lat,
          lng: activeLocation.lng,
          budgetMax: liveCompromisePreview.effectiveBudgetCap ?? card.estimatedBudget,
        }),
      });
      setCards((prev) =>
        prev.map((c) => (c.suggestionKey === card.suggestionKey ? res.updatedCard : c))
      );
      setVotesByKey((prev) => ({ ...prev, [res.updatedCard.suggestionKey]: 'interested' }));
      setNegotiateKey(null);
      setObjectionDraft('');
      onShowToast?.(res.negotiationSummary);
    } catch (err: any) {
      setError(err?.message || 'Could not negotiate replacement for that part.');
    } finally {
      setNegotiating(false);
    }
  };

  const handleShareLiveVote = async () => {
    if (cards.length === 0) return;
    setSharingSession(true);
    setError(null);
    try {
      const res = await apiFetch<{ session: { id: number } }>('/api/decide/sessions', {
        method: 'POST',
        body: JSON.stringify({
          groupId: selectedGroupId,
          inviteeIds: selectedGroupId ? [] : selectedFriendIds,
          title: `Consensus for ${activeLocation.locality || activeLocation.city}`,
          votingMode: 'vote',
          constraints: {
            maxBudget: liveCompromisePreview.effectiveBudgetCap ?? 300,
            groupSize: members.length,
            indoorOutdoor: liveCompromisePreview.requiredSetting,
          },
          shortlist: cards.map((c) => ({
            key: c.suggestionKey,
            title: c.exactVenue || c.title,
            category: c.category,
            location: c.exactAddress || c.location,
            estimatedBudget: c.estimatedBudget,
            durationMinutes: c.durationMinutes,
            isOffCampus: c.isOffCampus,
            reasons: [c.whyItFits, c.whatMakesItDifferent || ''].filter(Boolean),
          })),
        }),
      });
      setSessionSharedId(res.session?.id ?? 1);
      onShowToast?.('Shared live consensus poll with your squad!');
    } catch (err: any) {
      setError(err?.message || 'Pick a group or accepted friends to share a live vote.');
    } finally {
      setSharingSession(false);
    }
  };

  const activeReport = compromise ?? liveCompromisePreview;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="group-decide-title"
      className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center p-0 sm:p-4 md:p-6 bg-slate-950/80 backdrop-blur-md animate-fade-in"
      onClick={onClose}
    >
      <div
        className="relative w-full sm:max-w-4xl bg-white rounded-t-[2.25rem] sm:rounded-[2.25rem] shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden border border-slate-200 animate-spring-pop"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-4 shrink-0 bg-white">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#FF4D29]">
              Group Intelligence · Native Consensus
            </p>
            <h2
              id="group-decide-title"
              className="font-display text-xl sm:text-2xl font-black text-slate-900"
            >
              Let&apos;s decide together
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close group decide modal"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-6 sm:p-8 space-y-8 flex-1">
          {error && (
            <div
              role="alert"
              className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700"
            >
              {error}
            </div>
          )}

          {/* Step 1: Group or Friends + Constraints */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  1. Who is deciding &amp; hard dealbreakers
                </h3>
                <p className="text-xs text-slate-500">
                  Everyone keeps their lowest budget cap and hard dealbreakers protected automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={addGuestMember}
                disabled={members.length >= 6}
                className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 hover:border-slate-900 text-xs font-bold text-slate-800 whitespace-nowrap shrink-0 disabled:opacity-40"
              >
                + Add Friend Input
              </button>
            </div>

            {(groups.length > 0 || friends.length > 0) && (
              <div className="flex flex-wrap items-center gap-2">
                {groups.slice(0, 4).map((g) => {
                  const active = selectedGroupId === g.id;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        setSelectedGroupId(active ? null : g.id);
                        setSelectedFriendIds([]);
                      }}
                      className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap ${
                        active
                          ? 'bg-[#0B132B] border-[#0B132B] text-white'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      <Users className="h-3.5 w-3.5 text-[#FF4D29]" />
                      <span>{g.name}</span>
                    </button>
                  );
                })}
                {friends.slice(0, 5).map((f) => {
                  const active = selectedFriendIds.includes(f.id);
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => toggleFriend(f)}
                      className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-bold whitespace-nowrap ${
                        active
                          ? 'bg-[#FF4D29] border-[#FF4D29] text-white'
                          : 'bg-[#F8F9FA] border-slate-200 text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      {f.name.split(' ')[0]}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {members.map((m, idx) => (
                <div
                  key={`${m.name}-${idx}`}
                  className="rounded-2xl border border-slate-200 bg-[#F8F9FA] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      aria-label={`Member ${idx + 1} name`}
                      value={m.name}
                      onChange={(e) => updateMember(idx, { name: e.target.value })}
                      className="bg-transparent font-bold text-sm text-slate-900 focus:outline-none border-b border-transparent focus:border-slate-400 w-32"
                    />
                    {idx > 0 && members.length > 2 && (
                      <button
                        type="button"
                        aria-label={`Remove ${m.name}`}
                        onClick={() => removeMember(idx)}
                        className="text-xs text-slate-400 hover:text-red-600 font-semibold"
                      >
                        Remove
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-500 block">Mood</span>
                      <select
                        value={m.mood || 'Social'}
                        onChange={(e) => updateMember(idx, { mood: e.target.value })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 font-semibold text-slate-800"
                      >
                        {MOOD_CHOICES.map((md) => (
                          <option key={md} value={md}>
                            {md}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-500 block">Max budget</span>
                      <select
                        value={m.budgetMax ?? 300}
                        onChange={(e) => updateMember(idx, { budgetMax: Number(e.target.value) })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 font-semibold text-slate-800 tabular-nums"
                      >
                        <option value={0}>Free</option>
                        <option value={150}>₹150</option>
                        <option value={300}>₹300</option>
                        <option value={500}>₹500</option>
                        <option value={800}>₹800</option>
                      </select>
                    </label>

                    <label className="space-y-1">
                      <span className="text-[11px] text-slate-500 block">Dealbreaker</span>
                      <select
                        value={m.dealbreakers?.[0] || ''}
                        onChange={(e) =>
                          updateMember(idx, {
                            dealbreakers: e.target.value ? [e.target.value] : [],
                          })
                        }
                        className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 font-semibold text-slate-800"
                      >
                        {DEALBREAKER_OPTIONS.map((d) => (
                          <option key={d.id || 'none'} value={d.id}>
                            {d.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
              ))}
            </div>

            {/* Live Compromise Summary */}
            <div className="rounded-2xl bg-[#0B132B] text-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1 text-xs sm:text-sm">
                <p className="font-bold text-amber-300">
                  Compromise Engine ·{' '}
                  {activeReport.effectiveBudgetCap !== null
                    ? `Max ₹${activeReport.effectiveBudgetCap}/person`
                    : 'Flexible budget'}
                  {activeReport.hardExclusions.length > 0
                    ? ` · Excluding ${activeReport.hardExclusions.join(', ')}`
                    : ''}
                </p>
                <p className="text-slate-200">{activeReport.conflictSummary}</p>
                <p className="text-slate-400 text-xs">{activeReport.compromiseStrategy}</p>
              </div>
              <button
                type="button"
                disabled={loadingPlan}
                onClick={handleGenerateConsensusDeck}
                className="min-h-[46px] px-5 rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs sm:text-sm font-black inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {loadingPlan ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>Generate 3 Consensus Plans</span>
              </button>
            </div>
          </section>

          {/* Step 2: Vote, Object via Socialise Negotiator, or Host Lock In */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  2. Vote, flag a dealbreaker, or lock in
                </h3>
                <p className="text-xs text-slate-500">
                  Hit Dealbreaker on any card to let The Socialise Negotiator swap only the objected stop.
                </p>
              </div>
              {(selectedGroupId || selectedFriendIds.length > 0) && (
                <button
                  type="button"
                  disabled={sharingSession || cards.length === 0}
                  onClick={handleShareLiveVote}
                  className="min-h-[40px] px-4 rounded-xl border border-slate-200 hover:border-slate-900 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  {sharingSession ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : sessionSharedId ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5 text-[#FF4D29]" />
                  )}
                  <span>{sessionSharedId ? 'Poll Sent to Squad' : 'Send Live Poll'}</span>
                </button>
              )}
            </div>

            {cards.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                No plans match all dealbreakers yet. Adjust a cap above and generate again.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {cards.slice(0, 3).map((card) => {
                  const key = card.suggestionKey;
                  const vote = votesByKey[key];
                  const showNegotiator = negotiateKey === key;
                  const venueName = card.exactVenue || card.title;
                  return (
                    <div
                      key={key}
                      className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-colors ${
                        vote === 'dealbreaker'
                          ? 'border-red-300 bg-red-50/40'
                          : vote === 'interested'
                          ? 'border-emerald-300 bg-emerald-50/30'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] font-bold text-slate-500 tabular-nums">
                          <span className="text-[#FF4D29] uppercase tracking-wider whitespace-nowrap">
                            {card.roleLabel || card.category}
                          </span>
                          <span className="whitespace-nowrap">
                            {card.estimatedBudget > 0 ? `₹${card.estimatedBudget}/person` : 'Free'} ·{' '}
                            {card.durationMinutes}m
                          </span>
                        </div>
                        <h4 className="font-display text-lg font-black text-slate-900 leading-snug">
                          {venueName}
                        </h4>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {card.whatMakesItDifferent || card.description || card.whyItFits}
                        </p>
                        {card.negotiationNote && (
                          <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 rounded-xl px-3 py-2 border border-emerald-200">
                            {card.negotiationNote}
                          </p>
                        )}
                        {card.backupVenue && (
                          <p className="text-[11px] text-slate-500">
                            Backup: <span className="font-semibold text-slate-700">{card.backupVenue.name}</span>
                          </p>
                        )}
                      </div>

                      <div className="space-y-2.5 pt-3 border-t border-slate-100">
                        <div className="grid grid-cols-3 gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleVote(key, 'interested')}
                            className={`min-h-[38px] px-2 rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap ${
                              vote === 'interested'
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                            }`}
                          >
                            <ThumbsUp className="h-3 w-3" />
                            <span>In</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleVote(key, 'alternative')}
                            className={`min-h-[38px] px-2 rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap ${
                              vote === 'alternative'
                                ? 'bg-amber-500 border-amber-500 text-white'
                                : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                            }`}
                          >
                            <AlertTriangle className="h-3 w-3" />
                            <span>Alt</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleVote(key, 'dealbreaker')}
                            className={`min-h-[38px] px-2 rounded-xl border text-[11px] font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap ${
                              vote === 'dealbreaker'
                                ? 'bg-red-600 border-red-600 text-white'
                                : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                            }`}
                          >
                            <ShieldAlert className="h-3 w-3" />
                            <span>Veto</span>
                          </button>
                        </div>

                        {showNegotiator && (
                          <div className="rounded-xl border border-slate-200 bg-[#F8F9FA] p-2.5 space-y-2">
                            <p className="text-[11px] font-bold text-slate-800">
                              Socialise Negotiator: what should change?
                            </p>
                            <input
                              type="text"
                              value={objectionDraft}
                              onChange={(e) => setObjectionDraft(e.target.value)}
                              placeholder="e.g. No bowling, swap for coffee or veg spot..."
                              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900"
                            />
                            <button
                              type="button"
                              disabled={negotiating || !objectionDraft.trim()}
                              onClick={() => handleNegotiateCard(card)}
                              className="w-full min-h-[36px] rounded-lg bg-[#0B132B] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                            >
                              {negotiating ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <RefreshCw className="h-3.5 w-3.5 text-[#FF4D29]" />
                              )}
                              <span>Swap Only Conflicted Part</span>
                            </button>
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            onLockInCard(card, {
                              groupId: selectedGroupId,
                              inviteeIds: selectedGroupId ? [] : selectedFriendIds,
                            });
                            onClose();
                          }}
                          className="w-full min-h-[42px] rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs font-black inline-flex items-center justify-center gap-1.5"
                        >
                          <Zap className="h-3.5 w-3.5 fill-white" />
                          <span>Host Lock In</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>,
    document.body
  );
}
