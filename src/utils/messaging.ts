import type {
  DirectConversationSummary,
  DirectMessageItem,
  GroupItem,
  GroupMessageItem,
  NotificationItem,
} from '../types.ts';

export const NOTIFICATION_TOAST_DURATION_MS = 6000;

export function mergeDirectMessage(
  existing: DirectMessageItem[],
  incoming: DirectMessageItem
): DirectMessageItem[] {
  const idx = existing.findIndex((m) => m.id === incoming.id);
  if (idx >= 0) {
    const next = [...existing];
    next[idx] = incoming;
    return next;
  }
  return [...existing, incoming].sort((a, b) => {
    const tDiff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    return tDiff !== 0 ? tDiff : a.id - b.id;
  });
}

export function mergeGroupMessage(
  existing: GroupMessageItem[],
  incoming: GroupMessageItem
): GroupMessageItem[] {
  const idx = existing.findIndex((m) => m.id === incoming.id);
  if (idx >= 0) {
    const next = [...existing];
    next[idx] = incoming;
    return next;
  }
  return [...existing, incoming].sort((a, b) => {
    const tDiff = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    return tDiff !== 0 ? tDiff : a.id - b.id;
  });
}

export function sortConversationsByRecent(
  list: DirectConversationSummary[]
): DirectConversationSummary[] {
  return [...list].sort((a, b) => {
    if (a.lastMessageAt && b.lastMessageAt) {
      return b.lastMessageAt.localeCompare(a.lastMessageAt);
    }
    if (a.lastMessageAt) return -1;
    if (b.lastMessageAt) return 1;
    if (a.connectionStatus === 'connected' && b.connectionStatus !== 'connected') return -1;
    if (b.connectionStatus === 'connected' && a.connectionStatus !== 'connected') return 1;
    return a.name.localeCompare(b.name);
  });
}

export type UnifiedThreadKey = `dm:${number}` | `group:${number}`;

export interface UnifiedChatThread {
  key: UnifiedThreadKey;
  kind: 'dm' | 'group';
  targetId: number;
  title: string;
  subtitle: string;
  avatarUrl: string | null;
  accentColor?: string;
  memberCount?: number;
  isConnectedFriend: boolean;
  preview: string;
  lastActivityAt: string | null;
  unreadCount: number;
}

export function buildUnifiedInbox(
  dmConversations: DirectConversationSummary[],
  groups: GroupItem[],
  currentUserId: number
): UnifiedChatThread[] {
  const dmRows: UnifiedChatThread[] = dmConversations.map((c) => ({
    key: `dm:${c.peerId}`,
    kind: 'dm',
    targetId: c.peerId,
    title: c.name,
    subtitle: `@${c.username} · ${c.batch}`,
    avatarUrl: c.avatarUrl,
    isConnectedFriend: c.connectionStatus === 'connected',
    preview: c.lastMessage
      ? `${c.lastMessageSenderId === currentUserId ? 'You: ' : ''}${c.lastMessage}`
      : `@${c.username} · Tap to say hi`,
    lastActivityAt: c.lastMessageAt,
    unreadCount: c.unreadCount || 0,
  }));

  const groupRows: UnifiedChatThread[] = groups.map((g) => {
    const msgs = g.messages || [];
    const latest = msgs[msgs.length - 1] ?? null;
    return {
      key: `group:${g.id}`,
      kind: 'group',
      targetId: g.id,
      title: g.name,
      subtitle: `${g.members.length} members · ${g.tagline || 'Squad chat'}`,
      avatarUrl: g.avatarUrl,
      accentColor: g.accentColor || '#FF4D29',
      memberCount: g.members.length,
      isConnectedFriend: true,
      preview: latest
        ? `${latest.userId === currentUserId ? 'You' : latest.senderName.split(' ')[0]}: ${latest.content}`
        : g.latestUpdate || `${g.members.length} members · Tap to chat`,
      lastActivityAt: latest ? latest.createdAt : null,
      unreadCount: g.unreadCount || 0,
    };
  });

  return [...dmRows, ...groupRows].sort((a, b) => {
    if (a.lastActivityAt && b.lastActivityAt) {
      return b.lastActivityAt.localeCompare(a.lastActivityAt);
    }
    if (a.lastActivityAt) return -1;
    if (b.lastActivityAt) return 1;
    if (a.isConnectedFriend !== b.isConnectedFriend) {
      return a.isConnectedFriend ? -1 : 1;
    }
    if (a.kind !== b.kind) return a.kind === 'group' ? -1 : 1;
    return a.title.localeCompare(b.title);
  });
}

export function filterUnifiedInbox(
  threads: UnifiedChatThread[],
  filter: 'all' | 'friends' | 'groups',
  query: string
): UnifiedChatThread[] {
  const q = query.trim().toLowerCase();
  return threads.filter((t) => {
    if (filter === 'friends' && t.kind !== 'dm') return false;
    if (filter === 'groups' && t.kind !== 'group') return false;
    if (!q) return true;
    return (
      t.title.toLowerCase().includes(q) ||
      t.subtitle.toLowerCase().includes(q) ||
      t.preview.toLowerCase().includes(q)
    );
  });
}

export interface ToastEntry {
  notification: NotificationItem;
  appearedAt: number;
}

export function enqueueNotificationToast(
  currentQueue: ToastEntry[],
  incoming: NotificationItem,
  seenIds: Set<number>,
  maxVisible = 3,
  now = Date.now()
): { nextQueue: ToastEntry[]; nextSeenIds: Set<number>; added: boolean } {
  if (seenIds.has(incoming.id)) {
    return { nextQueue: currentQueue, nextSeenIds: seenIds, added: false };
  }
  const nextSeenIds = new Set(seenIds);
  nextSeenIds.add(incoming.id);
  const nextQueue = [...currentQueue, { notification: incoming, appearedAt: now }].slice(
    -maxVisible
  );
  return { nextQueue, nextSeenIds, added: true };
}

export function formatRelativeMessageTime(isoDate: string | null, nowMs = Date.now()): string {
  if (!isoDate) return '';
  const ts = new Date(isoDate).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 45) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h`;
  return new Date(ts).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
