import React, { useEffect, useRef, useState } from 'react';
import { Bell, CalendarCheck, Heart, MessageCircle, Sparkles, Users, X } from 'lucide-react';
import type { NotificationItem } from '../types.ts';
import { NOTIFICATION_TOAST_DURATION_MS } from '../utils/messaging.ts';

interface NotificationToastCardProps {
  notification: NotificationItem;
  onDismiss: (id: number) => void;
  onOpen: (notification: NotificationItem) => void;
}

function getToastVisual(type: string) {
  if (type === 'direct_message') {
    return { Icon: MessageCircle, bg: 'bg-[#FF4D29]/12 text-[#FF4D29]' };
  }
  if (type === 'dating_match') {
    return { Icon: Heart, bg: 'bg-rose-500/12 text-rose-600' };
  }
  if (type === 'connection_request' || type === 'connection_accepted' || type === 'group_invite') {
    return { Icon: Users, bg: 'bg-teal-500/12 text-teal-700' };
  }
  if (type === 'activity_invite' || type === 'activity_update') {
    return { Icon: CalendarCheck, bg: 'bg-amber-500/15 text-amber-700' };
  }
  if (type === 'memory_story') {
    return { Icon: Sparkles, bg: 'bg-violet-500/12 text-violet-700' };
  }
  return { Icon: Bell, bg: 'bg-slate-100 text-slate-700' };
}

function NotificationToastCard({
  notification,
  onDismiss,
  onOpen,
}: NotificationToastCardProps) {
  const [entered, setEntered] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [paused, setPaused] = useState(false);
  const remainingRef = useRef(NOTIFICATION_TOAST_DURATION_MS);
  const startedAtRef = useRef<number>(Date.now());
  const hideTimerRef = useRef<number | null>(null);
  const unmountTimerRef = useRef<number | null>(null);

  const triggerSlideOut = () => {
    if (leaving) return;
    setLeaving(true);
    unmountTimerRef.current = window.setTimeout(() => {
      onDismiss(notification.id);
    }, 340);
  };

  useEffect(() => {
    const enterFrame = window.requestAnimationFrame(() => {
      setEntered(true);
    });
    return () => window.cancelAnimationFrame(enterFrame);
  }, []);

  useEffect(() => {
    if (leaving || paused) {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      return;
    }

    startedAtRef.current = Date.now();
    hideTimerRef.current = window.setTimeout(() => {
      triggerSlideOut();
    }, remainingRef.current);

    return () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
    };
  }, [paused, leaving]);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
      if (unmountTimerRef.current !== null) window.clearTimeout(unmountTimerRef.current);
    };
  }, []);

  const handleMouseEnter = () => {
    if (leaving) return;
    const elapsed = Date.now() - startedAtRef.current;
    remainingRef.current = Math.max(400, remainingRef.current - elapsed);
    setPaused(true);
  };

  const handleMouseLeave = () => {
    if (leaving) return;
    setPaused(false);
  };

  const { Icon, bg } = getToastVisual(notification.type);

  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      style={{
        transform:
          leaving || !entered
            ? 'translate3d(0, 12px, 0)'
            : 'translate3d(0, 0, 0)',
        opacity: leaving || !entered ? 0 : 1,
        transition:
          'transform 0.24s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.22s ease-out',
      }}
      className="pointer-events-auto relative overflow-hidden rounded-2xl bg-white border border-slate-200 shadow-2xl shadow-slate-900/15"
    >
      <div className="flex items-start gap-3 p-4">
        <button
          type="button"
          onClick={() => {
            triggerSlideOut();
            onOpen(notification);
          }}
          className="flex-1 min-w-0 flex items-start gap-3 text-left focus:outline-none"
        >
          <span
            className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 ${bg}`}
          >
            <Icon className="h-5 w-5" />
          </span>

          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="text-sm font-bold text-slate-900 leading-snug line-clamp-1">
              {notification.title}
            </p>
            <p className="text-xs sm:text-sm text-slate-600 leading-snug line-clamp-2">
              {notification.body}
            </p>
          </div>
        </button>

        <button
          type="button"
          aria-label="Dismiss notification"
          onClick={triggerSlideOut}
          className="min-h-[40px] min-w-[40px] -mt-1 -mr-1 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-100 flex items-center justify-center shrink-0 transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* 6-second auto-slide progress bar */}
      <div className="h-[3px] w-full bg-slate-100 overflow-hidden" aria-hidden="true">
        <div
          className="h-full w-full origin-left bg-gradient-to-r from-[#FF4D29] via-amber-500 to-teal-500 animate-toast-progress"
          style={{
            animationPlayState: paused ? 'paused' : 'running',
          }}
        />
      </div>
    </div>
  );
}

interface NotificationToastStackProps {
  toasts: NotificationItem[];
  onDismiss: (id: number) => void;
  onOpen: (notification: NotificationItem) => void;
}

export function NotificationToastStack({
  toasts,
  onDismiss,
  onOpen,
}: NotificationToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-label="Live notifications"
      data-testid="notification-side-popups"
      className="fixed top-[68px] md:top-[82px] left-3 right-3 sm:left-auto sm:right-5 z-40 sm:w-[340px] flex flex-col gap-2 pointer-events-none [&>*:nth-child(n+2)]:hidden lg:[&>*:nth-child(n+3)]:hidden"
    >
      {toasts.map((notif) => (
        <NotificationToastCard
          key={notif.id}
          notification={notif}
          onDismiss={onDismiss}
          onOpen={onOpen}
        />
      ))}
    </div>
  );
}
