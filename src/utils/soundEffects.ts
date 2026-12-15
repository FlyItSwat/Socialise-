export interface SoundNoteSpec {
  frequencyStart: number;
  frequencyEnd: number;
  durationSec: number;
  gainPeak: number;
  delaySec: number;
  oscType: 'sine' | 'triangle';
}

export const SOUND_STORAGE_KEY = 'socialise_sound_muted';

export function getClickSoundEnvelope(): SoundNoteSpec {
  return {
    frequencyStart: 640,
    frequencyEnd: 240,
    durationSec: 0.028,
    gainPeak: 0.055,
    delaySec: 0,
    oscType: 'triangle',
  };
}

export function getNotificationChimeEnvelope(): SoundNoteSpec[] {
  return [
    {
      frequencyStart: 587.33, // D5
      frequencyEnd: 587.33,
      durationSec: 0.11,
      gainPeak: 0.075,
      delaySec: 0,
      oscType: 'sine',
    },
    {
      frequencyStart: 880, // A5
      frequencyEnd: 880,
      durationSec: 0.17,
      gainPeak: 0.08,
      delaySec: 0.085,
      oscType: 'sine',
    },
  ];
}

export function playCameraShutterSound(): void {
  if (isSoundMuted()) return;
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    // Crisp mechanical shutter click + mirror return
    scheduleNote(ctx, {
      frequencyStart: 1400,
      frequencyEnd: 320,
      durationSec: 0.035,
      gainPeak: 0.14,
      delaySec: 0,
      oscType: 'triangle',
    });
    scheduleNote(ctx, {
      frequencyStart: 850,
      frequencyEnd: 180,
      durationSec: 0.045,
      gainPeak: 0.16,
      delaySec: 0.04,
      oscType: 'triangle',
    });
    scheduleNote(ctx, {
      frequencyStart: 380,
      frequencyEnd: 600,
      durationSec: 0.07,
      gainPeak: 0.07,
      delaySec: 0.1,
      oscType: 'sine',
    });
  } catch {
    // Ignore audio context errors
  }
}

export function isInteractiveTagOrRole(
  tagName: string,
  role?: string | null,
  hasDisabled?: boolean
): boolean {
  if (hasDisabled) return false;
  const tag = tagName.toLowerCase();
  if (tag === 'button' || tag === 'a' || tag === 'select' || tag === 'summary' || tag === 'label') {
    return true;
  }
  const normalizedRole = (role || '').toLowerCase();
  return (
    normalizedRole === 'button' ||
    normalizedRole === 'tab' ||
    normalizedRole === 'menuitem' ||
    normalizedRole === 'switch'
  );
}

export function isSoundMuted(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(SOUND_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSoundMuted(muted: boolean): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(SOUND_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

let sharedCtx: AudioContext | null = null;
let lastClickPlayedAt = 0;
let lastNotifPlayedAt = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx || sharedCtx.state === 'closed') {
    sharedCtx = new Ctor();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function scheduleNote(ctx: AudioContext, spec: SoundNoteSpec): void {
  const now = ctx.currentTime + spec.delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = spec.oscType;
  osc.frequency.setValueAtTime(spec.frequencyStart, now);
  if (spec.frequencyEnd !== spec.frequencyStart) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(40, spec.frequencyEnd),
      now + spec.durationSec
    );
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(spec.gainPeak, now + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + spec.durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + spec.durationSec + 0.01);
}

export function playClickSound(): void {
  if (isSoundMuted()) return;
  const nowMs = Date.now();
  if (nowMs - lastClickPlayedAt < 32) return;
  lastClickPlayedAt = nowMs;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    scheduleNote(ctx, getClickSoundEnvelope());
  } catch {
    // Ignore Web Audio errors on restricted headless/autoplay environments
  }
}

export function playNotificationSound(): void {
  if (isSoundMuted()) return;
  const nowMs = Date.now();
  if (nowMs - lastNotifPlayedAt < 450) return;
  lastNotifPlayedAt = nowMs;

  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    for (const note of getNotificationChimeEnvelope()) {
      scheduleNote(ctx, note);
    }
  } catch {
    // Ignore Web Audio errors
  }
}

export function getMealCallRingEnvelope(): SoundNoteSpec[] {
  return [
    {
      frequencyStart: 523.25, // C5
      frequencyEnd: 523.25,
      durationSec: 0.12,
      gainPeak: 0.12,
      delaySec: 0,
      oscType: 'triangle',
    },
    {
      frequencyStart: 659.25, // E5
      frequencyEnd: 659.25,
      durationSec: 0.12,
      gainPeak: 0.13,
      delaySec: 0.11,
      oscType: 'triangle',
    },
    {
      frequencyStart: 783.99, // G5
      frequencyEnd: 783.99,
      durationSec: 0.13,
      gainPeak: 0.14,
      delaySec: 0.22,
      oscType: 'sine',
    },
    {
      frequencyStart: 1046.5, // C6
      frequencyEnd: 1046.5,
      durationSec: 0.24,
      gainPeak: 0.14,
      delaySec: 0.33,
      oscType: 'sine',
    },
    {
      frequencyStart: 783.99, // G5 echo
      frequencyEnd: 783.99,
      durationSec: 0.11,
      gainPeak: 0.1,
      delaySec: 0.62,
      oscType: 'sine',
    },
    {
      frequencyStart: 1046.5, // C6 echo
      frequencyEnd: 1046.5,
      durationSec: 0.28,
      gainPeak: 0.12,
      delaySec: 0.72,
      oscType: 'sine',
    },
  ];
}

let lastMealRingAt = 0;

export function unlockAudioContext(): void {
  try {
    getAudioContext();
  } catch {
    // ignore
  }
}

export function playMealCallRingSound(): void {
  if (isSoundMuted()) return;
  const nowMs = Date.now();
  if (nowMs - lastMealRingAt < 1200) return;
  lastMealRingAt = nowMs;

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([220, 90, 220, 90, 320]);
    }
  } catch {
    // ignore vibration unsupported
  }

  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    for (const note of getMealCallRingEnvelope()) {
      scheduleNote(ctx, note);
    }
  } catch {
    // Ignore Web Audio errors
  }
}

export function findInteractiveClickElement(target: EventTarget | null): HTMLElement | null {
  if (typeof Element === 'undefined' || !(target instanceof Element)) return null;
  const el = target.closest(
    'button, a[href], select, [role="button"], [role="tab"], [role="switch"], input[type="checkbox"], input[type="radio"], label'
  );
  if (!(el instanceof HTMLElement)) return null;
  const disabledAttr =
    el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true';
  if (disabledAttr) return null;
  if (
    el.tagName.toLowerCase() === 'input' &&
    ((el as HTMLInputElement).type === 'checkbox' || (el as HTMLInputElement).type === 'radio')
  ) {
    return el;
  }
  return isInteractiveTagOrRole(el.tagName, el.getAttribute('role'), disabledAttr) ? el : null;
}

