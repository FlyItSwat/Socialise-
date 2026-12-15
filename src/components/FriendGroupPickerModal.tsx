import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Compass,
  Loader2,
  NotebookPen,
  Search,
  Sparkles,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type {
  ConnectionCandidate,
  GroupItem,
  StudentSummary,
  UserProfile,
} from '../types.ts';
import {
  getFriendNoteKey,
  getGroupNoteKey,
  type ConciergeHangoutMode,
  type PersonalityNotesMap,
} from '../utils/conciergeFlow.ts';
import { getAcceptedFriendIdSet } from '../utils/friendsGuard.ts';
import { dedupePeopleList } from '../utils/dedupe.ts';
import { Avatar } from './BrandMark.tsx';

interface FriendGroupPickerModalProps {
  isOpen: boolean;
  currentUser: UserProfile;
  mode: ConciergeHangoutMode;
  selectedGroupId: number | null;
  selectedFriendIds: number[];
  groups: GroupItem[];
  students: StudentSummary[];
  connections: ConnectionCandidate[];
  personalityNotes: PersonalityNotesMap;
  onSaveNote: (key: string, note: string) => void;
  onApplySelection: (next: {
    mode: ConciergeHangoutMode;
    groupId: number | null;
    friendIds: number[];
  }) => void;
  onClose: () => void;
}

