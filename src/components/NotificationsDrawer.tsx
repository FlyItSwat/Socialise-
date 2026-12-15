import React, { useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  Check,
  CheckCheck,
  ChevronUp,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { NotificationItem } from '../types.ts';
import type { BrowserNotifPermission } from '../utils/webNotifications.ts';
import {
  clampSwipeOffset,
  getHorizontalSwipeIntent,
} from '../utils/experienceShare.ts';

interface NotificationsDrawerProps {
  notifications: NotificationItem[];
  browserNotifPermission: BrowserNotifPermission;
  onEnableBrowserNotifications: () => Promise<BrowserNotifPermission>;
  onClose: () => void;
  onMarkAllRead: () => Promise<void>;
  onMarkNotificationRead: (id: number) => Promise<void> | void;
  onDismissNotification: (id: number) => Promise<void> | void;
  onClearAllNotifications: () => Promise<void> | void;
  onSelectNotification: (n: NotificationItem) => Promise<void>;
}

interface SwipeableNotificationRowProps {
  item: NotificationItem;
  onSelect: (n: NotificationItem) => Promise<void>;
  onMarkRead: (id: number) => Promise<void> | void;
  onDismiss: (id: number) => Promise<void> | void;
}

function formatNotifTimestamp(iso: string): string {
  try {
    const dt = new Date(iso);
    if (Number.isNaN(dt.getTime())) return '';
    const diffMins = Math.max(0, Math.round((Date.now() - dt.getTime()) / 60000));
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.round(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    return dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  } catch {
    return '';
  }
}

function SwipeableNotificationRow({
  item,
  onSelect,
  onMarkRead,
  onDismiss,
}: SwipeableNotificationRowProps) {
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [dismissedDir, setDismissedDir] = useState<-1 | 1 | null>(null);
  const pointerStartRef = useRef<{ x: number; y: number; time: number; pointerId: number } | null>(
    null
  );
  const swipedHorizontallyRef = useRef(false);

  const commitDismissLeft = () => {
    setDismissedDir(-1);
    setDragging(false);
    window.setTimeout(() => {
      onDismiss(item.id);
    }, 180);
  };

  const commitMarkReadRight = () => {
    setDragging(false);
    setDragX(0);
    onMarkRead(item.id);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement)?.closest('[data-dismiss-btn="true"]')) return;
    pointerStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      time: performance.now(),
      pointerId: e.pointerId,
    };
    swipedHorizontallyRef.current = false;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;

    if (!dragging) {
      if (Math.abs(dy) > Math.abs(dx) + 8) {
        pointerStartRef.current = null;
        return;
      }
      if (Math.abs(dx) > 10) {
        setDragging(true);
        swipedHorizontallyRef.current = true;
        try {
          e.currentTarget.setPointerCapture(start.pointerId);
        } catch {
          // Ignore if unavailable
        }
      }
    }

    if (dragging || Math.abs(dx) > 10) {
      setDragX(clampSwipeOffset(dx));
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start) return;

    const dx = e.clientX - start.x;
    const elapsedMs = Math.max(16, performance.now() - start.time);
    const velocity = dx / elapsedMs;

    if (swipedHorizontallyRef.current) {
      const intent = getHorizontalSwipeIntent(dx, velocity);
      if (intent === 'dismiss_left') {
        commitDismissLeft();
        return;
      }
      if (intent === 'mark_read_right') {
        commitMarkReadRight();
        return;
      }
    }

    setDragging(false);
    setDragX(0);
  };

  const isSwipingRight = dragX > 6;
  const absRatio = Math.min(1, Math.abs(dragX) / 100);
  const translateCss =
    dismissedDir === -1
      ? 'translate3d(-115%, 0, 0)'
      : `translate3d(${dragX}px, 0, 0)`;

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-900">
      {/* Revealed Swipe Action Background (Left swipe = Clear, Right swipe = Mark Read) */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 flex items-center justify-between px-5 text-xs font-bold text-white transition-colors ${
          isSwipingRight
            ? absRatio >= 0.85
              ? 'bg-emerald-600'
              : 'bg-emerald-800'
            : absRatio >= 0.85
            ? 'bg-rose-600'
            : 'bg-slate-800'
        }`}
      >
        <span className="inline-flex items-center gap-1.5 opacity-95">
          <CheckCheck className="h-4 w-4" />
          <span>{item.isRead ? 'Already read' : 'Release to mark read'}</span>
        </span>
        <span className="inline-flex items-center gap-1.5 opacity-95">
          <span>Release to clear</span>
          <Trash2 className="h-4 w-4" />
        </span>
      </div>

      {/* Foreground Card */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        style={{
          transform: translateCss,
          opacity: dismissedDir ? 0 : Math.max(0.55, 1 - absRatio * 0.25),
          touchAction: 'pan-y',
        }}
        className={`relative flex items-start gap-3 px-4 sm:px-5 py-4 select-none ${
          dragging ? '' : 'transition-[transform,opacity] duration-200 ease-out'
        } ${item.isRead ? 'bg-white' : 'bg-[#FFF9F7]'}`}
      >
        <span
          aria-hidden="true"
          className={`mt-1.5 h-2.5 w-2.5 rounded-full shrink-0 ${
            item.isRead ? 'bg-slate-200' : 'bg-[#FF4D29]'
          }`}
        />

        <button
          type="button"
          onClick={() => {
            if (swipedHorizontallyRef.current) {
              swipedHorizontallyRef.current = false;
              return;
            }
            onSelect(item);
          }}
          className="flex-1 min-w-0 text-left focus:outline-none focus-visible:underline"
        >
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-bold text-slate-900 leading-snug">{item.title}</span>
            <span className="text-[11px] font-medium text-slate-400 shrink-0 tabular-nums">
              {formatNotifTimestamp(item.createdAt)}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">{item.body}</p>
        </button>

        <button
          type="button"
          data-dismiss-btn="true"
          aria-label={`Clear notification: ${item.title}`}
          onClick={(e) => {
            e.stopPropagation();
            commitDismissLeft();
          }}
          className="min-h-[36px] min-w-[36px] rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center shrink-0 transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function NotificationsDrawer({
  notifications,
  browserNotifPermission,
  onEnableBrowserNotifications,
  onClose,
  onMarkAllRead,
  onMarkNotificationRead,
  onDismissNotification,
  onClearAllNotifications,
  onSelectNotification,
}: NotificationsDrawerProps) {
  const [requestingPerm, setRequestingPerm] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [pullUpOffset, setPullUpOffset] = useState(0);
  const handleDragStartYRef = useRef<number | null>(null);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const triggerClose = () => {
    if (isClosing) return;
    setIsClosing(true);
    window.setTimeout(() => {
      onClose();
    }, 190);
  };

  const handleEnableClick = async () => {
    setRequestingPerm(true);
    try {
      await onEnableBrowserNotifications();
    } finally {
      setRequestingPerm(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[130] bg-slate-950/60 backdrop-blur-sm flex flex-col items-center justify-start animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Notifications Center"
      onClick={(e) => {
        if (e.target === e.currentTarget) triggerClose();
      }}
    >
      <div
        style={pullUpOffset < 0 ? { transform: `translate3d(0, ${pullUpOffset}px, 0)` } : undefined}
        className={`w-full bg-[#F8F9FA] rounded-b-[2.25rem] sm:rounded-b-[2.75rem] shadow-2xl border-b border-slate-200 overflow-hidden flex flex-col max-h-[92dvh] ${
          isClosing ? 'animate-slide-up-curtain' : 'animate-slide-down-curtain'
        }`}
      >
        {/* Top Midnight Navy Header */}
        <div className="bg-[#0B132B] text-white px-4 sm:px-8 py-5 shrink-0">
          <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-2xl bg-[#FF4D29]/20 border border-[#FF4D29]/40 flex items-center justify-center shrink-0">
                <Bell className="h-5 w-5 text-[#FF4D29]" />
              </div>
              <div>
                <h2 className="font-display text-lg sm:text-xl font-black text-white leading-tight">
                  Notifications{unreadCount > 0 ? ` (${unreadCount} new)` : ''}
                </h2>
                <p className="text-xs text-slate-300">
                  {notifications.length > 0
                    ? `${notifications.length} alerts active`
                    : 'Quiet for now — live activity alerts appear here'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <CheckCheck className="h-3.5 w-3.5 text-emerald-300" />
                  <span>Mark read</span>
                </button>
              )}
              {notifications.length > 0 && (
                <button
                  type="button"
                  onClick={onClearAllNotifications}
                  className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-rose-500/80 text-xs font-bold text-white inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Clear all</span>
                </button>
              )}
              <button
                type="button"
                aria-label="Close notifications"
                onClick={triggerClose}
                className="min-h-[42px] min-w-[42px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Device Push Banner */}
        {browserNotifPermission !== 'unsupported' && (
          <div className="px-4 sm:px-8 py-3 border-b border-slate-200 bg-white shrink-0">
            <div className="max-w-3xl mx-auto">
              {browserNotifPermission === 'granted' ? (
                <div className="flex items-center gap-2.5 text-xs text-teal-800 font-semibold">
                  <span className="h-6 w-6 rounded-lg bg-teal-100 text-teal-700 flex items-center justify-center shrink-0">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                  <span>
                    Live browser &amp; mobile push alerts are active for invites, chats, and meal calls.
                  </span>
                </div>
              ) : browserNotifPermission === 'denied' ? (
                <div className="flex items-start gap-2.5 text-xs text-amber-800">
                 
                  <span>
                    Notifications are blocked in browser settings. Allow notifications to receive instant popups.
                  </span>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs text-slate-700 font-medium">
                    Turn on instant device popups for squad invites, chats, and meal calls.
                  </p>
                  <button
                    type="button"
                    disabled={requestingPerm}
                    onClick={handleEnableClick}
                    className="min-h-[38px] px-4 rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    <BellRing className="h-3.5 w-3.5" />
                    <span>{requestingPerm ? 'Enabling...' : 'Enable Alerts'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Scrollable Notification Cards Stack */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-5">
          <div className="max-w-3xl mx-auto space-y-3">
            {notifications.length === 0 ? (
              <div className="rounded-3xl bg-white border border-slate-200 p-10 text-center space-y-2">
                <Sparkles className="h-7 w-7 text-[#FF4D29] mx-auto" />
                <p className="font-display text-lg font-bold text-slate-900">All caught up</p>
                <p className="text-xs sm:text-sm text-slate-500">
                  Invites, DMs, group updates, birthdays, and polls will land right here.
                </p>
              </div>
            ) : (
              notifications.map((n) => (
                <SwipeableNotificationRow
                  key={n.id}
                  item={n}
                  onSelect={onSelectNotification}
                  onMarkRead={onMarkNotificationRead}
                  onDismiss={onDismissNotification}
                />
              ))
            )}
          </div>
        </div>

        {/* Pull-Up Curtain Handle Footer */}
        <button
          type="button"
          aria-label="Pull up to close notifications"
          onClick={triggerClose}
          onPointerDown={(e) => {
            handleDragStartYRef.current = e.clientY;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // Ignore
            }
          }}
          onPointerMove={(e) => {
            if (handleDragStartYRef.current === null) return;
            const dy = e.clientY - handleDragStartYRef.current;
            if (dy < 0) setPullUpOffset(Math.max(-180, dy));
          }}
          onPointerUp={(e) => {
            if (handleDragStartYRef.current !== null) {
              const dy = e.clientY - handleDragStartYRef.current;
              handleDragStartYRef.current = null;
              if (dy < -48) {
                setPullUpOffset(0);
                triggerClose();
                return;
              }
            }
            setPullUpOffset(0);
          }}
          onPointerCancel={() => {
            handleDragStartYRef.current = null;
            setPullUpOffset(0);
          }}
          className="w-full py-3 bg-white border-t border-slate-200 flex flex-col items-center justify-center gap-1 text-slate-400 hover:text-slate-700 hover:bg-slate-50 transition-colors shrink-0 select-none"
        >
          <span className="h-1 w-12 rounded-full bg-slate-300" aria-hidden="true" />
          <span className="text-[11px] font-semibold inline-flex items-center gap-1">
            <ChevronUp className="h-3.5 w-3.5" />
            <span>Slide up to close</span>
          </span>
        </button>
      </div>
    </div>
  );
}
