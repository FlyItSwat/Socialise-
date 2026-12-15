import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  BarChart2,
  BellRing,
  BookmarkPlus,
  CalendarPlus,
  Camera,
  Check,
  Clock,
  Dices,
  Gamepad2,
  Image as ImageIcon,
  Loader2,
  Lock,
  MapPin,
  MessageSquare,
  Plus,
  Send,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { apiFetch, readAndResizeImageFile } from '../lib/api.ts';
import {
  ACTIVITY_CATEGORIES,
  COLLECTIVE_MOODS,
  CuratedSuggestion,
  GROUP_ACCENT_COLORS,
  GROUP_COVER_PRESETS,
  INTERESTS,
} from '../shared/constants.ts';
import {
  ConnectionCandidate,
  GroupItem,
  GroupMemberItem,
  GroupMemoriesBundle,
  MemoryItem,
  PollItem,
  SquadChemistrySummary,
  StudentSummary,
  UserProfile,
} from '../types.ts';
import { filterActivitiesForGroupTab } from '../utils/discoverFeeds.ts';
import { filterToAcceptedFriends, getAcceptedFriendIdSet } from '../utils/friendsGuard.ts';
import { getMealCallContext } from '../utils/campusHelpers.ts';
import { Avatar, SafeImage } from './BrandMark.tsx';
import { MemoryDetailModal } from './MemoryDetailModal.tsx';

interface GroupSpaceViewProps {
  group: GroupItem;
  allGroups?: GroupItem[];
  onSwitchGroup?: (groupId: number) => void;
  currentUser: UserProfile;
  students: StudentSummary[];
  connections?: ConnectionCandidate[];
  groupMemoryBundle: GroupMemoriesBundle | null;
  onBack: () => void;
  onRefresh: () => Promise<void>;
  onOpenActivity: (activityId: number) => void;
  onCreatePlanInGroup: (groupId: number, suggestion?: CuratedSuggestion) => void;
  onRunGroupEngine: (groupId: number) => void;
  onQuickDecideGroup?: (groupId: number) => void;
  onPlayGroupGame?: (groupId: number) => void;
  onOpenMealCall?: (groupId: number) => void;
}

type GroupTab = 'overview' | 'chat' | 'plans' | 'memories' | 'members';
type GroupPlanSubTab = 'upcoming' | 'polls' | 'completed' | 'cancelled';

