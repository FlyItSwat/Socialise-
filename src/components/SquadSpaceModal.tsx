import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Users, X } from 'lucide-react';
import type { CuratedSuggestion } from '../shared/constants.ts';
import type {
  ConnectionCandidate,
  DiscoverGroupItem,
  GroupItem,
  GroupMemoriesBundle,
  StudentSummary,
  UserProfile,
} from '../types.ts';
import { GroupsView } from './GroupsView.tsx';

interface SquadSpaceModalProps {
  isOpen: boolean;
  currentUser: UserProfile;
  myGroups: GroupItem[];
  discoverGroups: DiscoverGroupItem[];
  invitations: GroupItem[];
  students: StudentSummary[];
  connections?: ConnectionCandidate[];
  groupMemories: GroupMemoriesBundle[];
  activeGroupId: number | null;
  onSelectGroup: (groupId: number | null) => void;
  onClose: () => void;
  onRefresh: () => Promise<void>;
  onOpenActivity: (activityId: number) => void;
  onCreatePlanInGroup: (groupId: number, suggestion?: CuratedSuggestion) => void;
  onRunGroupEngine: (groupId: number) => void;
  onPlayGroupGame?: (groupId: number) => void;
  onOpenMealCall?: (groupId: number) => void;
  onOpenMeetingPoint?: () => void;
}

export function SquadSpaceModal({
  isOpen,
  currentUser,
  myGroups,
  discoverGroups,
  invitations,
  students,
  connections = [],
  groupMemories,
  activeGroupId,
  onSelectGroup,
  onClose,
  onRefresh,
  onOpenActivity,
  onCreatePlanInGroup,
  onRunGroupEngine,
  onPlayGroupGame,
  onOpenMealCall,
  onOpenMeetingPoint,
}: SquadSpaceModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activeGroup = activeGroupId
    ? myGroups.find((g) => g.id === activeGroupId) || null
    : null;

  return createPortal(
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-2 sm:p-5 bg-slate-950/65 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label={activeGroup ? `${activeGroup.name} Squad Space` : 'Squad Spaces'}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl max-h-[92svh] bg-[#FAF9F6] border border-slate-200 rounded-[2rem] shadow-2xl overflow-hidden flex flex-col">
        {/* Popup Header */}
        <header className="px-4 sm:px-6 py-3.5 bg-[#0B132B] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-[#FF4D29] text-white flex items-center justify-center shrink-0">
              <Users className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#FF7A59]">
                Squad Space
              </p>
              <h2 className="font-display text-base sm:text-lg font-black text-white truncate">
                {activeGroup ? activeGroup.name : 'Your Squads & Circles'}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              aria-label="Close squad space"
              onClick={onClose}
              className="min-h-[42px] min-w-[42px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* Scrollable Squad Workspace */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-7 min-h-0">
          <GroupsView
            currentUser={currentUser}
            myGroups={myGroups}
            discoverGroups={discoverGroups}
            invitations={invitations}
            students={students}
            connections={connections}
            groupMemories={groupMemories}
            activeGroupId={activeGroupId}
            onSelectGroup={onSelectGroup}
            onRefresh={onRefresh}
            onOpenActivity={onOpenActivity}
            onCreatePlanInGroup={onCreatePlanInGroup}
            onRunGroupEngine={onRunGroupEngine}
            onQuickDecideGroup={onRunGroupEngine}
            onPlayGroupGame={onPlayGroupGame}
            onOpenMealCall={onOpenMealCall}
            onOpenMeetingPoint={onOpenMeetingPoint}
          />
        </div>
      </div>
    </div>,
    document.body
  );
}
