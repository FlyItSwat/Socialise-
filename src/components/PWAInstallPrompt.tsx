import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Download, Share, Smartphone, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall.ts';

export function PWAInstallHeaderButton() {
  const { canNativeInstall, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (canNativeInstall) {
      const result = await install();
      if (result === 'accepted' || result === 'dismissed') return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="Download SOCIALISE App"
        className="hidden sm:inline-flex min-h-[42px] px-3 sm:px-3.5 rounded-xl bg-[#FF4D29]/10 hover:bg-[#FF4D29]/18 text-[#E63E1C] text-xs sm:text-sm font-bold items-center gap-1.5 whitespace-nowrap press-scale"
      >
        <Download className="h-4 w-4 shrink-0" />
        <span>Get App</span>
      </button>

      {showGuide && (
        <PWAInstallGuideModal
          isIOS={isIOS}
          canNativeInstall={canNativeInstall}
          onNativeInstall={install}
          onClose={() => setShowGuide(false)}
        />
      )}
    </>
  );
}

interface PWAInstallPromptProps {
  dismissed: boolean;
  onDismiss: () => void;
}

export function PWAInstallPromptBanner({ dismissed, onDismiss }: PWAInstallPromptProps) {
  const { canNativeInstall, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [installedNow, setInstalledNow] = useState(false);

  if (isInstalled || dismissed || installedNow) return null;

  const handleDownloadClick = async () => {
    if (canNativeInstall) {
      const outcome = await install();
      if (outcome === 'accepted') {
        setInstalledNow(true);
        return;
      }
      if (outcome === 'dismissed') return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <aside
        aria-label="Download SOCIALISE app"
        data-testid="pwa-install-prompt"
        className="mb-5 bg-slate-900 text-white rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-md"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <img
            src="/pwa-192x192.png"
            alt="SOCIALISE app icon"
            className="h-12 w-12 rounded-2xl shrink-0 shadow-sm"
          />
          <div className="min-w-0">
            <p className="font-display text-base font-bold text-white leading-tight">
              Get the SOCIALISE App
            </p>
            <p className="text-xs sm:text-sm text-slate-300 mt-0.5 leading-snug">
              Install to your home screen or desktop for instant 1-tap access and offline support.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadClick}
            className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap press-scale shadow-sm"
          >
            <Download className="h-4 w-4" />
            <span>Download App</span>
          </button>

          <button
            type="button"
            aria-label="Dismiss install prompt"
            onClick={onDismiss}
            className="min-h-[46px] min-w-[46px] rounded-2xl bg-white/10 hover:bg-white/20 text-white/80 flex items-center justify-center transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </aside>

      {showGuide && (
        <PWAInstallGuideModal
          isIOS={isIOS}
          canNativeInstall={canNativeInstall}
          onNativeInstall={install}
          onClose={() => setShowGuide(false)}
        />
      )}
    </>
  );
}

function PWAInstallGuideModal({
  isIOS,
  canNativeInstall,
  onNativeInstall,
  onClose,
}: {
  isIOS: boolean;
  canNativeInstall: boolean;
  onNativeInstall: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  onClose: () => void;
}) {
  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Download SOCIALISE App"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-slate-200 p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="SOCIALISE app icon"
              className="h-12 w-12 rounded-2xl shadow-sm shrink-0"
            />
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Download SOCIALISE App
              </h2>
              <p className="text-xs sm:text-sm text-slate-500">
                Runs full-screen like a native mobile &amp; laptop app.
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close install guide"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 flex items-center justify-center"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {canNativeInstall ? (
          <button
            type="button"
            onClick={async () => {
              const res = await onNativeInstall();
              if (res === 'accepted') onClose();
            }}
            className="w-full min-h-[52px] rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-sm font-bold flex items-center justify-center gap-2 press-scale"
          >
            <Download className="h-5 w-5" />
            <span>Install Now</span>
          </button>
        ) : isIOS ? (
          <div className="rounded-2xl bg-[#F8F9FA] border border-slate-200 p-4 space-y-3 text-sm text-slate-700">
            <p className="flex items-start gap-2.5">
              <span className="h-6 w-6 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                1
              </span>
              <span>
                Tap the <Share className="inline h-4 w-4 text-[#FF4D29] mx-0.5" />{' '}
                <strong>Share</strong> button in Safari&apos;s toolbar.
              </span>
            </p>
            <p className="flex items-start gap-2.5">
              <span className="h-6 w-6 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
                2
              </span>
              <span>
                Scroll down and tap <strong>Add to Home Screen</strong>, then tap{' '}
                <strong>Add</strong>.
              </span>
            </p>
          </div>
        ) : (
          <div className="rounded-2xl bg-[#F8F9FA] border border-slate-200 p-4 space-y-3 text-sm text-slate-700">
            <p className="flex items-start gap-2.5">
              <Smartphone className="h-5 w-5 text-[#FF4D29] shrink-0 mt-0.5" />
              <span>
                <strong>On Android Chrome:</strong> Open the browser menu (⋮) and tap{' '}
                <strong>Install app</strong> or <strong>Add to Home screen</strong>.
              </span>
            </p>
            <p className="flex items-start gap-2.5">
              <Check className="h-5 w-5 text-teal-600 shrink-0 mt-0.5" />
              <span>
                <strong>On Laptop / Desktop:</strong> Click the <strong>Install</strong> icon in your
                browser&apos;s address bar (or Menu → Save and Share → Install SOCIALISE).
              </span>
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[48px] rounded-2xl bg-slate-100 hover:bg-slate-200 text-sm font-semibold text-slate-800 transition-colors"
        >
          Got it
        </button>
      </div>
    </div>,
    document.body
  );
}

export function OfflineBanner() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-5 left-4 z-50 rounded-2xl bg-amber-600 text-white px-4 py-2.5 text-xs sm:text-sm font-semibold shadow-lg"
    >
      Offline mode — showing cached campus plans
    </div>
  );
}
