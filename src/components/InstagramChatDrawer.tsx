import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  BellRing,
  CalendarPlus,
  Camera,
  Loader2,
  MessageCircle,
  Search,
  Send,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { apiFetch, readAndResizeImageFile } from '../lib/api.ts';
import type {
  DirectConversationSummary,
  DirectMessageItem,
  GroupItem,
  GroupMessageItem,
  UserProfile,
} from '../types.ts';
import {
  buildUnifiedInbox,
  filterUnifiedInbox,
  formatRelativeMessageTime,
  mergeDirectMessage,
  mergeGroupMessage,
  sortConversationsByRecent,
  type UnifiedChatThread,
  type UnifiedThreadKey,
} from '../utils/messaging.ts';
import { Avatar, SafeImage } from './BrandMark.tsx';
import { MessageThreadSkeleton } from './LoadingSkeletons.tsx';

interface InstagramChatDrawerProps {
  isOpen: boolean;
  currentUser: UserProfile;
  groups: GroupItem[];
  initialThreadKey?: UnifiedThreadKey | null;
  latestDmMessage?: DirectMessageItem | null;
  latestGroupMessage?: { groupId: number; groupName: string; message: GroupMessageItem } | null;
  onClose: () => void;
  onOpenGroupSpace: (groupId: number | null) => void;
  onOpenActivity: (activityId: number) => void;
  onInviteFriendToPlan: (peerId: number, peerName: string) => void;
  onDmUnreadChange?: (unread: number) => void;
  onRefreshWorkspace: () => Promise<void>;
}

const DM_STARTERS = [
  'Chai Shai in 10?',
  'Down for turf later?',
  'Murthal tonight?',
  'Free after 5 PM?',
];

const GROUP_STARTERS = [
  'Roll call — who is free now?',
  'Heading to Chai Shai in 15 mins',
  'Auto split from Gate 1?',
  'Vote on the latest plan!',
];

