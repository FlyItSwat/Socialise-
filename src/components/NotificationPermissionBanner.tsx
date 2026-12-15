import React, { useState } from 'react';
import { Bell, BellRing, Check, Sparkles, X } from 'lucide-react';
import type { BrowserNotifPermission } from '../utils/webNotifications.ts';

interface NotificationPermissionBannerProps {
  permission: BrowserNotifPermission;
  onEnable: () => Promise<BrowserNotifPermission>;
  onDismiss?: () => void;
}

export function NotificationPermissionBanner({
  permission,
  onEnable,
  onDismiss,
}: NotificationPermissionBannerProps) {
  const [requesting, setRequesting] = useState(false);
  const [justGranted, setJustGranted] = useState(false);
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('socialise_notif_banner_dismissed') === '1';
    } catch {
      return false;
    }
  });

  if (dismissed) return null;
  if (permission === 'unsupported' || permission === 'denied') return null;
  if (permission === 'granted' && !justGranted) return null;

  const handleAllow = async () => {
    setRequesting(true);
    try {
      const res = await onEnable();
      if (res === 'granted') {
        setJustGranted(true);
        setTimeout(() => {
          setDismissed(true);
        }, 3200);
      } else {
        setDismissed(true);
      }
    } catch {
      setDismissed(true);
    } finally {
      setRequesting(false);
    }
  };

  const handleDismiss = () => {
    try {
      sessionStorage.setItem('socialise_notif_banner_dismissed', '1');
    } catch {
      // ignore
    }
    setDismissed(true);
    onDismiss?.();
  };

  if (justGranted) {
    return (
      <div className="w-full bg-emerald-600 text-white px-4 py-3 sm:py-3.5 shadow-md animate-spring-pop transition-all">
        <div className="max-w-4xl mx-auto flex items-center justify-between gap-3 text-xs sm:text-sm font-semibold">
          <div className="flex items-center gap-2.5">
            <div className="h-7 w-7 rounded-full bg-white/20 flex items-center justify-center shrink-0">
              <Check className="h-4 w-4 text-white" />
            </div>
            <span>Notifications enabled! You will now get instant alerts for squad invites and campus plans.</span>
          </div>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Close notification success message"
            className="p-1 rounded-full hover:bg-white/20 text-white press-scale"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      role="region"
      aria-label="Campus notification permission request"
      className="w-full bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white px-4 py-3.5 sm:py-4 shadow-xl border-b border-white/10 relative overflow-hidden animate-fade-in"
    >
      {/* Background glow decoration */}
      <div className="absolute top-0 right-1/4 w-72 h-72 bg-[#FF4D29]/15 rounded-full blur-3xl pointer-events-none animate-pulse-glow" />

      <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4 relative z-10">
        <div className="flex items-center gap-3">
          <div className="relative h-11 w-11 rounded-2xl bg-gradient-to-tr from-[#FF4D29] to-amber-500 text-white flex items-center justify-center shadow-lg shadow-[#FF4D29]/30 shrink-0 animate-gentle-float">
            <BellRing className="h-5 w-5 animate-pulse" />
            <span className="absolute -top-1 -right-1 h-3.5 w-3.5 rounded-full bg-amber-400 border-2 border-slate-900 animate-ping" />
          </div>
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <h3 className="font-display text-sm sm:text-base font-bold text-white tracking-tight">
                Get Instant Hangout Alerts
              </h3>
              <span className="inline-flex items-center gap-1 text-[10px] uppercase font-extrabold tracking-wider bg-[#FF4D29]/30 text-amber-300 border border-[#FF4D29]/50 px-2 py-0.5 rounded-full">
                <Sparkles className="h-2.5 w-2.5" /> Live Alerts
              </span>
            </div>
            <p className="text-xs text-slate-300 max-w-xl leading-relaxed">
              Never miss a friend&apos;s plan invite, meal ring, or hangout update. Turn on notifications while browsing.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 w-full sm:w-auto self-end sm:self-center shrink-0">
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss notification request"
            className="flex-1 sm:flex-initial min-h-[44px] px-4 rounded-xl text-xs font-semibold text-slate-400 hover:text-white hover:bg-white/10 transition-colors press-scale"
          >
            Not Now
          </button>
          <button
            type="button"
            disabled={requesting}
            onClick={handleAllow}
            aria-label="Allow campus notifications"
            className="flex-1 sm:flex-initial min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-[#FF4D29] to-amber-500 hover:brightness-110 text-white text-xs sm:text-sm font-bold shadow-lg shadow-[#FF4D29]/25 flex items-center justify-center gap-2 transition-all press-scale disabled:opacity-50"
          >
            <Bell className="h-4 w-4 fill-current" />
            <span>{requesting ? 'Enabling...' : 'Allow Notifications'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
