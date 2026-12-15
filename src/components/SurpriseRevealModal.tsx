import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Compass,
  ExternalLink,
  Eye,
  Lock,
  MapPin,
  Navigation,
  Sparkles,
  Trophy,
  Unlock,
  Utensils,
  X,
  Zap,
} from 'lucide-react';
import type { AdaptiveRecommendationCard } from '../types.ts';
import { getCategoryFallbackImage, resolveSpotImageUrl } from '../lib/spotImages.ts';

interface SurpriseRevealModalProps {
  card: AdaptiveRecommendationCard | null;
  cardIndex?: number;
  withWhomLabel?: string;
  onClose: () => void;
  onLockInPlan: (card: AdaptiveRecommendationCard) => void;
}

type SurpriseStage = 1 | 2 | 3;

export function SurpriseRevealModal({
  card,
  cardIndex = 0,
  withWhomLabel = 'Your Crew',
  onClose,
  onLockInPlan,
}: SurpriseRevealModalProps) {
  const [stage, setStage] = useState<SurpriseStage>(1);
  const [checkedMissions, setCheckedMissions] = useState<number[]>([]);

  useEffect(() => {
    setStage(1);
    setCheckedMissions([]);
  }, [card?.suggestionKey]);

  useEffect(() => {
    if (!card) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [card, onClose]);

  if (!card || typeof document === 'undefined') return null;

  const venueTitle = card.exactVenue || card.title;
  const addressText = card.exactAddress || card.location;
  const perPerson = card.costBreakdown?.perPerson ?? card.estimatedBudget;
  const photoUrl = resolveSpotImageUrl(card.imageUrl, card.category, `${venueTitle} ${addressText}`);
  const missions = card.sideQuestChallenge?.missions ?? [];
  const clues = card.surpriseClues ?? {
    directionHint: `Head ${typeof card.distanceKm === 'number' ? `~${card.distanceKm} km` : 'nearby'} from your spot.`,
    neighborhoodHint: `Curated around ${addressText} with budget under ${perPerson > 0 ? `₹${perPerson}/person` : 'Free'}.`,
    commuteWarmup: 'Keep map navigation hidden while heading out—everyone guesses the vibe along the way.',
    unlockPrompt: 'Tap when you have started moving or arrived in the area to unlock the secret spot.',
    encoreTwist: card.comboPartB || 'After Part 1 wraps, follow a side-lane twist for your encore.',
  };

  const toggleMission = (idx: number) => {
    setCheckedMissions((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="surprise-modal-title"
      className="fixed inset-0 z-[125] flex items-end sm:items-center justify-center p-0 sm:p-6 bg-slate-950/80 backdrop-blur-md animate-fade-in"
      onClick={onClose}
    >
      <div
        className="relative w-full sm:max-w-2xl bg-white rounded-t-[2rem] sm:rounded-[2.5rem] shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col border border-slate-200 animate-spring-pop"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Dark Midnight Header */}
        <div className="relative bg-[#0B132B] text-white p-7 sm:p-9 shrink-0 overflow-hidden">
          {stage >= 2 ? (
            <img
              src={photoUrl}
              alt={venueTitle}
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.src = getCategoryFallbackImage(card.category);
              }}
              className="absolute inset-0 w-full h-full object-cover opacity-35 transition-opacity duration-500"
            />
          ) : (
            <div
              aria-hidden="true"
              className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#FF4D29]/25 blur-3xl pointer-events-none"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0B132B] via-[#0B132B]/80 to-[#0B132B]/50" />

          <div className="relative z-10 flex items-start justify-between gap-4">
            <div className="space-y-2 min-w-0">
              <p className="text-xs font-black uppercase tracking-wider text-[#FF7A59] flex items-center gap-1.5">
                {stage === 1 ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                <span>
                  Surprise Mode · Stage {stage} of 3
                </span>
              </p>
              <h2 id="surprise-modal-title" className="font-display text-2xl sm:text-3xl font-black text-white leading-tight">
                {stage === 1
                  ? `Mystery Outing #${cardIndex + 1}`
                  : venueTitle}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300 tabular-nums">
                {card.durationMinutes} min · {perPerson > 0 ? `₹${perPerson}/person` : 'Free'} ·{' '}
                {typeof card.travelMinutes === 'number' ? `~${card.travelMinutes}m away` : clues.directionHint}
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close surprise outing reveal"
              className="min-h-[44px] min-w-[44px] rounded-2xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Interactive 3-Stage Stepper */}
          <div className="relative z-10 grid grid-cols-3 gap-2 pt-5">
            {[
              { s: 1 as SurpriseStage, label: '1. Head Out Clues' },
              { s: 2 as SurpriseStage, label: '2. Arrival Reveal' },
              { s: 3 as SurpriseStage, label: '3. Encore Twist' },
            ].map((item) => {
              const unlocked = stage >= item.s;
              const current = stage === item.s;
              return (
                <button
                  key={item.s}
                  type="button"
                  onClick={() => setStage(item.s)}
                  className={`min-h-[38px] px-2.5 rounded-xl text-xs font-bold transition-colors text-center ${
                    current
                      ? 'bg-[#FF4D29] text-white'
                      : unlocked
                      ? 'bg-white/20 text-white hover:bg-white/30'
                      : 'bg-white/5 text-slate-400 hover:bg-white/10'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Progressive Body */}
        <div className="overflow-y-auto p-6 sm:p-8 space-y-6 flex-1 text-slate-800 bg-white">
          {stage === 1 && (
            <div className="space-y-5 animate-fade-in">
              <div className="rounded-3xl bg-[#F8F9FA] border border-slate-200 p-6 space-y-3">
                <p className="text-xs font-black uppercase tracking-wider text-[#FF4D29] flex items-center gap-1.5">
                  <Compass className="h-4 w-4" />
                  <span>Sealed Destination Clues</span>
                </p>
                <p className="text-base font-bold text-slate-900 leading-relaxed">
                  {clues.directionHint}
                </p>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {clues.neighborhoodHint}
                </p>
              </div>

              <div className="rounded-3xl bg-[#0B132B] text-white p-6 space-y-2.5">
                <p className="text-xs font-black uppercase tracking-wider text-[#FF7A59] flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4" />
                  <span>Commute Warm-Up For {withWhomLabel}</span>
                </p>
                <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
                  {clues.commuteWarmup}
                </p>
                <p className="text-xs text-slate-400 pt-1">{clues.unlockPrompt}</p>
              </div>
            </div>
          )}

          {stage === 2 && (
            <div className="space-y-6 animate-fade-in">
              <div className="rounded-3xl bg-[#F8F9FA] border border-slate-200 p-6 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-black uppercase tracking-wider text-[#FF4D29]">
                      Destination Unlocked
                    </p>
                    <h3 className="font-display text-xl sm:text-2xl font-black text-slate-900 mt-1">
                      {venueTitle}
                    </h3>
                    <p className="text-sm text-slate-600 flex items-center gap-1.5 mt-1">
                      <MapPin className="h-4 w-4 text-[#FF4D29] shrink-0" />
                      <span>{addressText}</span>
                    </p>
                  </div>
                  {card.googleMapsUri && (
                    <a
                      href={card.googleMapsUri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[42px] px-4 rounded-2xl bg-[#0B132B] hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
                    >
                      <Navigation className="h-3.5 w-3.5 text-[#FF4D29]" />
                      <span>Maps</span>
                      <ExternalLink className="h-3 w-3 opacity-75" />
                    </a>
                  )}
                </div>

                {card.placeOverview && (
                  <p className="text-sm sm:text-base text-slate-800 leading-relaxed pt-2 border-t border-slate-200">
                    {card.placeOverview}
                  </p>
                )}

                {card.whatToOrder && (
                  <div className="flex items-start gap-2.5 pt-2 text-xs sm:text-sm text-slate-700">
                    <Utensils className="h-4 w-4 text-[#FF4D29] shrink-0 mt-0.5" />
                    <span>
                      <strong>Try here:</strong> {card.whatToOrder}
                    </span>
                  </div>
                )}
              </div>

              {missions.length > 0 && (
                <div className="space-y-2.5">
                  <p className="text-xs font-black uppercase tracking-wider text-slate-500">
                    Live Arrival Challenges ({checkedMissions.length}/{missions.length})
                  </p>
                  {missions.map((m, idx) => {
                    const done = checkedMissions.includes(idx);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => toggleMission(idx)}
                        className={`w-full text-left p-4 rounded-2xl border flex items-start gap-3 transition-colors ${
                          done
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                            : 'bg-white border-slate-200 text-slate-800 hover:border-slate-400'
                        }`}
                      >
                        <CheckCircle2
                          className={`h-5 w-5 shrink-0 mt-0.5 ${
                            done ? 'text-emerald-600' : 'text-slate-400'
                          }`}
                        />
                        <span className={`text-sm font-medium ${done ? 'line-through opacity-75' : ''}`}>
                          {m}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {stage === 3 && (
            <div className="space-y-5 animate-fade-in">
              <div className="rounded-3xl bg-[#0B132B] text-white p-6 sm:p-7 space-y-3">
                <p className="text-xs font-black uppercase tracking-wider text-[#FF7A59] flex items-center gap-1.5">
                  <Zap className="h-4 w-4" />
                  <span>Part 2 Encore Plot Twist</span>
                </p>
                <h3 className="font-display text-xl sm:text-2xl font-black text-white leading-snug">
                  {card.comboPartB || 'Final Surprise Wrap'}
                </h3>
                <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
                  {clues.encoreTwist}
                </p>
              </div>

              {card.sideQuestChallenge?.secretTask && (
                <div className="rounded-2xl bg-amber-50 border border-amber-200 p-5 flex items-start gap-3 text-sm text-amber-950">
                  <Trophy className="h-5 w-5 text-[#FF4D29] shrink-0 mt-0.5" />
                  <div>
                    <strong>Bonus Group Dare: </strong>
                    <span>{card.sideQuestChallenge.secretTask}</span>
                  </div>
                </div>
              )}

              <p className="text-sm text-slate-600 leading-relaxed">{card.description}</p>
            </div>
          )}
        </div>

        {/* Sticky Bottom CTA */}
        <div className="px-6 py-5 sm:px-8 border-t border-slate-200 bg-[#F8F9FA] flex flex-wrap items-center justify-between gap-3 shrink-0">
          {stage === 1 ? (
            <>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLockInPlan(card);
                }}
                className="min-h-[46px] px-5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-800 text-sm font-bold"
              >
                Lock In Blind
              </button>
              <button
                type="button"
                onClick={() => setStage(2)}
                className="min-h-[48px] px-7 rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-sm font-black inline-flex items-center gap-2 shadow-lg shadow-[#FF4D29]/25"
              >
                <Eye className="h-4 w-4" />
                <span>Reveal Destination</span>
              </button>
            </>
          ) : stage === 2 ? (
            <>
              <button
                type="button"
                onClick={() => setStage(1)}
                className="min-h-[46px] px-5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-800 text-sm font-bold"
              >
                Back to Clues
              </button>
              <button
                type="button"
                onClick={() => setStage(3)}
                className="min-h-[48px] px-7 rounded-2xl bg-[#0B132B] hover:bg-slate-800 text-white text-sm font-black inline-flex items-center gap-2"
              >
                <Sparkles className="h-4 w-4 text-[#FF4D29]" />
                <span>Unlock Encore Twist</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[46px] px-5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-800 text-sm font-bold"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLockInPlan(card);
                }}
                className="min-h-[48px] px-7 rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-sm font-black inline-flex items-center gap-2 shadow-lg shadow-[#FF4D29]/25"
              >
                <Zap className="h-4 w-4 fill-white" />
                <span>Lock In This Outing</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