export function InstagramChatDrawer({
  isOpen,
  currentUser,
  groups,
  initialThreadKey,
  latestDmMessage,
  latestGroupMessage,
  onClose,
  onOpenGroupSpace,
  onOpenActivity,
  onInviteFriendToPlan,
  onDmUnreadChange,
  onRefreshWorkspace,
}: InstagramChatDrawerProps) {
  const [dmConversations, setDmConversations] = useState<DirectConversationSummary[]>([]);
  const [loadingInbox, setLoadingInbox] = useState(true);
  const [filter, setFilter] = useState<'all' | 'friends' | 'groups'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedKey, setSelectedKey] = useState<UnifiedThreadKey | null>(initialThreadKey ?? null);
  const [mobileThreadOpen, setMobileThreadOpen] = useState<boolean>(Boolean(initialThreadKey));

  const [dmMessages, setDmMessages] = useState<DirectMessageItem[]>([]);
  const [groupMessagesMap, setGroupMessagesMap] = useState<Record<number, GroupMessageItem[]>>({});
  const [loadingThread, setLoadingThread] = useState(false);

  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const onRefreshWorkspaceRef = useRef(onRefreshWorkspace);
  onRefreshWorkspaceRef.current = onRefreshWorkspace;
  const onDmUnreadChangeRef = useRef(onDmUnreadChange);
  onDmUnreadChangeRef.current = onDmUnreadChange;

  // Sync group messages cache from workspace props whenever groups refresh
  useEffect(() => {
    setGroupMessagesMap((prev) => {
      const next = { ...prev };
      for (const g of groups) {
        const existing = next[g.id] ?? [];
        let merged = [...(g.messages || [])];
        for (const cached of existing) {
          merged = mergeGroupMessage(merged, cached);
        }
        next[g.id] = merged;
      }
      return next;
    });
  }, [groups]);

  const loadDmConversations = useCallback(async (silent = false) => {
    if (!silent) setLoadingInbox(true);
    try {
      const res = await apiFetch<{ conversations: DirectConversationSummary[] }>(
        '/api/dm/conversations'
      );
      setDmConversations(sortConversationsByRecent(res.conversations));
    } catch (err: any) {
      if (!silent) setError(err.message || 'Could not load chats.');
    } finally {
      if (!silent) setLoadingInbox(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      loadDmConversations();
    }
  }, [isOpen, loadDmConversations]);

  // Update unread DM badge cleanly after state commits
  useEffect(() => {
    if (loadingInbox) return;
    const unread = dmConversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0);
    onDmUnreadChangeRef.current?.(unread);
  }, [dmConversations, loadingInbox]);

  const groupsWithCachedMsgs = useMemo(
    () =>
      groups.map((g) => ({
        ...g,
        messages: groupMessagesMap[g.id] ?? g.messages ?? [],
      })),
    [groups, groupMessagesMap]
  );

  const unifiedThreads = useMemo(
    () => buildUnifiedInbox(dmConversations, groupsWithCachedMsgs, currentUser.id),
    [dmConversations, groupsWithCachedMsgs, currentUser.id]
  );

  // Default thread selection when drawer opens
  useEffect(() => {
    if (!isOpen) return;
    if (initialThreadKey) {
      setSelectedKey(initialThreadKey);
      setMobileThreadOpen(true);
      return;
    }
    setSelectedKey((prev) => {
      if (prev && unifiedThreads.some((t) => t.key === prev)) return prev;
      return unifiedThreads[0]?.key ?? null;
    });
  }, [isOpen, initialThreadKey, unifiedThreads]);

  const filteredThreads = useMemo(
    () => filterUnifiedInbox(unifiedThreads, filter, searchQuery),
    [unifiedThreads, filter, searchQuery]
  );

  const activeThread: UnifiedChatThread | null = useMemo(
    () => unifiedThreads.find((t) => t.key === selectedKey) ?? null,
    [unifiedThreads, selectedKey]
  );

  const activeGroup: GroupItem | null = useMemo(() => {
    if (!activeThread || activeThread.kind !== 'group') return null;
    return groupsWithCachedMsgs.find((g) => g.id === activeThread.targetId) ?? null;
  }, [activeThread, groupsWithCachedMsgs]);

  // Fetch DM thread history or mark group chat read whenever active thread changes
  useEffect(() => {
    if (!isOpen || !activeThread) return;
    setError(null);

    if (activeThread.kind === 'dm') {
      let active = true;
      setLoadingThread(true);
      apiFetch<{ messages: DirectMessageItem[] }>(`/api/dm/${activeThread.targetId}/messages`)
        .then((res) => {
          if (!active) return;
          setDmMessages(res.messages);
          setDmConversations((prev) =>
            prev.map((c) => (c.peerId === activeThread.targetId ? { ...c, unreadCount: 0 } : c))
          );
        })
        .catch((err: any) => {
          if (active) setError(err.message || 'Could not load conversation.');
        })
        .finally(() => {
          if (active) setLoadingThread(false);
        });
      return () => {
        active = false;
      };
    }

    // Group thread: clear unread count on server if needed
    if (activeThread.kind === 'group' && activeThread.unreadCount > 0) {
      apiFetch(`/api/groups/${activeThread.targetId}/read`, {
        method: 'POST',
        body: '{}',
      })
        .then(() => onRefreshWorkspaceRef.current())
        .catch(() => {});
    }
  }, [isOpen, activeThread?.key]);

  // Real-time incoming DM sync
  useEffect(() => {
    if (!latestDmMessage) return;
    const msg = latestDmMessage;
    const peerId = msg.senderId === currentUser.id ? msg.recipientId : msg.senderId;

    if (activeThread?.kind === 'dm' && activeThread.targetId === peerId && isOpen) {
      setDmMessages((prev) => mergeDirectMessage(prev, msg));
      if (msg.senderId === peerId) {
        apiFetch(`/api/dm/${peerId}/read`, { method: 'POST', body: '{}' }).catch(() => {});
      }
    }

    setDmConversations((prev) =>
      sortConversationsByRecent(
        prev.map((c) => {
          if (c.peerId !== peerId) return c;
          const isOpenThread = isOpen && activeThread?.kind === 'dm' && activeThread.targetId === peerId;
          const bumpUnread = msg.senderId === peerId && !isOpenThread;
          return {
            ...c,
            lastMessage: msg.content,
            lastMessageAt: msg.createdAt,
            lastMessageSenderId: msg.senderId,
            unreadCount: bumpUnread ? c.unreadCount + 1 : isOpenThread ? 0 : c.unreadCount,
          };
        })
      )
    );
  }, [latestDmMessage, currentUser.id, activeThread?.key, activeThread?.kind, activeThread?.targetId, isOpen]);

  // Real-time incoming Group message sync
  useEffect(() => {
    if (!latestGroupMessage) return;
    const { groupId, message } = latestGroupMessage;
    setGroupMessagesMap((prev) => ({
      ...prev,
      [groupId]: mergeGroupMessage(prev[groupId] ?? [], message),
    }));
    if (isOpen && activeThread?.kind === 'group' && activeThread.targetId === groupId) {
      apiFetch(`/api/groups/${groupId}/read`, { method: 'POST', body: '{}' }).catch(() => {});
    }
  }, [latestGroupMessage, isOpen, activeThread?.key, activeThread?.kind, activeThread?.targetId]);

  useEffect(() => {
    if (!isOpen) return;
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [isOpen, dmMessages.length, activeGroup?.messages.length, selectedKey]);

  const sendMessage = async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || !activeThread || sending) return;
    setSending(true);
    setError(null);
    setDraft('');
    try {
      if (activeThread.kind === 'dm') {
        const res = await apiFetch<{ message: DirectMessageItem }>(
          `/api/dm/${activeThread.targetId}/messages`,
          {
            method: 'POST',
            body: JSON.stringify({ content: clean }),
          }
        );
        setDmMessages((prev) => mergeDirectMessage(prev, res.message));
        setDmConversations((prev) =>
          sortConversationsByRecent(
            prev.map((c) =>
              c.peerId === activeThread.targetId
                ? {
                    ...c,
                    lastMessage: res.message.content,
                    lastMessageAt: res.message.createdAt,
                    lastMessageSenderId: currentUser.id,
                    unreadCount: 0,
                  }
                : c
            )
          )
        );
      } else {
        const res = await apiFetch<{ message: GroupMessageItem }>(
          `/api/groups/${activeThread.targetId}/messages`,
          {
            method: 'POST',
            body: JSON.stringify({ content: clean, messageType: 'text' }),
          }
        );
        setGroupMessagesMap((prev) => ({
          ...prev,
          [activeThread.targetId]: mergeGroupMessage(prev[activeThread.targetId] ?? [], res.message),
        }));
        await onRefreshWorkspace();
      }
    } catch (err: any) {
      setDraft(clean);
      setError(err.message || 'Could not send message.');
    } finally {
      setSending(false);
    }
  };

  const handleGroupPhotoShare = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeThread || activeThread.kind !== 'group') return;
    setSending(true);
    setError(null);
    try {
      const imageDataUrl = await readAndResizeImageFile(file);
      const res = await apiFetch<{ message: GroupMessageItem }>(
        `/api/groups/${activeThread.targetId}/messages`,
        {
          method: 'POST',
          body: JSON.stringify({
            content: 'Shared a squad photo',
            messageType: 'photo',
            imageDataUrl,
          }),
        }
      );
      setGroupMessagesMap((prev) => ({
        ...prev,
        [activeThread.targetId]: mergeGroupMessage(prev[activeThread.targetId] ?? [], res.message),
      }));
      await onRefreshWorkspace();
    } catch (err: any) {
      setError(err.message || 'Could not share photo.');
    } finally {
      setSending(false);
    }
  };

  if (!isOpen || typeof document === 'undefined') return null;

  const totalUnread = unifiedThreads.reduce((s, t) => s + t.unreadCount, 0);
  const friendUnread = unifiedThreads
    .filter((t) => t.kind === 'dm')
    .reduce((s, t) => s + t.unreadCount, 0);
  const groupUnread = unifiedThreads
    .filter((t) => t.kind === 'group')
    .reduce((s, t) => s + t.unreadCount, 0);

  return createPortal(
    <div
      className="fixed inset-0 z-[65] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center sm:p-5 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Instagram-style Chats"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full h-full sm:max-w-5xl sm:h-[86dvh] sm:rounded-3xl border border-slate-200 shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* LEFT PANE: Unified Friends + Groups Inbox */}
        <aside
          className={`md:col-span-5 border-r border-slate-200 flex-col bg-white min-h-0 ${
            mobileThreadOpen ? 'hidden md:flex' : 'flex'
          }`}
        >
          {/* Inbox Header */}
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 truncate">
                  @{currentUser.username}
                </h2>
                {totalUnread > 0 && (
                  <span className="min-w-[22px] h-5.5 px-1.5 rounded-full bg-[#FF4D29] text-white text-xs font-bold flex items-center justify-center tabular-nums">
                    {totalUnread}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">Friends &amp; squad chats</p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => onOpenGroupSpace(null)}
                className="min-h-[38px] px-3 rounded-xl bg-[#0B132B] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap press-scale"
              >
                <Users className="h-3.5 w-3.5 text-[#FF4D29]" />
                <span>Squads</span>
              </button>
              <button
                type="button"
                aria-label="Close chat panel"
                onClick={onClose}
                className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 flex items-center justify-center press-scale"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Instagram Notes / Active Campus Circles */}
          {unifiedThreads.length > 0 && (
            <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-3.5 overflow-x-auto no-scrollbar shrink-0 bg-[#F8F9FA]/70">
              {unifiedThreads.slice(0, 8).map((t) => {
                const selected = t.key === selectedKey;
                return (
                  <button
                    key={`rail-${t.key}`}
                    type="button"
                    onClick={() => {
                      setSelectedKey(t.key);
                      setMobileThreadOpen(true);
                    }}
                    className="flex flex-col items-center gap-1 shrink-0 press-scale group"
                  >
                    <span
                      className={`p-[2.5px] rounded-full ${
                        selected
                          ? 'bg-[#FF4D29]'
                          : t.kind === 'group'
                          ? 'bg-gradient-to-tr from-[#FF4D29] to-amber-400'
                          : 'bg-slate-200 group-hover:bg-slate-300'
                      }`}
                    >
                      <span className="block rounded-full bg-white p-[1.5px]">
                        <Avatar name={t.title} src={t.avatarUrl} size="md" />
                      </span>
                    </span>
                    <span className="text-[11px] font-semibold text-slate-700 max-w-[60px] truncate">
                      {t.kind === 'group' ? t.title.split(' ')[0] : t.title.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Filter Pills + Search */}
          <div className="p-3.5 sm:p-4 space-y-3 border-b border-slate-100 shrink-0">
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-2xl">
              {(
                [
                  { id: 'all', label: 'All', count: totalUnread },
                  { id: 'friends', label: 'Friends', count: friendUnread },
                  { id: 'groups', label: 'Groups', count: groupUnread },
                ] as const
              ).map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`min-h-[42px] px-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all press-scale ${
                      active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.count > 0 && (
                      <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#FF4D29] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                        {tab.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                aria-label="Search friends or groups"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search friends or squad groups..."
                className="w-full min-h-[46px] rounded-2xl border border-slate-200 bg-[#F8F9FA] pl-10 pr-4 text-sm text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#FF4D29]/20"
              />
            </div>
          </div>

          {/* Scrollable Unified Conversation List */}
          <div className="flex-1 overflow-y-auto p-3 space-y-1.5 min-h-0">
            {loadingInbox ? (
              <div className="space-y-2.5 p-1">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-[68px] rounded-2xl skeleton-shimmer" />
                ))}
              </div>
            ) : filteredThreads.length === 0 ? (
              <div className="py-12 text-center space-y-2 px-4">
                <MessageCircle className="h-8 w-8 text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-slate-800">No matching chats</p>
                <p className="text-xs text-slate-500">
                  Switch filters or clear search to message Ashoka friends and groups.
                </p>
              </div>
            ) : (
              filteredThreads.map((t) => {
                const active = t.key === selectedKey;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => {
                      setSelectedKey(t.key);
                      setMobileThreadOpen(true);
                    }}
                    className={`w-full min-h-[70px] p-3 rounded-2xl border text-left flex items-center gap-3 transition-all press-scale ${
                      active
                        ? 'bg-slate-900 border-slate-900 text-white shadow-sm'
                        : 'bg-white border-slate-200/75 hover:border-slate-300 hover:bg-slate-50 text-slate-900'
                    }`}
                  >
                    <div className="relative shrink-0">
                      <Avatar name={t.title} src={t.avatarUrl} size="md" />
                      {t.kind === 'group' && (
                        <span
                          className="absolute -bottom-0.5 -right-0.5 h-5 w-5 rounded-full bg-white text-slate-900 border border-slate-200 flex items-center justify-center shadow-xs"
                          title="Group chat"
                        >
                          <Users className="h-3 w-3 text-[#FF4D29]" />
                        </span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm sm:text-[15px] truncate">
                          {t.title}
                        </span>
                        {t.lastActivityAt && (
                          <span
                            className={`text-[11px] font-medium tabular-nums shrink-0 ${
                              active ? 'text-white/70' : 'text-slate-400'
                            }`}
                          >
                            {formatRelativeMessageTime(t.lastActivityAt)}
                          </span>
                        )}
                      </div>
                      <p
                        className={`text-xs truncate mt-0.5 ${
                          active ? 'text-white/80' : 'text-slate-500'
                        }`}
                      >
                        {t.preview}
                      </p>
                    </div>

                    {t.unreadCount > 0 && (
                      <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-[#FF4D29] text-white text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                        {t.unreadCount}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* RIGHT PANE: Active Friend or Squad Group Thread */}
        <section
          className={`md:col-span-7 flex-col bg-[#F8F9FA] min-h-0 ${
            mobileThreadOpen ? 'flex' : 'hidden md:flex'
          }`}
        >
          {!activeThread ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
              <MessageCircle className="h-12 w-12 text-slate-300" />
              <p className="font-display text-xl font-bold text-slate-900">Your Campus Inbox</p>
              <p className="text-sm text-slate-500 max-w-sm">
                Pick a friend or group squad on the left to chat live, share photos, or start a hangout.
              </p>
            </div>
          ) : (
            <>
              {/* Thread Top Header */}
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 bg-white flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    aria-label="Back to inbox"
                    onClick={() => setMobileThreadOpen(false)}
                    className="md:hidden min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 flex items-center justify-center shrink-0 press-scale"
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </button>
                  <Avatar name={activeThread.title} src={activeThread.avatarUrl} size="md" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <p className="font-display text-base sm:text-lg font-bold text-slate-900 truncate">
                        {activeThread.title}
                      </p>
                      {activeThread.kind === 'group' && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[11px] font-semibold text-slate-600 shrink-0">
                          Squad
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 truncate">{activeThread.subtitle}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {activeThread.kind === 'dm' ? (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onInviteFriendToPlan(activeThread.targetId, activeThread.title);
                      }}
                      className="min-h-[44px] px-3.5 sm:px-4 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap press-scale"
                    >
                      <CalendarPlus className="h-4 w-4 text-[#FF4D29]" />
                      <span className="hidden sm:inline">Invite to plan</span>
                      <span className="sm:hidden">Plan</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenGroupSpace(activeThread.targetId);
                      }}
                      className="min-h-[44px] px-3.5 sm:px-4 rounded-2xl bg-[#0B132B] hover:bg-slate-800 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap press-scale shadow-xs"
                    >
                      <Users className="h-4 w-4 text-[#FF4D29]" />
                      <span>Squad Space</span>
                      <ArrowUpRight className="h-4 w-4 text-[#FF4D29]" />
                    </button>
                  )}

                  <button
                    type="button"
                    aria-label="Close chat panel mobile"
                    onClick={onClose}
                    className="md:hidden min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 text-slate-600 flex items-center justify-center"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mx-4 mt-3 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2 text-xs text-red-700 shrink-0"
                >
                  {error}
                </div>
              )}

              {/* Scrollable Messages Stream */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 min-h-0">
                {loadingThread ? (
                  <MessageThreadSkeleton />
                ) : activeThread.kind === 'dm' ? (
                  dmMessages.length === 0 ? (
                    <div className="py-14 text-center space-y-2.5">
                      <Sparkles className="h-8 w-8 text-[#FF4D29] mx-auto" />
                      <p className="font-display text-base font-bold text-slate-900">
                        Say hi to {activeThread.title.split(' ')[0]}
                      </p>
                      <p className="text-xs sm:text-sm text-slate-500">
                        Tap a quick starter below or type a message.
                      </p>
                    </div>
                  ) : (
                    dmMessages.map((m) => {
                      const isMine = m.senderId === currentUser.id;
                      return (
                        <div
                          key={m.id}
                          className={`flex ${isMine ? 'justify-end' : 'justify-start'} animate-fade-in`}
                        >
                          <div
                            className={`max-w-[82%] sm:max-w-[74%] rounded-2xl px-4 py-3 text-sm sm:text-[15px] leading-relaxed shadow-xs ${
                              isMine
                                ? 'bg-[#FF4D29] text-white rounded-br-md'
                                : 'bg-white border border-slate-200 text-slate-900 rounded-bl-md'
                            }`}
                          >
                            <p className="whitespace-pre-wrap break-words">{m.content}</p>
                            <p
                              className={`text-[11px] mt-1 tabular-nums ${
                                isMine ? 'text-white/75 text-right' : 'text-slate-400'
                              }`}
                            >
                              {formatRelativeMessageTime(m.createdAt)}
                            </p>
                          </div>
                        </div>
                      );
                    })
                  )
                ) : !activeGroup || activeGroup.messages.length === 0 ? (
                  <div className="py-14 text-center space-y-2.5">
                    <Users className="h-8 w-8 text-[#FF4D29] mx-auto" />
                    <p className="font-display text-base font-bold text-slate-900">
                      Kick off {activeThread.title} chat
                    </p>
                    <p className="text-xs sm:text-sm text-slate-500">
                      Coordinate plans, share photos, and ping the whole squad instantly.
                    </p>
                  </div>
                ) : (
                  activeGroup.messages.map((m) => {
                    const isMine = m.userId === currentUser.id;
                    return (
                      <div
                        key={m.id}
                        className={`flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'} animate-fade-in`}
                      >
                        {!isMine && <Avatar name={m.senderName} src={m.senderAvatar} size="xs" />}
                        <div
                          className={`max-w-[80%] sm:max-w-[72%] rounded-2xl px-4 py-3 text-sm sm:text-[15px] leading-relaxed shadow-xs ${
                            m.messageType === 'meal_call'
                              ? 'bg-amber-50 border-2 border-amber-300 text-amber-950 font-semibold'
                              : isMine
                              ? 'bg-[#FF4D29] text-white rounded-br-md'
                              : 'bg-white border border-slate-200 text-slate-900 rounded-bl-md'
                          }`}
                        >
                          {m.messageType === 'meal_call' && (
                            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#FF4D29] flex items-center gap-1 mb-1">
                              <BellRing className="h-3 w-3" />
                              <span>Squad Meal Ring</span>
                            </p>
                          )}
                          {!isMine && (
                            <p className="text-[11px] font-bold text-[#FF4D29] mb-0.5">
                              {m.senderName}
                            </p>
                          )}
                          {m.imageUrl && (
                            <div className="mb-2 rounded-xl overflow-hidden bg-slate-100">
                              <SafeImage
                                src={m.imageUrl}
                                alt="Shared squad photo"
                                className="max-h-56 w-full object-cover"
                                fallbackTitle="Photo"
                              />
                            </div>
                          )}
                          <p className="whitespace-pre-wrap break-words">{m.content}</p>
                          {m.linkedActivityId && (
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenActivity(m.linkedActivityId!);
                              }}
                              className={`mt-2 min-h-[34px] px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1 ${
                                isMine
                                  ? 'bg-white/20 text-white hover:bg-white/30'
                                  : 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                              }`}
                            >
                              <span>View linked plan</span>
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <p
                            className={`text-[11px] mt-1 tabular-nums ${
                              isMine ? 'text-white/75 text-right' : 'text-slate-400'
                            }`}
                          >
                            {formatRelativeMessageTime(m.createdAt)}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={threadEndRef} />
              </div>

              {/* Composer */}
              <div className="p-3.5 sm:p-4 border-t border-slate-200 bg-white space-y-2.5 shrink-0">
                <div className="flex gap-2 overflow-x-auto no-scrollbar pb-0.5">
                  {(activeThread.kind === 'dm' ? DM_STARTERS : GROUP_STARTERS).map((txt) => (
                    <button
                      key={txt}
                      type="button"
                      disabled={sending}
                      onClick={() => sendMessage(txt)}
                      className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 bg-[#F8F9FA] hover:border-slate-900 text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 press-scale"
                    >
                      {txt}
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendMessage(draft);
                  }}
                  className="flex items-center gap-2"
                >
                  {activeThread.kind === 'group' && (
                    <>
                      <label
                        htmlFor="ig-drawer-group-photo"
                        title="Share photo in group chat"
                        className="min-h-[50px] min-w-[50px] rounded-2xl border border-slate-200 bg-[#F8F9FA] hover:bg-slate-100 text-slate-700 flex items-center justify-center cursor-pointer shrink-0 press-scale"
                      >
                        <Camera className="h-5 w-5" />
                      </label>
                      <input
                        id="ig-drawer-group-photo"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleGroupPhotoShare}
                        className="sr-only"
                      />
                    </>
                  )}
                  <input
                    type="text"
                    aria-label={`Message ${activeThread.title}`}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={`Message ${activeThread.kind === 'group' ? activeThread.title : activeThread.title.split(' ')[0]}...`}
                    className="flex-1 min-h-[50px] rounded-2xl border border-slate-200 bg-[#F8F9FA] px-4 text-sm sm:text-base text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#FF4D29]/25"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim() || sending}
                    aria-label="Send chat message"
                    className="min-h-[50px] px-4 sm:px-5 rounded-2xl bg-slate-900 hover:bg-slate-800 disabled:opacity-45 text-white text-sm font-bold inline-flex items-center justify-center gap-1.5 shrink-0 press-scale"
                  >
                    {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
                    <span className="hidden sm:inline">Send</span>
                  </button>
                </form>
              </div>
            </>
          )}
        </section>
      </div>
    </div>,
    document.body
  );
}
