import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CalendarPlus,
  Check,
  Compass,
  Eye,
  Heart,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import {
  ConnectionCandidate,
  DatingCandidate,
  DirectMessageItem,
  UserProfile,
} from '../types.ts';
import { Avatar } from './BrandMark.tsx';
import { CampusTopoPattern, MatchRingSVG } from './GraphicAccents.tsx';
import { CardGridSkeleton } from './LoadingSkeletons.tsx';
import { FindPartnerPanel } from './FindPartnerPanel.tsx';

interface ConnectAndDatingViewProps {
  currentUser: UserProfile;
  activeSubTab?: 'connections' | 'partner' | 'dating';
  onSubTabChange?: (tab: 'connections' | 'partner' | 'dating') => void;
  onOpenChat?: (peerId: number) => void;
  onUserUpdated: (user: UserProfile) => void;
  onInviteToPlan: (personId: number, personName: string, prefillSpot?: string) => void;
  onGroupCreated: (groupId: number) => void;
  onRefreshWorkspace?: () => Promise<void>;
  onShowCreditsModal?: () => void;
  onViewStudentProfile?: (userId: number) => void;
  onShowToast?: (msg: string) => void;
}

const INTENT_LABELS: Record<string, string> = {
  coffee_first: 'Coffee / campus walk first',
  serious: 'Looking for something meaningful',
  open_to_see: 'Open to seeing where it goes',
};

interface CuratedDateSpot {
  id: string;
  title: string;
  location: string;
  category: string;
  budget: string;
  vibe: string;
}

