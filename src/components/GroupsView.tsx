import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Calendar,
  Camera,
  Check,
  Loader2,
  Lock,
  MessageSquare,
  Navigation,
  Plus,
  Users,
  X,
} from 'lucide-react';
import { apiFetch, readAndResizeImageFile } from '../lib/api.ts';
import {
  CuratedSuggestion,
  GROUP_ACCENT_COLORS,
  GROUP_COVER_PRESETS,
  INTERESTS,
} from '../shared/constants.ts';
import {
  ConnectionCandidate,
  DiscoverGroupItem,
  GroupItem,
  GroupMemoriesBundle,
  StudentSummary,
  UserProfile,
} from '../types.ts';
import { filterToAcceptedFriends, getAcceptedFriendIdSet } from '../utils/friendsGuard.ts';
import { isActivityUpcoming } from '../utils/scheduleExperience.ts';
import { Avatar, SafeImage } from './BrandMark.tsx';
import { GroupSpaceView } from './GroupSpaceView.tsx';

interface GroupsViewProps {
  currentUser: UserProfile;
  myGroups: GroupItem[];
  discoverGroups: DiscoverGroupItem[];
  invitations: GroupItem[];
  students: StudentSummary[];
  connections?: ConnectionCandidate[];
  groupMemories: GroupMemoriesBundle[];
  activeGroupId: number | null;
  onSelectGroup: (groupId: number | null) => void;
  onRefresh: () => Promise<void>;
  onOpenActivity: (activityId: number) => void;
  onCreatePlanInGroup: (groupId: number, suggestion?: CuratedSuggestion) => void;
  onRunGroupEngine: (groupId: number) => void;
  onQuickDecideGroup?: (groupId: number) => void;
  onPlayGroupGame?: (groupId: number) => void;
  onOpenMealCall?: (groupId: number) => void;
  onOpenMeetingPoint?: () => void;
}

