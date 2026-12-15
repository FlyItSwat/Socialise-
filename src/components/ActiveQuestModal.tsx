import React, { useState } from 'react';
import {
  X,
  CheckCircle2,
  Camera,
  MapPin,
  Clock,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Upload,
  Trophy,
} from 'lucide-react';
import type { SideQuestItem, RealWorldExperience } from '../utils/experienceEngine.ts';
import { SafeImage } from './BrandMark.tsx';

interface ActiveQuestModalProps {
  quest: SideQuestItem | null;
  experience: RealWorldExperience | null;
  isOpen: boolean;
  onClose: () => void;
  onComplete: (proofTitle: string) => void;
}

export function ActiveQuestModal({
  quest,
  experience,
  isOpen,
  onClose,
  onComplete,
}: ActiveQuestModalProps) {
  if (!isOpen || (!quest && !experience)) return null;

  const [completedSteps, setCompletedSteps] = useState<number[]>([]);
  const [photoUploaded, setPhotoUploaded] = useState<boolean>(false);
  const [isFinishing, setIsFinishing] = useState<boolean>(false);

  const title = quest ? quest.title : experience?.title || 'Real-World Experience';
  const subtitle = quest ? quest.summary : experience?.subtitle || '';
  const missions = quest
    ? quest.steps.map((s, i) => ({ id: i + 1, title: s.title, detail: s.details }))
    : experience?.itinerary.map((it, i) => ({ id: i + 1, title: it.name, detail: it.action })) || [];

  const surpriseTask = quest?.surpriseTask || experience?.sideQuestChallenge.secretTask;

  const toggleStep = (id: number) => {
    setCompletedSteps((prev) =>
      prev.includes(id) ? prev.filter((sId) => sId !== id) : [...prev, id]
    );
  };

  const allDone = missions.length > 0 && completedSteps.length >= missions.length;

  const handleFinish = () => {
    setIsFinishing(true);
    setTimeout(() => {
      onComplete(title);
      onClose();
    }, 600);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in"
    >
      <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 shadow-2xl space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FF4D29]/10 text-[#FF4D29] text-xs font-bold uppercase tracking-wider">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Active Real-World Mission</span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 leading-tight">
              {title}
            </h2>
            <p className="text-sm text-slate-600">{subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full hover:bg-slate-100 text-slate-500 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Step Checklists */}
        <div className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Check off steps as you do them in real life:
          </p>
          <div className="space-y-2">
            {missions.map((m) => {
              const checked = completedSteps.includes(m.id);
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => toggleStep(m.id)}
                  className={`w-full p-4 rounded-2xl border text-left flex items-start gap-3.5 transition-all press-scale ${
                    checked
                      ? 'border-emerald-300 bg-emerald-50/70 text-emerald-950'
                      : 'border-slate-200 bg-[#FAF9F6] text-slate-800 hover:bg-white'
                  }`}
                >
                  <div
                    className={`h-6 w-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                      checked
                        ? 'bg-emerald-600 text-white'
                        : 'border-2 border-slate-300 bg-white'
                    }`}
                  >
                    {checked && <CheckCircle2 className="h-4 w-4" />}
                  </div>
                  <div className="space-y-0.5">
                    <p className={`text-sm font-bold ${checked ? 'line-through text-emerald-900' : 'text-slate-900'}`}>
                      {m.title}
                    </p>
                    <p className="text-xs text-slate-500 leading-relaxed">{m.detail}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Secret / Surprise Task */}
        {surpriseTask && (
          <div className="rounded-2xl border border-purple-200 bg-purple-50 p-4 space-y-1.5 text-xs text-purple-900">
            <span className="font-bold text-purple-800 flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Surprise Bonus Mission</span>
            </span>
            <p className="leading-relaxed">{surpriseTask}</p>
          </div>
        )}

        {/* Photo Proof / Polaroid Upload */}
        <div className="p-4 rounded-2xl border border-dashed border-slate-300 bg-[#FAF9F6] flex flex-col items-center justify-center text-center gap-2">
          <Camera className="h-6 w-6 text-slate-400" />
          <div>
            <p className="text-xs font-bold text-slate-800">
              {photoUploaded ? 'Photo proof captured!' : 'Snap a quick photo with your crew or finding'}
            </p>
            <p className="text-[11px] text-slate-500">
              Saves straight into your private Memories album with location tag.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setPhotoUploaded(true)}
            className={`min-h-[36px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
              photoUploaded
                ? 'bg-emerald-600 text-white'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{photoUploaded ? 'Proof Attached' : 'Capture / Upload Photo'}</span>
          </button>
        </div>

        {/* Complete Action */}
        <div className="flex items-center justify-between gap-4 pt-2">
          <div className="text-xs text-slate-500">
            {completedSteps.length} of {missions.length} steps checked
          </div>
          <button
            type="button"
            disabled={!allDone || isFinishing}
            onClick={handleFinish}
            className="min-h-[48px] px-7 rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition-all press-scale shadow-sm"
          >
            <Trophy className="h-4 w-4" />
            <span>Complete Experience (+15 Credits)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
