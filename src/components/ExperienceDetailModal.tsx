import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpRight,
  Check,
  Clock,
  Compass,
  Copy,
  Edit3,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  Plus,
  RefreshCw,
  Share2,
  Sparkles,
  Trash2,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import type { AdaptiveRecommendationCard, HomeEntryMode, UserProfile } from '../types.ts';
import { apiFetch } from '../lib/api.ts';
import { getCategoryFallbackImage, resolveSpotImageUrl } from '../lib/spotImages.ts';
import { VenueMiniMap } from './VenueMiniMap.tsx';
import { buildWhatsAppShareUrl, formatExperienceShareText } from '../utils/experienceShare.ts';

interface ExperienceDetailModalProps {
  card: AdaptiveRecommendationCard | null;
  currentUser: UserProfile;
  withWhomLabel?: string;
  mode?: HomeEntryMode;
  originLat?: number | null;
  originLng?: number | null;
  isLockedLive?: boolean;
  onClose: () => void;
  onLockInPlan: (card: AdaptiveRecommendationCard) => void;
  onCardUpdated?: (updated: AdaptiveRecommendationCard) => void;
  onOpenMeetingPoint?: () => void;
  onShowToast?: (msg: string) => void;
}

type DetailTab = 'plan' | 'place' | 'quests';

function getCategoryEmoji(category: string): string {
  const cat = category.toLowerCase();
  if (cat.includes('cafe') || cat.includes('coffee') || cat.includes('chai')) return '☕';
  if (cat.includes('food') || cat.includes('restaurant') || cat.includes('dine')) return '🍽️';
  if (cat.includes('sport') || cat.includes('bowling') || cat.includes('arcade') || cat.includes('turf')) return '🎯';
  if (cat.includes('outdoor') || cat.includes('park') || cat.includes('lake') || cat.includes('walk')) return '🌿';
  if (cat.includes('culture') || cat.includes('museum') || cat.includes('historic') || cat.includes('art')) return '🏛️';
  if (cat.includes('night') || cat.includes('bar') || cat.includes('pub')) return '🌙';
  return '✨';
}

function formatDistance(distKm?: number | null): string {
  if (distKm === undefined || distKm === null || !Number.isFinite(distKm)) return 'Nearby';
  if (distKm < 1) return `${Math.max(100, Math.round(distKm * 1000))} m away`;
  return `${distKm.toFixed(1)} km away`;
}