export function GroupSpaceView({
  group,
  allGroups = [],
  onSwitchGroup,
  currentUser,
  students,
  connections = [],
  groupMemoryBundle,
  onBack,
  onRefresh,
  onOpenActivity,
  onCreatePlanInGroup,
  onRunGroupEngine,
  onQuickDecideGroup,
  onPlayGroupGame,
  onOpenMealCall,
}: GroupSpaceViewProps) {
  const [activeTab, setActiveTab] = useState<GroupTab>('overview');
  const [planSubTab, setPlanSubTab] = useState<GroupPlanSubTab>('upcoming');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Saved ideas state
  const [showAddIdea, setShowAddIdea] = useState(false);
  const [ideaTitle, setIdeaTitle] = useState('');
  const [ideaCategory, setIdeaCategory] = useState<string>('Food');
  const [ideaNote, setIdeaNote] = useState('');

  // Inline poll builder (used in Overview / Plans / Chat)
  const [showNewPoll, setShowNewPoll] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptionsInput, setPollOptionsInput] = useState<string[]>(['', '']);

  // Chat state
  const [msgText, setMsgText] = useState('');
  const [showSharePlan, setShowSharePlan] = useState(false);

  // Members & profile preview
  const [inviteUserId, setInviteUserId] = useState('');
  const [previewMember, setPreviewMember] = useState<GroupMemberItem | null>(null);

  // Memories modal
  const [selectedMemoryId, setSelectedMemoryId] = useState<number | null>(null);

  // Settings & confirm dialogs
  const [showSettings, setShowSettings] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'leave' | 'delete' | null>(null);
  const [editName, setEditName] = useState(group.name);
  const [editTagline, setEditTagline] = useState(group.tagline || '');
  const [editDesc, setEditDesc] = useState(group.description || '');
  const [editType, setEditType] = useState<'private' | 'open' | 'temporary'>(group.groupType);
  const [editJoinPolicy, setEditJoinPolicy] = useState<'direct' | 'approval'>(group.joinPolicy);
  const [editAccent, setEditAccent] = useState(group.accentColor || '#FF4D29');
  const [editCoverUrl, setEditCoverUrl] = useState(group.coverUrl || GROUP_COVER_PRESETS[0].url);
  const [editCoverDataUrl, setEditCoverDataUrl] = useState<string | null>(null);
  const [editAvatarDataUrl, setEditAvatarDataUrl] = useState<string | null>(null);
  const [editInterests, setEditInterests] = useState<string[]>(group.sharedInterests || []);

  // Member per-group preferences (default mood + mute notifications)
  const [prefMood, setPrefMood] = useState<string>(group.defaultMood || 'social');
  const [prefMuted, setPrefMuted] = useState<boolean>(Boolean(group.mutedNotifications));
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [chemistry, setChemistry] = useState<SquadChemistrySummary | null>(null);

  const isAdmin = group.myRole === 'admin';
  const accent = group.accentColor || '#FF4D29';

  useEffect(() => {
    let active = true;
    apiFetch<{ chemistry: SquadChemistrySummary }>(`/api/squads/${group.id}/chemistry`)
      .then((res) => {
        if (active) setChemistry(res.chemistry);
      })
      .catch(() => {
        if (active) setChemistry(null);
      });
    return () => {
      active = false;
    };
  }, [group.id, group.activities.length, group.members.length]);

  useEffect(() => {
    setEditName(group.name);
    setEditTagline(group.tagline || '');
    setEditDesc(group.description || '');
    setEditType(group.groupType);
    setEditJoinPolicy(group.joinPolicy);
    setEditAccent(group.accentColor || '#FF4D29');
    setEditCoverUrl(group.coverUrl || GROUP_COVER_PRESETS[0].url);
    setEditInterests(group.sharedInterests || []);
    setPrefMood(group.defaultMood || 'social');
    setPrefMuted(Boolean(group.mutedNotifications));
  }, [group]);

  // Mark group chat read when opening the Chat tab
  useEffect(() => {
    if (activeTab === 'chat' && group.unreadCount > 0) {
      apiFetch(`/api/groups/${group.id}/read`, { method: 'POST', body: JSON.stringify({}) })
        .then(() => onRefresh())
        .catch(() => {});
    }
  }, [activeTab, group.id, group.unreadCount, onRefresh]);

  const upcomingPlans = useMemo(
    () => filterActivitiesForGroupTab(group.activities, 'upcoming'),
    [group.activities]
  );
  const completedPlans = useMemo(
    () => filterActivitiesForGroupTab(group.activities, 'completed'),
    [group.activities]
  );
  const cancelledPlans = useMemo(
    () => filterActivitiesForGroupTab(group.activities, 'cancelled'),
    [group.activities]
  );
  const pendingPolls = useMemo(
    () => group.groupPolls.filter((p) => !p.isConfirmed),
    [group.groupPolls]
  );

  const nonMemberStudents = useMemo(
    () =>
      filterToAcceptedFriends(
        students.filter((s) => !group.members.some((m) => m.userId === s.id)),
        getAcceptedFriendIdSet(connections)
      ),
    [students, connections, group.members]
  );

  const memoriesList = groupMemoryBundle?.memories ?? [];
  const selectedMemory: MemoryItem | null = useMemo(
    () => memoriesList.find((m) => m.id === selectedMemoryId) || null,
    [memoriesList, selectedMemoryId]
  );

  const handleVotePoll = async (pollId: number, optionId: number) => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/polls/${pollId}/vote`, {
        method: 'POST',
        body: JSON.stringify({ optionId }),
      });
      await onRefresh();
    } catch (err: any) {
      setError(err.message || 'Could not record vote.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmPoll = async (pollId: number, optionId: number) => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/polls/${pollId}/confirm`, {
        method: 'POST',
        body: JSON.stringify({ optionId }),
      });
      setFeedback('Poll decision confirmed for the group.');
      await onRefresh();
    } catch (err: any) {
      setError(err.message || 'Could not confirm choice.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateGroupPoll = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOptions = pollOptionsInput.map((o) => o.trim()).filter(Boolean);
    if (pollQuestion.trim().length < 3 || cleanOptions.length < 2) {
      setError('Enter a poll question and at least 2 options.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/groups/${group.id}/polls`, {
        method: 'POST',
        body: JSON.stringify({
          question: pollQuestion.trim(),
          options: cleanOptions,
          shareToChat: true,
        }),
      });
      setPollQuestion('');
      setPollOptionsInput(['', '']);
      setShowNewPoll(false);
      setFeedback('Group poll created and shared in chat.');
      await onRefresh();
    } catch (err: any) {
      setError(err.message || 'Could not create poll.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddIdea = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ideaTitle.trim().length < 2) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/groups/${group.id}/ideas`, {
        method: 'POST',
        body: JSON.stringify({
          title: ideaTitle.trim(),
          category: ideaCategory,
          note: ideaNote.trim(),
        }),
      });
      setIdeaTitle('');
      setIdeaNote('');
      setShowAddIdea(false);
      await onRefresh();
    } catch (err: any) {
      setError(err.message || 'Could not save idea.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveIdea = async (ideaId: string) => {
    setBusy(true);
    try {
      await apiFetch(`/api/groups/${group.id}/ideas`, {
        method: 'POST',
        body: JSON.stringify({ action: 'remove', ideaId }),
      });
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleSendTextMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgText.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/groups/${group.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content: msgText.trim(), messageType: 'text' }),
      });
      setMsgText('');
      await onRefresh();
    } catch (err: any) {
      setError(err.message || 'Could not send message.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendChatPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const imageDataUrl = await readAndResizeImageFile(file, 1280, 0.82);
      await apiFetch(`/api/groups/${group.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          content: msgText.trim() || 'Shared a photo in chat',
          messageType: 'photo',
          imageDataUrl,
        }),
      });
      setMsgText('');
      await onRefresh();
    } catch (err: any) {
      setError(err.message || 'Could not share photo.');
    } finally {
      setBusy(false);
    }
  };

  const handleSharePlanInChat = async (activityId: number, activityTitle: string) => {
    setBusy(true);
    try {
      await apiFetch(`/api/groups/${group.id}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          content: `Check out "${activityTitle}"`,
          messageType: 'plan_link',
          linkedActivityId: activityId,
        }),
      });
      setShowSharePlan(false);
      await onRefresh();
    } catch (err: any) {
      setError(err.message || 'Could not share plan.');
    } finally {
      setBusy(false);
    }
  };

  const handleInviteMember = async () => {
    if (!inviteUserId) return;
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/groups/${group.id}/members`, {
        method: 'POST',
        body: JSON.stringify({ userId: Number(inviteUserId), mode: 'invite' }),
      });
      setInviteUserId('');
      setFeedback('Invitation sent.');
      await onRefresh();
    } catch (err: any) {
      setError(err.message || 'Could not invite student.');
    } finally {
      setBusy(false);
    }
  };

  const handleManageMember = async (
    targetUserId: number,
    action: 'approve_request' | 'decline_request' | 'promote' | 'demote' | 'remove'
  ) => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/groups/${group.id}/members/${targetUserId}/manage`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      await onRefresh();
    } catch (err: any) {
      setError(err.message || 'Could not update member.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveMemberPrefs = async (nextMood: string, nextMuted: boolean) => {
    setPrefMood(nextMood);
    setPrefMuted(nextMuted);
    setSavingPrefs(true);
    setError(null);
    try {
      await apiFetch(`/api/groups/${group.id}/preferences`, {
        method: 'PATCH',
        body: JSON.stringify({
          defaultMood: nextMood,
          mutedNotifications: nextMuted,
        }),
      });
      setFeedback('Updated your group mood & notification settings.');
      await onRefresh();
    } catch (err: any) {
      setError(err.message || 'Could not save preferences.');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/api/groups/${group.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName,
          tagline: editTagline,
          description: editDesc,
          groupType: editType,
          joinPolicy: editJoinPolicy,
          accentColor: editAccent,
          coverUrl: editCoverUrl,
          sharedInterests: editInterests,
          ...(editCoverDataUrl ? { coverDataUrl: editCoverDataUrl } : {}),
          ...(editAvatarDataUrl ? { avatarDataUrl: editAvatarDataUrl } : {}),
        }),
      });
      setEditCoverDataUrl(null);
      setEditAvatarDataUrl(null);
      setShowSettings(false);
      setFeedback('Group identity & settings updated.');
      await onRefresh();
    } catch (err: any) {
      setError(err.message || 'Could not update group settings.');
    } finally {
      setBusy(false);
    }
  };

  const handleLeaveOrDelete = async () => {
    if (!confirmAction) return;
    setBusy(true);
    setError(null);
    try {
      if (confirmAction === 'leave') {
        await apiFetch(`/api/groups/${group.id}/leave`, {
          method: 'POST',
          body: JSON.stringify({}),
        });
      } else {
        await apiFetch(`/api/groups/${group.id}`, { method: 'DELETE' });
      }
      setConfirmAction(null);
      setShowSettings(false);
      await onRefresh();
      onBack();
    } catch (err: any) {
      setError(err.message || `Could not ${confirmAction} group.`);
      setConfirmAction(null);
    } finally {
      setBusy(false);
    }
  };

  const renderPollCard = (poll: PollItem) => {
    const canConfirm = isAdmin || poll.creatorId === currentUser.id;
    return (
      <div
        key={poll.id}
        className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-sm font-bold text-slate-900">{poll.question}</p>
            <p className="text-xs text-slate-500 tabular-nums mt-0.5">
              {poll.totalVotes} {poll.totalVotes === 1 ? 'vote' : 'votes'}
              {poll.isConfirmed ? ' · Choice locked' : ' · Tap an option to vote'}
            </p>
          </div>
          {poll.isConfirmed && (
            <span className="text-xs font-semibold text-teal-700 inline-flex items-center gap-1 shrink-0">
              <Check className="h-3.5 w-3.5" />
              <span>Confirmed</span>
            </span>
          )}
        </div>

        <div className="space-y-2">
          {poll.options.map((opt) => {
            const pct =
              poll.totalVotes > 0 ? Math.round((opt.voteCount / poll.totalVotes) * 100) : 0;
            const selected = poll.myVoteOptionId === opt.id;
            const confirmed = poll.isConfirmed && poll.confirmedOptionId === opt.id;

            return (
              <div key={opt.id} className="space-y-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={poll.isConfirmed || busy}
                    onClick={() => handleVotePoll(poll.id, opt.id)}
                    className={`relative flex-1 min-h-[40px] px-3.5 py-2 rounded-xl border text-left text-xs font-medium overflow-hidden transition-colors flex items-center justify-between gap-2 ${
                      confirmed
                        ? 'border-teal-600 bg-teal-50 text-teal-950 font-semibold'
                        : selected
                        ? 'border-slate-900 bg-slate-900/5 text-slate-900 font-semibold'
                        : 'border-slate-200 bg-[#F8F9FA] text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <span
                      className="absolute inset-y-0 left-0 bg-slate-900/5 transition-all pointer-events-none"
                      style={{ width: `${pct}%` }}
                      aria-hidden="true"
                    />
                    <span className="relative flex items-center gap-1.5">
                      {selected && <Check className="h-3.5 w-3.5 text-[#FF4D29] shrink-0" />}
                      <span>{opt.label}</span>
                    </span>
                    <span className="relative tabular-nums text-slate-600 shrink-0">
                      {opt.voteCount} ({pct}%)
                    </span>
                  </button>

                  {!poll.isConfirmed && canConfirm && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleConfirmPoll(poll.id, opt.id)}
                      className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 hover:border-slate-900 text-[11px] font-semibold text-slate-700 hover:text-slate-900 whitespace-nowrap shrink-0"
                    >
                      Lock
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const groupVisibilityLabel =
    group.groupType === 'private'
      ? 'Private circle'
      : group.groupType === 'temporary'
      ? 'Temporary squad'
      : group.joinPolicy === 'approval'
      ? 'Open · Approval required'
      : 'Open community';

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Back Row + Quick Group Switcher Strip */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] sm:min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 shrink-0"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>All groups</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={savingPrefs}
              onClick={() => handleSaveMemberPrefs(prefMood, !prefMuted)}
              aria-label={prefMuted ? 'Unmute group notifications' : 'Mute group notifications'}
              className={`min-h-[44px] sm:min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                prefMuted
                  ? 'border-amber-300 bg-amber-50 text-amber-900'
                  : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
              }`}
            >
              {prefMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              <span className="hidden sm:inline">{prefMuted ? 'Muted' : 'Alerts on'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSettings(true)}
              aria-label="Group settings"
              className="min-h-[44px] sm:min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5"
            >
              <Settings className="h-4 w-4" />
              <span>Settings</span>
            </button>
          </div>
        </div>

        {allGroups.length > 1 && onSwitchGroup && (
          <div
            role="navigation"
            aria-label="Switch active group"
            className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5"
          >
            {allGroups.map((g) => {
              const isCurrent = g.id === group.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onSwitchGroup(g.id)}
                  className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                    isCurrent
                      ? 'bg-slate-900 border-slate-900 text-white shadow-xs'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: g.accentColor || '#FF4D29' }}
                    aria-hidden="true"
                  />
                  <span>{g.name}</span>
                  {g.unreadCount > 0 && !isCurrent && (
                    <span className="px-1.5 py-0.2 rounded-full bg-[#FF4D29] text-white text-[10px] font-bold tabular-nums">
                      {g.unreadCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Prominent Group Identity Header */}
      <section className="bg-white border border-slate-200 rounded-3xl overflow-hidden">
        <div className="relative h-28 sm:h-48 bg-slate-900 overflow-hidden">
          <SafeImage
            src={group.coverUrl || GROUP_COVER_PRESETS[0].url}
            alt={group.name}
            className="w-full h-full object-cover"
            fallbackTitle={group.name}
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent"
            aria-hidden="true"
          />
          <div
            className="absolute inset-x-0 top-0 h-1.5"
            style={{ backgroundColor: accent }}
            aria-hidden="true"
          />
        </div>

        <div className="px-4 sm:px-7 pb-4 sm:pb-6 pt-3 sm:pt-4 flex flex-col md:flex-row md:items-end md:justify-between gap-3.5 sm:gap-4">
          <div className="flex items-end gap-3 sm:gap-4 min-w-0">
            <div
              className="-mt-9 sm:-mt-14 relative z-10 h-16 w-16 sm:h-20 sm:w-20 rounded-2xl border-4 border-white shadow-md overflow-hidden bg-slate-900 shrink-0 flex items-center justify-center text-white font-display text-xl sm:text-2xl font-bold"
              style={{ backgroundColor: group.avatarUrl ? undefined : accent }}
            >
              {group.avatarUrl ? (
                <SafeImage
                  src={group.avatarUrl}
                  alt={group.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>
                  {group.name
                    .split(' ')
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((w) => w[0]?.toUpperCase())
                    .join('')}
                </span>
              )}
            </div>

            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500 tabular-nums truncate">
                {groupVisibilityLabel}
                <span aria-hidden="true"> · </span>
                {group.members.length} {group.members.length === 1 ? 'member' : 'members'}
              </p>
              <h1 className="font-display text-xl sm:text-3xl font-bold text-slate-900 leading-tight truncate">
                {group.name}
              </h1>
              {group.tagline && (
                <p className="text-xs sm:text-sm font-medium text-slate-700 mt-0.5 line-clamp-1">
                  {group.tagline}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 w-full md:w-auto shrink-0">
            <button
              type="button"
              onClick={() => (onQuickDecideGroup ? onQuickDecideGroup(group.id) : onRunGroupEngine(group.id))}
              className="min-h-[44px] sm:min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap press-scale"
            >
              <Dices className="h-3.5 w-3.5 text-[#FF7A59]" />
              <span>Decide with squad</span>
            </button>
            {onOpenMealCall && (
              <button
                type="button"
                onClick={() => onOpenMealCall(group.id)}
                className="min-h-[44px] sm:min-h-[40px] px-3 sm:px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-bold text-amber-950 inline-flex items-center justify-center gap-1.5 whitespace-nowrap press-scale"
              >
                <BellRing className="h-3.5 w-3.5 text-[#FF4D29]" />
                <span>Call for {getMealCallContext().shortLabel}</span>
              </button>
            )}
            {onPlayGroupGame && (
              <button
                type="button"
                onClick={() => onPlayGroupGame(group.id)}
                className="min-h-[44px] sm:min-h-[40px] px-3 sm:px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:border-slate-900 text-xs font-semibold text-slate-900 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Gamepad2 className="h-3.5 w-3.5 text-[#FF4D29]" />
                <span>Play game</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onCreatePlanInGroup(group.id)}
              style={{ backgroundColor: accent }}
              className="min-h-[44px] sm:min-h-[40px] px-3.5 sm:px-4 py-2 rounded-xl text-white text-xs font-semibold hover:opacity-95 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>New plan</span>
            </button>
          </div>
        </div>

        {/* 5 Navigation Tabs */}
        <div
          role="tablist"
          aria-label="Group navigation tabs"
          className="px-3.5 sm:px-7 border-t border-slate-100 flex items-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar"
        >
          {[
            { id: 'overview', label: 'Overview' },
            {
              id: 'chat',
              label: group.unreadCount > 0 ? `Chat (${group.unreadCount})` : 'Chat',
            },
            { id: 'plans', label: `Plans (${group.activities.length})` },
            { id: 'memories', label: `Memories (${memoriesList.length})` },
            {
              id: 'members',
              label:
                group.pendingRequests.length > 0
                  ? `Members (${group.members.length} · ${group.pendingRequests.length} req)`
                  : `Members (${group.members.length})`,
            },
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id as GroupTab)}
                style={active ? { borderColor: accent } : undefined}
                className={`min-h-[46px] px-3 sm:px-4 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-slate-900'
                    : 'border-transparent text-slate-500 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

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

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 columns */}
          <div className="lg:col-span-7 space-y-6">
            {/* Group Vibe & Description */}
            <section className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">About this group</h2>
                  <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                    {group.description || 'A dedicated space for plans, polls, chat, and shared memories.'}
                  </p>
                </div>
              </div>

              {group.sharedInterests && group.sharedInterests.length > 0 && (
                <div className="pt-3 border-t border-slate-100">
                  <p className="text-xs font-semibold text-slate-500 mb-1">Shared interests</p>
                  <p className="text-sm font-medium text-slate-800">
                    {group.sharedInterests.join(' · ')}
                  </p>
                </div>
              )}

              {/* Squad Mood Check-in Layer */}
              <div className="pt-4 border-t border-slate-100 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    What&apos;s everyone&apos;s vibe today?
                  </p>
                  <span className="text-[11px] font-semibold text-slate-500">
                    Tuned into AI plans
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  {group.members
                    .filter((m) => m.status === 'active')
                    .map((m) => (
                      <div
                        key={m.userId}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F8F9FA] px-2.5 py-1.5 text-xs"
                      >
                        <Avatar name={m.name} src={m.avatarUrl} size="xs" />
                        <span className="font-semibold text-slate-900">
                          {m.userId === currentUser.id ? 'You' : m.name.split(' ')[0]}
                        </span>
                        <span className="text-slate-500 font-medium">
                          {m.todayMood || 'Ready'}
                        </span>
                      </div>
                    ))}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: 'Hungry', label: 'Hungry' },
                    { id: 'Social', label: 'Social' },
                    { id: 'Chill', label: 'Chill' },
                    { id: 'Active', label: 'Active' },
                    { id: 'Creative', label: 'Creative' },
                  ].map((vibeOpt) => {
                    const myMember = group.members.find((m) => m.userId === currentUser.id);
                    const isMine = myMember?.todayMood?.toLowerCase() === vibeOpt.id.toLowerCase();
                    return (
                      <button
                        key={vibeOpt.id}
                        type="button"
                        disabled={savingPrefs}
                        onClick={async () => {
                          setSavingPrefs(true);
                          try {
                            await apiFetch('/api/daily-mood', {
                              method: 'POST',
                              body: JSON.stringify({ mood: vibeOpt.id }),
                            });
                            setFeedback(`Your vibe is set to ${vibeOpt.label} for ${group.name}.`);
                            await onRefresh();
                          } catch {
                            setError('Could not update your vibe right now.');
                          } finally {
                            setSavingPrefs(false);
                          }
                        }}
                        className={`min-h-[34px] px-3 rounded-xl border text-xs font-bold transition-colors ${
                          isMine
                            ? 'bg-[#FF4D29] border-[#FF4D29] text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-900'
                        }`}
                      >
                        {vibeOpt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Squad Chemistry Layer */}
            {chemistry && (
              <section className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900">Squad chemistry</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Learned from real hangouts, member budgets, and group polls
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-slate-700 capitalize tabular-nums shrink-0">
                    {chemistry.preferredEnergy} vibe · Avg ₹{chemistry.averageBudget}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-2xl bg-[#F8F9FA] p-3">
                    <p className="text-lg font-display font-bold text-slate-900 tabular-nums">
                      {chemistry.hangoutsCompleted}
                    </p>
                    <p className="text-[11px] font-medium text-slate-500">Hangouts done</p>
                  </div>
                  <div className="rounded-2xl bg-[#F8F9FA] p-3">
                    <p className="text-lg font-display font-bold text-slate-900 tabular-nums">
                      {chemistry.gamesPlayed}
                    </p>
                    <p className="text-[11px] font-medium text-slate-500">Games played</p>
                  </div>
                  <div className="rounded-2xl bg-[#F8F9FA] p-3">
                    <p className="text-lg font-display font-bold text-slate-900 tabular-nums">
                      {chemistry.memoriesCreated}
                    </p>
                    <p className="text-[11px] font-medium text-slate-500">Memories</p>
                  </div>
                </div>

                {chemistry.sharedInterests.length > 0 && (
                  <p className="text-xs text-slate-600 leading-relaxed">
                    <span className="font-semibold text-slate-800">Overlap:</span>{' '}
                    {chemistry.sharedInterests.join(', ')} · Typical circle of{' '}
                    {chemistry.typicalGroupSize}
                  </p>
                )}

                {chemistry.nextNewSuggestion && (
                  <div className="rounded-2xl bg-[#F8F9FA] border border-slate-200/80 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#FF4D29]">Try something fresh</p>
                      <p className="text-sm font-bold text-slate-900 mt-0.5">
                        {chemistry.nextNewSuggestion.title}
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {chemistry.nextNewSuggestion.reason}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onCreatePlanInGroup(group.id, {
                          id: `chem-${group.id}`,
                          title: chemistry.nextNewSuggestion.title,
                          description: chemistry.nextNewSuggestion.reason,
                          category: chemistry.nextNewSuggestion.category,
                          relatedInterests: chemistry.sharedInterests,
                          moodTags: ['social'],
                          estimatedBudget: chemistry.averageBudget,
                          suggestedTimeSlot: 'evening',
                          suitableTimeSlots: ['afternoon', 'evening'],
                          suggestedTimeLabel: '6:30 PM',
                          locationPreference: 'Campus Courtyard',
                          isOffCampus: false,
                          minGroupSize: 2,
                          maxGroupSize: Math.max(4, group.members.length),
                          audienceType: 'friends',
                          imageUrl: GROUP_COVER_PRESETS[0].url,
                        })
                      }
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold whitespace-nowrap shrink-0"
                    >
                      Plan this
                    </button>
                  </div>
                )}
              </section>
            )}

            {/* Upcoming Plans */}
            <section className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Upcoming plans ({upcomingPlans.length})
                </h2>
                <button
                  type="button"
                  onClick={() => onCreatePlanInGroup(group.id)}
                  className="text-xs font-semibold text-[#FF4D29] hover:text-[#E63E1C] inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add plan</span>
                </button>
              </div>

              {upcomingPlans.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-[#F8F9FA] p-5 text-center text-xs text-slate-500">
                  No upcoming plans scheduled yet. Start one with + New plan or pick a saved idea.
                </div>
              ) : (
                <div className="space-y-3">
                  {upcomingPlans.map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => onOpenActivity(act.id)}
                      className="w-full text-left rounded-2xl border border-slate-200 hover:border-slate-300 bg-[#F8F9FA] hover:bg-white p-4 transition-colors flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <p className="text-xs text-slate-500 tabular-nums">
                          {act.date} · {act.time} · ₹{act.budgetPerPerson}
                        </p>
                        <p className="font-display text-base font-bold text-slate-900 truncate mt-0.5">
                          {act.title}
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5 flex items-center gap-1 truncate">
                          <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{act.location}</span>
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-slate-700 tabular-nums shrink-0">
                        {act.participantCount}/{act.maxParticipants} going
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* Active Group Polls */}
            <section className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Decisions &amp; polls ({pendingPolls.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setShowNewPoll((v) => !v)}
                  className="text-xs font-semibold text-slate-700 hover:text-slate-900 inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <BarChart2 className="h-3.5 w-3.5" />
                  <span>{showNewPoll ? 'Close' : '+ New poll'}</span>
                </button>
              </div>

              {showNewPoll && (
                <form
                  onSubmit={handleCreateGroupPoll}
                  className="rounded-2xl border border-slate-200 bg-[#F8F9FA] p-4 space-y-3"
                >
                  <input
                    type="text"
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                    placeholder="Ask the group (e.g. Friday dinner spot?)"
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-sm"
                  />
                  <div className="space-y-2">
                    {pollOptionsInput.map((opt, idx) => (
                      <input
                        key={idx}
                        type="text"
                        value={opt}
                        onChange={(e) =>
                          setPollOptionsInput((prev) =>
                            prev.map((v, i) => (i === idx ? e.target.value : v))
                          )
                        }
                        placeholder={`Option ${idx + 1}`}
                        className="w-full min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 text-xs"
                      />
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    {pollOptionsInput.length < 5 ? (
                      <button
                        type="button"
                        onClick={() => setPollOptionsInput((prev) => [...prev, ''])}
                        className="text-xs font-semibold text-slate-600 hover:text-slate-900"
                      >
                        + Add option
                      </button>
                    ) : (
                      <span />
                    )}
                    <button
                      type="submit"
                      disabled={busy}
                      className="min-h-[38px] px-4 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
                    >
                      Post poll
                    </button>
                  </div>
                </form>
              )}

              {group.groupPolls.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No polls yet. Start a quick vote to decide your next outing.
                </p>
              ) : (
                <div className="space-y-3">{group.groupPolls.slice(0, 3).map(renderPollCard)}</div>
              )}
            </section>
          </div>

          {/* Right 5 columns */}
          <div className="lg:col-span-5 space-y-6">
            {/* Latest Chat Preview */}
            <section className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-slate-900">Recent chat</h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('chat')}
                  className="text-xs font-semibold text-[#FF4D29] hover:text-[#E63E1C] inline-flex items-center gap-1"
                >
                  <span>Open chat</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {group.messages.length === 0 ? (
                <p className="text-xs text-slate-500">No messages yet. Say hi in Chat!</p>
              ) : (
                <div className="space-y-2.5">
                  {group.messages.slice(-3).map((m) => (
                    <div key={m.id} className="flex items-start gap-2.5 text-xs">
                      <Avatar name={m.senderName} src={m.senderAvatar} size="xs" />
                      <div className="min-w-0">
                        <span className="font-semibold text-slate-900">{m.senderName.split(' ')[0]}</span>{' '}
                        <span className="text-slate-600">{m.content}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Saved Places & Activity Ideas */}
            <section className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Saved places &amp; ideas
                  </h2>
                  <p className="text-xs text-slate-500">Turn any saved spot into a real plan</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddIdea((v) => !v)}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" />
                  <span>{showAddIdea ? 'Close' : 'Save'}</span>
                </button>
              </div>

              {showAddIdea && (
                <form
                  onSubmit={handleAddIdea}
                  className="rounded-2xl border border-slate-200 bg-[#F8F9FA] p-3.5 space-y-2.5"
                >
                  <input
                    type="text"
                    value={ideaTitle}
                    onChange={(e) => setIdeaTitle(e.target.value)}
                    placeholder="Spot or activity (e.g. Amrik Sukhdev 1 AM)"
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={ideaCategory}
                      onChange={(e) => setIdeaCategory(e.target.value)}
                      className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-2.5 text-xs"
                    >
                      {ACTIVITY_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={ideaNote}
                      onChange={(e) => setIdeaNote(e.target.value)}
                      placeholder="Short note"
                      className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full min-h-[38px] rounded-xl bg-slate-900 text-white text-xs font-semibold"
                  >
                    Save to group list
                  </button>
                </form>
              )}

              {(!group.savedIdeas || group.savedIdeas.length === 0) ? (
                <p className="text-xs text-slate-500">
                  No saved ideas yet. Bookmark cafes, dhabas, or weekend trips here.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {group.savedIdeas.map((idea) => (
                    <div key={idea.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-500">
                          {idea.category} · Saved by {idea.authorName}
                        </p>
                        <p className="text-sm font-semibold text-slate-900 mt-0.5">{idea.title}</p>
                        {idea.note && <p className="text-xs text-slate-600 mt-0.5">{idea.note}</p>}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            onCreatePlanInGroup(group.id, {
                              id: idea.id,
                              title: idea.title,
                              description: idea.note || `Planned from ${group.name}'s saved ideas.`,
                              category: idea.category,
                              relatedInterests: [],
                              moodTags: ['social'],
                              estimatedBudget: 250,
                              suggestedTimeSlot: 'evening',
                              suitableTimeSlots: ['afternoon', 'evening', 'night'],
                              suggestedTimeLabel: '7:30 PM',
                              locationPreference: idea.title,
                              isOffCampus: false,
                              minGroupSize: 2,
                              maxGroupSize: Math.max(4, group.members.length),
                              audienceType: 'friends',
                              imageUrl: GROUP_COVER_PRESETS[0].url,
                            })
                          }
                          className="min-h-[34px] px-2.5 py-1 rounded-lg border border-slate-900 text-slate-900 hover:bg-slate-900 hover:text-white text-[11px] font-semibold whitespace-nowrap"
                        >
                          Plan this
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${idea.title}`}
                          onClick={() => handleRemoveIdea(idea.id)}
                          className="min-h-[34px] min-w-[34px] rounded-lg text-slate-400 hover:text-red-600 flex items-center justify-center"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Members Preview */}
            <section className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Members ({group.members.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('members')}
                  className="text-xs font-semibold text-slate-700 hover:text-slate-900"
                >
                  See all
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {group.members.map((m) => (
                  <button
                    key={m.userId}
                    type="button"
                    onClick={() => setPreviewMember(m)}
                    className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-[#F8F9FA] hover:bg-slate-100 text-xs font-medium text-slate-800"
                  >
                    <Avatar name={m.name} src={m.avatarUrl} size="xs" />
                    <span>{m.name.split(' ')[0]}</span>
                  </button>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: CHAT */}
      {activeTab === 'chat' && (
        <section className="bg-white border border-slate-200 rounded-3xl overflow-hidden flex flex-col h-[calc(100dvh-280px)] min-h-[340px] max-h-[540px]">
          <div className="px-4 sm:px-5 py-3 sm:py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                {group.name} Chat
              </h2>
              <p className="hidden sm:block text-xs text-slate-500">
                Messages, shared photos, plan links, and polls stay inside this group.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {onOpenMealCall && (
                <button
                  type="button"
                  onClick={() => onOpenMealCall(group.id)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-xs font-bold text-amber-950 inline-flex items-center gap-1.5"
                >
                  <BellRing className="h-3.5 w-3.5 text-[#FF4D29]" />
                  <span>{getMealCallContext().shortLabel} call</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowSharePlan((v) => !v)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5"
              >
                <CalendarPlus className="h-3.5 w-3.5" />
                <span>Share plan</span>
              </button>
              <button
                type="button"
                onClick={() => setShowNewPoll((v) => !v)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5"
              >
                <BarChart2 className="h-3.5 w-3.5" />
                <span>Poll</span>
              </button>
            </div>
          </div>

          {showSharePlan && (
            <div className="px-5 py-3 bg-[#F8F9FA] border-b border-slate-200 space-y-2">
              <p className="text-xs font-semibold text-slate-700">Pick a group plan to drop in chat:</p>
              {group.activities.length === 0 ? (
                <p className="text-xs text-slate-500">No plans in this group yet.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {group.activities.slice(0, 6).map((act) => (
                    <button
                      key={act.id}
                      type="button"
                      onClick={() => handleSharePlanInChat(act.id, act.title)}
                      className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:border-slate-900 text-xs font-semibold text-slate-800"
                    >
                      {act.title} ({act.date})
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {showNewPoll && (
            <form
              onSubmit={handleCreateGroupPoll}
              className="px-5 py-4 bg-[#F8F9FA] border-b border-slate-200 space-y-2.5"
            >
              <p className="text-xs font-semibold text-slate-800">Start a poll inside chat</p>
              <input
                type="text"
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                placeholder="Poll question..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-sm"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {pollOptionsInput.map((opt, idx) => (
                  <input
                    key={idx}
                    type="text"
                    value={opt}
                    onChange={(e) =>
                      setPollOptionsInput((prev) =>
                        prev.map((v, i) => (i === idx ? e.target.value : v))
                      )
                    }
                    placeholder={`Option ${idx + 1}`}
                    className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 text-xs"
                  />
                ))}
              </div>
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setPollOptionsInput((prev) => [...prev, ''].slice(0, 5))}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  + Add option
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[38px] px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold"
                >
                  Send poll to chat
                </button>
              </div>
            </form>
          )}

          {/* Message Stream */}
          <div className="flex-1 p-3.5 sm:p-5 space-y-3.5 overflow-y-auto bg-[#F8F9FA]/60">
            {group.messages.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                No messages yet. Kick off the conversation below!
              </div>
            ) : (
              group.messages.map((m) => {
                const isMe = m.userId === currentUser.id;
                const linkedPlan = m.linkedActivityId
                  ? group.activities.find((a) => a.id === m.linkedActivityId)
                  : null;
                const linkedPoll = m.linkedPollId
                  ? group.groupPolls.find((p) => p.id === m.linkedPollId)
                  : null;

                return (
                  <div
                    key={m.id}
                    className={`flex items-start gap-2.5 ${isMe ? 'flex-row-reverse' : ''}`}
                  >
                    <Avatar name={m.senderName} src={m.senderAvatar} size="xs" />
                    <div className={`max-w-[82%] sm:max-w-[70%] space-y-1.5 ${isMe ? 'items-end flex flex-col' : ''}`}>
                      <p className="text-[11px] font-medium text-slate-500">
                        {isMe ? 'You' : m.senderName}
                      </p>

                      {m.messageType === 'photo' && m.imageUrl ? (
                        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden max-w-xs">
                          <SafeImage
                            src={m.imageUrl}
                            alt={m.content}
                            className="w-full max-h-56 object-cover"
                            fallbackTitle="Shared photo"
                          />
                          {m.content && (
                            <p className="px-3 py-2 text-xs text-slate-800">{m.content}</p>
                          )}
                        </div>
                      ) : m.messageType === 'plan_link' && linkedPlan ? (
                        <button
                          type="button"
                          onClick={() => onOpenActivity(linkedPlan.id)}
                          className="text-left rounded-2xl border border-slate-200 bg-white hover:border-slate-300 p-3.5 space-y-1 max-w-xs"
                        >
                          <p className="text-[11px] font-semibold text-[#FF4D29]">
                            Shared plan · {linkedPlan.date}
                          </p>
                          <p className="text-sm font-bold text-slate-900">{linkedPlan.title}</p>
                          <p className="text-xs text-slate-500">{linkedPlan.location}</p>
                        </button>
                      ) : m.messageType === 'poll_share' && linkedPoll ? (
                        <div className="w-full min-w-[260px] max-w-sm">
                          {renderPollCard(linkedPoll)}
                        </div>
                      ) : m.messageType === 'meal_call' ? (
                        <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 font-semibold shadow-xs space-y-1">
                          <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#FF4D29] flex items-center gap-1">
                            <BellRing className="h-3.5 w-3.5" />
                            <span>Squad Meal Ring</span>
                          </p>
                          <p>{m.content}</p>
                        </div>
                      ) : (
                        <div
                          className={`rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                            isMe
                              ? 'bg-slate-900 text-white'
                              : 'bg-white border border-slate-200 text-slate-800'
                          }`}
                        >
                          {m.content}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Composer */}
          <form
            onSubmit={handleSendTextMessage}
            className="p-3 sm:p-4 border-t border-slate-200 bg-white flex items-center gap-2 shrink-0"
          >
            <label
              htmlFor={`chat-photo-${group.id}`}
              aria-label="Share photo in chat"
              className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 hover:bg-slate-50 flex items-center justify-center text-slate-600 cursor-pointer shrink-0"
            >
              <ImageIcon className="h-4 w-4" />
            </label>
            <input
              id={`chat-photo-${group.id}`}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleSendChatPhoto}
              className="sr-only"
            />

            <input
              type="text"
              aria-label={`Message ${group.name}`}
              value={msgText}
              onChange={(e) => setMsgText(e.target.value)}
              placeholder={`Message ${group.name}...`}
              className="flex-1 min-h-[44px] rounded-xl border border-slate-200 bg-[#F8F9FA] px-3.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#FF4D29]/20"
            />
            <button
              type="submit"
              disabled={busy || !msgText.trim()}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 shrink-0"
            >
              <Send className="h-4 w-4" />
              <span>Send</span>
            </button>
          </form>
        </section>
      )}

      {/* TAB 3: PLANS */}
      {activeTab === 'plans' && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl overflow-x-auto">
              {[
                { id: 'upcoming', label: `Upcoming (${upcomingPlans.length})` },
                { id: 'polls', label: `Pending polls (${pendingPolls.length})` },
                { id: 'completed', label: `Completed (${completedPlans.length})` },
                { id: 'cancelled', label: `Cancelled (${cancelledPlans.length})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setPlanSubTab(t.id as GroupPlanSubTab)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    planSubTab === t.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowNewPoll((v) => !v)}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5"
              >
                <BarChart2 className="h-4 w-4" />
                <span>Create poll</span>
              </button>
              <button
                type="button"
                onClick={() => onCreatePlanInGroup(group.id)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Plus className="h-4 w-4" />
                <span>New group plan</span>
              </button>
            </div>
          </div>

          {showNewPoll && (
            <form
              onSubmit={handleCreateGroupPoll}
              className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3"
            >
              <p className="text-sm font-bold text-slate-900">Create a group decision poll</p>
              <input
                type="text"
                value={pollQuestion}
                onChange={(e) => setPollQuestion(e.target.value)}
                placeholder="What are we deciding?"
                className="w-full min-h-[42px] rounded-xl border border-slate-200 px-3.5 text-sm"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {pollOptionsInput.map((opt, idx) => (
                  <input
                    key={idx}
                    type="text"
                    value={opt}
                    onChange={(e) =>
                      setPollOptionsInput((prev) =>
                        prev.map((v, i) => (i === idx ? e.target.value : v))
                      )
                    }
                    placeholder={`Option ${idx + 1}`}
                    className="min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm"
                  />
                ))}
              </div>
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setPollOptionsInput((prev) => [...prev, ''].slice(0, 5))}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  + Add option
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#FF4D29] text-white text-xs font-semibold"
                >
                  Publish poll
                </button>
              </div>
            </form>
          )}

          {planSubTab === 'polls' ? (
            group.groupPolls.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
                No polls in {group.name} yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {group.groupPolls.map(renderPollCard)}
              </div>
            )
          ) : (
            (() => {
              const list =
                planSubTab === 'upcoming'
                  ? upcomingPlans
                  : planSubTab === 'completed'
                  ? completedPlans
                  : cancelledPlans;
              if (list.length === 0) {
                return (
                  <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
                    No {planSubTab} plans in {group.name}.
                  </div>
                );
              }
              return (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {list.map((act) => (
                    <article
                      key={act.id}
                      className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenActivity(act.id)}
                        className="text-left flex-1 flex flex-col"
                      >
                        <div className="h-36 bg-slate-100 overflow-hidden">
                          <SafeImage
                            src={act.imageUrl}
                            alt={act.title}
                            className="w-full h-full object-cover"
                            fallbackTitle={act.category}
                          />
                        </div>
                        <div className="p-4 space-y-1.5 flex-1">
                          <p className="text-xs font-medium text-slate-500 tabular-nums">
                            {act.category} · ₹{act.budgetPerPerson} · {act.status}
                          </p>
                          <h3 className="font-display text-base font-bold text-slate-900">
                            {act.title}
                          </h3>
                          <p className="text-xs text-slate-600 line-clamp-2">{act.description}</p>
                          <div className="pt-2 text-xs text-slate-500 flex items-center gap-3 tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5" />
                              <span>
                                {act.date} · {act.time}
                              </span>
                            </span>
                            <span>
                              {act.participantCount}/{act.maxParticipants} going
                            </span>
                          </div>
                        </div>
                      </button>
                    </article>
                  ))}
                </div>
              );
            })()
          )}
        </section>
      )}

      {/* TAB 4: MEMORIES */}
      {activeTab === 'memories' && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                {group.name} Scrapbook ({memoriesList.length})
              </h2>
              <p className="text-xs text-slate-500">
                Completed outings and shared photographs from this group.
              </p>
            </div>
          </div>

          {memoriesList.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center text-sm text-slate-500">
              No completed memories in {group.name} yet. Mark an activity completed to start the group memory book.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {memoriesList.map((mem) => {
                const hero = mem.photos[0];
                return (
                  <button
                    key={mem.id}
                    type="button"
                    onClick={() => setSelectedMemoryId(mem.id)}
                    className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-3xl overflow-hidden flex flex-col transition-colors"
                  >
                    <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden w-full">
                      {hero ? (
                        <SafeImage
                          src={hero.imageUrl}
                          alt={mem.title}
                          className="w-full h-full object-cover"
                          fallbackTitle={mem.title}
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center text-slate-400">
                          <Camera className="h-6 w-6 mb-1" />
                          <span className="text-xs">Add photos</span>
                        </div>
                      )}
                    </div>
                    <div className="p-4 space-y-1.5">
                      <p className="text-xs text-slate-500 tabular-nums">
                        {mem.activityDate} · {mem.photos.length}{' '}
                        {mem.photos.length === 1 ? 'photo' : 'photos'}
                      </p>
                      <h3 className="font-display text-base font-bold text-slate-900">
                        {mem.title}
                      </h3>
                      {mem.caption && (
                        <p className="text-xs text-slate-600 line-clamp-2">{mem.caption}</p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 5: MEMBERS */}
      {activeTab === 'members' && (
        <div className="space-y-6">
          {/* Pending Join Requests (Admin only) */}
          {isAdmin && group.pendingRequests.length > 0 && (
            <section className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Pending join requests ({group.pendingRequests.length})
              </h2>
              <div className="divide-y divide-slate-100">
                {group.pendingRequests.map((req) => (
                  <div
                    key={req.userId}
                    className="py-3 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar name={req.name} src={req.avatarUrl} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">{req.name}</p>
                        <p className="text-xs text-slate-500 truncate">
                          @{req.username} · {req.batch}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleManageMember(req.userId, 'approve_request')}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleManageMember(req.userId, 'decline_request')}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Invite Friends */}
          <section className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900">Invite friends</h2>
            {nonMemberStudents.length === 0 ? (
              <p className="text-xs sm:text-sm text-slate-500">
                Only accepted friends can be added — all your friends are already in {group.name}, or connect with more people in Discover first.
              </p>
            ) : (
              <div className="flex flex-col sm:flex-row gap-3">
                <select
                  aria-label="Select friend to invite"
                  value={inviteUserId}
                  onChange={(e) => setInviteUserId(e.target.value)}
                  className="flex-1 min-h-[46px] rounded-xl border border-slate-200 bg-white px-3.5 text-sm"
                >
                  <option value="">Select a friend to invite...</option>
                  {nonMemberStudents.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {s.name} (@{s.username}) · {s.batch}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!inviteUserId || busy}
                  onClick={handleInviteMember}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>Send invite</span>
                </button>
              </div>
            )}
          </section>

          {/* Active Members Grid */}
          <section className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Members ({group.members.length})
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {group.members.map((m) => (
                <div
                  key={m.userId}
                  className="rounded-2xl border border-slate-200 bg-[#F8F9FA] p-4 flex items-start justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => setPreviewMember(m)}
                    className="flex items-start gap-3 text-left min-w-0 flex-1"
                  >
                    <Avatar name={m.name} src={m.avatarUrl} size="md" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">{m.name}</p>
                      <p className="text-xs text-slate-500 truncate">
                        @{m.username} · {m.role === 'admin' ? 'Admin' : 'Member'}
                        {m.batch ? ` · ${m.batch}` : ''}
                      </p>
                      {m.interests.length > 0 && (
                        <p className="text-xs text-slate-600 mt-1 line-clamp-1">
                          {m.interests.slice(0, 3).join(' · ')}
                        </p>
                      )}
                    </div>
                  </button>

                  {isAdmin && m.userId !== currentUser.id && (
                    <div className="flex items-center gap-1 shrink-0">
                      {m.role === 'admin' ? (
                        <button
                          type="button"
                          title="Demote to member"
                          aria-label={`Demote ${m.name}`}
                          onClick={() => handleManageMember(m.userId, 'demote')}
                          className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          Demote
                        </button>
                      ) : (
                        <button
                          type="button"
                          title="Promote to admin"
                          aria-label={`Promote ${m.name} to admin`}
                          onClick={() => handleManageMember(m.userId, 'promote')}
                          className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          <span>Admin</span>
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={`Remove ${m.name}`}
                        onClick={() => handleManageMember(m.userId, 'remove')}
                        className="min-h-[36px] min-w-[36px] rounded-lg border border-slate-200 bg-white text-red-600 hover:bg-red-50 flex items-center justify-center"
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Member Profile Preview Modal */}
      {previewMember && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Profile: ${previewMember.name}`}
        >
          <div className="bg-white w-full max-w-md rounded-3xl p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <Avatar name={previewMember.name} src={previewMember.avatarUrl} size="lg" />
                <div>
                  <h3 className="font-display text-xl font-bold text-slate-900">
                    {previewMember.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    @{previewMember.username} · {previewMember.role === 'admin' ? 'Admin' : 'Member'}
                    {previewMember.batch ? ` · ${previewMember.batch}` : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close member preview"
                onClick={() => setPreviewMember(null)}
                className="min-h-[38px] min-w-[38px] rounded-xl border border-slate-200 flex items-center justify-center text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">
              {previewMember.bio || 'Campus student on SOCIALISE.'}
            </p>
            {previewMember.interests.length > 0 && (
              <div className="pt-3 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-500 mb-1">Interests</p>
                <p className="text-xs font-medium text-slate-800">
                  {previewMember.interests.join(' · ')}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Group Settings Modal */}
      {showSettings && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Group settings"
        >
          <div className="bg-white w-full sm:max-w-xl max-h-[92vh] rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col shadow-xl">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">Group settings</h2>
              <button
                type="button"
                aria-label="Close group settings"
                onClick={() => setShowSettings(false)}
                className="min-h-[40px] min-w-[40px] rounded-xl border border-slate-200 flex items-center justify-center text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Personal Preferences for This Group (All Members) */}
              <div className="rounded-2xl border border-slate-200 bg-[#F8F9FA] p-4 space-y-3">
                <p className="text-xs font-bold text-slate-900">Your preferences in this group</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="gs-pref-mood" className="block text-xs font-semibold text-slate-700 mb-1">
                      Default squad mood
                    </label>
                    <select
                      id="gs-pref-mood"
                      disabled={savingPrefs}
                      value={prefMood}
                      onChange={(e) => handleSaveMemberPrefs(e.target.value, prefMuted)}
                      className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-900"
                    >
                      {COLLECTIVE_MOODS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.emoji} {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-end">
                    <button
                      type="button"
                      disabled={savingPrefs}
                      onClick={() => handleSaveMemberPrefs(prefMood, !prefMuted)}
                      className={`w-full min-h-[40px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
                        prefMuted
                          ? 'bg-amber-50 border-amber-300 text-amber-900'
                          : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      {prefMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                      <span>{prefMuted ? 'Notifications muted' : 'Notifications active'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {isAdmin ? (
                <form onSubmit={handleSaveSettings} className="space-y-4">
                  <div>
                    <label htmlFor="gs-name" className="block text-xs font-semibold text-slate-700 mb-1">
                      Group name
                    </label>
                    <input
                      id="gs-name"
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-full min-h-[42px] rounded-xl border border-slate-200 px-3.5 text-sm"
                    />
                  </div>

                  <div>
                    <label htmlFor="gs-tagline" className="block text-xs font-semibold text-slate-700 mb-1">
                      Tagline
                    </label>
                    <input
                      id="gs-tagline"
                      type="text"
                      value={editTagline}
                      onChange={(e) => setEditTagline(e.target.value)}
                      placeholder="Short identity line (e.g. Your everyday people.)"
                      className="w-full min-h-[42px] rounded-xl border border-slate-200 px-3.5 text-sm"
                    />
                  </div>

                  <div>
                    <label htmlFor="gs-desc" className="block text-xs font-semibold text-slate-700 mb-1">
                      Description
                    </label>
                    <textarea
                      id="gs-desc"
                      rows={2}
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <p className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1">
                        <Lock className="h-3.5 w-3.5 text-slate-400" />
                        <span>Visibility &amp; type</span>
                      </p>
                      <select
                        aria-label="Group type"
                        value={editType}
                        onChange={(e) => setEditType(e.target.value as any)}
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-sm"
                      >
                        <option value="private">Private circle</option>
                        <option value="open">Open community</option>
                        <option value="temporary">Temporary group</option>
                      </select>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1">
                        <Shield className="h-3.5 w-3.5 text-slate-400" />
                        <span>Join policy</span>
                      </p>
                      <select
                        aria-label="Join policy"
                        value={editJoinPolicy}
                        onChange={(e) => setEditJoinPolicy(e.target.value as any)}
                        className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-white px-3 text-sm"
                      >
                        <option value="direct">Direct join</option>
                        <option value="approval">Approval required</option>
                      </select>
                    </div>
                  </div>

                  {/* Accent Color */}
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-2">Group accent color</p>
                    <div className="flex flex-wrap gap-2">
                      {GROUP_ACCENT_COLORS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setEditAccent(c.hex)}
                          className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 ${
                            editAccent === c.hex
                              ? 'border-slate-900 bg-slate-900 text-white'
                              : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          <span
                            className="h-3 w-3 rounded-full"
                            style={{ backgroundColor: c.hex }}
                            aria-hidden="true"
                          />
                          <span>{c.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Cover Presets + Upload */}
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-2">Cover photo</p>
                    <div className="grid grid-cols-5 gap-2 mb-2">
                      {GROUP_COVER_PRESETS.map((preset) => (
                        <button
                          key={preset.url}
                          type="button"
                          onClick={() => {
                            setEditCoverUrl(preset.url);
                            setEditCoverDataUrl(null);
                          }}
                          className={`h-14 rounded-xl overflow-hidden border-2 ${
                            editCoverUrl === preset.url && !editCoverDataUrl
                              ? 'border-slate-900'
                              : 'border-transparent'
                          }`}
                        >
                          <SafeImage
                            src={preset.url}
                            alt={preset.label}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <label
                        htmlFor="gs-cover-upload"
                        className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        <span>Upload cover</span>
                      </label>
                      <input
                        id="gs-cover-upload"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const url = await readAndResizeImageFile(file, 1280, 0.82);
                          setEditCoverDataUrl(url);
                        }}
                        className="sr-only"
                      />

                      <label
                        htmlFor="gs-avatar-upload"
                        className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        <span>Upload group icon</span>
                      </label>
                      <input
                        id="gs-avatar-upload"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const url = await readAndResizeImageFile(file, 512, 0.85);
                          setEditAvatarDataUrl(url);
                        }}
                        className="sr-only"
                      />
                    </div>
                  </div>

                  {/* Shared Interests */}
                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-2">Shared interests</p>
                    <div className="flex flex-wrap gap-1.5">
                      {INTERESTS.map((interest) => {
                        const picked = editInterests.includes(interest);
                        return (
                          <button
                            key={interest}
                            type="button"
                            onClick={() =>
                              setEditInterests((prev) =>
                                prev.includes(interest)
                                  ? prev.filter((x) => x !== interest)
                                  : [...prev, interest]
                              )
                            }
                            className={`px-3 py-1.5 rounded-xl border text-xs font-medium ${
                              picked
                                ? 'bg-slate-900 border-slate-900 text-white'
                                : 'bg-white border-slate-200 text-slate-700'
                            }`}
                          >
                            {interest}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold flex items-center justify-center gap-2"
                  >
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                    <span>Save group settings</span>
                  </button>
                </form>
              ) : (
                <p className="text-sm text-slate-600">
                  Only group admins can edit group identity and privacy settings.
                </p>
              )}

              {/* Leave / Delete Danger Actions */}
              <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setConfirmAction('leave')}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Leave group
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setConfirmAction('delete')}
                    className="min-h-[40px] px-4 py-2 rounded-xl border border-red-200 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    Delete group
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Leave / Delete Dialog */}
      {confirmAction && (
        <div
          className="fixed inset-0 z-[60] bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm group action"
        >
          <div className="bg-white w-full max-w-sm rounded-3xl p-6 space-y-4 shadow-xl">
            <h3 className="font-display text-lg font-bold text-slate-900">
              {confirmAction === 'delete'
                ? `Delete "${group.name}"?`
                : `Leave "${group.name}"?`}
            </h3>
            <p className="text-sm text-slate-600">
              {confirmAction === 'delete'
                ? 'This permanently removes the group chat, polls, and saved ideas for all members.'
                : 'You will stop seeing this group’s private chat and plans until invited again.'}
            </p>
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleLeaveOrDelete}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
              >
                {confirmAction === 'delete' ? 'Delete permanently' : 'Leave group'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Memory Detail Modal */}
      {selectedMemory && (
        <MemoryDetailModal
          memory={selectedMemory}
          onClose={() => setSelectedMemoryId(null)}
          onRefresh={onRefresh}
          onOpenActivity={onOpenActivity}
        />
      )}
    </div>
  );
}