export function ConnectAndDatingView({
  currentUser,
  activeSubTab,
  onSubTabChange,
  onOpenChat,
  onUserUpdated,
  onInviteToPlan,
  onGroupCreated,
  onRefreshWorkspace,
  onViewStudentProfile,
  onShowToast,
}: ConnectAndDatingViewProps) {
  const [internalSubTab, setInternalSubTab] = useState<'connections' | 'partner' | 'dating'>(
    activeSubTab ?? 'connections'
  );
  const subTab = activeSubTab ?? internalSubTab;
  const setSubTab = (next: 'connections' | 'partner' | 'dating') => {
    setInternalSubTab(next);
    onSubTabChange?.(next);
  };
  const [datingDeckTab, setDatingDeckTab] = useState<'discover' | 'matches' | 'spots' | 'settings'>('discover');

  const [candidates, setCandidates] = useState<ConnectionCandidate[]>([]);
  const [datingState, setDatingState] = useState<{
    optIn: boolean;
    datingBio: string;
    datingIntent: 'coffee_first' | 'serious' | 'open_to_see';
    datingShowCampusOnly: boolean;
    candidates: DatingCandidate[];
    matches: DatingCandidate[];
    hasSwipedAll?: boolean;
    curatedDateSpots?: CuratedDateSpot[];
  }>({
    optIn: currentUser.datingOptIn,
    datingBio: currentUser.datingBio,
    datingIntent: currentUser.datingIntent,
    datingShowCampusOnly: currentUser.datingShowCampusOnly,
    candidates: [],
    matches: [],
    hasSwipedAll: false,
    curatedDateSpots: [],
  });

  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [matchToast, setMatchToast] = useState<string | null>(null);
  const [celebrationMatch, setCelebrationMatch] = useState<DatingCandidate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [peerFilter, setPeerFilter] = useState<'all' | 'interests' | 'active_today' | 'mutuals'>('all');
  const [savingVisibility, setSavingVisibility] = useState(false);
  const [resettingSwipes, setResettingSwipes] = useState(false);

  // Instagram-style tap-friends-to-make-group state
  const [selectedFriendIds, setSelectedFriendIds] = useState<number[]>([]);
  const [quickGroupName, setQuickGroupName] = useState('');
  const [quickGroupTagline, setQuickGroupTagline] = useState('');
  const [creatingGroup, setCreatingGroup] = useState(false);

  // Opt-in form state
  const [bioInput, setBioInput] = useState(currentUser.datingBio || '');
  const [genderInput, setGenderInput] = useState<'guy' | 'girl' | 'non_binary' | 'prefer_not_say'>(
    currentUser.datingGender || 'guy'
  );
  const [preferenceInput, setPreferenceInput] = useState<'guys' | 'girls' | 'non_binary' | 'everyone'>(
    currentUser.datingPreference || 'everyone'
  );
  const [intentInput, setIntentInput] = useState<'coffee_first' | 'serious' | 'open_to_see'>(
    currentUser.datingIntent || 'coffee_first'
  );
  const [campusOnlyInput, setCampusOnlyInput] = useState(currentUser.datingShowCampusOnly);
  const [savingSettings, setSavingSettings] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [connRes, datRes] = await Promise.all([
        apiFetch<{ candidates: ConnectionCandidate[] }>('/api/connections'),
        apiFetch<typeof datingState>('/api/dating'),
      ]);
      setCandidates(connRes.candidates);
      setDatingState(datRes);
      setBioInput(datRes.datingBio || '');
      setGenderInput((currentUser as any).datingGender || 'guy');
      setPreferenceInput((currentUser as any).datingPreference || 'everyone');
      setIntentInput(datRes.datingIntent || 'coffee_first');
      setCampusOnlyInput(datRes.datingShowCampusOnly);
    } catch (err: any) {
      setError(err.message || 'Could not load people');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData, currentUser.id]);

  const openDirectMessageWith = (peerId: number) => {
    onOpenChat?.(peerId);
  };

  const handleVisibilityChange = async (nextVis: 'open' | 'campus' | 'friends') => {
    if (currentUser.privacyVisibility === nextVis) return;
    setSavingVisibility(true);
    setError(null);
    try {
      const res = await apiFetch<{ user: UserProfile }>('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({ privacyVisibility: nextVis }),
      });
      onUserUpdated(res.user);
      onShowToast?.(
        nextVis === 'friends'
          ? 'Visibility set to Friends only — only connected friends see your daily vibe.'
          : nextVis === 'campus'
          ? 'Visibility set to Campus peers.'
          : 'Visibility set to Open'
      );
    } catch (err: any) {
      setError(err.message || 'Could not update visibility setting');
    } finally {
      setSavingVisibility(false);
    }
  };

  const handleConnect = async (targetUserId: number) => {
    setBusyId(targetUserId);
    setError(null);
    try {
      await apiFetch('/api/connections/request', {
        method: 'POST',
        body: JSON.stringify({ targetUserId }),
      });
      await loadData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleRespondConnection = async (connId: number, action: 'accept' | 'decline') => {
    setBusyId(connId);
    try {
      await apiFetch(`/api/connections/${connId}/respond`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      await loadData();
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveDatingSettings = async (nextOptIn: boolean) => {
    setSavingSettings(true);
    setError(null);
    try {
      const res = await apiFetch<{ user: UserProfile }>('/api/dating/settings', {
        method: 'PUT',
        body: JSON.stringify({
          optIn: nextOptIn,
          datingGender: genderInput,
          datingPreference: preferenceInput,
          datingBio: bioInput,
          datingIntent: intentInput,
          datingShowCampusOnly: campusOnlyInput,
        }),
      });
      onUserUpdated(res.user);
      setDatingState((prev) => ({ ...prev, optIn: nextOptIn }));
      await loadData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSwipe = async (
    candidate: DatingCandidate,
    decision: 'like' | 'pass' | 'super_like'
  ) => {
    setBusyId(candidate.id);
    setError(null);
    setMatchToast(null);
    try {
      const res = await apiFetch<{ isMutualMatch: boolean; matchUser?: any; creditsBalance: number }>(
        '/api/dating/swipe',
        {
          method: 'POST',
          body: JSON.stringify({ targetUserId: candidate.id, decision }),
        }
      );
      if (res.creditsBalance !== currentUser.creditsBalance) {
        onUserUpdated({ ...currentUser, creditsBalance: res.creditsBalance });
      }

      if (res.isMutualMatch) {
        setCelebrationMatch(candidate);
        setMatchToast(`Mutual match with ${candidate.name}! 🎉`);
      }

      await loadData();
    } catch (err: any) {
      setError(err.message || 'Could not process choice');
    } finally {
      setBusyId(null);
    }
  };

  const handleResetSwipes = async () => {
    setResettingSwipes(true);
    try {
      await apiFetch('/api/dating/reset-swipes', { method: 'POST' });
      await loadData();
    } catch {
      setError('Could not reset swipe deck');
    } finally {
      setResettingSwipes(false);
    }
  };

  const toggleFriendSelection = (friendId: number) => {
    setSelectedFriendIds((prev) =>
      prev.includes(friendId) ? prev.filter((id) => id !== friendId) : [...prev, friendId]
    );
  };

  const handleCreateGroupFromFriends = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedFriendIds.length === 0) return;
    if (quickGroupName.trim().length < 2) {
      setError('Enter a name for your new friend group.');
      return;
    }
    setCreatingGroup(true);
    setError(null);
    try {
      const res = await apiFetch<{ group: { id: number } }>('/api/groups', {
        method: 'POST',
        body: JSON.stringify({
          name: quickGroupName.trim(),
          tagline: quickGroupTagline.trim() || 'Made from close friends',
          groupType: 'private',
          joinPolicy: 'direct',
          memberIds: selectedFriendIds,
          directAddFriends: true,
        }),
      });
      setQuickGroupName('');
      setQuickGroupTagline('');
      setSelectedFriendIds([]);
      if (onRefreshWorkspace) {
        await onRefreshWorkspace();
      }
      onGroupCreated(res.group.id);
    } catch (err: any) {
      setError(err.message || 'Could not create group.');
    } finally {
      setCreatingGroup(false);
    }
  };

  const myInterestsLower = new Set((currentUser.interests || []).map((i) => i.toLowerCase()));

  const filteredConnections = candidates.filter((c) => {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      const matchesQuery =
        c.name.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q) ||
        (c.universityName || '').toLowerCase().includes(q) ||
        (c.todayMood || '').toLowerCase().includes(q) ||
        (c.sharedGroups || []).some((g) => g.toLowerCase().includes(q)) ||
        c.interests.some((i) => i.toLowerCase().includes(q));
      if (!matchesQuery) return false;
    }

    if (peerFilter === 'interests') {
      return c.interests.some((i) => myInterestsLower.has(i.toLowerCase()));
    }
    if (peerFilter === 'active_today') {
      return Boolean(c.todayMood || c.liveActivityTitle);
    }
    if (peerFilter === 'mutuals') {
      return (c.mutualCount ?? 0) > 0 || (c.sharedGroups?.length ?? 0) > 0;
    }
    return true;
  });

  const friendsList = filteredConnections.filter((c) => c.connectionStatus === 'connected');
  const incomingRequests = filteredConnections.filter(
    (c) => c.connectionStatus === 'pending_received'
  );
  const discoverPeers = filteredConnections.filter(
    (c) => c.connectionStatus === 'none' || c.connectionStatus === 'pending_sent'
  );
  const selectedFriends = candidates.filter((c) => selectedFriendIds.includes(c.id));

  const activeDatingCard = datingState.candidates[0] ?? null;

  return (
    <div className="max-w-5xl mx-auto space-y-8 animate-fade-in">
      {/* Mutual Match Celebration Modal */}
      {celebrationMatch &&
        createPortal(
          <div className="fixed inset-0 z-[80] bg-slate-900/75 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in">
            <div className="bg-white rounded-3xl border border-slate-200 max-w-sm w-full max-h-[88dvh] overflow-y-auto p-6 text-center space-y-5 animate-spring-pop shadow-2xl">
              <div className="h-16 w-16 mx-auto rounded-full bg-gradient-to-tr from-[#FF4D29] to-pink-500 text-white flex items-center justify-center shadow-lg animate-bounce">
                <Heart className="h-8 w-8 fill-current" />
              </div>

              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#FF4D29]">
                  Campus Romance Spark
                </span>
                <h2 className="font-display text-2xl font-bold text-slate-900 mt-1">
                  It&apos;s a Match!
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  You and <strong>{celebrationMatch.name}</strong> both liked each other.
                </p>
              </div>

              {/* Intersecting avatars */}
              <div className="flex items-center justify-center -space-x-3 py-1">
                <div className="p-1 bg-white rounded-full shadow-md">
                  <Avatar name={currentUser.name} src={currentUser.avatarUrl} size="lg" />
                </div>
                <div className="p-1 bg-white rounded-full shadow-md">
                  <Avatar name={celebrationMatch.name} src={celebrationMatch.avatarUrl} size="lg" />
                </div>
              </div>

              <p className="text-xs text-slate-500 italic bg-slate-50 p-3 rounded-2xl border border-slate-100">
                &ldquo;{celebrationMatch.datingBio}&rdquo;
              </p>

              <div className="space-y-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const m = celebrationMatch;
                    setCelebrationMatch(null);
                    onInviteToPlan(m.id, m.name, 'Nearby Cafe');
                  }}
                  className="w-full min-h-[48px] rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 press-scale shadow-md"
                >
                  <CalendarPlus className="h-4 w-4" />
                  <span>Ask out for Coffee ☕</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCelebrationMatch(null)}
                  className="w-full min-h-[46px] rounded-2xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs sm:text-sm font-semibold press-scale"
                >
                  Keep Swiping
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Unboxed People Header + Inline Privacy Control */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#FF4D29] mb-1">
              Local Crew &amp; Discovery
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              People &amp; Connections
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1 max-w-xl">
              See friends nearby, tap rings to form a squad group, find activity partners, or opt into discreet dating.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <span className="text-xs font-medium text-slate-500 inline-flex items-center gap-1">
              {currentUser.privacyVisibility === 'friends' ? (
                <Lock className="h-3.5 w-3.5 text-slate-600" />
              ) : (
                <Eye className="h-3.5 w-3.5 text-[#0D9488]" />
              )}
              <span>Visibility:</span>
            </span>
            <div
              role="group"
              aria-label="Who can see my daily vibe and discovery profile"
              className="inline-flex items-center gap-1 p-1 rounded-xl bg-white border border-slate-200/80"
            >
              {(
                [
                  { id: 'open', label: 'Open' },
                  { id: 'campus', label: 'Local Hub' },
                  { id: 'friends', label: 'Friends' },
                ] as const
              ).map((vis) => {
                const active = (currentUser.privacyVisibility || 'campus') === vis.id;
                return (
                  <button
                    key={vis.id}
                    type="button"
                    disabled={savingVisibility}
                    onClick={() => handleVisibilityChange(vis.id)}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-all press-scale ${
                      active
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {vis.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Editorial Underline Sub-Tabs */}
        <div className="flex items-center gap-6 border-b border-slate-200/80 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSubTab('connections')}
            className={`min-h-[44px] pb-3 text-sm font-semibold whitespace-nowrap border-b-2 transition-colors inline-flex items-center gap-1.5 ${
              subTab === 'connections'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <span>Friends</span>
            <span className="text-xs font-medium text-slate-400 tabular-nums">
              ({candidates.filter((c) => c.connectionStatus === 'connected').length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('partner')}
            className={`min-h-[44px] pb-3 text-sm font-semibold whitespace-nowrap border-b-2 transition-colors inline-flex items-center gap-1.5 ${
              subTab === 'partner'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <Users className="h-4 w-4 text-[#0D9488]" />
            <span>Find a Partner</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('dating')}
            className={`min-h-[44px] pb-3 text-sm font-semibold whitespace-nowrap border-b-2 transition-colors inline-flex items-center gap-1.5 ${
              subTab === 'dating'
                ? 'border-slate-900 text-slate-900'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            <Heart
              className={`h-4 w-4 ${
                datingState.optIn ? 'text-[#FF4D29] fill-[#FF4D29]' : 'text-[#FF4D29]'
              }`}
            />
            <span>Dating Deck</span>
          </button>
        </div>
      </section>

      {error && (
        <div role="alert" className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 animate-fade-in flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-red-500 hover:text-red-700">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {matchToast && !celebrationMatch && (
        <div className="rounded-2xl bg-teal-50 border border-teal-200 px-4 py-3 text-sm text-teal-900 font-medium flex items-center justify-between gap-2 animate-fade-in">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#0D9488] shrink-0" />
            <span>{matchToast}</span>
          </div>
          <button type="button" onClick={() => setMatchToast(null)} className="text-teal-600 hover:text-teal-800">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {loading ? (
        <CardGridSkeleton count={4} columns={2} />
      ) : subTab === 'partner' ? (
        <FindPartnerPanel
          currentUser={currentUser}
          onOpenChat={onOpenChat}
          onViewStudentProfile={onViewStudentProfile}
          onShowToast={(msg) => {
            if (onShowToast) onShowToast(msg);
            else setMatchToast(msg);
          }}
        />
      ) : subTab === 'connections' ? (
        <div className="space-y-6">
          {/* Unboxed Search + Discovery Filter Row */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <input
              type="text"
              aria-label="Search people by name, @username, mood, or interest"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search @username, vibe, neighborhood, or club..."
              className="w-full md:w-80 min-h-[44px] rounded-2xl border border-slate-200/90 bg-white px-4 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF4D29]/20"
            />

            <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
              <div className="flex items-center gap-1.5 py-0.5">
                {(
                  [
                    { id: 'all', label: 'Everyone' },
                    { id: 'interests', label: 'Shared interests' },
                    { id: 'active_today', label: 'Active today' },
                    { id: 'mutuals', label: 'Mutuals & circles' },
                  ] as const
                ).map((chip) => {
                  const active = peerFilter === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => setPeerFilter(chip.id)}
                      className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors press-scale ${
                        active
                          ? 'bg-slate-900 text-white'
                          : 'bg-white border border-slate-200/90 text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      {chip.label}
                    </button>
                  );
                })}
              </div>

              {selectedFriendIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedFriendIds([])}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 whitespace-nowrap press-scale ml-2"
                >
                  Clear ({selectedFriendIds.length})
                </button>
              )}
            </div>
          </div>

          {/* SECTION 1: Instagram-style Your Friends + Tap-to-Make-Group */}
          <section className="bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Your Friends ({friendsList.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Tap friend rings below to spin up a squad group instantly.
                </p>
              </div>
            </div>

            {friendsList.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                No matching friends yet — add people below.
              </p>
            ) : (
              <>
                {/* Instagram Stories-style Horizontal Avatar Ring Strip */}
                <div className="flex items-start gap-4 overflow-x-auto no-scrollbar py-1">
                  {friendsList.map((friend) => {
                    const picked = selectedFriendIds.includes(friend.id);
                    return (
                      <button
                        key={`ring-${friend.id}`}
                        type="button"
                        onClick={() => toggleFriendSelection(friend.id)}
                        className="flex flex-col items-center gap-1.5 shrink-0 w-[72px] group focus:outline-none press-scale"
                      >
                        <div
                          className={`relative p-0.5 rounded-full transition-all ${
                            picked
                              ? 'bg-gradient-to-tr from-[#FF4D29] via-amber-500 to-pink-500 scale-105 shadow-md'
                              : 'bg-slate-200 group-hover:bg-slate-300'
                          }`}
                        >
                          <div className="p-0.5 bg-white rounded-full">
                            <Avatar name={friend.name} src={friend.avatarUrl} size="md" />
                          </div>
                          {picked && (
                            <span className="absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-full bg-[#FF4D29] border-2 border-white text-white flex items-center justify-center">
                              <Check className="h-3 w-3" strokeWidth={3} />
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] font-semibold text-slate-900 truncate w-full text-center">
                          {friend.name.split(' ')[0]}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Inline Make-Group Tray when >= 1 friend is clicked */}
                {selectedFriends.length > 0 && (
                  <form
                    onSubmit={handleCreateGroupFromFriends}
                    className="rounded-2xl border border-slate-900 bg-slate-900 text-white p-4 space-y-3 animate-fade-in"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold">
                        Make a group with {selectedFriends.map((f) => f.name.split(' ')[0]).join(', ')}
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedFriends.map((f) => (
                          <button
                            key={`chip-${f.id}`}
                            type="button"
                            onClick={() => toggleFriendSelection(f.id)}
                            className="px-2 py-0.5 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-medium inline-flex items-center gap-1 press-scale"
                          >
                            <span>@{f.username}</span>
                            <X className="h-3 w-3" />
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                      <input
                        type="text"
                        required
                        aria-label="New friend group name"
                        value={quickGroupName}
                        onChange={(e) => setQuickGroupName(e.target.value)}
                        placeholder="Group name (e.g. Weekend Coffee Crew)"
                        className="sm:col-span-5 min-h-[40px] rounded-xl bg-white text-slate-900 px-3 text-xs font-medium focus:outline-none"
                      />
                      <input
                        type="text"
                        aria-label="Group vibe tagline"
                        value={quickGroupTagline}
                        onChange={(e) => setQuickGroupTagline(e.target.value)}
                        placeholder="Tagline (e.g. Uno + Iced Coffee)"
                        className="sm:col-span-4 min-h-[40px] rounded-xl bg-white/10 border border-white/20 text-white placeholder:text-slate-300 px-3 text-xs focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={creatingGroup}
                        className="sm:col-span-3 min-h-[40px] px-4 rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap press-scale"
                      >
                        {creatingGroup ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Users className="h-3.5 w-3.5" />
                        )}
                        <span>Create ({selectedFriends.length + 1})</span>
                      </button>
                    </div>
                  </form>
                )}

                {/* Friends List Rows */}
                <div className="divide-y divide-slate-100">
                  {friendsList.map((friend) => {
                    const picked = selectedFriendIds.includes(friend.id);
                    return (
                      <div
                        key={friend.id}
                        className={`py-3.5 px-3 -mx-3 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                          picked ? 'bg-[#FF4D29]/5' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-3.5 min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() =>
                              onViewStudentProfile
                                ? onViewStudentProfile(friend.id)
                                : toggleFriendSelection(friend.id)
                            }
                            aria-label={`View ${friend.name}'s profile`}
                            className="shrink-0 press-scale rounded-full"
                          >
                            <Avatar name={friend.name} src={friend.avatarUrl} size="md" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleFriendSelection(friend.id)}
                            className="min-w-0 flex-1 text-left press-scale"
                          >
                            <div className="flex items-center gap-1.5">
                              <p className="text-sm sm:text-base font-bold text-slate-900 truncate">
                                {friend.name}
                              </p>
                              <span className="text-xs font-medium text-[#0D9488] shrink-0">
                                · Friends
                              </span>
                              {friend.todayMood && (
                                <span className="text-xs font-semibold text-[#FF4D29] shrink-0">
                                  · {friend.todayMood}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 truncate">
                              @{friend.username} · {friend.batch}
                              {(friend.mutualCount ?? 0) > 0 ? ` · ${friend.mutualCount} mutual` : ''}
                              {friend.sharedGroups && friend.sharedGroups.length > 0
                                ? ` · ${friend.sharedGroups.slice(0, 2).join(', ')}`
                                : ''}
                            </p>
                            <p className="text-xs sm:text-sm text-slate-600 truncate mt-0.5">
                              {friend.liveActivityTitle
                                ? `Happening today: ${friend.liveActivityTitle}`
                                : friend.todayMoodNote || friend.bio}
                            </p>
                          </button>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => openDirectMessageWith(friend.id)}
                            className="flex-1 sm:flex-initial min-h-[46px] px-4 rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap press-scale shadow-xs"
                          >
                            <MessageCircle className="h-4 w-4" />
                            <span>Message</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => toggleFriendSelection(friend.id)}
                            className={`flex-1 sm:flex-initial min-h-[46px] px-3.5 rounded-2xl border text-xs sm:text-sm font-semibold whitespace-nowrap press-scale ${
                              picked
                                ? 'bg-slate-900 border-slate-900 text-white'
                                : 'bg-white border-slate-200 text-slate-700 hover:border-slate-900'
                            }`}
                          >
                            {picked ? 'Picked ✓' : 'Group'}
                          </button>

                          <button
                            type="button"
                            onClick={() => onInviteToPlan(friend.id, friend.name)}
                            className="min-h-[46px] px-3.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs sm:text-sm font-semibold hidden sm:inline-flex items-center gap-1.5 whitespace-nowrap press-scale"
                          >
                            <CalendarPlus className="h-4 w-4" />
                            <span>Plan</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>

          {/* SECTION 2: Incoming Friend Requests */}
          {incomingRequests.length > 0 && (
            <section className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-6 space-y-3">
              <h2 className="font-display text-base font-bold text-slate-900">
                Friend Requests ({incomingRequests.length})
              </h2>
              <div className="divide-y divide-slate-100">
                {incomingRequests.map((person) => (
                  <div
                    key={person.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => onViewStudentProfile?.(person.id)}
                      className="flex items-center gap-3 min-w-0 text-left group"
                    >
                      <Avatar name={person.name} src={person.avatarUrl} size="md" />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 group-hover:text-[#FF4D29] truncate">
                          {person.name}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          @{person.username} · {person.batch}
                        </p>
                      </div>
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === person.connectionId}
                        onClick={() => handleRespondConnection(person.connectionId!, 'accept')}
                        className="min-h-[46px] px-4 rounded-2xl bg-[#FF4D29] text-white text-xs sm:text-sm font-semibold press-scale"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        disabled={busyId === person.connectionId}
                        onClick={() => handleRespondConnection(person.connectionId!, 'decline')}
                        className="min-h-[46px] px-3.5 rounded-2xl border border-slate-200 text-xs sm:text-sm font-semibold text-slate-600 press-scale"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* SECTION 3: Suggested People Nearby */}
          {discoverPeers.length > 0 && (
            <section className="bg-white border border-slate-200 rounded-3xl p-4 sm:p-6 space-y-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Suggested for you nearby ({discoverPeers.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Connect with people who share your neighborhood or interests.
                </p>
              </div>
              <div className="divide-y divide-slate-100">
                {discoverPeers.map((person) => (
                  <div
                    key={person.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => onViewStudentProfile?.(person.id)}
                      className="flex items-center gap-3 min-w-0 text-left group"
                    >
                      <Avatar name={person.name} src={person.avatarUrl} size="md" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-sm font-bold text-slate-900 group-hover:text-[#FF4D29] truncate">
                            {person.name}
                          </p>
                          {person.todayMood && (
                            <span className="text-xs font-semibold text-[#FF4D29]">
                              · {person.todayMood}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 truncate">
                          @{person.username} · {person.batch}
                          {(person.mutualCount ?? 0) > 0 ? ` · ${person.mutualCount} mutual` : ''}
                          {person.sharedGroups && person.sharedGroups.length > 0
                            ? ` · ${person.sharedGroups.slice(0, 2).join(', ')}`
                            : ''}
                        </p>
                        <p className="text-xs text-slate-600 truncate mt-0.5">
                          {person.liveActivityTitle
                            ? `Active in: ${person.liveActivityTitle}`
                            : person.todayMoodNote ||
                              (person.interests.length > 0
                                ? `${person.bio} · ${person.interests.slice(0, 3).join(', ')}`
                                : person.bio)}
                        </p>
                      </div>
                    </button>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openDirectMessageWith(person.id)}
                        className="min-h-[46px] px-3.5 rounded-2xl border border-slate-200 bg-white hover:border-slate-900 text-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 press-scale"
                      >
                        <MessageCircle className="h-4 w-4 text-[#FF4D29]" />
                        <span className="hidden sm:inline">Message</span>
                      </button>
                      {person.connectionStatus === 'pending_sent' ? (
                        <span className="min-h-[46px] px-4 rounded-2xl bg-slate-100 text-slate-600 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5">
                          <Check className="h-4 w-4" />
                          <span>Requested</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === person.id}
                          onClick={() => handleConnect(person.id)}
                          className="min-h-[46px] px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 press-scale"
                        >
                          <UserPlus className="h-4 w-4" />
                          <span>Add friend</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : !datingState.optIn ? (
        /* Optional Dating Opt-In Gate — Balanced 2-Column Layout */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start animate-fade-in">
          <aside className="lg:col-span-5 bg-white border border-slate-200/90 rounded-[2.5rem] p-7 sm:p-8 space-y-6 shadow-sm">
            <div className="h-12 w-12 rounded-2xl bg-[#FF4D29]/10 text-[#FF4D29] flex items-center justify-center">
              <Heart className="h-6 w-6 fill-current" />
            </div>
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#FF4D29] uppercase tracking-wider">
                Optional &amp; Private
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-black text-slate-900 leading-tight">
                Socialise Dating
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Connect only with people who opt in too. Mutual likes unlock easy coffee walks, sunset strolls, or spontaneous dessert runs nearby.
              </p>
            </div>
            <div className="space-y-3 pt-3 border-t border-slate-100 text-xs sm:text-sm text-slate-700 font-medium">
              <p className="flex items-center gap-2.5">
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>Invisible unless you turn Dating Mode on</span>
              </p>
              <p className="flex items-center gap-2.5">
                <Sparkles className="h-4 w-4 text-[#FF4D29] shrink-0" />
                <span>Pause or rewind your swipe deck anytime</span>
              </p>
            </div>
          </aside>

          <section className="lg:col-span-7 bg-white border border-slate-200/80 rounded-3xl p-6 sm:p-7 space-y-5">
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900">
                Set your dating preferences
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Pick what you&apos;re looking for and an icebreaker prompt.
              </p>
            </div>

          <div className="space-y-4 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="dating-gender" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  I am a...
                </label>
                <select
                  id="dating-gender"
                  value={genderInput}
                  onChange={(e) => setGenderInput(e.target.value as any)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#FF4D29]/20"
                >
                  <option value="guy">Guy</option>
                  <option value="girl">Girl</option>
                  <option value="non_binary">Non-binary</option>
                  <option value="prefer_not_say">Prefer not to say</option>
                </select>
              </div>

              <div>
                <label htmlFor="dating-pref" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Interested in dating...
                </label>
                <select
                  id="dating-pref"
                  value={preferenceInput}
                  onChange={(e) => setPreferenceInput(e.target.value as any)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#FF4D29]/20"
                >
                  <option value="everyone">Everyone</option>
                  <option value="guys">Guys</option>
                  <option value="girls">Girls</option>
                  <option value="non_binary">Non-binary</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="dating-intent" className="block text-xs font-semibold text-slate-700 mb-1.5">
                What are you open to?
              </label>
              <select
                id="dating-intent"
                value={intentInput}
                onChange={(e) => setIntentInput(e.target.value as any)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#FF4D29]/20"
              >
                <option value="coffee_first">Coffee / campus walk first</option>
                <option value="open_to_see">Open to seeing where it goes</option>
                <option value="serious">Looking for something meaningful</option>
              </select>
            </div>

            <div>
              <label htmlFor="dating-bio" className="block text-xs font-semibold text-slate-700 mb-1.5">
                First-hangout icebreaker prompt
              </label>
              <textarea
                id="dating-bio"
                rows={3}
                value={bioInput}
                onChange={(e) => setBioInput(e.target.value)}
                placeholder="e.g. Down for iced pour-overs, sunset walks by the sports field, and losing horribly at Catan..."
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#FF4D29]/20"
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={campusOnlyInput}
                onChange={(e) => setCampusOnlyInput(e.target.checked)}
                className="h-4 w-4 accent-[#FF4D29]"
              />
              <span>Show people in my local area first ({currentUser.locationLocality || currentUser.locationCity || 'Nearby'})</span>
            </label>
          </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <button
                type="button"
                disabled={savingSettings}
                onClick={() => handleSaveDatingSettings(true)}
                className="min-h-[44px] px-6 rounded-2xl bg-[#FF4D29] text-white text-sm font-bold hover:bg-[#E63E1C] transition-all flex items-center gap-2 press-scale shadow-xs"
              >
                {savingSettings && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Turn On Dating Mode</span>
              </button>
            </div>
          </section>
        </div>
      ) : (
        /* Opted-in Dating Experience */
        <div className="space-y-6 animate-fade-in">
          {/* Sub-navigation inside Dating Mode */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDatingDeckTab('discover')}
                className={`min-h-[38px] px-4 rounded-xl text-xs font-bold transition-all press-scale ${
                  datingDeckTab === 'discover'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>Discover</span>
                <span className="ml-1.5 text-[11px] opacity-80 font-normal">
                  ({datingState.candidates.length})
                </span>
              </button>

              <button
                type="button"
                onClick={() => setDatingDeckTab('matches')}
                className={`min-h-[38px] px-4 rounded-xl text-xs font-bold transition-all press-scale flex items-center gap-1.5 ${
                  datingDeckTab === 'matches'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Heart className="h-3.5 w-3.5 text-[#FF4D29] fill-[#FF4D29]" />
                <span>Mutual Matches</span>
                <span className="ml-1 text-[11px] px-1.5 py-0.2 bg-[#FF4D29] text-white rounded-full font-mono">
                  {datingState.matches.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setDatingDeckTab('spots')}
                className={`min-h-[38px] px-4 rounded-xl text-xs font-bold transition-all press-scale hidden sm:flex items-center gap-1.5 ${
                  datingDeckTab === 'spots'
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <Compass className="h-3.5 w-3.5 text-amber-500" />
                <span>Date Spots</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResetSwipes}
                disabled={resettingSwipes}
                title="Reset passed & swiped profiles to start fresh"
                className="min-h-[36px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 press-scale"
              >
                {resettingSwipes ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5 text-[#FF4D29]" />}
                <span>Rewind swipes</span>
              </button>

              <button
                type="button"
                disabled={savingSettings}
                onClick={() => handleSaveDatingSettings(false)}
                className="min-h-[36px] px-3 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors press-scale"
              >
                Pause Dating
              </button>
            </div>
          </div>

          {/* DISCOVER TAB */}
          {datingDeckTab === 'discover' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Active Discovery Card Deck */}
              <div className="lg:col-span-7 space-y-4">
                <div className=" bg-white border border-slate-200 rounded-3xl p-6 sm:p-7 space-y-5 shadow-sm">
                  {!activeDatingCard ? (
                    <div className="py-12 text-center space-y-3">
                      <div className="h-14 w-14 rounded-full bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
                        <Users className="h-7 w-7" />
                      </div>
                      <h2 className="font-display text-xl font-bold text-slate-900">
                        You&apos;ve seen everyone in your current deck!
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
                        Check your <strong>{datingState.matches.length} mutual match{datingState.matches.length === 1 ? '' : 'es'}</strong> or rewind your passes to review profiles again.
                      </p>
                      <div className="pt-2 flex flex-wrap justify-center gap-2.5">
                        <button
                          type="button"
                          onClick={handleResetSwipes}
                          disabled={resettingSwipes}
                          className="min-h-[42px] px-5 rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs font-bold flex items-center gap-2 press-scale shadow-sm"
                        >
                          <RotateCcw className="h-4 w-4" />
                          <span>Rewind &amp; Review Deck</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDatingDeckTab('matches')}
                          className="min-h-[42px] px-5 rounded-xl border border-slate-200 text-slate-800 text-xs font-bold hover:bg-slate-50 press-scale"
                        >
                          View Matches ({datingState.matches.length})
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-5 animate-fade-in">
                      <div className="relative overflow-hidden rounded-2xl bg-slate-900 text-white p-4 sm:p-5 flex items-center justify-between gap-4">
                        <CampusTopoPattern className="absolute right-0 top-0 w-48 h-24 opacity-25 text-white" />
                        <div className="relative z-10 flex items-center gap-4 min-w-0">
                          <Avatar
                            name={activeDatingCard.name}
                            src={activeDatingCard.avatarUrl}
                            size="lg"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h2 className="font-display text-xl sm:text-2xl font-bold text-white truncate">
                                {activeDatingCard.name}
                              </h2>
                            </div>
                            <p className="text-xs text-slate-300 mt-0.5 truncate">
                              @{activeDatingCard.username} · {activeDatingCard.batch} · {activeDatingCard.universityName || 'Nearby'}
                            </p>
                            <p className="text-xs font-semibold text-[#FF6B4A] mt-1">
                              {INTENT_LABELS[activeDatingCard.datingIntent] || 'Coffee / walk first'}
                            </p>
                          </div>
                        </div>

                        <div className="relative z-10 shrink-0 text-center">
                          <MatchRingSVG
                            percent={Math.min(
                              98,
                              Math.max(
                                72,
                                68 + activeDatingCard.sharedInterests.length * 10
                              )
                            )}
                          />
                          <p className="text-[10px] text-slate-300 mt-0.5">Vibe match</p>
                        </div>
                      </div>

                      {/* Prompt bubble */}
                      <div className="rounded-2xl bg-[#F8F9FA] border border-slate-200 p-4 space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          First-hangout vibe
                        </span>
                        <p className="text-sm text-slate-800 leading-relaxed font-medium">
                          &ldquo;{activeDatingCard.datingBio}&rdquo;
                        </p>
                      </div>

                      {/* Shared interests */}
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                          Interests &amp; Vibes
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {activeDatingCard.interests.map((tag) => {
                            const isShared = activeDatingCard.sharedInterests.includes(tag);
                            return (
                              <span
                                key={tag}
                                className={`text-xs px-2.5 py-1 rounded-xl font-medium ${
                                  isShared
                                    ? 'bg-[#FF4D29]/10 text-[#FF4D29] border border-[#FF4D29]/20 font-semibold'
                                    : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {isShared ? `★ ${tag}` : tag}
                              </span>
                            );
                          })}
                        </div>
                      </div>

                      {/* Swipe Action Buttons */}
                      <div className="grid grid-cols-3 gap-3 pt-3 border-t border-slate-100">
                        <button
                          type="button"
                          disabled={busyId === activeDatingCard.id}
                          onClick={() => handleSwipe(activeDatingCard, 'pass')}
                          className="min-h-[48px] rounded-2xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-bold flex items-center justify-center gap-2 press-scale transition-all"
                        >
                          <X className="h-4 w-4" />
                          <span>Pass</span>
                        </button>

                        <button
                          type="button"
                          disabled={busyId === activeDatingCard.id}
                          onClick={() => handleSwipe(activeDatingCard, 'like')}
                          className="min-h-[48px] rounded-2xl bg-[#FF4D29] text-white hover:bg-[#E63E1C] text-xs font-bold flex items-center justify-center gap-2 press-scale shadow-md transition-all"
                        >
                          <Heart className="h-4 w-4 fill-current" />
                          <span>Like</span>
                        </button>

                        <button
                          type="button"
                          disabled={busyId === activeDatingCard.id}
                          onClick={() => handleSwipe(activeDatingCard, 'super_like')}
                          className="min-h-[48px] rounded-2xl bg-slate-900 text-white hover:bg-slate-800 text-xs font-bold flex items-center justify-center gap-2 press-scale shadow-md transition-all"
                        >
                          <Zap className="h-4 w-4 text-amber-400 fill-current" />
                          <span>Wave (2 cr)</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Mutual Matches Quick Preview Sidebar */}
              <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-3xl p-6 space-y-4 shadow-sm">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      Mutual Matches ({datingState.matches.length})
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Ready to ask out on a campus coffee walk.
                    </p>
                  </div>
                  {datingState.matches.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setDatingDeckTab('matches')}
                      className="text-xs font-semibold text-[#FF4D29] hover:underline"
                    >
                      View all
                    </button>
                  )}
                </div>

                {datingState.matches.length === 0 ? (
                  <div className="py-8 text-center space-y-2 bg-slate-50 rounded-2xl border border-slate-100 p-4">
                    <Heart className="h-6 w-6 text-slate-300 mx-auto" />
                    <p className="text-xs font-semibold text-slate-700">No mutual matches yet</p>
                    <p className="text-[11px] text-slate-500">
                      Tap Like on peers in the deck to spark a match.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {datingState.matches.slice(0, 3).map((m) => (
                      <div
                        key={m.id}
                        className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar name={m.name} src={m.avatarUrl} size="md" />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 truncate">{m.name}</p>
                            <p className="text-xs text-slate-500 truncate">
                              @{m.username} · {m.batch}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onInviteToPlan(m.id, m.name, 'Nearby Cafe')}
                          className="min-h-[38px] px-3 rounded-xl bg-slate-900 text-white text-xs font-bold shrink-0 flex items-center gap-1.5 press-scale"
                        >
                          <CalendarPlus className="h-3.5 w-3.5" />
                          <span>Ask out</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* Date Spot Idea Teaser */}
                <div className="pt-3 border-t border-slate-100">
                  <div className="rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-200/60 p-4 space-y-2">
                    <div className="flex items-center gap-2 text-amber-900 font-bold text-xs">
                      <Sparkles className="h-4 w-4 text-amber-600" />
                      <span>Local First-Date Ideas</span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      Iced lattes at a cozy corner cafe, golden hour park walks, or late-night dessert spots.
                    </p>
                    <button
                      type="button"
                      onClick={() => setDatingDeckTab('spots')}
                      className="text-xs font-bold text-[#FF4D29] hover:underline inline-flex items-center gap-1"
                    >
                      <span>Explore 5 curated date spots</span>
                      <span>→</span>
                    </button>
                  </div>
                </div>
              </aside>
            </div>
          )}

          {/* MUTUAL MATCHES TAB */}
          {datingDeckTab === 'matches' && (
            <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-7 space-y-5 animate-fade-in shadow-sm">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900">
                    Mutual Matches ({datingState.matches.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Both of you swiped right! Invite them for coffee, a sunset stroll, or street food nearby.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDatingDeckTab('discover')}
                  className="min-h-[36px] px-4 rounded-xl border border-slate-200 text-xs font-semibold hover:bg-slate-50 press-scale"
                >
                  ← Back to Deck
                </button>
              </div>

              {datingState.matches.length === 0 ? (
                <div className="py-12 text-center space-y-3 bg-slate-50 rounded-2xl border border-slate-100">
                  <Heart className="h-8 w-8 text-slate-300 mx-auto" />
                  <p className="font-display text-base font-bold text-slate-800">
                    No mutual matches yet
                  </p>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    Head back to Discover and like students you would grab a campus coffee with!
                  </p>
                  <button
                    type="button"
                    onClick={() => setDatingDeckTab('discover')}
                    className="min-h-[40px] px-5 rounded-xl bg-[#FF4D29] text-white text-xs font-bold press-scale"
                  >
                    Go to Discover
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {datingState.matches.map((m) => (
                    <div
                      key={m.id}
                      className=" rounded-3xl border border-slate-200 p-5 space-y-4 hover:shadow-md transition-shadow bg-white"
                    >
                      <div className="flex items-start gap-3.5">
                        <Avatar name={m.name} src={m.avatarUrl} size="lg" />
                        <div className="min-w-0 flex-1">
                          <h3 className="font-display text-lg font-bold text-slate-900 truncate">
                            {m.name}
                          </h3>
                          <p className="text-xs text-slate-500">
                            @{m.username} · {m.batch}
                          </p>
                          <p className="mt-1 text-xs font-semibold text-[#0D9488]">
                            {INTENT_LABELS[m.datingIntent] || 'Coffee first'}
                          </p>
                        </div>
                      </div>

                      <div className="bg-[#F8F9FA] rounded-2xl p-3 border border-slate-100">
                        <p className="text-xs text-slate-700 italic">
                          &ldquo;{m.datingBio}&rdquo;
                        </p>
                      </div>

                      <div className="flex flex-wrap gap-1">
                        {m.interests.slice(0, 4).map((i) => (
                          <span key={i} className="text-[11px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-lg">
                            {i}
                          </span>
                        ))}
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openDirectMessageWith(m.id)}
                          className="min-h-[46px] px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 press-scale"
                        >
                          <MessageCircle className="h-4 w-4 text-[#FF6B4A]" />
                          <span>Message</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onInviteToPlan(m.id, m.name, 'Nearby Cafe')}
                          className="flex-1 min-h-[46px] px-4 rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 press-scale shadow-sm"
                        >
                          <CalendarPlus className="h-4 w-4" />
                          <span>Coffee Date ☕</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* CURATED DATE SPOTS TAB */}
          {datingDeckTab === 'spots' && (
            <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-7 space-y-5 animate-fade-in shadow-sm">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900">
                    Curated Low-Pressure Date Spots
                  </h2>
                  <p className="text-xs text-slate-500">
                    Easy, relaxed hangout formats great for first conversations.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDatingDeckTab('discover')}
                  className="min-h-[36px] px-4 rounded-xl border border-slate-200 text-xs font-semibold hover:bg-slate-50 press-scale"
                >
                  ← Back to Deck
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {(datingState.curatedDateSpots || []).map((spot) => (
                  <div
                    key={spot.id}
                    className=" rounded-3xl border border-slate-200 p-5 space-y-3 hover:border-slate-900 transition-all flex flex-col justify-between"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#FF4D29]">
                          {spot.category}
                        </span>
                        <span className="font-semibold text-slate-500 tabular-nums">
                          {spot.budget}
                        </span>
                      </div>
                      <h3 className="font-display text-base font-bold text-slate-900">
                        {spot.title}
                      </h3>
                      <p className="text-xs text-slate-500 flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        <span>{spot.location}</span>
                      </p>
                      <p className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                        {spot.vibe}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (datingState.matches.length > 0) {
                          const m = datingState.matches[0];
                          onInviteToPlan(m.id, m.name, spot.location);
                        } else {
                          setError('Connect with a mutual match first before booking a spot!');
                        }
                      }}
                      className="min-h-[40px] w-full rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 press-scale"
                    >
                      <CalendarPlus className="h-3.5 w-3.5" />
                      <span>Invite Match Here</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