export function GroupsView({
  currentUser,
  myGroups,
  discoverGroups,
  invitations,
  students,
  connections = [],
  groupMemories,
  activeGroupId,
  onSelectGroup,
  onRefresh,
  onOpenActivity,
  onCreatePlanInGroup,
  onRunGroupEngine,
  onQuickDecideGroup,
  onPlayGroupGame,
  onOpenMealCall,
  onOpenMeetingPoint,
}: GroupsViewProps) {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [previewDiscoverGroup, setPreviewDiscoverGroup] = useState<DiscoverGroupItem | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Create group form state
  const [name, setName] = useState('');
  const [tagline, setTagline] = useState('');
  const [description, setDescription] = useState('');
  const [groupType, setGroupType] = useState<'private' | 'open' | 'temporary'>('private');
  const [joinPolicy, setJoinPolicy] = useState<'direct' | 'approval'>('direct');
  const [accentColor, setAccentColor] = useState<string>(GROUP_ACCENT_COLORS[0].hex);
  const [coverUrl, setCoverUrl] = useState<string>(GROUP_COVER_PRESETS[0].url);
  const [coverDataUrl, setCoverDataUrl] = useState<string | null>(null);
  const [sharedInterests, setSharedInterests] = useState<string[]>(['Food', 'Cafes and conversations']);
  const [memberIds, setMemberIds] = useState<number[]>([]);
  const [expiresAt, setExpiresAt] = useState('');

  const activeGroup = useMemo(
    () => (activeGroupId ? myGroups.find((g) => g.id === activeGroupId) || null : null),
    [myGroups, activeGroupId]
  );

  const friendStudents = useMemo(
    () => filterToAcceptedFriends(students, getAcceptedFriendIdSet(connections)),
    [students, connections]
  );

  if (activeGroup) {
    const bundle = groupMemories.find((b) => b.groupId === activeGroup.id) || null;
    return (
      <GroupSpaceView
        group={activeGroup}
        allGroups={myGroups}
        onSwitchGroup={(gId) => onSelectGroup(gId)}
        currentUser={currentUser}
        students={students}
        connections={connections}
        groupMemoryBundle={bundle}
        onBack={() => onSelectGroup(null)}
        onRefresh={onRefresh}
        onOpenActivity={onOpenActivity}
        onCreatePlanInGroup={onCreatePlanInGroup}
        onRunGroupEngine={onRunGroupEngine}
        onQuickDecideGroup={onQuickDecideGroup}
        onPlayGroupGame={onPlayGroupGame}
        onOpenMealCall={onOpenMealCall}
      />
    );
  }

  const handleRespondInvite = async (groupId: number, action: 'accept' | 'decline') => {
    setBusyId(groupId);
    setError(null);
    try {
      await apiFetch(`/api/groups/${groupId}/invite-respond`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      await onRefresh();
      if (action === 'accept') {
        onSelectGroup(groupId);
      }
    } catch (err: any) {
      setError(err.message || 'Could not respond to invitation.');
    } finally {
      setBusyId(null);
    }
  };

  const handleJoinDiscoverGroup = async (groupId: number) => {
    setBusyId(groupId);
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ status: string }>(`/api/groups/${groupId}/join`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      await onRefresh();
      setPreviewDiscoverGroup(null);
      if (res.status === 'active') {
        onSelectGroup(groupId);
      } else {
        setFeedback('Join request sent to the group admins.');
      }
    } catch (err: any) {
      setError(err.message || 'Could not join group.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      setError('Please enter a group name.');
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const res = await apiFetch<{ group: { id: number } }>('/api/groups', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          tagline: tagline.trim(),
          description: description.trim(),
          groupType,
          joinPolicy: groupType === 'private' ? 'approval' : joinPolicy,
          accentColor,
          coverUrl,
          sharedInterests,
          memberIds,
          ...(groupType === 'temporary' && expiresAt ? { expiresAt } : {}),
          ...(coverDataUrl ? { coverDataUrl } : {}),
        }),
      });
      setName('');
      setTagline('');
      setDescription('');
      setMemberIds([]);
      setCoverDataUrl(null);
      setShowCreateModal(false);
      await onRefresh();
      onSelectGroup(res.group.id);
    } catch (err: any) {
      setError(err.message || 'Could not create group.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-8 sm:space-y-10">
      {/* Midnight Navy Hero Header */}
      <section className="rounded-[2.5rem] bg-[#0B132B] bg-gradient-to-br from-[#0B132B] via-[#0F172A] to-[#080D1F] text-white p-7 sm:p-10 shadow-xl flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-xs font-bold text-[#FF4D29] uppercase tracking-wider">
            Your Social Circles
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-black tracking-tight text-white">
            Groups &amp; Communities
          </h1>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            Every friend crew keeps its own home—group chat, mood check-ins, plans, and memories.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="min-h-[50px] px-6 rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-sm font-black inline-flex items-center justify-center gap-2 whitespace-nowrap shadow-lg shadow-[#FF4D29]/25 transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>Create group</span>
          </button>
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

      {/* SECTION 1: INVITATIONS */}
      {invitations.length > 0 && (
        <section aria-labelledby="group-invitations-heading" className="space-y-4">
          <div className="flex items-baseline justify-between border-b border-slate-200 pb-2.5">
            <h2 id="group-invitations-heading" className="font-display text-xl font-bold text-slate-900">
              Invitations ({invitations.length})
            </h2>
            <span className="text-xs text-slate-500">Pending your response</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {invitations.map((inv) => (
              <article
                key={inv.id}
                className="bg-white border border-slate-200 rounded-3xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start gap-3.5">
                  <div
                    className="h-12 w-12 rounded-2xl shrink-0 flex items-center justify-center text-white font-display font-bold text-base overflow-hidden"
                    style={{ backgroundColor: inv.avatarUrl ? undefined : inv.accentColor || '#FF4D29' }}
                  >
                    {inv.avatarUrl ? (
                      <SafeImage src={inv.avatarUrl} alt={inv.name} className="w-full h-full object-cover" />
                    ) : (
                      inv.name.slice(0, 2).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-500 tabular-nums">
                      {inv.groupType === 'private' ? 'Private invite' : 'Community invite'} ·{' '}
                      {inv.members.length} members
                    </p>
                    <h3 className="font-display text-lg font-bold text-slate-900 truncate">
                      {inv.name}
                    </h3>
                    <p className="text-xs text-slate-600 mt-1 line-clamp-2">
                      {inv.tagline || inv.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
                  <div className="flex items-center -space-x-1.5">
                    {inv.members.slice(0, 4).map((m) => (
                      <Avatar key={m.userId} name={m.name} src={m.avatarUrl} size="xs" />
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === inv.id}
                      onClick={() => handleRespondInvite(inv.id, 'decline')}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Decline
                    </button>
                    <button
                      type="button"
                      disabled={busyId === inv.id}
                      onClick={() => handleRespondInvite(inv.id, 'accept')}
                      className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs font-semibold"
                    >
                      Accept
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* SECTION 2: MY GROUPS */}
      <section aria-labelledby="my-groups-heading" className="space-y-6">
        <div className="flex items-baseline justify-between border-b border-slate-200 pb-3">
          <div>
            <h2 id="my-groups-heading" className="font-display text-2xl font-bold text-slate-900">
              My Groups ({myGroups.length})
            </h2>
          </div>
          <span className="text-xs sm:text-sm text-slate-500">Click any circle to open its space</span>
        </div>

        {myGroups.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-[2.25rem] p-12 text-center">
            <p className="font-display text-xl font-bold text-slate-900">No groups yet</p>
            <p className="text-sm text-slate-500 mt-2">
              Create your first friend circle or join an open community below.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {myGroups.map((grp) => {
              const upcomingCount = grp.activities.filter((a) => isActivityUpcoming(a)).length;
              const nextPlan = grp.activities.find((a) => isActivityUpcoming(a));
              const accent = grp.accentColor || '#FF4D29';

              return (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => onSelectGroup(grp.id)}
                  className="text-left bg-white border border-slate-200/90 hover:border-slate-900 rounded-[2.5rem] overflow-hidden flex flex-col transition-all shadow-sm hover:shadow-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D29] group"
                >
                  {/* Spacious Group Cover Banner */}
                  <div className="relative h-48 sm:h-56 w-full bg-slate-900 overflow-hidden shrink-0">
                    <SafeImage
                      src={grp.coverUrl || GROUP_COVER_PRESETS[0].url}
                      alt={grp.name}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                      fallbackTitle={grp.name}
                    />
                    <div
                      className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-black/10"
                      aria-hidden="true"
                    />
                    <div
                      className="absolute inset-x-0 top-0 h-1.5"
                      style={{ backgroundColor: accent }}
                      aria-hidden="true"
                    />
                    {grp.unreadCount > 0 && (
                      <span className="absolute top-4 right-4 text-xs font-bold text-white bg-[#FF4D29] px-3 py-1.5 rounded-xl tabular-nums shadow-sm">
                        {grp.unreadCount} unread
                      </span>
                    )}
                    <div className="absolute bottom-5 left-6 right-6 flex items-end text-white">
                      <div className="flex items-center gap-3.5 min-w-0 w-full">
                        <div
                          className="h-14 w-14 rounded-2xl border-2 border-white/90 flex items-center justify-center font-display font-bold text-lg shrink-0 overflow-hidden shadow-md"
                          style={{ backgroundColor: grp.avatarUrl ? undefined : accent }}
                        >
                          {grp.avatarUrl ? (
                            <SafeImage
                              src={grp.avatarUrl}
                              alt={grp.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            grp.name
                              .split(' ')
                              .filter(Boolean)
                              .slice(0, 2)
                              .map((w) => w[0]?.toUpperCase())
                              .join('')
                          )}
                        </div>
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <h3 className="font-display text-2xl font-bold leading-tight truncate">
                            {grp.name}
                          </h3>
                          {grp.tagline && (
                            <p className="text-xs sm:text-sm text-white/85 truncate">{grp.tagline}</p>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Spacious Body */}
                  <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between gap-5 w-full">
                    <div className="space-y-3">
                      <p className="text-xs sm:text-sm font-semibold text-slate-500 tabular-nums">
                        {grp.groupType === 'private'
                          ? 'Private Circle'
                          : grp.groupType === 'temporary'
                          ? 'Temporary Squad'
                          : 'Open Circle'}
                        <span aria-hidden="true"> · </span>
                        {grp.members.length} {grp.members.length === 1 ? 'member' : 'members'}
                        <span aria-hidden="true"> · </span>
                        {upcomingCount} upcoming {upcomingCount === 1 ? 'plan' : 'plans'}
                      </p>

                      {grp.description && (
                        <p className="text-sm sm:text-base text-slate-700 leading-relaxed line-clamp-3">
                          {grp.description}
                        </p>
                      )}
                    </div>

                    {/* Breathable Upcoming Plan / Update Highlight Box */}
                    <div className="rounded-2xl bg-[#F8F9FA] border border-slate-100 p-4 text-xs sm:text-sm text-slate-700">
                      {nextPlan ? (
                        <div className="flex items-start gap-2.5">
                          <Calendar className="h-4 w-4 text-[#FF4D29] shrink-0 mt-0.5" />
                          <div className="min-w-0">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                              Next Plan · {nextPlan.date}
                            </span>
                            <span className="font-bold text-slate-900 leading-snug block mt-0.5">
                              {nextPlan.title}
                            </span>
                          </div>
                        </div>
                      ) : grp.latestUpdate ? (
                        <div className="flex items-start gap-2.5">
                          <MessageSquare className="h-4 w-4 text-[#FF4D29] shrink-0 mt-0.5" />
                          <span className="line-clamp-2 leading-relaxed">{grp.latestUpdate}</span>
                        </div>
                      ) : (
                        <span className="text-slate-500">
                          Ready for spontaneous plans, polls, and group chat
                        </span>
                      )}
                    </div>

                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="flex items-center -space-x-2 shrink-0">
                          {grp.members.slice(0, 5).map((m) => (
                            <Avatar key={m.userId} name={m.name} src={m.avatarUrl} size="sm" />
                          ))}
                        </div>
                        <span className="text-xs font-medium text-slate-500 truncate">
                          {grp.members
                            .slice(0, 2)
                            .map((m) => m.name.split(' ')[0])
                            .join(', ')}
                          {grp.members.length > 2 ? ` +${grp.members.length - 2}` : ''}
                        </span>
                      </div>

                      <span className="text-xs sm:text-sm font-bold text-slate-900 inline-flex items-center gap-1 group-hover:text-[#FF4D29] transition-colors shrink-0">
                        <span>Open space</span>
                        <ArrowUpRight className="h-4 w-4" />
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* SECTION 3: DISCOVER GROUPS */}
      <section aria-labelledby="discover-groups-heading" className="space-y-6">
        <div className="flex items-baseline justify-between border-b border-slate-200 pb-3">
          <div>
            <h2 id="discover-groups-heading" className="font-display text-2xl font-bold text-slate-900">
              Discover Groups ({discoverGroups.length})
            </h2>
          </div>
          <span className="text-xs sm:text-sm text-slate-500">Open communities near you</span>
        </div>

        {discoverGroups.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-[2.25rem] p-12 text-center text-sm text-slate-500">
            You&apos;re already in all open campus communities!
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {discoverGroups.map((dg) => (
              <article
                key={dg.id}
                className="bg-white border border-slate-200/90 rounded-[2.5rem] overflow-hidden flex flex-col shadow-sm hover:shadow-lg transition-shadow"
              >
                <button
                  type="button"
                  onClick={() => setPreviewDiscoverGroup(dg)}
                  className="text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4D29] flex-1 flex flex-col"
                >
                  <div className="relative h-44 sm:h-48 w-full bg-slate-100 overflow-hidden shrink-0">
                    <SafeImage
                      src={dg.coverUrl || GROUP_COVER_PRESETS[2].url}
                      alt={dg.name}
                      className="w-full h-full object-cover"
                      fallbackTitle={dg.name}
                    />
                    <div
                      className="absolute inset-x-0 top-0 h-1.5"
                      style={{ backgroundColor: dg.accentColor || '#0D9488' }}
                      aria-hidden="true"
                    />
                  </div>

                  <div className="p-6 sm:p-7 space-y-2.5 flex-1">
                    <p className="text-xs sm:text-sm font-medium text-slate-500 tabular-nums">
                      {dg.joinPolicy === 'approval' ? 'Approval required' : 'Open join'}
                      <span aria-hidden="true"> · </span>
                      {dg.memberCount} {dg.memberCount === 1 ? 'member' : 'members'}
                      {dg.universityName ? ` · ${dg.universityName}` : ''}
                    </p>
                    <h3 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                      {dg.name}
                    </h3>
                    <p className="text-sm font-semibold text-slate-700">{dg.tagline}</p>
                    <p className="text-sm text-slate-600 leading-relaxed line-clamp-3">
                      {dg.description}
                    </p>
                  </div>
                </button>

                <div className="px-6 sm:px-7 pb-6 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                  <div className="flex items-center -space-x-2">
                    {dg.sampleMembers.slice(0, 4).map((m) => (
                      <Avatar key={m.userId} name={m.name} src={m.avatarUrl} size="sm" />
                    ))}
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setPreviewDiscoverGroup(dg)}
                      className="min-h-[42px] px-4 rounded-xl border border-slate-200 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Preview
                    </button>
                    {dg.myRequestStatus === 'requested' ? (
                      <span className="min-h-[42px] px-4 rounded-xl bg-slate-100 text-xs sm:text-sm font-semibold text-slate-600 inline-flex items-center">
                        Requested
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === dg.id}
                        onClick={() => handleJoinDiscoverGroup(dg.id)}
                        className="min-h-[42px] px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold whitespace-nowrap"
                      >
                        {dg.joinPolicy === 'approval' ? 'Request to join' : 'Join group'}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Preview Open Group Modal */}
      {previewDiscoverGroup && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewDiscoverGroup.name}`}
        >
          <div className="bg-white w-full sm:max-w-3xl rounded-t-[2rem] sm:rounded-[2.5rem] overflow-hidden shadow-2xl animate-spring-pop">
            <div className="relative h-48 sm:h-56 bg-[#0B132B]">
              <SafeImage
                src={previewDiscoverGroup.coverUrl || GROUP_COVER_PRESETS[2].url}
                alt={previewDiscoverGroup.name}
                className="w-full h-full object-cover opacity-75"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0B132B] via-[#0B132B]/40 to-transparent pointer-events-none" />
              <button
                type="button"
                aria-label="Close group preview"
                onClick={() => setPreviewDiscoverGroup(null)}
                className="absolute top-5 right-5 min-h-[46px] min-w-[46px] rounded-2xl bg-white/15 hover:bg-white/25 backdrop-blur-md text-white flex items-center justify-center"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6 sm:p-9 space-y-5">
              <div>
                <p className="text-xs font-medium text-slate-500 tabular-nums">
                  {previewDiscoverGroup.joinPolicy === 'approval' ? 'Approval required' : 'Open community'} ·{' '}
                  {previewDiscoverGroup.memberCount} members
                  {previewDiscoverGroup.universityName ? ` · ${previewDiscoverGroup.universityName}` : ''}
                </p>
                <h3 className="font-display text-2xl font-bold text-slate-900 mt-1">
                  {previewDiscoverGroup.name}
                </h3>
                <p className="text-sm font-medium text-slate-700 mt-0.5">
                  {previewDiscoverGroup.tagline}
                </p>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                {previewDiscoverGroup.description}
              </p>
              {previewDiscoverGroup.sharedInterests.length > 0 && (
                <p className="text-xs text-slate-500">
                  Interests: {previewDiscoverGroup.sharedInterests.join(' · ')}
                </p>
              )}
              <div className="pt-2 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <div className="flex items-center -space-x-1.5">
                    {previewDiscoverGroup.sampleMembers.map((m) => (
                      <Avatar key={m.userId} name={m.name} src={m.avatarUrl} size="xs" />
                    ))}
                  </div>
                  <span className="text-xs text-slate-500">Active members</span>
                </div>
                {previewDiscoverGroup.myRequestStatus === 'requested' ? (
                  <span className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-100 text-xs font-semibold text-slate-600 inline-flex items-center">
                    Request pending
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={busyId === previewDiscoverGroup.id}
                    onClick={() => handleJoinDiscoverGroup(previewDiscoverGroup.id)}
                    className="min-h-[42px] px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                  >
                    {previewDiscoverGroup.joinPolicy === 'approval' ? 'Request to join' : 'Join community'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Group Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Create a new group"
        >
          <div className="bg-white w-full sm:max-w-3xl max-h-[92vh] rounded-t-[2rem] sm:rounded-[2.5rem] overflow-hidden flex flex-col shadow-2xl animate-spring-pop">
            <div className="px-6 sm:px-8 py-6 bg-[#0B132B] text-white flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-bold text-[#FF4D29] uppercase tracking-wider">
                  New Squad Space
                </p>
                <h2 className="font-display text-2xl font-black text-white mt-0.5">
                  Create a new group
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close create group modal"
                onClick={() => setShowCreateModal(false)}
                className="min-h-[46px] min-w-[46px] rounded-2xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateGroup} className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-5">
              <div>
                <label htmlFor="cg-name" className="block text-xs font-semibold text-slate-700 mb-1">
                  Group name
                </label>
                <input
                  id="cg-name"
                  required
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Hostel 4 Midnight Crew, Film Society"
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 px-3.5 text-sm"
                />
              </div>

              <div>
                <label htmlFor="cg-tagline" className="block text-xs font-semibold text-slate-700 mb-1">
                  Tagline
                </label>
                <input
                  id="cg-tagline"
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder="e.g. Always down for chai or late-night food."
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 px-3.5 text-sm"
                />
              </div>

              <div>
                <label htmlFor="cg-desc" className="block text-xs font-semibold text-slate-700 mb-1">
                  Description
                </label>
                <textarea
                  id="cg-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="What do you usually do together?"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>

              {/* Group Type */}
              <div>
                <p className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1">
                  <Lock className="h-3.5 w-3.5 text-slate-400" />
                  <span>Group privacy &amp; format</span>
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'private', label: 'Private circle' },
                    { id: 'open', label: 'Open community' },
                    { id: 'temporary', label: 'Temporary' },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setGroupType(opt.id as any)}
                      className={`min-h-[40px] rounded-xl border text-xs font-semibold ${
                        groupType === opt.id
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {groupType !== 'private' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="cg-join" className="block text-xs font-semibold text-slate-700 mb-1">
                      How people join
                    </label>
                    <select
                      id="cg-join"
                      value={joinPolicy}
                      onChange={(e) => setJoinPolicy(e.target.value as any)}
                      className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-sm"
                    >
                      <option value="direct">Anyone on campus can join</option>
                      <option value="approval">Admin approval required</option>
                    </select>
                  </div>
                  {groupType === 'temporary' && (
                    <div>
                      <label htmlFor="cg-expiry" className="block text-xs font-semibold text-slate-700 mb-1">
                        End date (optional)
                      </label>
                      <input
                        id="cg-expiry"
                        type="date"
                        value={expiresAt}
                        onChange={(e) => setExpiresAt(e.target.value)}
                        className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Color & Cover Identity */}
              <div>
                <p className="text-xs font-semibold text-slate-700 mb-2">Accent color</p>
                <div className="flex flex-wrap gap-2">
                  {GROUP_ACCENT_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setAccentColor(c.hex)}
                      className={`min-h-[34px] px-3 py-1 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 ${
                        accentColor === c.hex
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

              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-semibold text-slate-700">Cover banner</p>
                  <label
                    htmlFor="cg-cover-file"
                    className="text-xs font-semibold text-[#FF4D29] cursor-pointer inline-flex items-center gap-1"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span>Upload photo</span>
                  </label>
                  <input
                    id="cg-cover-file"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const url = await readAndResizeImageFile(file, 1280, 0.82);
                      setCoverDataUrl(url);
                    }}
                    className="sr-only"
                  />
                </div>
                <div className="grid grid-cols-5 gap-2">
                  {GROUP_COVER_PRESETS.map((p) => (
                    <button
                      key={p.url}
                      type="button"
                      onClick={() => {
                        setCoverUrl(p.url);
                        setCoverDataUrl(null);
                      }}
                      className={`h-14 rounded-xl overflow-hidden border-2 ${
                        coverUrl === p.url && !coverDataUrl ? 'border-slate-900' : 'border-transparent'
                      }`}
                    >
                      <SafeImage src={p.url} alt={p.label} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Shared Interests */}
              <div>
                <p className="text-xs font-semibold text-slate-700 mb-1.5">Shared interests</p>
                <div className="flex flex-wrap gap-1.5">
                  {INTERESTS.slice(0, 8).map((item) => {
                    const active = sharedInterests.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() =>
                          setSharedInterests((prev) =>
                            prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
                          )
                        }
                        className={`px-2.5 py-1 rounded-xl border text-xs font-medium ${
                          active
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Invite Accepted Friends Only */}
              <div>
                <p className="text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1">
                  <Users className="h-3.5 w-3.5 text-slate-400" />
                  <span>Invite friends ({memberIds.length} selected)</span>
                </p>
                {friendStudents.length === 0 ? (
                  <p className="text-xs text-slate-500 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
                    Only accepted friends can be added — send a friend request on Discover first.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto">
                    {friendStudents.map((s) => {
                      const active = memberIds.includes(s.id);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() =>
                            setMemberIds((prev) =>
                              prev.includes(s.id) ? prev.filter((id) => id !== s.id) : [...prev, s.id]
                            )
                          }
                          className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 ${
                            active
                              ? 'bg-[#0B132B] border-[#0B132B] text-white'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                          }`}
                        >
                          {active && <Check className="h-3.5 w-3.5" />}
                          <span>{s.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={creating}
                className="w-full min-h-[46px] rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-sm font-semibold flex items-center justify-center gap-2"
              >
                {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Create group space</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