export function ExperienceDetailModal({
  card,
  currentUser,
  withWhomLabel = 'Your Crew',
  mode,
  originLat,
  originLng,
  isLockedLive = false,
  onClose,
  onLockInPlan,
  onCardUpdated,
  onOpenMeetingPoint,
  onShowToast,
}: ExperienceDetailModalProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>('plan');
  const [copiedItinerary, setCopiedItinerary] = useState(false);
  const [checkedMissions, setCheckedMissions] = useState<number[]>([]);
  const [checkedSteps, setCheckedSteps] = useState<number[]>([]);
  const [editingTimeline, setEditingTimeline] = useState(false);
  const [draftTimeline, setDraftTimeline] = useState<
    Array<{ time: string; stepTitle: string; stepDescription: string }>
  >([]);
  const [objectionText, setObjectionText] = useState('');
  const [negotiating, setNegotiating] = useState(false);
  const [negotiationMessage, setNegotiationMessage] = useState<string | null>(null);
  const [negotiationError, setNegotiationError] = useState<string | null>(null);

  useEffect(() => {
    setActiveTab('plan');
    setCopiedItinerary(false);
    setCheckedMissions([]);
    setCheckedSteps([]);
    setEditingTimeline(false);
    setDraftTimeline(card?.detailedItinerary || []);
    setObjectionText('');
    setNegotiationMessage(card?.negotiationNote || null);
    setNegotiationError(null);
  }, [card?.suggestionKey, card?.detailedItinerary, card?.negotiationNote]);

  useEffect(() => {
    if (!card) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [card, onClose]);

  if (!card) return null;

  const effectiveMode: HomeEntryMode =
    mode ||
    (withWhomLabel.toLowerCase().includes('just') || withWhomLabel.toLowerCase().includes('solo')
      ? 'just_me'
      : withWhomLabel.toLowerCase().includes('meet') ||
        withWhomLabel.toLowerCase().includes('local') ||
        withWhomLabel.toLowerCase().includes('mixer')
      ? 'meet_people'
      : 'with_people');

  const isSolo = effectiveMode === 'just_me';
  const isMeetPeople = effectiveMode === 'meet_people';

  const venueTitle = card.exactVenue || card.title;
  const addressText = card.exactAddress || card.location;
  const placeContext = `${venueTitle} ${addressText}`;
  const photoUrl = resolveSpotImageUrl(card.imageUrl, card.category, placeContext);
  const cityOrLocality = card.location?.split(',')[0]?.trim() || 'Nearby Area';
  const perPerson = card.costBreakdown?.perPerson ?? card.estimatedBudget;
  const distanceLabel = formatDistance(card.distanceKm);

  const punchyHook =
    card.starterTip && card.starterTip.length > 12 && !card.starterTip.startsWith('Arrive 10')
      ? card.starterTip
      : card.comboSummary || card.title;

  const partATitle =
    card.comboPartA ||
    (isSolo
      ? 'Solo Space & Atmosphere'
      : isMeetPeople
      ? 'Open Social Space'
      : 'Main Experience');

  const partADesc =
    card.whatToDo ||
    card.description ||
    (isSolo
      ? `Grab a corner or counter seat at ${venueTitle} (${cityOrLocality}).`
      : isMeetPeople
      ? `Take a communal seat at ${venueTitle} (${cityOrLocality}) and try the house pick.`
      : `Meet ${withWhomLabel} at ${venueTitle} (${cityOrLocality}) and jump right in.`);

  const partBTitle =
    card.comboPartB ||
    (isSolo
      ? 'Unplug & Walk'
      : isMeetPeople
      ? 'Quick Icebreaker'
      : 'Second Stop');

  const orderPhrase = (card.whatToOrder || '').replace(
    /^(Whatever|House|Shared|Local|Cold|Hot|Seasonal|Classic|Iced|Fresh|Street|Steaming|Signature|Just)\b/,
    (m) => m.toLowerCase()
  );

  const partBDesc =
    card.whatToOrder
      ? isSolo
        ? `Order ${orderPhrase}. Silence notifications for 20m.`
        : isMeetPeople
        ? `Get ${orderPhrase}; ask a neighbor their local pick.`
        : `Split ${orderPhrase} and pick the next move.`
      : isSolo
      ? 'Walk an unfamiliar lane nearby and snap 1 keeper shot.'
      : 'Trade 1 song or story before wrapping up.';

  const timelineSteps =
    card.detailedItinerary && card.detailedItinerary.length >= 3
      ? card.detailedItinerary
      : [
          {
            time: card.suggestedTimeSlot || card.bestWindow || '7:00 PM',
            stepTitle: `Start · ${venueTitle}`,
            stepDescription: isSolo
              ? `Arrive at ${venueTitle} (${cityOrLocality}) and grab a counter seat.`
              : `Meet outside ${venueTitle} (${cityOrLocality}) and claim a table.`,
          },
          {
            time: '+15 min',
            stepTitle: partATitle,
            stepDescription: partADesc.slice(0, 96),
          },
          {
            time: '+45 min',
            stepTitle: partBTitle,
            stepDescription: partBDesc.slice(0, 96),
          },
          {
            time: '+75 min',
            stepTitle: isSolo ? 'Walk & Snap' : 'Wrap & Photo',
            stepDescription: isSolo
              ? 'Take a short loop back and snap 1 frame.'
              : 'Capture 1 crew shot before heading out.',
          },
        ];

  const questTitle =
    card.sideQuestChallenge?.title ||
    (isSolo
      ? 'Solo Observation Quests'
      : isMeetPeople
      ? 'Social Connector Prompts'
      : 'Group Challenge Prompts');

  const defaultMissions = isSolo
    ? [
        'Pocket your phone for 20 minutes of uninterrupted focus',
        'Try something new from the counter without checking reviews',
        'Capture 1 memorable detail from your outing',
      ]
    : isMeetPeople
    ? [
        'Ask the counter or a neighbor for their top house pick',
        'Trade a fun local recommendation with someone new',
        'Swap contacts or suggest a future group hangout',
      ]
    : [
        'Everyone shares one underrated song or memory',
        'Try one recommended dish or drink together by vote',
        'Snap a candid photo together before leaving',
      ];

  const missions = (
    card.sideQuestChallenge?.missions?.length ? card.sideQuestChallenge.missions : defaultMissions
  ).slice(0, 3);
  const completedCount = checkedMissions.length;
  const progressPercent = Math.round((completedCount / missions.length) * 100);

  const toggleMission = (idx: number) => {
    setCheckedMissions((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const toggleStepDone = (idx: number) => {
    setCheckedSteps((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const whatsappUrl = buildWhatsAppShareUrl(card, {
    withWhomLabel: isSolo ? 'Solo' : isMeetPeople ? 'Meeting New Locals' : withWhomLabel,
  });

  const handleShareItinerary = async () => {
    const fullShareText = formatExperienceShareText(card, {
      withWhomLabel: isSolo ? 'Solo' : isMeetPeople ? 'Meeting New Locals' : withWhomLabel,
    });
    try {
      await navigator.clipboard.writeText(fullShareText);
      setCopiedItinerary(true);
      onShowToast?.('Complete plan copied to clipboard!');
      window.setTimeout(() => setCopiedItinerary(false), 2400);
    } catch {
      onShowToast?.('Could not copy to clipboard.');
    }
  };

  const directionsUrl =
    card.directionsUri ||
    card.googleMapsUri ||
    `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
      `${venueTitle}, ${addressText}`
    )}`;

  const handleOpenTimelineEditor = () => {
    setDraftTimeline(timelineSteps.map((s) => ({ ...s })));
    setEditingTimeline(true);
  };

  const handleSaveTimeline = () => {
    const cleaned = draftTimeline
      .map((s) => ({
        time: s.time.trim() || 'Flexible',
        stepTitle: s.stepTitle.trim() || 'Activity stop',
        stepDescription: s.stepDescription.trim() || 'Enjoy this part of the plan.',
      }))
      .filter((s) => s.stepTitle.length > 0);
    if (cleaned.length === 0) return;
    onCardUpdated?.({
      ...card,
      detailedItinerary: cleaned,
    });
    setEditingTimeline(false);
    onShowToast?.('Itinerary updated!');
  };

  const handleNegotiateSwap = async (overrideObjection?: string) => {
    const objection = (overrideObjection ?? objectionText).trim();
    if (!objection || negotiating) return;
    setNegotiating(true);
    setNegotiationError(null);
    try {
      const result = await apiFetch<{
        updatedCard: AdaptiveRecommendationCard;
        negotiationSummary?: string;
      }>('/api/ai/negotiate-plan', {
        method: 'POST',
        body: JSON.stringify({
          card,
          objection,
          locality: cityOrLocality,
          city: cityOrLocality,
          lat: originLat ?? card.lat,
          lng: originLng ?? card.lng,
          budgetMax: card.estimatedBudget,
        }),
      });
      if (result?.updatedCard) {
        onCardUpdated?.(result.updatedCard);
        const msg =
          result.negotiationSummary ||
          result.updatedCard.negotiationNote ||
          'Swapped only the conflicted stop while keeping the rest intact.';
        setNegotiationMessage(msg);
        setObjectionText('');
        onShowToast?.('Plan adjusted without scrapping the whole outing.');
      }
    } catch (err: any) {
      setNegotiationError(err?.message || 'Could not adjust plan right now.');
    } finally {
      setNegotiating(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="experience-detail-title"
      className="fixed inset-0 z-[120] flex items-end sm:items-center justify-center p-0 sm:p-5 bg-slate-950/70 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="relative w-full sm:max-w-4xl bg-[#FAF9F6] rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[92dvh] flex flex-col border border-slate-200 animate-spring-pop"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Minimalist Top Bar */}
        <div className="px-6 sm:px-8 py-4 bg-white border-b border-slate-200/80 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0 text-xs text-slate-500">
            <Compass className="h-4 w-4 text-[#FF4D29] shrink-0" />
            <span className="font-semibold truncate">
              {isSolo
                ? `Solo Plan · ${currentUser.name || 'You'}`
                : isMeetPeople
                ? 'Open Mixer · Meeting Locals'
                : `${currentUser.name || 'You'} & ${withWhomLabel}`}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[44px] min-w-[44px] rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-colors shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Clean Editorial Header Summary + Navigation Tabs */}
        <div className="bg-white border-b border-slate-200/80 px-6 sm:px-8 pt-6 pb-4 space-y-5 shrink-0">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
            <div className="md:col-span-8 space-y-2">
              <p className="text-xs font-semibold text-[#FF4D29] tabular-nums">
                {getCategoryEmoji(card.category)} {card.category} · {distanceLabel} ·{' '}
                {card.durationMinutes} min · {perPerson > 0 ? `Est. ₹${perPerson}/person` : 'Free'}
              </p>
              <h1
                id="experience-detail-title"
                className="font-display font-bold text-2xl sm:text-3xl text-slate-900 tracking-tight leading-tight"
              >
                {venueTitle}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-[#FF4D29] shrink-0" />
                <span className="truncate">{addressText}</span>
              </p>
            </div>

            <div className="md:col-span-4 h-36 md:h-32 rounded-2xl overflow-hidden bg-slate-900 relative">
              <img
                src={photoUrl}
                alt={venueTitle}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  e.currentTarget.src = getCategoryFallbackImage(card.category, placeContext);
                }}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" />
              <span className="absolute bottom-2.5 left-3 text-[11px] font-semibold text-white tabular-nums">
                ★ {card.venueRating ? card.venueRating.toFixed(1) : '4.6'} ·{' '}
                {card.openNow === true
                  ? 'Open now'
                  : card.openNow === false
                  ? 'Closed now'
                  : 'Curated spot'}
              </span>
            </div>
          </div>

          {negotiationMessage && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs text-emerald-900 font-medium">
              <strong className="font-semibold">Adjusted: </strong>
              {negotiationMessage}
            </div>
          )}

          {/* 3 Minimalist Tabs */}
          <div
            role="tablist"
            aria-label="Full plan details sections"
            className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1"
          >
            {[
              { id: 'plan' as const, label: 'Plan & Itinerary' },
              { id: 'place' as const, label: 'Venue, Map & Backup' },
              {
                id: 'quests' as const,
                label: isSolo ? 'Solo Quests & Tweak' : 'Quests & Negotiator',
              },
            ].map((t) => {
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(t.id)}
                  className={`min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#0B132B] text-white'
                      : 'bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Clean Body */}
        <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-6 space-y-6">
          {/* TAB 1: PLAN & INTERACTIVE TIMELINE */}
          {activeTab === 'plan' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
                <p className="font-display text-lg font-bold text-slate-900 leading-snug">
                  {punchyHook}
                </p>
                {card.whatMakesItDifferent && (
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {card.whatMakesItDifferent}
                  </p>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                  <div className="p-4 rounded-2xl bg-[#FAF9F6] border border-slate-200/70 space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#FF4D29]">
                      Part 01
                    </p>
                    <h3 className="font-display font-bold text-base text-slate-900">
                      {partATitle}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{partADesc}</p>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#FAF9F6] border border-slate-200/70 space-y-1.5">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#FF4D29]">
                      Part 02
                    </p>
                    <h3 className="font-display font-bold text-base text-slate-900">
                      {partBTitle}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{partBDesc}</p>
                  </div>
                </div>
              </div>

              {/* Interactive Timeline */}
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display font-bold text-lg text-slate-900 flex items-center gap-2">
                      <Clock className="h-4 w-4 text-[#FF4D29]" />
                      <span>Step-by-step itinerary</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {checkedSteps.length}/{timelineSteps.length} stops checked off
                    </p>
                  </div>
                  {onCardUpdated && !editingTimeline && (
                    <button
                      type="button"
                      onClick={handleOpenTimelineEditor}
                      className="min-h-[44px] px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                    >
                      <Edit3 className="h-3.5 w-3.5 text-[#FF4D29]" />
                      <span>Edit stops</span>
                    </button>
                  )}
                </div>

                {editingTimeline ? (
                  <div className="space-y-3 rounded-2xl border border-slate-200 bg-[#FAF9F6] p-4">
                    {draftTimeline.map((step, idx) => (
                      <div key={idx} className="rounded-xl bg-white border border-slate-200 p-3 space-y-2">
                        <div className="flex items-center gap-2">
                          <span className="w-7 h-7 rounded-full bg-[#0B132B] text-white text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                            {idx + 1}
                          </span>
                          <input
                            type="text"
                            aria-label={`Step ${idx + 1} time`}
                            value={step.time}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDraftTimeline((prev) =>
                                prev.map((s, i) => (i === idx ? { ...s, time: val } : s))
                              );
                            }}
                            className="w-24 min-h-[44px] rounded-lg border border-slate-200 px-2.5 text-xs font-bold text-[#FF4D29]"
                          />
                          <input
                            type="text"
                            aria-label={`Step ${idx + 1} title`}
                            value={step.stepTitle}
                            onChange={(e) => {
                              const val = e.target.value;
                              setDraftTimeline((prev) =>
                                prev.map((s, i) => (i === idx ? { ...s, stepTitle: val } : s))
                              );
                            }}
                            className="flex-1 min-h-[44px] rounded-lg border border-slate-200 px-3 text-xs sm:text-sm font-semibold text-slate-900"
                          />
                          {draftTimeline.length > 2 && (
                            <button
                              type="button"
                              aria-label={`Remove step ${idx + 1}`}
                              onClick={() =>
                                setDraftTimeline((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="min-h-[44px] min-w-[44px] rounded-lg border border-slate-200 text-slate-400 hover:text-red-600 flex items-center justify-center shrink-0"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                        <input
                          type="text"
                          aria-label={`Step ${idx + 1} description`}
                          value={step.stepDescription}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDraftTimeline((prev) =>
                              prev.map((s, i) => (i === idx ? { ...s, stepDescription: val } : s))
                            );
                          }}
                          className="w-full min-h-[44px] rounded-lg border border-slate-200 px-3 text-xs sm:text-sm text-slate-700"
                        />
                      </div>
                    ))}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setDraftTimeline((prev) => [
                            ...prev,
                            {
                              time: '+20 min',
                              stepTitle: 'Bonus neighbourhood stop',
                              stepDescription: 'Pick a dessert or scenic walk nearby.',
                            },
                          ])
                        }
                        className="min-h-[44px] px-4 rounded-xl border border-dashed border-slate-300 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-white inline-flex items-center gap-1.5"
                      >
                        <Plus className="h-4 w-4 text-[#FF4D29]" />
                        <span>Add stop</span>
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingTimeline(false)}
                          className="min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white text-xs sm:text-sm font-semibold text-slate-600"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveTimeline}
                          className="min-h-[44px] px-5 rounded-xl bg-[#0B132B] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                        >
                          <Check className="h-4 w-4 text-[#FF4D29]" />
                          <span>Save</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {timelineSteps.map((step, idx) => {
                      const done = checkedSteps.includes(idx);
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => toggleStepDone(idx)}
                          className={`w-full min-h-[54px] text-left p-4 rounded-2xl border flex items-start gap-3.5 transition-colors ${
                            done
                              ? 'border-emerald-200 bg-emerald-50/40'
                              : 'border-slate-200/80 bg-[#FAF9F6]/60 hover:border-slate-400'
                          }`}
                        >
                          <span
                            className={`mt-0.5 w-6 h-6 rounded-lg border text-xs font-bold flex items-center justify-center shrink-0 tabular-nums transition-colors ${
                              done
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'bg-white border-slate-300 text-slate-700'
                            }`}
                          >
                            {done ? <Check className="h-3.5 w-3.5 stroke-[3]" /> : idx + 1}
                          </span>
                          <div className="space-y-0.5 min-w-0">
                            <p className={`text-sm font-bold ${done ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                              <span className="text-[#FF4D29] font-semibold mr-2 tabular-nums">
                                {step.time}
                              </span>
                              <span>· {step.stepTitle}</span>
                            </p>
                            <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">
                              {step.stepDescription}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: VENUE, INTERACTIVE MAP & BACKUP */}
          {activeTab === 'place' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-5">
                <VenueMiniMap
                  venueName={venueTitle}
                  address={addressText}
                  lat={card.lat}
                  lng={card.lng}
                  originLat={originLat}
                  originLng={originLng}
                  distanceKm={card.distanceKm}
                  googleMapsUri={directionsUrl}
                  heightClass="h-64 sm:h-72"
                />

                <div className="space-y-2">
                  <h2 className="font-display font-bold text-xl text-slate-900">{venueTitle}</h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {card.placeOverview ||
                      `${venueTitle} in ${cityOrLocality} fits this plan smoothly without crowding or over-commuting.`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <a
                    href={directionsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-4 rounded-xl bg-[#0B132B] hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                  >
                    <Navigation className="h-3.5 w-3.5 text-[#FF4D29]" />
                    <span>Google Maps Directions</span>
                    <ArrowUpRight className="h-3.5 w-3.5 opacity-80" />
                  </a>

                  {card.contactOrBookingUri && (
                    <a
                      href={card.contactOrBookingUri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                    >
                      <span>Venue site</span>
                      <ExternalLink className="h-3.5 w-3.5 text-[#FF4D29]" />
                    </a>
                  )}

                  {onOpenMeetingPoint && !isSolo && (
                    <button
                      type="button"
                      onClick={onOpenMeetingPoint}
                      className="min-h-[44px] px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
                    >
                      <Compass className="h-4 w-4 text-[#FF4D29]" />
                      <span>Meet Halfway</span>
                    </button>
                  )}
                </div>
              </div>

              {card.backupVenue && (
                <div className="bg-white rounded-2xl border border-slate-200/90 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Backup Spot if Busy
                    </p>
                    <p className="text-base font-bold text-slate-900">
                      {card.backupVenue.name}
                      {card.backupVenue.category ? ` · ${card.backupVenue.category}` : ''}
                      {typeof card.backupVenue.estimatedBudget === 'number'
                        ? ` · ~₹${card.backupVenue.estimatedBudget}`
                        : ''}
                    </p>
                    <p className="text-xs text-slate-600">{card.backupVenue.reason}</p>
                  </div>
                  <button
                    type="button"
                    disabled={negotiating}
                    onClick={() => handleNegotiateSwap(`Switch primary spot to ${card.backupVenue!.name}`)}
                    className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-[#FAF9F6] hover:bg-slate-100 text-xs sm:text-sm font-semibold text-slate-800 inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 text-[#FF4D29] ${negotiating ? 'animate-spin' : ''}`} />
                    <span>Switch to backup</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: QUESTS & SOCIALISE NEGOTIATOR */}
          {activeTab === 'quests' && (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display font-bold text-lg text-slate-900 flex items-center gap-2">
                      <Trophy className="h-4 w-4 text-[#FF4D29]" />
                      <span>{questTitle}</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {completedCount}/{missions.length} completed ({progressPercent}%)
                    </p>
                  </div>
                </div>

                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#FF4D29] transition-all duration-300 rounded-full"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>

                <div className="space-y-3">
                  {missions.map((mission, idx) => {
                    const isDone = checkedMissions.includes(idx);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => toggleMission(idx)}
                        className={`w-full min-h-[52px] text-left p-4 rounded-xl border flex items-start gap-3 transition-colors ${
                          isDone
                            ? 'bg-emerald-50/50 border-emerald-200 text-slate-400'
                            : 'bg-[#FAF9F6] border-slate-200/80 text-slate-800 hover:border-slate-400'
                        }`}
                      >
                        <span
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                            isDone
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'border-slate-300 bg-white'
                          }`}
                        >
                          {isDone && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                        </span>
                        <span className={`text-sm font-medium leading-snug ${isDone ? 'line-through' : ''}`}>
                          {mission}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {onCardUpdated && (
                <div className="bg-white rounded-2xl border border-slate-200/90 p-5 sm:p-6 space-y-4">
                  <div>
                    <h2 className="font-display font-bold text-lg text-slate-900 flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-[#FF4D29]" />
                      <span>Tweak one part without restarting</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Adjust dining, price, or distance while keeping the rest of the plan.
                    </p>
                  </div>

                  {negotiationError && (
                    <p role="alert" className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700 font-medium">
                      {negotiationError}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-2.5">
                    {[
                      'Something vegetarian',
                      'Cheaper alternative',
                      'Closer venue',
                      'Swap main activity',
                    ].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        disabled={negotiating}
                        onClick={() => handleNegotiateSwap(preset)}
                        className="min-h-[44px] px-4 rounded-xl border border-slate-200 bg-[#FAF9F6] hover:border-[#FF4D29] hover:text-[#FF4D29] text-xs sm:text-sm font-semibold text-slate-700 transition-colors whitespace-nowrap disabled:opacity-50"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      value={objectionText}
                      onChange={(e) => setObjectionText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleNegotiateSwap();
                        }
                      }}
                      placeholder='e.g. "Keep the walk, swap food to something lighter"'
                      aria-label="Objection or tweak request"
                      className="flex-1 min-h-[46px] rounded-xl border border-slate-200 bg-white px-4 text-sm text-slate-900"
                    />
                    <button
                      type="button"
                      disabled={negotiating || !objectionText.trim()}
                      onClick={() => handleNegotiateSwap()}
                      className="min-h-[46px] px-5 rounded-xl bg-[#0B132B] hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50"
                    >
                      {negotiating ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <RefreshCw className="h-4 w-4 text-[#FF4D29]" />
                      )}
                      <span>Swap stop</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky Minimalist Bottom CTA Bar */}
        <div className="px-6 sm:px-8 py-4 bg-white border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleShareItinerary}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
            >
              {copiedItinerary ? (
                <Check className="h-4 w-4 text-emerald-600" />
              ) : (
                <Copy className="h-4 w-4 text-[#FF4D29]" />
              )}
              <span>{copiedItinerary ? 'Copied' : 'Copy plan'}</span>
            </button>
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
            >
              <Share2 className="h-4 w-4 text-[#FF4D29]" />
              <span>WhatsApp</span>
            </a>
          </div>

          <div className="flex items-center gap-2.5 ml-auto">
            {isLockedLive ? (
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-6 rounded-xl bg-[#0B132B] hover:bg-slate-800 text-white text-sm font-semibold"
              >
                Close
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onLockInPlan(card);
                }}
                className="min-h-[44px] px-6 rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-sm font-bold inline-flex items-center justify-center gap-2"
              >
                <Zap className="h-4 w-4 fill-white" />
                <span>
                  {isSolo
                    ? "Let's go (Solo)"
                    : isMeetPeople
                    ? "Let's go & meet people"
                    : "Let's go"}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
