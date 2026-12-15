import React, { useState } from 'react';
import { BellRing, Clock, Loader2, MapPin, MessageCircle, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { MealCallAlert } from '../types.ts';
import { Avatar } from './BrandMark.tsx';

interface MealCallAlertBannerProps {
  alert: MealCallAlert | null;
  onDismiss: () => void;
  onOpenGroup: (groupId: number) => void;
  onOpenDm?: (userId: number) => void;
  onReplied?: () => Promise<void> | void;
}

export function MealCallAlertBanner({
  alert,
  onDismiss,
  onOpenGroup,
  onOpenDm,
  onReplied,
}: MealCallAlertBannerProps) {
  const [replying, setReplying] = useState<string | null>(null);
  const [sentLabel, setSentLabel] = useState<string | null>(null);

  if (!alert) return null;

  const isDirectCall = Boolean(alert.isDirect) || alert.groupId <= 0;

  const sendQuickReply = async (text: string) => {
    setReplying(text);
    try {
      if (isDirectCall) {
        await apiFetch(`/api/dm/${alert.callerId}/messages`, {
          method: 'POST',
          body: JSON.stringify({ content: text }),
        });
      } else {
        await apiFetch(`/api/groups/${alert.groupId}/messages`, {
          method: 'POST',
          body: JSON.stringify({ content: text, messageType: 'text' }),
        });
      }
      setSentLabel(text);
      await onReplied?.();
      window.setTimeout(() => {
        setSentLabel(null);
        onDismiss();
      }, 1100);
    } catch {
      setReplying(null);
    } finally {
      setReplying(null);
    }
  };

  return (
    <div
      role="alertdialog"
      aria-live="assertive"
      aria-label={`${alert.callerName} is calling ${alert.groupName} for ${alert.mealLabel}`}
      className="fixed top-16 sm:top-20 left-1/2 -translate-x-1/2 z-50 w-[94vw] max-w-lg animate-fade-in"
    >
      <div className="rounded-3xl bg-slate-900 text-white border-2 border-[#FF4D29] shadow-2xl p-4 sm:p-5 space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative shrink-0">
              <Avatar name={alert.callerName} src={alert.callerAvatar} size="md" />
              <span className="absolute -bottom-1 -right-1 h-6 w-6 rounded-full bg-[#FF4D29] text-white flex items-center justify-center shadow-md animate-bounce">
                <BellRing className="h-3.5 w-3.5" />
              </span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                <span>{alert.emoji}</span>
                <span>{alert.mealLabel} Call · {alert.groupName}</span>
              </div>
              <p className="font-display text-sm sm:text-base font-bold text-white truncate">
                {alert.callerName.split(' ')[0]} is calling {isDirectCall ? 'you' : 'the group'}!
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss meal call alert"
            className="min-h-[34px] min-w-[34px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-300 shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded-2xl bg-white/8 border border-white/10 p-3 space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#FF4D29] text-white">
              <Clock className="h-3 w-3" />
              <span>When: {alert.whenText}</span>
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/15 text-slate-100">
              <MapPin className="h-3 w-3 text-amber-300" />
              <span>{alert.location}</span>
            </span>
          </div>
          {alert.message && (
            <p className="text-xs sm:text-sm text-slate-100 leading-relaxed">
              &ldquo;{alert.message}&rdquo;
            </p>
          )}
        </div>

        {sentLabel ? (
          <div className="text-xs font-bold text-emerald-300 text-center py-1">
            Sent &ldquo;{sentLabel}&rdquo; to {isDirectCall ? alert.callerName.split(' ')[0] : alert.groupName} ✓
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={replying !== null}
              onClick={() => sendQuickReply(`I'm coming for ${alert.mealLabel}! 🏃`)}
              className="flex-1 min-h-[40px] px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 press-scale"
            >
              {replying?.includes('coming') && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>I&apos;m coming! 🏃</span>
            </button>
            <button
              type="button"
              disabled={replying !== null}
              onClick={() => sendQuickReply(`Give me 5 mins for ${alert.mealLabel} ⏳`)}
              className="min-h-[40px] px-3 rounded-xl bg-white/12 hover:bg-white/20 text-white text-xs font-bold press-scale"
            >
              Wait 5 mins ⏳
            </button>
            <button
              type="button"
              onClick={() => {
                if (isDirectCall && onOpenDm) {
                  onOpenDm(alert.callerId);
                } else {
                  onOpenGroup(alert.groupId);
                }
                onDismiss();
              }}
              className="min-h-[40px] px-3 rounded-xl border border-white/20 hover:bg-white/10 text-slate-200 text-xs font-semibold inline-flex items-center gap-1"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              <span>Chat</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