export function FriendGroupPickerModal({
  isOpen,
  currentUser,
  mode,
  selectedGroupId,
  selectedFriendIds,
  groups,
  students,
  connections,
  personalityNotes,
  onSaveNote,
  onApplySelection,
  onClose,
}: FriendGroupPickerModalProps) {
  const [activeTab, setActiveTab] = useState<ConciergeHangoutMode>(mode);
  const [draftGroupId, setDraftGroupId] = useState<number | null>(selectedGroupId);
  const [draftFriendIds, setDraftFriendIds] = useState<number[]>(selectedFriendIds);
  const [search, setSearch] = useState('');
  const [editingNoteKey, setEditingNoteKey] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  React.useEffect(() => {
    if (!isOpen) return;
    setActiveTab(mode);
    setDraftGroupId(selectedGroupId);
    setDraftFriendIds(selectedFriendIds);
    setSearch('');
    setEditingNoteKey(null);
  }, [isOpen, mode, selectedGroupId, selectedFriendIds]);

  const connMap = useMemo(() => new Map(connections.map((c) => [c.id, c])), [connections]);
  const acceptedFriendIds = useMemo(() => getAcceptedFriendIdSet(connections), [connections]);
  const myInterestsSet = useMemo(
    () => new Set((currentUser.interests ?? []).map((i) => i.toLowerCase())),
    [currentUser.interests]
  );

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        g.description.toLowerCase().includes(q) ||
        g.sharedInterests.some((s) => s.toLowerCase().includes(q))
    );
  }, [groups, search]);

  const sortedStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return dedupePeopleList(students)
      .filter((s) => s.id !== currentUser.id && acceptedFriendIds.has(s.id))
      .filter((s) => {
        if (!q) return true;
        return (
          s.name.toLowerCase().includes(q) ||
          s.batch.toLowerCase().includes(q) ||
          s.interests.some((i) => i.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        const aSelected = draftFriendIds.includes(a.id) ? 1 : 0;
        const bSelected = draftFriendIds.includes(b.id) ? 1 : 0;
        if (aSelected !== bSelected) return bSelected - aSelected;
        return a.name.localeCompare(b.name);
      });
  }, [students, currentUser.id, acceptedFriendIds, search, draftFriendIds]);

  if (!isOpen || typeof document === 'undefined') return null;

  const openNoteEditor = (key: string) => {
    setEditingNoteKey(key);
    setNoteDraft(personalityNotes[key] || '');
  };

  const commitNote = (key: string) => {
    onSaveNote(key, noteDraft.trim());
    setEditingNoteKey(null);
  };

  const toggleFriend = (id: number) => {
    setDraftFriendIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleConfirm = () => {
    if (activeTab === 'solo') {
      onApplySelection({ mode: 'solo', groupId: null, friendIds: [] });
      onClose();
      return;
    }
    if (activeTab === 'group') {
      const targetGroup = draftGroupId ?? groups[0]?.id ?? null;
      if (targetGroup) {
        onApplySelection({ mode: 'group', groupId: targetGroup, friendIds: [] });
        onClose();
        return;
      }
      onApplySelection({ mode: 'solo', groupId: null, friendIds: [] });
      onClose();
      return;
    }
    if (draftFriendIds.length > 0) {
      onApplySelection({ mode: 'friend', groupId: null, friendIds: draftFriendIds });
      onClose();
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[90] bg-slate-900/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-6 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Choose who is coming"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full sm:max-w-4xl max-h-[92dvh] flex flex-col rounded-t-[2rem] sm:rounded-[2.5rem] border border-slate-200 shadow-2xl overflow-hidden animate-spring-pop">
        {/* Midnight Navy Header */}
        <div className="px-7 sm:px-10 py-7 bg-[#0B132B] text-white flex items-start justify-between gap-4 shrink-0">
          <div>

            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white mt-1">
              Who are you hanging out with?
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close companion selector"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 text-white flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-6 sm:px-8 pt-5 pb-3 shrink-0 space-y-3.5 border-b border-slate-100">
          <div className="grid grid-cols-3 gap-2.5">
            {[
              { id: 'group' as const, label: `Squads (${groups.length})`, Icon: Users },
              { id: 'friend' as const, label: 'Friends', Icon: UserPlus },
              { id: 'solo' as const, label: 'Solo / Open', Icon: Compass },
            ].map(({ id, label, Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveTab(id)}
                  className={`min-h-[46px] px-3.5 rounded-2xl text-xs sm:text-sm font-bold border transition-all flex items-center justify-center gap-2 press-scale ${
                    active
                      ? 'border-[#0B132B] bg-[#0B132B] text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </div>

          {activeTab !== 'solo' && (
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  activeTab === 'group'
                    ? 'Search squads by name or vibe...'
                    : 'Search friends by name, batch, or interest...'
                }
                className="w-full min-h-[46px] rounded-2xl border border-slate-200 bg-slate-50 pl-11 pr-4 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#FF4D29]/25 focus:bg-white"
              />
            </div>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-5 space-y-3">
          {activeTab === 'solo' && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 space-y-2">
              <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
                <Sparkles className="h-4 w-4 text-[#FF4D29]" />
                <span>Solo or Open to Campus Peers</span>
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                AI will tailor 3 spontaneous ideas around campus based on your mood and timing. Any plan you launch in this mode is open for peers nearby to join.
              </p>
            </div>
          )}

          {activeTab === 'group' && (
            <>
              {filteredGroups.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
                  No squads found matching "{search}". Try Friends or Solo!
                </div>
              ) : (
                filteredGroups.map((grp) => {
                  const selected = draftGroupId === grp.id;
                  const noteKey = getGroupNoteKey(grp.id);
                  const savedNote = personalityNotes[noteKey] || '';
                  const activeMemCount = grp.members.filter((m) => m.status === 'active').length;
                  return (
                    <div
                      key={grp.id}
                      className={`rounded-2xl border p-3.5 transition-all ${
                        selected
                          ? 'border-[#FF4D29] bg-[#FF4D29]/[0.04]'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setDraftGroupId(grp.id)}
                        className="w-full text-left flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-display text-base font-bold text-slate-900 truncate">
                              {grp.name}
                            </span>
                            {selected && (
                              <span className="text-[11px] font-bold text-[#FF4D29]">Selected</span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 truncate">
                            {activeMemCount} active members
                            {grp.sharedInterests.length > 0
                              ? ` · ${grp.sharedInterests.slice(0, 3).join(' · ')}`
                              : ''}
                          </p>
                          {savedNote && (
                            <p className="text-xs text-slate-700 bg-slate-100/80 rounded-xl px-2.5 py-1.5 mt-1">
                              Saved vibe note: {savedNote}
                            </p>
                          )}
                        </div>
                        <div
                          className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                            selected
                              ? 'bg-[#FF4D29] border-[#FF4D29] text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {selected && <Check className="h-3.5 w-3.5" />}
                        </div>
                      </button>

                      {/* Personality / Vibe Note editor */}
                      <div className="mt-2.5 pt-2 border-t border-slate-100">
                        {editingNoteKey === noteKey ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={noteDraft}
                              onChange={(e) => setNoteDraft(e.target.value)}
                              maxLength={140}
                              placeholder="e.g., prefers budget spots, loves late-night street food"
                              className="flex-1 min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#FF4D29]/25"
                            />
                            <button
                              type="button"
                              onClick={() => commitNote(noteKey)}
                              className="min-h-[38px] px-3 rounded-xl bg-slate-900 text-white text-xs font-bold"
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openNoteEditor(noteKey)}
                            className="text-xs font-semibold text-slate-600 hover:text-[#FF4D29] inline-flex items-center gap-1.5 min-h-[32px]"
                          >
                            <NotebookPen className="h-3.5 w-3.5" />
                            <span>
                              {savedNote ? 'Edit squad personality note' : 'Add squad personality note for AI'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </>
          )}

          {activeTab === 'friend' && (
            <>
              {sortedStudents.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 p-7 text-center text-sm text-slate-600 space-y-1">
                  <p className="font-bold text-slate-900">
                    {search.trim()
                      ? `No accepted friends match "${search}".`
                      : 'No accepted friends available yet.'}
                  </p>
                  <p className="text-xs text-slate-500">
                    Only accepted friends can be invited to private outings — connect with people on Discover first.
                  </p>
                </div>
              ) : (
                sortedStudents.map((st) => {
                  const selected = draftFriendIds.includes(st.id);
                  const conn = connMap.get(st.id);
                  const shared = st.interests.filter((i) => myInterestsSet.has(i.toLowerCase()));
                  const noteKey = getFriendNoteKey(st.id);
                  const savedNote = personalityNotes[noteKey] || '';
                  return (
                    <div
                      key={st.id}
                      className={`rounded-2xl border p-3.5 transition-all ${
                        selected
                          ? 'border-[#FF4D29] bg-[#FF4D29]/[0.04]'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleFriend(st.id)}
                        className="w-full text-left flex items-start gap-3"
                      >
                        <Avatar name={st.name} src={st.avatarUrl} size="sm" />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-sm text-slate-900 truncate">
                              {st.name}
                            </span>
                            <div
                              className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                                selected
                                  ? 'bg-[#FF4D29] border-[#FF4D29] text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {selected && <Check className="h-3.5 w-3.5" />}
                            </div>
                          </div>
                          <p className="text-xs text-slate-500 truncate">
                            {st.batch}
                            {conn?.connectionStatus === 'connected' ? ' · Friend' : ''}
                            {conn?.todayMood ? ` · Mood: ${conn.todayMood}` : ''}
                            {shared.length > 0
                              ? ` · Shared: ${shared.slice(0, 2).join(', ')}`
                              : st.interests.length > 0
                              ? ` · ${st.interests.slice(0, 2).join(', ')}`
                              : ''}
                          </p>
                          {savedNote && (
                            <p className="text-xs text-slate-700 bg-slate-100/80 rounded-xl px-2.5 py-1.5 mt-1">
                              Personality note: {savedNote}
                            </p>
                          )}
                        </div>
                      </button>

                      <div className="mt-2 pt-2 border-t border-slate-100 pl-11">
                        {editingNoteKey === noteKey ? (
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={noteDraft}
                              onChange={(e) => setNoteDraft(e.target.value)}
                              maxLength={140}
                              placeholder={`How does ${st.name.split(' ')[0]} like to hang out?`}
                              className="flex-1 min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#FF4D29]/25"
                            />
                            <button
                              type="button"
                              onClick={() => commitNote(noteKey)}
                              className="min-h-[38px] px-3 rounded-xl bg-slate-900 text-white text-xs font-bold"
                            >
                              Save
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openNoteEditor(noteKey)}
                            className="text-xs font-semibold text-slate-600 hover:text-[#FF4D29] inline-flex items-center gap-1.5 min-h-[30px]"
                          >
                            <NotebookPen className="h-3.5 w-3.5" />
                            <span>
                              {savedNote ? 'Edit personality note' : 'Save personality note for AI'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="px-6 sm:px-8 py-5 border-t border-slate-100 bg-white shrink-0 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm text-slate-500">
            {activeTab === 'group' && draftGroupId
              ? 'Plan will be private to this squad'
              : activeTab === 'friend' && draftFriendIds.length > 0
              ? `Private to you + ${draftFriendIds.length} friend${draftFriendIds.length > 1 ? 's' : ''}`
              : activeTab === 'friend'
              ? 'Tap 1 or more friends above'
              : 'Open for peers nearby to join'}
          </div>
          <button
            type="button"
            disabled={activeTab === 'friend' && draftFriendIds.length === 0}
            onClick={handleConfirm}
            className="min-h-[48px] px-6 rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] disabled:opacity-40 text-white text-sm font-bold shrink-0 press-scale"
          >
            Confirm Selection
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

interface AddFriendsToPlanModalProps {
  isOpen: boolean;
  activityId: number;
  activityTitle: string;
  currentUserId: number;
  students: StudentSummary[];
  connections?: ConnectionCandidate[];
  existingParticipantIds?: number[];
  onClose: () => void;
  onAdded: (addedCount: number) => Promise<void> | void;
}

export function AddFriendsToPlanModal({
  isOpen,
  activityId,
  activityTitle,
  currentUserId,
  students,
  connections = [],
  existingParticipantIds = [],
  onClose,
  onAdded,
}: AddFriendsToPlanModalProps) {
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [search, setSearch] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    if (!isOpen) return;
    setSelectedIds([]);
    setSearch('');
    setError(null);
  }, [isOpen, activityId]);

  const acceptedFriendIds = useMemo(() => getAcceptedFriendIdSet(connections), [connections]);

  const candidates = useMemo(() => {
    const exclude = new Set([currentUserId, ...existingParticipantIds]);
    const q = search.trim().toLowerCase();
    return students
      .filter((s) => !exclude.has(s.id) && acceptedFriendIds.has(s.id))
      .filter((s) => !q || s.name.toLowerCase().includes(q) || s.batch.toLowerCase().includes(q));
  }, [students, acceptedFriendIds, currentUserId, existingParticipantIds, search]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleAdd = async () => {
    if (selectedIds.length === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetch<{ ok: boolean; addedCount: number }>(
        `/api/activities/${activityId}/add-friends`,
        {
          method: 'POST',
          body: JSON.stringify({ friendIds: selectedIds }),
        }
      );
      await onAdded(res.addedCount ?? selectedIds.length);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Could not add friends to this plan.');
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[92] bg-slate-900/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Add friends to private plan"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full sm:max-w-3xl max-h-[88dvh] flex flex-col rounded-t-[2rem] sm:rounded-[2.5rem] border border-slate-200 shadow-2xl overflow-hidden animate-spring-pop">
        <div className="px-6 sm:px-8 py-6 bg-[#0B132B] text-white flex items-start justify-between gap-4 shrink-0">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#FF4D29]">Expand this plan</p>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white mt-1 line-clamp-1">
              Add friends to {activityTitle}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close add friends modal"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 text-white flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-6 sm:px-8 pt-5 pb-3 border-b border-slate-100">
          <div className="relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search people to add..."
              className="w-full min-h-[46px] rounded-2xl border border-slate-200 bg-slate-50 pl-11 pr-4 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#FF4D29]/25 focus:bg-white"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-5 space-y-2.5">
          {candidates.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-600">
              No eligible accepted friends left to add. Connect with people on Discover first!
            </div>
          ) : candidates.map((st) => {
            const checked = selectedIds.includes(st.id);
            return (
              <button
                key={st.id}
                type="button"
                onClick={() =>
                  setSelectedIds((prev) =>
                    prev.includes(st.id) ? prev.filter((x) => x !== st.id) : [...prev, st.id]
                  )
                }
                className={`w-full min-h-[60px] px-4 py-3 rounded-2xl border text-left flex items-center justify-between gap-3 transition-all ${
                  checked
                    ? 'border-[#FF4D29] bg-[#FF4D29]/[0.04]'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={st.name} src={st.avatarUrl} size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">{st.name}</p>
                    <p className="text-xs text-slate-500 truncate">{st.batch}</p>
                  </div>
                </div>
                <div
                  className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                    checked ? 'bg-[#FF4D29] border-[#FF4D29] text-white' : 'border-slate-300'
                  }`}
                >
                  {checked && <Check className="h-3.5 w-3.5" />}
                </div>
              </button>
            );
          })}
        </div>

        {error && (
          <div className="mx-6 sm:mx-8 my-2 rounded-2xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        <div className="px-6 sm:px-8 py-5 border-t border-slate-100 bg-white flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] px-5 rounded-2xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={selectedIds.length === 0 || submitting}
            onClick={handleAdd}
            className="min-h-[46px] px-6 rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] disabled:opacity-40 text-white text-sm font-bold inline-flex items-center gap-2 press-scale"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>
              Add {selectedIds.length > 0 ? `${selectedIds.length} ` : ''}Friend
              {selectedIds.length === 1 ? '' : 's'}
            </span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
