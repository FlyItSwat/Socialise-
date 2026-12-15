import React, { useState } from 'react';
import { Fingerprint, Loader2, ShieldCheck, X } from 'lucide-react';
import type { UserProfile } from '../types.ts';
import {
  getFriendlyDeviceLabel,
  registerPasskeyForCurrentUser,
} from '../utils/passkeyClient.ts';

interface PasskeyEnrollPromptModalProps {
  user: UserProfile;
  onSaved: () => void;
  onDismiss: () => void;
}

export function PasskeyEnrollPromptModal({
  user,
  onSaved,
  onDismiss,
}: PasskeyEnrollPromptModalProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const deviceLabel = getFriendlyDeviceLabel();

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      await registerPasskeyForCurrentUser(user, deviceLabel);
      onSaved();
    } catch (err: any) {
      setError(err?.message || 'Could not save Face ID / Fingerprint on this device.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Save Face ID or Fingerprint passkey"
    >
      <div className="bg-white w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-6 shadow-2xl border border-slate-200 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-slate-900 text-teal-400 flex items-center justify-center shadow-md shrink-0">
              <Fingerprint className="h-6 w-6" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Save Face ID / Fingerprint?
              </h2>
              <p className="text-xs text-slate-500">
                Sign in next time with 1 tap using {deviceLabel}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            aria-label="Skip saving passkey"
            className="min-h-[36px] min-w-[36px] rounded-xl border border-slate-200 flex items-center justify-center text-slate-500 hover:bg-slate-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3.5 text-xs text-slate-600 space-y-1.5">
          <p className="font-semibold text-slate-800 flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-teal-600 shrink-0" />
            <span>Linked to @{user.username} ({user.email})</span>
          </p>
          <p>
            Your biometric never leaves this device — only a cryptographic public key is stored so your next login works without typing a password.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700"
          >
            {error}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="flex-1 min-h-[48px] rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold inline-flex items-center justify-center gap-2 press-scale disabled:opacity-60"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Fingerprint className="h-4 w-4 text-teal-400" />
            )}
            <span>Save Face ID / Fingerprint</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={onDismiss}
            className="min-h-[48px] px-5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 press-scale"
          >
            Not now
          </button>
        </div>
      </div>
    </div>
  );
}
