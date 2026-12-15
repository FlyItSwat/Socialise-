import React, { useCallback, useEffect, useState } from 'react';
import {
  Briefcase,
  CalendarPlus,
  Check,
  Compass,
  Gift,
  Loader2,
  MapPin,
  MessageCircle,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type {
  ActiveLocationState,
  ConnectionCandidate,
  DiscoverGroupItem,
  GroupItem,
  PartnerOfferItem,
  StudentSummary,
  UserProfile,
} from '../types.ts';
import { Avatar } from './BrandMark.tsx';
import { AdminBusinessPanel } from './AdminBusinessPanel.tsx';
import { ConnectAndDatingView } from './ConnectAndDatingView.tsx';
import type { QuickPlanPrefill } from './QuickPlanModal.tsx';
import { CURATED_SIDE_QUESTS, type SideQuestItem } from '../utils/experienceEngine.ts';
import { ActiveQuestModal } from './ActiveQuestModal.tsx';
import { Footprints, Trophy, ShieldCheck, Eye, Flame, ArrowRight } from 'lucide-react';

export type ExploreSubTab =
  | 'quests'
  | 'peers'
  | 'perks'
  | 'dating'
  | 'admin';

interface ExploreDiscoveryViewProps {
  currentUser: UserProfile;
  activeLocation: ActiveLocationState;
  subTab: ExploreSubTab;
  onSubTabChange: (tab: ExploreSubTab) => void;
  students: StudentSummary[];
  connections: ConnectionCandidate[];
  discoverGroups: DiscoverGroupItem[];
  groups: GroupItem[];
  dmUnreadCount: number;
  onOpenLocationPicker: () => void;
  onOpenMeetingPoint: () => void;
  onOpenPartnerInquiry?: () => void;
  onLaunchQuickPlan: (prefill: QuickPlanPrefill) => void;
  onOpenChat: (peerId: number) => void;
  onViewStudentProfile: (studentId: number) => void;
  onUserUpdated: (user: UserProfile) => void;
  onCreditsUpdated: (nextBalance: number) => void;
  onRefreshWorkspace: () => Promise<void>;
  onGroupJoined: (groupId: number) => void;
  onInviteToPlan: (personId: number, personName: string, prefillSpot?: string) => void;
  onPlanWithPartner: (offer: PartnerOfferItem) => void;
  onOpenRefundPolicy: () => void;
  onHostGameNight: (groupId?: number | null) => void;
  onShowToast?: (msg: string) => void;
}

export function ExploreDiscoveryView({
  currentUser,
  activeLocation,
  subTab,
  onSubTabChange,
  students,
  connections,
  onOpenLocationPicker,
  onOpenPartnerInquiry,
  onOpenChat,
  onViewStudentProfile,
  onUserUpdated,
  onCreditsUpdated,
  onRefreshWorkspace,
  onGroupJoined,
  onInviteToPlan,
  onPlanWithPartner,
  onShowToast,
}: ExploreDiscoveryViewProps) {
  const [busyPeerId, setBusyPeerId] = useState<number | null>(null);
  const [partnerOffers, setPartnerOffers] = useState<PartnerOfferItem[]>([]);
  const [loadingPartners, setLoadingPartners] = useState(false);
  const [claimingOfferId, setClaimingOfferId] = useState<number | null>(null);
  const [peopleFilter, setPeopleFilter] = useState<'all' | 'friends' | 'discover'>('all');

  const loadPartnerDeals = useCallback(async () => {
    setLoadingPartners(true);
    try {
      const res = await apiFetch<{ partnerOffers: PartnerOfferItem[] }>('/api/billing');
      setPartnerOffers(res.partnerOffers ?? []);
    } catch {
      setPartnerOffers([]);
    } finally {
      setLoadingPartners(false);
    }
  }, []);

  useEffect(() => {
    if (subTab === 'perks') {
      loadPartnerDeals();
    }
  }, [subTab, loadPartnerDeals]);

  const handleConnectPeer = async (peerId: number) => {
    setBusyPeerId(peerId);
    try {
      await apiFetch('/api/connections/request', {
        method: 'POST',
        body: JSON.stringify({ targetUserId: peerId }),
      });
      await onRefreshWorkspace();
      onShowToast?.('Friend request sent.');
    } finally {
      setBusyPeerId(null);
    }
  };

  const handleAcceptPeer = async (connectionId: number) => {
    setBusyPeerId(connectionId);
    try {
      await apiFetch(`/api/connections/${connectionId}/respond`, {
        method: 'POST',
        body: JSON.stringify({ action: 'accept' }),
      });
      await onRefreshWorkspace();
      onShowToast?.('You are now friends! You can invite each other to plans and games.');
    } finally {
      setBusyPeerId(null);
    }
  };

  const handleClaimDeal = async (offer: PartnerOfferItem) => {
    setClaimingOfferId(offer.id);
    try {
      const res = await apiFetch<{
        voucherCode: string;
        creditsBalance: number;
      }>(`/api/partners/${offer.id}/claim`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      onCreditsUpdated(res.creditsBalance);
      await loadPartnerDeals();
      onShowToast?.(`Unlocked ${offer.partnerName} deal (${res.voucherCode})!`);
    } catch (err: any) {
      onShowToast?.(err?.message || 'Could not unlock this deal right now.');
    } finally {
      setClaimingOfferId(null);
    }
  };

  const filteredConnections = connections.filter((c) => {
    if (peopleFilter === 'friends') return c.connectionStatus === 'connected';
    if (peopleFilter === 'discover') return c.connectionStatus !== 'connected';
    return true;
  });

  const acceptedCount = connections.filter((c) => c.connectionStatus === 'connected').length;

  const [activeQuestModalItem, setActiveQuestModalItem] = useState<SideQuestItem | null>(null);
  const [questCategoryFilter, setQuestCategoryFilter] = useState<'all' | 'food_crawl' | 'photo_hunt' | 'mystery_drift'>('all');
  const [questSituationFilter, setQuestSituationFilter] = useState<'all' | 'alone' | 'together' | 'meet_people'>('all');

  const filteredQuests = CURATED_SIDE_QUESTS.filter((q) => {
    if (questCategoryFilter !== 'all' && q.vibe !== questCategoryFilter) return false;
    if (questSituationFilter !== 'all' && q.situation !== questSituationFilter && q.situation !== 'together') return false;
    return true;
  });

  return (
    <div className="max-w-6xl mx-auto space-y-10 pb-10">
      {/* Clean Discovery Bar */}
      <div className="border-b border-slate-200/80">
        <div
          role="tablist"
          aria-label="Explore discovery sections"
          className="flex items-center gap-8 overflow-x-auto no-scrollbar max-w-full"
        >
          {[
            { id: 'quests', label: 'Side Quests' },
            { id: 'peers', label: 'Meet Through Experiences' },
            { id: 'perks', label: 'Partner Spots' },
            ...(currentUser.isAdmin ? [{ id: 'admin', label: 'Admin Ops' }] : []),
          ].map((tab) => {
            const active = subTab === tab.id || (tab.id === 'peers' && subTab === 'dating');
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSubTabChange(tab.id as ExploreSubTab)}
                className={`min-h-[50px] py-3.5 text-sm sm:text-base font-bold transition-colors whitespace-nowrap shrink-0 border-b-2 -mb-[1px] ${
                  active
                    ? 'text-slate-900 border-[#FF4D29]'
                    : 'text-slate-500 border-transparent hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 0: REAL-WORLD SIDE QUESTS */}
      {subTab === 'quests' && (
        <div className="space-y-9">
          <div className="rounded-[2.5rem] bg-[#0B132B] bg-gradient-to-br from-[#0B132B] via-[#0F172A] to-[#080D1F] text-white p-8 sm:p-11 shadow-xl space-y-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={onOpenLocationPicker}
                className="min-h-[44px] px-4 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <MapPin className="h-4 w-4 text-[#FF4D29]" />
                <span>{activeLocation.locality || activeLocation.city}</span>
                <span className="text-slate-400">· Change Area</span>
              </button>
              <span className="text-xs font-semibold text-slate-300">
                Actionable Real-World Quests · Zero Fake Gamification
              </span>
            </div>

            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-7">
              <div className="space-y-3 max-w-2xl">
                <h1 className="font-display text-3xl sm:text-4xl font-black tracking-tight text-white">
                  Real-World Side Quests
                </h1>
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                  Turn an ordinary afternoon or free evening into an unexpected adventure. Pick a quest, follow real-world clues, snap photo proof, and earn credits back.
                </p>
              </div>
            </div>
          </div>

          {/* Filter Controls */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="inline-flex flex-wrap rounded-2xl border border-slate-200 bg-white p-1.5 gap-2">
              {[
                { id: 'all', label: 'All Quests' },
                { id: 'alone', label: "I'm Alone" },
                { id: 'together', label: "We're Together" },
                { id: 'meet_people', label: 'Meet People' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setQuestSituationFilter(f.id as any)}
                  className={`min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-bold transition-all whitespace-nowrap ${
                    questSituationFilter === f.id
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="inline-flex flex-wrap rounded-2xl border border-slate-200 bg-white p-1.5 gap-1.5">
              {[
                { id: 'all', label: 'All Vibes' },
                { id: 'food_crawl', label: 'Street Food' },
                { id: 'photo_hunt', label: 'Photo Hunt' },
                { id: 'mystery_drift', label: 'Mystery Drift' },
              ].map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setQuestCategoryFilter(c.id as any)}
                  className={`min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                    questCategoryFilter === c.id
                      ? 'bg-[#FF4D29] text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          {/* Spacious 2-Column Side Quest Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {filteredQuests.map((quest) => (
              <article
                key={quest.id}
                className="rounded-[2.25rem] border border-slate-200/90 bg-white p-8 sm:p-10 flex flex-col justify-between gap-7 shadow-sm hover:shadow-lg transition-all"
              >
                <div className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-extrabold tracking-wide text-[#FF4D29] uppercase">
                      {quest.badgeLabel}
                    </span>
                    <span className="text-xs sm:text-sm font-semibold text-slate-500 tabular-nums">
                      {quest.timeEstimateMinutes} min · {quest.budgetEst === 0 ? 'Free' : `₹${quest.budgetEst}`} · +{quest.rewardCredits} credits
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    <h3 className="font-display text-2xl sm:text-[26px] font-black text-slate-900 leading-tight">
                      {quest.title}
                    </h3>
                    <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                      {quest.summary}
                    </p>
                    <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                      {quest.whyItMatters}
                    </p>
                  </div>

                  {/* Steps Checklist Preview */}
                  <div className="space-y-3.5 py-5 border-y border-slate-100">
                    <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Quest Missions
                    </p>
                    {quest.steps.map((st) => (
                      <div key={st.stepNumber} className="flex items-start gap-3 text-slate-700">
                        <span className="font-mono text-sm font-black text-[#FF4D29] pt-0.5 shrink-0">
                          0{st.stepNumber}
                        </span>
                        <div className="space-y-0.5">
                          <strong className="text-sm sm:text-[15px] font-bold text-slate-900 block">
                            {st.title}
                          </strong>
                          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                            {st.details}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Bonus Task & Crew Option */}
                  <div className="space-y-3">
                    <div className="rounded-2xl bg-amber-50/75 border border-amber-200/70 p-4 sm:p-5 text-amber-950 space-y-1.5">
                      <span className="text-xs font-extrabold text-amber-800 flex items-center gap-1.5">
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>Surprise Challenge</span>
                      </span>
                      <p className="text-xs sm:text-sm leading-relaxed">{quest.surpriseTask}</p>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                      <strong className="font-semibold text-slate-700">Involve others: </strong>
                      {quest.involveCrewNote}
                    </p>
                  </div>
                </div>

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setActiveQuestModalItem(quest)}
                    className="w-full min-h-[52px] px-6 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-black inline-flex items-center justify-center gap-2 transition-colors press-scale"
                  >
                    <span>Accept Quest &amp; Start</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* Active Quest Modal */}
      <ActiveQuestModal
        quest={activeQuestModalItem}
        experience={null}
        isOpen={Boolean(activeQuestModalItem)}
        onClose={() => setActiveQuestModalItem(null)}
        onComplete={(proofTitle) => {
          onShowToast?.(`Quest completed: ${proofTitle}! +15 credits earned and saved to Memories.`);
          onCreditsUpdated(currentUser.creditsBalance + 15);
        }}
      />

      {/* TAB 1: PEOPLE (INTEREST-MATCHED PEERS + FRIENDS) */}
      {subTab === 'peers' && (
        <div className="space-y-9">
          <div className="rounded-[2.5rem] bg-[#0B132B] bg-gradient-to-br from-[#0B132B] via-[#0F172A] to-[#080D1F] text-white p-8 sm:p-11 shadow-xl space-y-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={onOpenLocationPicker}
                className="min-h-[44px] px-4 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <MapPin className="h-4 w-4 text-[#FF4D29]" />
                <span>{activeLocation.locality || activeLocation.city}</span>
                <span className="text-slate-400">· Change Spot</span>
              </button>
              <span className="text-xs font-semibold text-slate-300 tabular-nums">
                {acceptedCount} {acceptedCount === 1 ? 'Friend' : 'Friends'} connected
              </span>
            </div>

            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-7">
              <div className="space-y-3 max-w-2xl">
                <h1 className="font-display text-3xl sm:text-4xl font-black tracking-tight text-white">
                  Connect on shared vibes first
                </h1>
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                  Only accepted friends can be invited to hangout plans, squads, or multiplayer game tables. Connect here first, then plan together seamlessly.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => onSubTabChange('dating')}
                  className="min-h-[50px] px-6 rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] text-sm font-black text-white whitespace-nowrap"
                >
                  Dating Opt-In
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="inline-flex rounded-2xl border border-slate-200 bg-white p-1.5 gap-1.5">
              {[
                { id: 'all', label: `All People (${connections.length})` },
                { id: 'friends', label: `My Friends (${acceptedCount})` },
                { id: 'discover', label: `Discover New (${connections.length - acceptedCount})` },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPeopleFilter(opt.id as 'all' | 'friends' | 'discover')}
                  className={`min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                    peopleFilter === opt.id
                      ? 'bg-[#0B132B] text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-7">
            {filteredConnections.map((peer) => {
              const overlap = peer.sharedInterests || [];
              return (
                <div
                  key={peer.id}
                  className="bg-white border border-slate-200/90 rounded-[2.5rem] p-7 sm:p-9 flex flex-col justify-between gap-6 shadow-sm"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onViewStudentProfile(peer.id)}
                        className="flex items-center gap-4 text-left min-w-0"
                      >
                        <Avatar name={peer.name} src={peer.avatarUrl} size="md" />
                        <div className="min-w-0">
                          <p className="font-display text-lg sm:text-xl font-black text-slate-900 truncate">
                            {peer.name}
                          </p>
                          <p className="text-xs sm:text-sm text-slate-500 truncate">
                            {peer.batch} · {peer.universityName || activeLocation.city}
                            {peer.connectionStatus === 'connected' ? ' · Friend' : ''}
                          </p>
                        </div>
                      </button>
                      {peer.todayMood && (
                        <span className="text-xs font-bold text-[#FF4D29] shrink-0">
                          {peer.todayMood}
                        </span>
                      )}
                    </div>

                    {overlap.length > 0 ? (
                      <p className="text-sm font-medium text-slate-800 bg-[#FAF9F6] border border-slate-200/80 rounded-2xl p-5 leading-relaxed">
                        You both enjoy <strong className="text-slate-900">{overlap.slice(0, 3).join(', ')}</strong>. Start with a quick two-stop hangout!
                      </p>
                    ) : (
                      <p className="text-sm text-slate-600 line-clamp-2 leading-relaxed">
                        {peer.bio || `Interests: ${(peer.interests || []).slice(0, 4).join(' · ') || 'Local member'}`}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-slate-100">
                    {peer.connectionStatus === 'connected' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onOpenChat(peer.id)}
                          className="min-h-[48px] px-5 rounded-2xl bg-[#0B132B] hover:bg-slate-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap"
                        >
                          <MessageCircle className="h-4 w-4 text-[#FF4D29]" />
                          <span>Message</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onInviteToPlan(peer.id, peer.name)}
                          className="min-h-[48px] px-5 rounded-2xl border border-slate-200 hover:border-slate-900 text-xs sm:text-sm font-bold text-slate-800 inline-flex items-center gap-2 whitespace-nowrap"
                        >
                          <CalendarPlus className="h-4 w-4 text-[#FF4D29]" />
                          <span>Plan together</span>
                        </button>
                      </>
                    ) : peer.connectionStatus === 'pending_received' && peer.connectionId ? (
                      <button
                        type="button"
                        disabled={busyPeerId === peer.connectionId}
                        onClick={() => handleAcceptPeer(peer.connectionId!)}
                        className="min-h-[48px] px-6 rounded-2xl bg-[#FF4D29] text-white text-xs sm:text-sm font-black whitespace-nowrap"
                      >
                        Accept friend request
                      </button>
                    ) : peer.connectionStatus === 'pending_sent' ? (
                      <span className="text-xs sm:text-sm font-bold text-slate-500">Request sent · Waiting to accept</span>
                    ) : (
                      <button
                        type="button"
                        disabled={busyPeerId === peer.id}
                        onClick={() => handleConnectPeer(peer.id)}
                        className="min-h-[48px] px-6 rounded-2xl bg-[#0B132B] hover:bg-slate-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap"
                      >
                        <UserPlus className="h-4 w-4 text-[#FF4D29]" />
                        <span>Add Friend</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: PARTNER DEALS & GROUP PERKS (BUSINESS POV) */}
      {subTab === 'perks' && (
        <div className="space-y-9">
          <div className="rounded-[2.5rem] bg-[#0B132B] bg-gradient-to-br from-[#0B132B] via-[#0F172A] to-[#080D1F] text-white p-8 sm:p-11 shadow-xl flex flex-col lg:flex-row lg:items-end justify-between gap-7">
            <div className="space-y-3 max-w-2xl">
              <p className="text-xs font-bold text-[#FF4D29] uppercase tracking-wider">
                Local Venue Perks · {activeLocation.city}
              </p>
              <h1 className="font-display text-3xl sm:text-4xl font-black tracking-tight text-white">
                Partner deals that pay for your hangout
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                Real group discounts at neighborhood cafes, turfs, and kitchens—unlockable with reward credits you earn by showing up with friends.
              </p>
            </div>
            {onOpenPartnerInquiry && (
              <button
                type="button"
                onClick={onOpenPartnerInquiry}
                className="min-h-[50px] px-6 rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-sm font-black inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <Briefcase className="h-4 w-4" />
                <span>List Your Venue</span>
              </button>
            )}
          </div>

          {loadingPartners ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="h-7 w-7 animate-spin text-[#FF4D29]" />
            </div>
          ) : partnerOffers.length === 0 ? (
            <div className="rounded-[2.5rem] border border-slate-200 bg-white p-10 text-center space-y-3">
              <p className="font-display text-xl font-black text-slate-900">No active venue deals yet</p>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Know a cafe, courtyard, or game lounge in {activeLocation.city}? Pitch them to join SOCIALISE Partner Perks.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-7">
              {partnerOffers.map((offer) => (
                <div
                  key={offer.id}
                  className="bg-white border border-slate-200/90 rounded-[2.5rem] p-7 sm:p-9 flex flex-col justify-between gap-6 shadow-sm"
                >
                  <div className="space-y-3">
                    <p className="text-xs font-semibold text-slate-500 tabular-nums">
                      {offer.category} · {offer.location} · {offer.creditCost} credits
                    </p>
                    <h3 className="font-display text-xl sm:text-2xl font-black text-slate-900">
                      {offer.partnerName} — {offer.discountText}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{offer.description}</p>
                  </div>

                  <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3">
                    {offer.claimedCode ? (
                      <>
                        <span className="text-xs sm:text-sm font-black text-emerald-700 inline-flex items-center gap-1.5">
                          <Check className="h-4 w-4" />
                          <span>Code: {offer.claimedCode}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => onPlanWithPartner(offer)}
                          className="min-h-[48px] px-5 rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs sm:text-sm font-black inline-flex items-center gap-2 whitespace-nowrap ml-auto"
                        >
                          <Sparkles className="h-4 w-4" />
                          <span>Plan Here</span>
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={claimingOfferId === offer.id}
                          onClick={() => handleClaimDeal(offer)}
                          className="min-h-[48px] px-5 rounded-2xl bg-[#0B132B] hover:bg-slate-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap"
                        >
                          {claimingOfferId === offer.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Gift className="h-4 w-4 text-[#FF4D29]" />
                          )}
                          <span>Unlock Deal ({offer.creditCost} cr)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onPlanWithPartner(offer)}
                          className="min-h-[48px] px-5 rounded-2xl border border-slate-200 hover:border-slate-900 text-slate-800 text-xs sm:text-sm font-bold whitespace-nowrap"
                        >
                          Start Plan Here
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ADMIN OPS (ADMIN USERS ONLY) */}
      {subTab === 'admin' && currentUser.isAdmin && (
        <AdminBusinessPanel onShowToast={onShowToast} />
      )}

      {/* OPTIONAL DATING OPT-IN (REACHED FROM PEOPLE) */}
      {subTab === 'dating' && (
        <div className="space-y-6">
          <button
            type="button"
            onClick={() => onSubTabChange('peers')}
            className="min-h-[44px] px-5 rounded-2xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-700"
          >
            Back to People
          </button>
          <ConnectAndDatingView
            currentUser={currentUser}
            activeSubTab="dating"
            onViewStudentProfile={onViewStudentProfile}
            onOpenChat={onOpenChat}
            onUserUpdated={onUserUpdated}
            onRefreshWorkspace={onRefreshWorkspace}
            onGroupCreated={(gId) => onGroupJoined(gId)}
            onShowToast={onShowToast}
            onInviteToPlan={onInviteToPlan}
          />
        </div>
      )}
    </div>
  );
}
