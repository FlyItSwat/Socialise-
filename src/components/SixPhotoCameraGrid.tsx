import React, { useEffect, useId, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Clock,
  Film,
  Flame,
  Plus,
  RefreshCw,
  Sparkles,
  Timer,
  Video,
  X,
  Zap,
} from 'lucide-react';
import { readAndResizeImageFile } from '../lib/api.ts';
import { playCameraShutterSound } from '../utils/soundEffects.ts';

export interface DraftMemoryPhoto {
  id: string;
  photoDataUrl: string;
  caption: string;
  sticker?: string;
  filmFilter?: string;
}

interface SixPhotoCameraGridProps {
  photos: DraftMemoryPhoto[];
  onChange: (next: DraftMemoryPhoto[]) => void;
  maxPhotos?: number;
  mandatory?: boolean;
}

type FilmFilterType = 'natural' | 'golden' | 'portra' | 'cyber_noir';

interface FilterDef {
  id: FilmFilterType;
  label: string;
  canvasFilter: string;
  cssClass: string;
}

const FILM_FILTERS: FilterDef[] = [
  { id: 'natural', label: 'Natural', canvasFilter: 'none', cssClass: '' },
  {
    id: 'golden',
    label: 'Golden Hour',
    canvasFilter: 'sepia(0.35) contrast(1.1) saturate(1.25) brightness(1.05)',
    cssClass: 'sepia-[0.35] contrast-110 saturate-125 brightness-105',
  },
  {
    id: 'portra',
    label: 'Portra 400',
    canvasFilter: 'contrast(1.05) saturate(0.9) brightness(1.08)',
    cssClass: 'contrast-105 saturate-90 brightness-108',
  },
  {
    id: 'cyber_noir',
    label: 'Cyber Noir',
    canvasFilter: 'grayscale(1) contrast(1.4) brightness(0.95)',
    cssClass: 'grayscale contrast-125 brightness-95',
  },
];

const CANDID_PROMPTS = [
  '📸 The candid belly-laugh shot',
  '🍕 Show off what you ordered or table chaos',
  '✌️ The unhinged group peace-sign pose',
  '🤫 Whisper an unbelievable secret to the person next to you',
  '🕶️ Look dramatically into the distance together',
  '🌟 Point at whoever is easiest to convince for round 2',
  '💥 The high-energy squad power stance',
  '☕ Cheers your mugs or plates right into the lens',
];

const STICKERS = [
  '🔥 CORE MEMORY',
  '⚡ ELECTRIC',
  '☕ CHAI BREAK',
  '🍕 FOOD COMA',
  '🤫 UNPLANNED',
  '✨ ICONIC',
];

