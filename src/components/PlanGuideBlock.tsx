import React from 'react';
import { Compass, Flag, ListChecks, MapPin, Navigation } from 'lucide-react';
import type { PlanDirectionGuide } from '../utils/planDirections.ts';

interface PlanGuideBlockProps {
  guide: PlanDirectionGuide;
  compact?: boolean;
  carryItems?: string[];
  tips?: string[];
  showSteps?: boolean;
}

export function PlanGuideBlock({
  guide,
  compact = false,
  carryItems,
  tips,
  showSteps = true,
}: PlanGuideBlockProps) {
  return (
    <div
      className={`rounded-3xl bg-white border border-slate-200/90 shadow-2xs ${
        compact ? 'p-4 sm:p-5 space-y-4' : 'p-5 sm:p-6 space-y-5'
      }`}
    >
      {/* Where & How To Reach Header Cards */}
      <div className="space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#FF4D29]">
          <Compass className="h-4 w-4 shrink-0" />
          <span>Where It Is &amp; How To Get There</span>
        </div>

        <div className="grid grid-cols-1 gap-3">
          <div className="rounded-2xl bg-[#F8F9FA] border border-slate-200/80 p-3.5 sm:p-4 flex items-start gap-3">
            <div className="h-9 w-9 rounded-xl bg-orange-50 border border-orange-200/80 text-[#FF4D29] flex items-center justify-center shrink-0 mt-0.5">
              <MapPin className="h-4 w-4" />
            </div>
            <div className="min-w-0 space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                Exact Spot
              </p>
              <p className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                {guide.exactSpot}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-2xl bg-[#F8F9FA] border border-slate-200/80 p-3.5 sm:p-4 flex items-start gap-3">
              <div className="h-8 w-8 rounded-xl bg-white border border-slate-200 text-slate-700 flex items-center justify-center shrink-0 mt-0.5">
                <Navigation className="h-4 w-4 text-[#FF4D29]" />
              </div>
              <div className="min-w-0 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  Route
                </p>
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                  {guide.howToGetThere}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-orange-50/55 border border-orange-200/80 p-3.5 sm:p-4 flex items-start gap-3">
              <div className="h-8 w-8 rounded-xl bg-white border border-orange-200 text-[#FF4D29] flex items-center justify-center shrink-0 mt-0.5">
                <Flag className="h-4 w-4" />
              </div>
              <div className="min-w-0 space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#FF4D29]">
                  Meetup Point
                </p>
                <p className="text-xs sm:text-sm font-semibold text-slate-900 leading-relaxed">
                  {guide.meetupPoint}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Step-by-step Action Plan */}
      {showSteps && guide.steps.length > 0 && (
        <div className="pt-4 border-t border-slate-100 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-700 inline-flex items-center gap-2">
              <ListChecks className="h-4 w-4 text-[#FF4D29]" />
              <span>Step-by-Step What To Do</span>
            </p>
            <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
              {guide.steps.length} steps
            </span>
          </div>

          <ol className="space-y-2.5">
            {guide.steps.map((step, sIdx) => (
              <li
                key={`guide-step-${sIdx}`}
                className="rounded-2xl bg-[#F8F9FA] border border-slate-200/75 px-3.5 py-3 flex items-start gap-3"
              >
                <span className="h-6 w-6 rounded-full bg-slate-900 text-white font-bold text-xs flex items-center justify-center shrink-0 tabular-nums mt-0.5">
                  {sIdx + 1}
                </span>
                <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">{step}</p>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* Optional Carry Items & Tips */}
      {((carryItems && carryItems.length > 0) || (tips && tips.length > 0)) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-4 border-t border-slate-100">
          {carryItems && carryItems.length > 0 && (
            <div className="rounded-2xl bg-slate-50/90 border border-slate-200/75 p-4 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-700">
                Bring along
              </p>
              <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700">
                {carryItems.map((c, cIdx) => (
                  <li key={`carry-${cIdx}`} className="flex items-start gap-2 leading-relaxed">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#FF4D29] shrink-0 mt-2" />
                    <span>{c}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {tips && tips.length > 0 && (
            <div className="rounded-2xl bg-slate-50/90 border border-slate-200/75 p-4 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wide text-slate-700">
                Make it unforgettable
              </p>
              <ul className="space-y-1.5 text-xs sm:text-sm text-slate-700">
                {tips.map((t, tIdx) => (
                  <li key={`tip-${tIdx}`} className="flex items-start gap-2 leading-relaxed">
                    <span className="h-1.5 w-1.5 rounded-full bg-teal-600 shrink-0 mt-2" />
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