export function SixPhotoCameraGrid({
  photos,
  onChange,
  maxPhotos = 6,
  mandatory = true,
}: SixPhotoCameraGridProps) {
  const uid = useId();
  const [busySlot, setBusySlot] = useState<number | null>(null);
  const [camError, setCamError] = useState<string | null>(null);
  const [liveCamOpen, setLiveCamOpen] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [timerActive, setTimerActive] = useState(false);
  const [useTimer, setUseTimer] = useState(false);
  const [flashActive, setFlashActive] = useState(false);
  const [selectedFilter, setSelectedFilter] = useState<FilmFilterType>('golden');
  const [promptIdx, setPromptIdx] = useState(0);
  const [justSnappedId, setJustSnappedId] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const countdownIntervalRef = useRef<number | null>(null);

  const currentPrompt = CANDID_PROMPTS[promptIdx % CANDID_PROMPTS.length];

  const cyclePrompt = () => {
    setPromptIdx((p) => (p + 1) % CANDID_PROMPTS.length);
  };

  const stopCamera = () => {
    if (countdownIntervalRef.current) {
      window.clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    setCountdown(null);
    setTimerActive(false);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setLiveCamOpen(false);
  };

  useEffect(() => {
    return () => {
      if (countdownIntervalRef.current) {
        window.clearInterval(countdownIntervalRef.current);
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const openLiveCamera = async () => {
    if (photos.length >= maxPhotos) return;
    setCamError(null);
    if (!navigator?.mediaDevices?.getUserMedia) {
      setCamError(
        'Live viewfinder is not supported directly in this browser frame. Tap any + slot below to pick or capture high-res camera shots!'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'user' }, width: { ideal: 1280 } },
        audio: false,
      });
      streamRef.current = stream;
      setLiveCamOpen(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 80);
    } catch {
      setCamError(
        'Camera permission was not granted or webcam is busy. Tap any + slot to snap or upload from your device camera!'
      );
    }
  };

  const executeShutterCapture = () => {
    const video = videoRef.current;
    if (!video || photos.length >= maxPhotos) return;

    // Trigger visual screen flash strobe
    setFlashActive(true);
    window.setTimeout(() => setFlashActive(false), 220);

    // Play mechanical shutter click sound
    playCameraShutterSound();

    const width = video.videoWidth || 1080;
    const height = video.videoHeight || 810;
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const filterDef = FILM_FILTERS.find((f) => f.id === selectedFilter) || FILM_FILTERS[0];
    if (filterDef.canvasFilter !== 'none') {
      ctx.filter = filterDef.canvasFilter;
    }

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    const newId = `cam-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    setJustSnappedId(newId);
    window.setTimeout(() => setJustSnappedId(null), 2500);

    onChange([
      ...photos,
      {
        id: newId,
        photoDataUrl: dataUrl,
        caption: currentPrompt.replace(/^[^\s]+\s*/, ''),
        sticker: STICKERS[photos.length % STICKERS.length],
        filmFilter: filterDef.label,
      },
    ]);

    // Advance prompt for next shot
    cyclePrompt();

    if (photos.length + 1 >= maxPhotos) {
      stopCamera();
    }
  };

  const triggerSnap = () => {
    if (timerActive) return;
    if (!useTimer) {
      executeShutterCapture();
      return;
    }

    // 3-second photobooth timer countdown
    setTimerActive(true);
    setCountdown(3);
    let count = 3;

    countdownIntervalRef.current = window.setInterval(() => {
      count -= 1;
      if (count > 0) {
        setCountdown(count);
      } else {
        if (countdownIntervalRef.current) {
          window.clearInterval(countdownIntervalRef.current);
          countdownIntervalRef.current = null;
        }
        setCountdown(null);
        setTimerActive(false);
        executeShutterCapture();
      }
    }, 1000);
  };

  const handleFilePicked = async (slotIndex: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    setBusySlot(slotIndex);
    setCamError(null);
    try {
      playCameraShutterSound();
      const remaining = maxPhotos - photos.length;
      const toProcess = files.slice(0, remaining);
      const added: DraftMemoryPhoto[] = [];
      for (const [idx, f] of toProcess.entries()) {
        const resized = await readAndResizeImageFile(f, 1280, 0.85);
        const newId = `file-${Date.now()}-${idx}`;
        added.push({
          id: newId,
          photoDataUrl: resized,
          caption: currentPrompt.replace(/^[^\s]+\s*/, ''),
          sticker: STICKERS[(photos.length + idx) % STICKERS.length],
          filmFilter: '35mm Film',
        });
      }
      onChange([...photos, ...added]);
    } catch (err: any) {
      setCamError(err.message || 'Could not load photograph.');
    } finally {
      setBusySlot(null);
    }
  };

  const handleRemove = (photoId: string) => {
    onChange(photos.filter((p) => p.id !== photoId));
  };

  const handleCaptionChange = (photoId: string, caption: string) => {
    onChange(photos.map((p) => (p.id === photoId ? { ...p, caption } : p)));
  };

  const handleStickerCycle = (photoId: string) => {
    onChange(
      photos.map((p) => {
        if (p.id !== photoId) return p;
        const curIdx = STICKERS.indexOf(p.sticker || '');
        const nextSticker = STICKERS[(curIdx + 1) % STICKERS.length];
        return { ...p, sticker: nextSticker };
      })
    );
  };

  const slots = Array.from({ length: maxPhotos }, (_, i) => i);
  const activeFilterClass =
    FILM_FILTERS.find((f) => f.id === selectedFilter)?.cssClass || '';

  return (
    <div className="space-y-4">
      {/* Photobooth HUD Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
            <h3 className="text-sm font-black text-slate-900 tracking-tight flex items-center gap-1.5">
              <span>Retro Squad Photobooth</span>
              <Film className="h-4 w-4 text-[#FF4D29]" />
            </h3>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            {mandatory
              ? 'Snap authentic candid shots with live vintage filters & squad challenges.'
              : 'Add up to 6 instant memory snaps with live polaroid styling.'}
          </p>
        </div>

        {photos.length < maxPhotos && (
          <button
            type="button"
            onClick={() => (liveCamOpen ? stopCamera() : openLiveCamera())}
            className={`min-h-[40px] px-4 rounded-2xl border text-xs font-bold inline-flex items-center gap-2 transition-all shadow-xs ${
              liveCamOpen
                ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                : 'bg-[#0B132B] border-slate-900 text-white hover:bg-slate-800'
            }`}
          >
            <Video className="h-3.5 w-3.5 text-[#FF4D29]" />
            <span>{liveCamOpen ? 'Exit Viewfinder' : 'Open Live Camera'}</span>
          </button>
        )}
      </div>

      {/* Candid Squad Prompt of the moment */}
      <div className="rounded-2xl bg-amber-50/90 border border-amber-200/80 p-3.5 flex items-center justify-between gap-3 shadow-2xs">
        <div className="flex items-center gap-2.5 min-w-0">
          <Sparkles className="h-4 w-4 text-amber-600 shrink-0" />
          <div className="min-w-0">
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-800 block">
              Squad photo challenge
            </span>
            <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
              {currentPrompt}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={cyclePrompt}
          title="Shuffle squad pose"
          className="min-h-[32px] px-2.5 rounded-xl bg-white hover:bg-amber-100/70 border border-amber-200 text-amber-900 text-xs font-bold inline-flex items-center gap-1 shrink-0 transition-colors"
        >
          <RefreshCw className="h-3 w-3" />
          <span>Shuffle</span>
        </button>
      </div>

      {camError && (
        <div className="rounded-2xl bg-slate-100 border border-slate-300 p-3 text-xs text-slate-700 flex items-start gap-2">
          <Camera className="h-4 w-4 text-[#FF4D29] shrink-0 mt-0.5" />
          <span>{camError}</span>
        </div>
      )}

      {/* ======================================================== */}
      {/* LIVE ANALOG CAMERA VIEWFINDER HUD                        */}
      {/* ======================================================== */}
      {liveCamOpen && (
        <div className="relative rounded-3xl overflow-hidden border-2 border-slate-900 bg-black shadow-2xl p-3 sm:p-4 space-y-3">
          {/* Viewfinder Monitor with Overlays */}
          <div className="relative aspect-[4/3] w-full rounded-2xl overflow-hidden bg-slate-950 flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className={`w-full h-full object-cover transition-all duration-300 ${activeFilterClass}`}
            />

            {/* Corner Crosshairs */}
            <div className="absolute inset-4 pointer-events-none border border-white/25 rounded-xl">
              <div className="absolute -top-1 -left-1 w-4 h-4 border-t-2 border-l-2 border-[#FF4D29]" />
              <div className="absolute -top-1 -right-1 w-4 h-4 border-t-2 border-r-2 border-[#FF4D29]" />
              <div className="absolute -bottom-1 -left-1 w-4 h-4 border-b-2 border-l-2 border-[#FF4D29]" />
              <div className="absolute -bottom-1 -right-1 w-4 h-4 border-b-2 border-r-2 border-[#FF4D29]" />
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center">
                <span className="w-2.5 h-[1px] bg-white/60" />
                <span className="h-2.5 w-[1px] bg-white/60 absolute" />
              </div>
            </div>

            {/* Top HUD Telemetry */}
            <div className="absolute top-3 left-4 right-4 flex items-center justify-between text-[11px] font-mono text-emerald-400 font-bold tracking-wider pointer-events-none bg-black/40 backdrop-blur-sm px-3 py-1.5 rounded-full border border-white/10">
              <span className="flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
                <span>REC · F/2.8 · 1/125s</span>
              </span>
              <span>EXP {photos.length}/{maxPhotos} · 35mm</span>
              <span>ISO 400</span>
            </div>

            {/* Large 3-2-1 Countdown Overlay */}
            {countdown !== null && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/50 backdrop-blur-xs z-30 pointer-events-none">
                <span className="text-8xl sm:text-9xl font-black font-display text-white drop-shadow-[0_10px_20px_rgba(255,77,41,0.5)] animate-ping">
                  {countdown}
                </span>
              </div>
            )}

            {/* Flash Strobe Overlay */}
            {flashActive && (
              <div className="absolute inset-0 bg-white z-40 animate-fade-in transition-opacity duration-150" />
            )}
          </div>

          {/* Film Look Filter Chips */}
          <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar pt-1">
            <span className="text-[10px] font-mono uppercase tracking-widest text-slate-400 shrink-0">
              Look:
            </span>
            <div className="flex items-center gap-2">
              {FILM_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSelectedFilter(f.id)}
                  className={`min-h-[34px] px-3 rounded-xl text-xs font-bold transition-all ${
                    selectedFilter === f.id
                      ? 'bg-[#FF4D29] text-white shadow-sm'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Bottom Shutter Controls */}
          <div className="flex items-center justify-between gap-4 pt-2 border-t border-slate-800">
            {/* 3s Timer Toggle */}
            <button
              type="button"
              onClick={() => setUseTimer((prev) => !prev)}
              className={`min-h-[44px] px-3.5 rounded-2xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                useTimer
                  ? 'bg-amber-400/20 border-amber-400/50 text-amber-300'
                  : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
              }`}
            >
              <Timer className="h-4 w-4" />
              <span>{useTimer ? '3s Timer ON' : 'Timer OFF'}</span>
            </button>

            {/* Big Shutter Trigger Button */}
            <button
              type="button"
              onClick={triggerSnap}
              disabled={timerActive || photos.length >= maxPhotos}
              className="min-h-[52px] px-7 rounded-2xl bg-gradient-to-r from-[#FF7A59] to-[#FF4D29] hover:brightness-110 active:scale-95 text-white text-sm font-black inline-flex items-center justify-center gap-2.5 shadow-xl shadow-[#FF4D29]/30 transition-transform disabled:opacity-50"
            >
              <Camera className="h-5 w-5" />
              <span>{timerActive ? `Snapping in ${countdown}...` : 'SNAP PHOTO'}</span>
            </button>

            {/* Cancel Button */}
            <button
              type="button"
              onClick={stopCamera}
              className="min-h-[44px] px-4 rounded-2xl bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-bold"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* 6 POLAROID CARTRIDGE SLOTS                               */}
      {/* ======================================================== */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
        {slots.map((slotIndex) => {
          const item = photos[slotIndex];
          const inputId = `${uid}-slot-${slotIndex}`;
          const isJustSnapped = item && item.id === justSnappedId;

          if (item) {
            return (
              <div
                key={item.id}
                className={`group relative rounded-2xl border-2 border-slate-200 bg-white p-2 pb-3 shadow-sm hover:shadow-md transition-all duration-300 flex flex-col justify-between ${
                  isJustSnapped ? 'ring-4 ring-[#FF4D29] animate-bounce' : ''
                }`}
              >
                {/* Photo frame */}
                <div className="relative aspect-square rounded-xl overflow-hidden bg-slate-100 shadow-inner">
                  <img
                    src={item.photoDataUrl}
                    alt={item.caption || `Shot ${slotIndex + 1}`}
                    className="w-full h-full object-cover"
                  />

                  {/* Sticker Badge */}
                  {item.sticker && (
                    <button
                      type="button"
                      onClick={() => handleStickerCycle(item.id)}
                      title="Tap to change sticker stamp"
                      className="absolute bottom-2 left-2 px-2.5 py-0.5 rounded-md bg-black/85 backdrop-blur-md text-[10px] font-black text-amber-300 border border-amber-300/40 uppercase tracking-widest shadow-xs hover:scale-105 transition-transform"
                    >
                      {item.sticker}
                    </button>
                  )}

                  {/* Delete button */}
                  <button
                    type="button"
                    aria-label={`Remove photo ${slotIndex + 1}`}
                    onClick={() => handleRemove(item.id)}
                    className="absolute top-2 right-2 h-7 w-7 rounded-full bg-slate-950/75 hover:bg-rose-600 text-white flex items-center justify-center transition-colors shadow-xs"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Caption / Challenge Note */}
                <div className="pt-2 px-1">
                  <input
                    type="text"
                    value={item.caption}
                    onChange={(e) => handleCaptionChange(item.id, e.target.value)}
                    placeholder="Add story or quote..."
                    className="w-full px-2 py-1 text-xs text-slate-800 bg-slate-50 hover:bg-white rounded-lg border border-transparent focus:border-slate-300 focus:outline-none placeholder:text-slate-400 font-medium"
                  />
                  <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1 font-mono">
                    <span>SHOT #{slotIndex + 1}</span>
                    <span>{item.filmFilter || 'COLOR'}</span>
                  </div>
                </div>
              </div>
            );
          }

          return (
            <label
              key={`empty-${slotIndex}`}
              htmlFor={inputId}
              className="aspect-square rounded-2xl border-2 border-dashed border-slate-300 hover:border-[#FF4D29] bg-[#FAF9F6] hover:bg-[#FF4D29]/5 transition-all flex flex-col items-center justify-center gap-2 cursor-pointer p-3 text-center select-none group shadow-2xs"
            >
              <span className="h-11 w-11 rounded-full bg-white border border-slate-200 shadow-xs flex items-center justify-center text-[#FF4D29] group-hover:scale-110 group-hover:bg-[#FF4D29] group-hover:text-white transition-all">
                {busySlot === slotIndex ? (
                  <Camera className="h-5 w-5 animate-spin" />
                ) : (
                  <Plus className="h-5 w-5" strokeWidth={2.5} />
                )}
              </span>
              <div className="space-y-0.5">
                <span className="text-xs font-bold text-slate-800 block">
                  Add Shot {slotIndex + 1}
                </span>
                <span className="text-[10px] text-slate-400 block font-mono">
                  {slotIndex === 0 ? 'Mandatory' : 'Optional candid'}
                </span>
              </div>
              <input
                id={inputId}
                type="file"
                accept="image/*"
                capture="environment"
                multiple
                onChange={(e) => handleFilePicked(slotIndex, e)}
                className="sr-only"
              />
            </label>
          );
        })}
      </div>

      {/* Progress & Film Exposure Indicator */}
      <div className="flex items-center justify-between pt-1 text-xs font-semibold text-slate-500">
        <span className="flex items-center gap-1.5">
          <Film className="h-3.5 w-3.5 text-[#FF4D29]" />
          <span>
            {photos.length} of {maxPhotos} exposures filled
          </span>
        </span>
        <span className="text-slate-400 font-mono text-[11px]">
          {photos.length >= 1 ? 'Ready to immortalize 📸' : 'Need at least 1 photo'}
        </span>
      </div>
    </div>
  );
}
