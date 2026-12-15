import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  CloudRain,
  Compass,
  ExternalLink,
  Eye,
  Heart,
  Loader2,
  Lock,
  MapPin,
  Navigation,
  RefreshCw,
  Send,
  Share2,
  Sparkles,
  Sun,
  User,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { formatReadableDateLabel, getUpcomingChronologicalPlans } from '../utils/calendarPlans.ts';
import { getLocalTodayDateStr } from '../utils/scheduleExperience.ts';
import { apiFetch } from '../lib/api.ts';
import { WhereAreYourFriendsMap } from './WhereAreYourFriendsMap.tsx';
import { getCategoryFallbackImage, resolveSpotImageUrl } from '../lib/spotImages.ts';
import { dedupeByNormalizedKey, dedupePeopleList } from '../utils/dedupe.ts';
import { buildWhatsAppShareUrl } from '../utils/experienceShare.ts';
import type { ExperienceLens } from '../utils/comboEngine.ts';
import type { ExperienceVibe } from '../utils/experienceEngine.ts';
import type { ScheduleMode } from '../utils/scheduleExperience.ts';
import type {
  ActiveLocationState,
  ActivitySummary,
  AdaptiveRecommendationCard,
  BehaviouralNudgeItem,
  ConnectionCandidate,
  DailyVibeType,
  ExperienceFormat,
  GroupCompromiseReport,
  GroupItem,
  HomeEntryMode,
  ParsedPlanningIntent,
  RecommendationFeedbackReason,
  RegenerateRefinement,
  StudentSummary,
  UserProfile,
  WeatherSnapshot,
} from '../types.ts';
import {
  buildScopedPlanPayload,
  buildTargetCompatibility,
  type ConciergeCardOption,
  type ConciergeHangoutMode,
  type PersonalityNotesMap,
} from '../utils/conciergeFlow.ts';
import { FriendGroupPickerModal } from './FriendGroupPickerModal.tsx';
import { ExperienceDetailModal } from './ExperienceDetailModal.tsx';
import { GroupDecideModal } from './GroupDecideModal.tsx';
import { SurpriseRevealModal } from './SurpriseRevealModal.tsx';
import type { QuickPlanPrefill } from './QuickPlanModal.tsx';

interface HomeCompanionViewProps {
  user: UserProfile;
  activeLocation: ActiveLocationState;
  weather: WeatherSnapshot | null;
  groups: GroupItem[];
  students: StudentSummary[];
  connections: ConnectionCandidate[];
  ongoingActivities?: ActivitySummary[];
  upcomingActivities?: ActivitySummary[];
  initialGroupId?: number | null;
  onConsumeInitialGroupId?: () => void;
  decideSessionUpdateTick?: number;
  onOpenLocationPicker: () => void;
  onOpenCalendar?: () => void;
  onLocationUpdated?: (next: ActiveLocationState) => void;
  onOpenMeetingPoint: (groupId?: number | null) => void;
  onOpenMapDiscovery: () => void;
  onOpenQuickPlan: (prefill?: QuickPlanPrefill | null) => void;
  onOpenActivity: (activityId: number) => void;
  onOpenMealCall: (target: { groupId?: number | null; friendIds?: number[] }) => void;
  onOpenExploreTempGroups: () => void;
  onOpenPartnerDeals?: () => void;
  onOpenReferral?: () => void;
  onOpenChat?: (peerId: number) => void;
  onRefreshWorkspace: () => Promise<void> | void;
  onShowToast?: (msg: string) => void;
}

const SITUATION_OPTIONS: Array<{
  id: HomeEntryMode;
  label: string;
  Icon: typeof Users;
}> = [
  { id: 'just_me', label: "I'm Alone", Icon: User },
  { id: 'with_people', label: 'With Friends', Icon: Users },
  { id: 'meet_people', label: 'Meet People', Icon: Compass },
];

const SCHEDULE_MODES: Array<{ id: ScheduleMode; label: string }> = [
  { id: 'now', label: 'Right Now' },
  { id: 'tonight', label: 'Tonight' },
  { id: 'weekend', label: 'Weekend' },
];

const DURATION_OPTIONS = [
  { mins: 60, label: '1h' },
  { mins: 90, label: '1.5h' },
  { mins: 150, label: '2.5h' },
  { mins: 240, label: '4h' },
];

const BUDGET_OPTIONS = [
  { amount: 0, label: 'Free' },
  { amount: 150, label: '₹150' },
  { amount: 300, label: '₹300' },
  { amount: 600, label: '₹600' },
];

const RADIUS_OPTIONS = [
  { km: 2, label: '2 km' },
  { km: 5, label: '5 km' },
  { km: 10, label: '10 km' },
  { km: 20, label: '20 km' },
];

const SMART_VIBES: Array<{
  id: string;
  label: string;
  hint: string;
  mood: DailyVibeType;
  vibe: ExperienceVibe;
  format: ExperienceFormat;
  lens: ExperienceLens;
}> = [
  {
    id: 'surprise',
    label: 'Surprise Me',
    hint: 'Engine picks the twist · seals reveal step by step',
    mood: 'Bored',
    vibe: 'unexpected',
    format: 'surprise',
    lens: 'surprise',
  },
  {
    id: 'break_routine',
    label: 'Break the Routine',
    hint: 'Anti-Plan · skips your usual cafés & repeats',
    mood: 'Bored',
    vibe: 'unexpected',
    format: 'anti_plan',
    lens: 'anti_plan',
  },
  {
    id: 'food_sips',
    label: 'Food & Sips',
    hint: 'Exact dishes, cafés & street gems matched to the hour',
    mood: 'Hungry',
    vibe: 'food_crawl',
    format: 'curated',
    lens: 'curated',
  },
  {
    id: 'hidden_gems',
    label: 'Hidden Gems',
    hint: 'Indie corners & side-lane routes locals gatekeep',
    mood: 'Adventurous',
    vibe: 'photo_hunt',
    format: 'local_secrets',
    lens: 'local_secrets',
  },
  {
    id: 'play_talk',
    label: 'Play & Talk',
    hint: 'Arcade duels, table games & zero-awkwardness banter',
    mood: 'Social',
    vibe: 'chill_convo',
    format: 'curated',
    lens: 'curated',
  },
];

const GUIDED_REFINEMENTS: Array<{ id: RegenerateRefinement; label: string }> = [
  { id: 'less_expensive', label: 'Cheaper' },
  { id: 'more_adventurous', label: 'Bolder' },
  { id: 'closer_to_us', label: 'Closer' },
  { id: 'no_restaurants', label: 'No dining' },
  { id: 'never_done', label: 'New vibe' },
];

function buildExecutablePointers(
  card: AdaptiveRecommendationCard,
  isSurpriseCard: boolean,
  locationDisplayName: string,
  limit = 4
): string[] {
  if (isSurpriseCard) {
    return [
      card.surpriseClues?.directionHint || `Stay within your radius around ${locationDisplayName}`,
      card.surpriseClues?.neighborhoodHint ||
        `Timed for ${card.durationMinutes}m · ${card.estimatedBudget > 0 ? `Est. ₹${card.estimatedBudget}` : 'Free'}`,
      card.surpriseClues?.commuteWarmup || 'Exact spot unlocks progressively once you lock in',
    ].slice(0, limit);
  }
  const clean = (card.actionPointers ?? [])
    .map((p) => String(p || '').trim())
    .filter((p) => p.length > 0);
  if (clean.length >= 2) {
    return clean.slice(0, limit);
  }
  const fallback: string[] = [];
  if (card.exactVenue) {
    fallback.push(
      `Go to ${card.exactVenue}${card.exactAddress ? ` (${card.exactAddress.split(',')[0]})` : ''}`
    );
  }
  if (card.detailedItinerary?.length) {
    for (const step of card.detailedItinerary.slice(0, 2)) {
      const line = `${step.time ? `${step.time} · ` : ''}${step.stepTitle}`;
      if (line.trim()) fallback.push(line);
    }
  }
  if (card.whatToDo) {
    fallback.push(card.whatToDo.split('.')[0].trim());
  }
  if (card.sideQuestChallenge?.title) {
    fallback.push(`Quest: ${card.sideQuestChallenge.title}`);
  }
  if (fallback.length < 2 && card.description) {
    fallback.push(card.description.split('.')[0].trim());
  }
  return Array.from(new Set(fallback.filter(Boolean))).slice(0, limit);
}

const ADJUST_REASONS: Array<{ reason: RecommendationFeedbackReason; label: string }> = [
  { reason: 'too_expensive', label: 'Too expensive' },
  { reason: 'too_far', label: 'Too far' },
  { reason: 'not_my_vibe', label: 'Not my vibe' },
  { reason: 'already_done', label: 'Already done' },
  { reason: 'suggest_different', label: 'Suggest different' },
];

const NOTES_STORAGE_KEY = 'socialise_concierge_notes_v2';
const REC_VARIATION_STORAGE_KEY = 'socialise_rec_seed_v1';
const RECENT_VENUES_STORAGE_KEY = 'socialise_recent_venues_v1';

function readAndBumpInitialVariationSeed(): number {
  try {
    const prev = Number(window.localStorage.getItem(REC_VARIATION_STORAGE_KEY) || '0');
    const next = Number.isFinite(prev) ? (prev + 1) % 100000 : 1;
    window.localStorage.setItem(REC_VARIATION_STORAGE_KEY, String(next));
    return next;
  } catch {
    return 1;
  }
}

function readRecentVenues(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_VENUES_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === 'string').slice(-9) : [];
  } catch {
    return [];
  }
}

function persistRecentVenues(names: string[]) {
  try {
    window.localStorage.setItem(RECENT_VENUES_STORAGE_KEY, JSON.stringify(names.slice(-9)));
  } catch {
    // Ignore storage quota issues
  }
}

function formatDayWindowLabel(date = new Date()): string {
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const day = days[date.getDay()];
  const hr = date.getHours();
  if (hr < 12) return `${day} Morning`;
  if (hr < 17) return `${day} Afternoon`;
  if (hr < 22) return `${day} Evening`;
  return `${day} Late Night`;
}

function toConciergeCardOption(card: AdaptiveRecommendationCard): ConciergeCardOption {
  return {
    id: card.suggestionKey || card.id,
    title: card.title,
    description: card.description,
    category: card.category,
    location: card.location,
    estimatedBudget: card.estimatedBudget,
    durationMinutes: card.durationMinutes || 60,
    suggestedTimeSlot: card.suggestedTimeSlot,
    isOffCampus: Boolean(card.isOffCampus),
    moodTags: card.moodTags ?? [],
    whyItFits: card.whyItFits,
    starterTip: card.starterTip,
    bestWindow: card.bestWindow,
  };
}

export function HomeCompanionView({
  user,
  activeLocation,
  weather,
  groups,
  students,
  connections,
  ongoingActivities = [],
  upcomingActivities = [],
  initialGroupId = null,
  onConsumeInitialGroupId,
  onOpenLocationPicker,
  onOpenCalendar,
  onLocationUpdated,
  onOpenMeetingPoint,
  onOpenQuickPlan,
  onOpenActivity,
  onOpenMealCall,
  onOpenPartnerDeals,
  onOpenReferral,
  onOpenChat,
  onShowToast,
}: HomeCompanionViewProps) {
  const [entryMode, setEntryMode] = useState<HomeEntryMode>(
    initialGroupId || groups.length > 0 ? 'with_people' : 'just_me'
  );
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(
    initialGroupId ?? groups[0]?.id ?? null
  );
  const [selectedFriendIds, setSelectedFriendIds] = useState<number[]>([]);
  const [showTargetPicker, setShowTargetPicker] = useState(false);
  const [personalityNotes, setPersonalityNotes] = useState<PersonalityNotesMap>(() => {
    try {
      const raw = window.localStorage.getItem(NOTES_STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });

  // Step-by-Step Guided Planning State (Step 1: Where, Step 2: Vibe & Crowd, Step 3: Exact Plans)
  const [plannerStep, setPlannerStep] = useState<1 | 2 | 3>(1);
  const [activeSmartVibeId, setActiveSmartVibeId] = useState<string>('food_sips');
  const [experienceFormat, setExperienceFormat] = useState<ExperienceFormat>('curated');
  const [experienceLens, setExperienceLens] = useState<ExperienceLens>('curated');
  const [selectedMood, setSelectedMood] = useState<DailyVibeType>('Hungry');
  const [selectedVibe, setSelectedVibe] = useState<ExperienceVibe>('food_crawl');
  const [selectedCraving, setSelectedCraving] = useState<string>('any');
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>('now');
  const [availableMinutes, setAvailableMinutes] = useState<number>(90);
  const [budgetPerPerson, setBudgetPerPerson] = useState<number>(300);
  const [travelRadiusKm, setTravelRadiusKm] = useState<number>(5);
  const [indoorOutdoor, setIndoorOutdoor] = useState<'any' | 'indoor' | 'outdoor'>('any');
  const [excludedCategories, setExcludedCategories] = useState<string[]>([]);
  const [intentPrompt, setIntentPrompt] = useState('');

  const [nudges, setNudges] = useState<BehaviouralNudgeItem[]>([]);
  const [cards, setCards] = useState<AdaptiveRecommendationCard[]>([]);
  const [parsedIntent, setParsedIntent] = useState<ParsedPlanningIntent | null>(null);
  const [groupCompromise, setGroupCompromise] = useState<GroupCompromiseReport | null>(null);
  const [limitationNotice, setLimitationNotice] = useState<string | null>(null);
  const [learningSummary, setLearningSummary] = useState<{
    recentlyEnjoyed: string[];
    learningSummary: string;
    preferredBudgetMax?: number;
  } | null>(null);
  const [webSources, setWebSources] = useState<Array<{ title: string; url: string }>>([]);
  const [excludeTitles, setExcludeTitles] = useState<string[]>(() => readRecentVenues());
  const [loadingRecs, setLoadingRecs] = useState(false);
  const [feedbackBusyKey, setFeedbackBusyKey] = useState<string | null>(null);
  const [feedbackGivenByKey, setFeedbackGivenByKey] = useState<
    Record<string, RecommendationFeedbackReason>
  >({});
  const [openAdjustKey, setOpenAdjustKey] = useState<string | null>(null);

  const [selectedDetailCard, setSelectedDetailCard] = useState<AdaptiveRecommendationCard | null>(null);
  const [checkedStepsByKey, setCheckedStepsByKey] = useState<Record<string, number[]>>({});
  const [cardTabByKey, setCardTabByKey] = useState<Record<string, 'steps' | 'spot'>>({});
  const [showGroupDecide, setShowGroupDecide] = useState(false);
  const [surpriseRevealTarget, setSurpriseRevealTarget] = useState<{
    card: AdaptiveRecommendationCard;
    index: number;
  } | null>(null);
  const [detectingGps, setDetectingGps] = useState(false);

  const step1Ref = useRef<HTMLElement | null>(null);
  const step2Ref = useRef<HTMLElement | null>(null);
  const experiencesSectionRef = useRef<HTMLElement | null>(null);
  const promptInputRef = useRef<HTMLInputElement | null>(null);
  const hasAutoSelectedCircleRef = useRef(Boolean(initialGroupId));
  const userManuallyChangedModeRef = useRef(false);
  const skipNextLocationFetchRef = useRef(false);
  const fetchSeqRef = useRef(0);
  const variationSeedRef = useRef<number>(readAndBumpInitialVariationSeed());
  const snapLockUntilRef = useRef<number>(0);
  const touchStartYRef = useRef<number | null>(null);
  const touchStartTimeRef = useRef<number>(0);

  // Strict client-side deduplication as defense-in-depth across connections & students
  const dedupedConnections = useMemo(() => dedupePeopleList(connections), [connections]);
  const dedupedStudents = useMemo(() => dedupePeopleList(students), [students]);

  useEffect(() => {
    if (initialGroupId) {
      hasAutoSelectedCircleRef.current = true;
      setEntryMode('with_people');
      setSelectedGroupId(initialGroupId);
      setSelectedFriendIds([]);
      onConsumeInitialGroupId?.();
    }
  }, [initialGroupId, onConsumeInitialGroupId]);

  useEffect(() => {
    if (
      !hasAutoSelectedCircleRef.current &&
      !userManuallyChangedModeRef.current &&
      groups.length > 0 &&
      selectedFriendIds.length === 0
    ) {
      hasAutoSelectedCircleRef.current = true;
      setEntryMode('with_people');
      setSelectedGroupId(groups[0].id);
    }
  }, [groups, selectedFriendIds.length]);

  const scrollToStep = useCallback((step: 1 | 2 | 3) => {
    setPlannerStep(step);
    const target =
      step === 1
        ? step1Ref.current
        : step === 2
        ? step2Ref.current
        : experiencesSectionRef.current;
    if (!target) return;
    const headerOffset = window.innerWidth >= 768 ? 82 : 66;
    const top = Math.max(0, window.scrollY + target.getBoundingClientRect().top - headerOffset);
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    snapLockUntilRef.current = Date.now() + 700;
    window.scrollTo({
      top,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  }, []);

  useEffect(() => {
    const sections: Array<{ step: 1 | 2 | 3; el: HTMLElement | null }> = [
      { step: 1, el: step1Ref.current },
      { step: 2, el: step2Ref.current },
      { step: 3, el: experiencesSectionRef.current },
    ];
    if (typeof IntersectionObserver === 'undefined') return;
    const ratios = new Map<1 | 2 | 3, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const stepAttr = Number((entry.target as HTMLElement).dataset.plannerStep) as 1 | 2 | 3;
          if (stepAttr) {
            ratios.set(stepAttr, entry.isIntersecting ? entry.intersectionRatio : 0);
          }
        }
        let bestStep: 1 | 2 | 3 | null = null;
        let bestRatio = 0.2;
        for (const [step, ratio] of ratios.entries()) {
          if (ratio > bestRatio) {
            bestRatio = ratio;
            bestStep = step;
          }
        }
        if (bestStep !== null) {
          setPlannerStep(bestStep);
        }
      },
      { threshold: [0.2, 0.4, 0.65] }
    );
    for (const s of sections) {
      if (s.el) observer.observe(s.el);
    }
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const getCurrentVisiblePage = (): 1 | 2 | 3 | 4 => {
      const s1 = step1Ref.current?.getBoundingClientRect();
      const s2 = step2Ref.current?.getBoundingClientRect();
      const s3 = experiencesSectionRef.current?.getBoundingClientRect();
      const midY = window.innerHeight * 0.45;
      if (s1 && s1.top <= midY && s1.bottom >= midY) return 1;
      if (s2 && s2.top <= midY && s2.bottom >= midY) return 2;
      if (s3 && s3.top <= midY && s3.bottom >= midY) return 3;
      if (s3 && s3.bottom < midY) return 4;
      return 1;
    };

    const shouldIgnoreEvent = (target: EventTarget | null) => {
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return true;
      if (!(target instanceof HTMLElement)) return false;
      if (
        target.closest(
          '.no-scrollbar, input, textarea, select, [data-allow-inner-scroll="true"]'
        )
      ) {
        return true;
      }
      return false;
    };

    const tryPageStep = (direction: 1 | -1, preventDefaultFn?: () => void): boolean => {
      const page = getCurrentVisiblePage();
      if (Date.now() < snapLockUntilRef.current) {
        if (page <= 3) preventDefaultFn?.();
        return true;
      }
      const headerOffset = window.innerWidth >= 768 ? 82 : 66;
      const bottomThreshold = window.innerHeight + 48;

      if (page === 1) {
        if (direction === 1) {
          const rect1 = step1Ref.current?.getBoundingClientRect();
          if (!rect1 || rect1.bottom <= bottomThreshold) {
            preventDefaultFn?.();
            scrollToStep(2);
            return true;
          }
        }
        return false;
      }

      if (page === 2) {
        const rect2 = step2Ref.current?.getBoundingClientRect();
        if (direction === -1) {
          if (!rect2 || rect2.top >= headerOffset - 36) {
            preventDefaultFn?.();
            scrollToStep(1);
            return true;
          }
          return false;
        }
        if (direction === 1) {
          if (!rect2 || rect2.bottom <= bottomThreshold) {
            preventDefaultFn?.();
            scrollToStep(3);
            return true;
          }
          return false;
        }
      }

      if (page === 3) {
        if (direction === -1) {
          const rect3 = experiencesSectionRef.current?.getBoundingClientRect();
          if (rect3 && rect3.top >= headerOffset - 48 && rect3.top <= headerOffset + 150) {
            preventDefaultFn?.();
            scrollToStep(2);
            return true;
          }
        }
        return false;
      }

      return false;
    };

    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaY) < 12 || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (shouldIgnoreEvent(e.target)) return;
      const dir: 1 | -1 = e.deltaY > 0 ? 1 : -1;
      tryPageStep(dir, () => e.preventDefault());
    };

    const onTouchStart = (e: TouchEvent) => {
      if (shouldIgnoreEvent(e.target)) {
        touchStartYRef.current = null;
        return;
      }
      if (e.touches.length === 1) {
        touchStartYRef.current = e.touches[0].clientY;
        touchStartTimeRef.current = Date.now();
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (touchStartYRef.current === null || e.changedTouches.length === 0) return;
      const dy = touchStartYRef.current - e.changedTouches[0].clientY;
      const elapsed = Date.now() - touchStartTimeRef.current;
      touchStartYRef.current = null;
      if (elapsed > 550 || Math.abs(dy) < 42) return;
      const dir: 1 | -1 = dy > 0 ? 1 : -1;
      tryPageStep(dir);
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [scrollToStep]);

  const handleAutoDetectLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      onShowToast?.('GPS not supported in this browser. Pick your area via Change.');
      return;
    }
    setDetectingGps(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          const rev = await apiFetch<{
            city: string;
            locality: string;
            label: string;
            lat: number;
            lng: number;
          }>('/api/maps/reverse-geocode', {
            method: 'POST',
            body: JSON.stringify({ lat, lng }),
          });
          const saved = await apiFetch<{ location: ActiveLocationState }>('/api/location', {
            method: 'PUT',
            body: JSON.stringify({
              city: rev.city,
              locality: rev.locality,
              label: rev.label,
              lat: rev.lat,
              lng: rev.lng,
              source: 'gps',
            }),
          });
          if (saved?.location) {
            onLocationUpdated?.(saved.location);
            onShowToast?.(`Auto-detected spot: ${saved.location.locality}, ${saved.location.city}`);
          }
        } catch {
          onShowToast?.('Could not resolve GPS coordinates. Select your area manually.');
        } finally {
          setDetectingGps(false);
        }
      },
      () => {
        setDetectingGps(false);
        onShowToast?.('Location permission not granted. Pick your locality manually.');
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
    );
  };

  const loadNudges = useCallback(async () => {
    try {
      const res = await apiFetch<{
        nudges: BehaviouralNudgeItem[];
      }>('/api/nudges');
      setNudges(res.nudges ?? []);
    } catch {
      // Non-blocking
    }
  }, []);

  const loadLearningSummary = useCallback(async () => {
    try {
      const res = await apiFetch<{
        recentlyEnjoyed: string[];
        learningSummary: string;
        preferredBudgetMax?: number;
      }>('/api/experiences/learning-summary');
      setLearningSummary(res);
    } catch {
      // Non-blocking
    }
  }, []);

  const fetchAdaptiveCards = useCallback(
    async (opts?: {
      mode?: HomeEntryMode;
      mood?: DailyVibeType;
      craving?: string;
      lens?: ExperienceLens;
      format?: ExperienceFormat;
      prompt?: string;
      exclude?: string[];
      excludedCategories?: string[];
      groupId?: number | null;
      friendIds?: number[];
      schedule?: ScheduleMode;
      duration?: number;
      budget?: number;
      radiusKm?: number;
      setting?: 'any' | 'indoor' | 'outdoor';
      vibe?: ExperienceVibe;
      refinement?: RegenerateRefinement;
      shownTitles?: string[];
      bumpVariation?: boolean;
    }) => {
      const m = opts?.mode ?? entryMode;
      const md = opts?.mood ?? selectedMood;
      const crav = opts?.craving ?? selectedCraving;
      const fmt = opts?.format ?? experienceFormat;
      const lens = opts?.lens ?? experienceLens;
      const p = opts?.prompt ?? intentPrompt;
      const gId = opts?.groupId !== undefined ? opts.groupId : selectedGroupId;
      const fIds = opts?.friendIds !== undefined ? opts.friendIds : selectedFriendIds;
      const ex = opts?.exclude ?? excludeTitles;
      const exCats = opts?.excludedCategories ?? excludedCategories;
      const sch = opts?.schedule ?? scheduleMode;
      const dur = opts?.duration ?? availableMinutes;
      const bud = opts?.budget ?? budgetPerPerson;
      const rad = opts?.radiusKm ?? travelRadiusKm;
      const setting = opts?.setting ?? indoorOutdoor;
      const vib = opts?.vibe ?? selectedVibe;
      const nowDate = new Date();

      if (opts?.bumpVariation) {
        variationSeedRef.current += 1;
        try {
          window.localStorage.setItem(REC_VARIATION_STORAGE_KEY, String(variationSeedRef.current));
        } catch {
          // Ignore
        }
      }

      const seq = ++fetchSeqRef.current;
      setLoadingRecs(true);
      try {
        const res = await apiFetch<{
          cards: AdaptiveRecommendationCard[];
          summaryLine: string;
          aiReasoning?: string;
          parsedIntent?: ParsedPlanningIntent | null;
          groupCompromise?: GroupCompromiseReport | null;
          limitationNotice?: string | null;
          aiNotice?: string;
          webSources?: Array<{ title: string; url: string }>;
          resolvedLocation?: {
            city: string;
            locality: string;
            label: string;
            lat: number;
            lng: number;
          } | null;
        }>('/api/recommendations/adaptive', {
          method: 'POST',
          body: JSON.stringify({
            mode: m,
            mood: md,
            craving: crav === 'any' ? '' : crav,
            experienceLens: lens,
            experienceFormat: fmt,
            prompt: p,
            vibe: vib,
            unexpectedOnly: true,
            scheduleMode: sch,
            localHour: nowDate.getHours(),
            localMinute: nowDate.getMinutes(),
            durationMinutes: dur,
            budgetMax: bud,
            indoorOutdoor: setting,
            excludedCategories: exCats,
            refinement: opts?.refinement,
            shownTitles: opts?.shownTitles,
            groupId: m === 'with_people' ? gId : null,
            friendIds: m === 'with_people' ? fIds : [],
            excludeTitles: ex,
            variationSeed: variationSeedRef.current,
            locationContext: {
              city: activeLocation.city,
              locality: activeLocation.locality,
              label: activeLocation.label,
              lat: activeLocation.lat,
              lng: activeLocation.lng,
              radiusKm: rad,
            },
          }),
        });
        if (seq !== fetchSeqRef.current) return;
        const uniqueCards = dedupeByNormalizedKey(
          res.cards ?? [],
          (c) => c.exactVenue || c.title
        ).slice(0, 3);
        setCards(uniqueCards);
        setParsedIntent(res.parsedIntent ?? null);
        setGroupCompromise(res.groupCompromise ?? null);
        setLimitationNotice(res.limitationNotice ?? null);
        if (res.resolvedLocation?.locality) {
          const prevKey = `${activeLocation.locality}|${activeLocation.city}`.toLowerCase();
          const nextKey = `${res.resolvedLocation.locality}|${res.resolvedLocation.city}`.toLowerCase();
          if (prevKey !== nextKey) {
            skipNextLocationFetchRef.current = true;
            onLocationUpdated?.({
              ...activeLocation,
              city: res.resolvedLocation.city,
              locality: res.resolvedLocation.locality,
              label: res.resolvedLocation.label,
              lat: res.resolvedLocation.lat,
              lng: res.resolvedLocation.lng,
              source: 'search',
            });
            onShowToast?.(
              `Area switched to ${res.resolvedLocation.locality}, ${res.resolvedLocation.city}`
            );
          }
        }
        const shownNames = uniqueCards.map((c) => c.exactVenue || c.title).filter(Boolean);
        if (shownNames.length > 0) {
          persistRecentVenues(Array.from(new Set([...ex, ...shownNames])).slice(-9));
        }
        setWebSources(Array.isArray(res.webSources) ? res.webSources : []);
      } finally {
        if (seq === fetchSeqRef.current) {
          setLoadingRecs(false);
        }
      }
    },
    [
      entryMode,
      selectedMood,
      selectedCraving,
      experienceFormat,
      experienceLens,
      intentPrompt,
      selectedGroupId,
      selectedFriendIds,
      excludeTitles,
      excludedCategories,
      scheduleMode,
      availableMinutes,
      budgetPerPerson,
      travelRadiusKm,
      indoorOutdoor,
      selectedVibe,
      activeLocation,
      onLocationUpdated,
      onShowToast,
    ]
  );

  useEffect(() => {
    loadNudges();
    loadLearningSummary();
  }, [loadNudges, loadLearningSummary, user.id]);

  useEffect(() => {
    if (skipNextLocationFetchRef.current) {
      skipNextLocationFetchRef.current = false;
      return;
    }
    if (
      entryMode === 'with_people' &&
      !selectedGroupId &&
      selectedFriendIds.length === 0 &&
      groups.length > 0
    ) {
      setSelectedGroupId(groups[0].id);
      return;
    }
    fetchAdaptiveCards({ mode: entryMode, mood: selectedMood });
  }, [
    entryMode,
    selectedMood,
    selectedCraving,
    experienceFormat,
    experienceLens,
    selectedGroupId,
    selectedFriendIds.join(','),
    scheduleMode,
    availableMinutes,
    budgetPerPerson,
    travelRadiusKm,
    indoorOutdoor,
    excludedCategories.join(','),
    selectedVibe,
    groups.length,
    activeLocation.city,
    activeLocation.locality,
    activeLocation.lat,
    activeLocation.lng,
  ]);

  const handleSaveNote = (key: string, note: string) => {
    setPersonalityNotes((prev) => {
      const next = { ...prev, [key]: note };
      try {
        window.localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const targetCompatibility = useMemo(() => {
    if (entryMode !== 'with_people') return null;
    if (!selectedGroupId && selectedFriendIds.length === 0) return null;
    const conciergeMode: ConciergeHangoutMode = selectedGroupId ? 'group' : 'friend';
    const activeGroup = groups.find((g) => g.id === selectedGroupId) ?? null;
    const pickedFriends = dedupedStudents.filter((s) => selectedFriendIds.includes(s.id));
    return buildTargetCompatibility({
      mode: conciergeMode,
      me: user,
      group: activeGroup,
      selectedFriends: pickedFriends,
      connections: dedupedConnections,
      personalityNotes,
    });
  }, [
    entryMode,
    user,
    selectedGroupId,
    selectedFriendIds,
    groups,
    dedupedStudents,
    dedupedConnections,
    personalityNotes,
  ]);

  const handleSmartVibeSelect = async (preset: (typeof SMART_VIBES)[number]) => {
    setActiveSmartVibeId(preset.id);
    setSelectedMood(preset.mood);
    setSelectedVibe(preset.vibe);
    setExperienceFormat(preset.format);
    setExperienceLens(preset.lens);
    setSelectedCraving('any');
    try {
      await apiFetch('/api/daily-mood', {
        method: 'POST',
        body: JSON.stringify({ mood: preset.mood, note: '' }),
      }).catch(() => {});
      loadNudges();
    } catch {
      // Ignore
    }
  };

  const handleDismissNudge = async (key: string) => {
    setNudges((prev) => prev.filter((n) => n.key !== key));
    await apiFetch('/api/social-profile/dismiss-nudge', {
      method: 'POST',
      body: JSON.stringify({ key }),
    }).catch(() => {});
  };

  const handleActivateNudge = (nudge: BehaviouralNudgeItem) => {
    userManuallyChangedModeRef.current = true;
    setEntryMode(nudge.ctaMode);
    if (nudge.ctaMode === 'just_me' || nudge.ctaMode === 'meet_people') {
      setSelectedGroupId(null);
      setSelectedFriendIds([]);
    } else if (nudge.targetGroupId) {
      setSelectedGroupId(nudge.targetGroupId);
      setSelectedFriendIds([]);
    } else if (nudge.targetFriendId) {
      setSelectedGroupId(null);
      setSelectedFriendIds([nudge.targetFriendId]);
    }
    const nextPrompt = nudge.ctaPrompt || '';
    setIntentPrompt(nextPrompt);
    fetchAdaptiveCards({
      mode: nudge.ctaMode,
      prompt: nextPrompt,
      groupId: nudge.ctaMode === 'with_people' ? nudge.targetGroupId ?? null : null,
      friendIds: nudge.ctaMode === 'with_people' && nudge.targetFriendId ? [nudge.targetFriendId] : [],
      exclude: [],
    });
    scrollToStep(3);
  };

  const handleFreshShuffle = () => {
    const currentNames = cards.map((c) => c.exactVenue || c.title).filter(Boolean);
    const merged = Array.from(new Set([...excludeTitles, ...currentNames]));
    const nextEx = merged.length > 9 ? currentNames : merged;
    setExcludeTitles(nextEx);
    persistRecentVenues(nextEx);
    fetchAdaptiveCards({ exclude: nextEx, bumpVariation: true });
  };

  const handleGuidedRefinement = (refinement: RegenerateRefinement) => {
    const shownTitles = cards.map((c) => c.exactVenue || c.title).filter(Boolean);
    if (refinement === 'less_expensive') {
      const nextBud = budgetPerPerson <= 100 ? 0 : Math.max(100, Math.round((budgetPerPerson * 0.65) / 50) * 50);
      setBudgetPerPerson(nextBud);
    } else if (refinement === 'closer_to_us') {
      setTravelRadiusKm((prev) => Math.max(2, Math.round(prev * 0.5)));
    } else if (refinement === 'no_restaurants') {
      setExcludedCategories((prev) => (prev.includes('restaurant') ? prev : [...prev, 'restaurant', 'dinner']));
    } else if (refinement === 'never_done') {
      setActiveSmartVibeId('break_routine');
      setExperienceFormat('anti_plan');
      setExperienceLens('anti_plan');
    } else if (refinement === 'more_adventurous') {
      setActiveSmartVibeId('hidden_gems');
      setExperienceFormat('city_quest');
      setExperienceLens('local_secrets');
    }
    fetchAdaptiveCards({
      refinement,
      shownTitles,
      bumpVariation: true,
    });
  };

  const handleCardFeedback = async (
    card: AdaptiveRecommendationCard,
    reason: RecommendationFeedbackReason
  ) => {
    setFeedbackBusyKey(card.suggestionKey);
    setFeedbackGivenByKey((prev) => ({ ...prev, [card.suggestionKey]: reason }));
    try {
      await apiFetch('/api/recommendations/feedback', {
        method: 'POST',
        body: JSON.stringify({
          suggestionKey: card.suggestionKey,
          title: card.exactVenue || card.title,
          category: card.category,
          estimatedBudget: card.estimatedBudget,
          isOffCampus: card.isOffCampus,
          entryMode,
          reason,
          groupId: entryMode === 'with_people' ? selectedGroupId : null,
        }),
      });
      if (reason === 'loved') {
        onShowToast?.('Saved preference. Future picks will lean toward spots like this.');
      } else {
        const nextEx = Array.from(new Set([...excludeTitles, card.exactVenue || card.title])).slice(-9);
        setExcludeTitles(nextEx);
        persistRecentVenues(nextEx);
        fetchAdaptiveCards({ exclude: nextEx, bumpVariation: true });
      }
    } catch {
      // Non-blocking
    } finally {
      setFeedbackBusyKey(null);
    }
  };

  const handleDirectLockInPlan = (card: AdaptiveRecommendationCard) => {
    if (entryMode === 'just_me') {
      onOpenQuickPlan({
        title: card.exactVenue || card.title,
        category: card.category,
        location: card.exactAddress || card.location,
        budgetPerPerson: card.costBreakdown?.perPerson ?? card.estimatedBudget,
        groupId: null,
        inviteeIds: [],
        isSolo: true,
        forcePrivate: true,
        startNow: scheduleMode === 'now',
        description: card.whyItFits || card.description,
        city: activeLocation.city,
        lat: card.lat ?? activeLocation.lat,
        lng: card.lng ?? activeLocation.lng,
        placeId: card.placeId ?? null,
        cardSnapshot: card,
      });
      return;
    }

    if (entryMode === 'meet_people') {
      onOpenQuickPlan({
        title: card.exactVenue || card.title,
        category: card.category,
        location: card.exactAddress || card.location,
        budgetPerPerson: card.costBreakdown?.perPerson ?? card.estimatedBudget,
        groupId: null,
        inviteeIds: [],
        isSolo: false,
        forcePrivate: false,
        startNow: scheduleMode === 'now',
        description: card.whyItFits || card.description,
        city: activeLocation.city,
        lat: card.lat ?? activeLocation.lat,
        lng: card.lng ?? activeLocation.lng,
        placeId: card.placeId ?? null,
        cardSnapshot: card,
      });
      return;
    }

    const targetGroup = selectedGroupId
      ? groups.find((g) => g.id === selectedGroupId) ?? null
      : null;
    const payload = buildScopedPlanPayload({
      card: toConciergeCardOption(card),
      mode: selectedGroupId ? 'group' : selectedFriendIds.length > 0 ? 'friend' : 'group',
      group: targetGroup,
      selectedFriendIds,
    });
    onOpenQuickPlan({
      title: card.exactVenue || card.title,
      category: card.category,
      location: card.exactAddress || card.location,
      budgetPerPerson: card.costBreakdown?.perPerson ?? card.estimatedBudget,
      groupId: payload.groupId,
      inviteeIds: payload.inviteeIds,
      isSolo: false,
      forcePrivate: true,
      startNow: scheduleMode === 'now',
      description: card.whyItFits || card.description,
      city: activeLocation.city,
      lat: card.lat ?? activeLocation.lat,
      lng: card.lng ?? activeLocation.lng,
      placeId: card.placeId ?? null,
      cardSnapshot: card,
    });
  };

  const firstName = user.name.split(' ')[0] || 'Friend';
  const locationDisplayName = activeLocation.locality || activeLocation.city || 'Your Area';
  const squadSummaryLabel =
    targetCompatibility?.displayTitle ||
    (selectedFriendIds.length > 0 ? `${selectedFriendIds.length} friends` : 'Pick Squad');

  const activeSmartVibe =
    SMART_VIBES.find((v) => v.id === activeSmartVibeId) ?? SMART_VIBES[2];
  const heroCard = cards[0] ?? null;
  const secondaryCards = cards.slice(1, 3);

  const todayStr = getLocalTodayDateStr();
  const chronologicalUpcoming = useMemo(
    () => getUpcomingChronologicalPlans([...ongoingActivities, ...upcomingActivities], todayStr),
    [ongoingActivities, upcomingActivities, todayStr]
  );

  const toggleCardStep = (cardKey: string, stepIdx: number) => {
    setCheckedStepsByKey((prev) => {
      const current = prev[cardKey] ?? [];
      const next = current.includes(stepIdx)
        ? current.filter((i) => i !== stepIdx)
        : [...current, stepIdx];
      return { ...prev, [cardKey]: next };
    });
  };

  return (
    <div className="relative max-w-7xl mx-auto px-3 sm:px-6 pt-3 sm:pt-4 pb-12 space-y-6 sm:space-y-8">
      {/* Minimalist Upcoming Plans & Calendar Ribbon */}
      {onOpenCalendar && (
        <section
          aria-label="Upcoming plans summary"
          data-testid="home-upcoming-calendar-bar"
          className="rounded-2xl bg-white/95 border border-slate-200/80 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3 min-w-0 flex-1 overflow-x-auto no-scrollbar">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 whitespace-nowrap shrink-0">
              <Calendar className="h-3.5 w-3.5 text-[#FF4D29]" />
              <span>Upcoming</span>
              <span className="text-[#FF4D29] tabular-nums">({chronologicalUpcoming.length})</span>
            </span>

            {chronologicalUpcoming.length === 0 ? (
              <span className="text-xs text-slate-500 truncate">
                No scheduled hangouts yet — pick a date on the calendar.
              </span>
            ) : (
              <div className="flex items-center gap-2 min-w-0">
                {chronologicalUpcoming.slice(0, 3).map((plan) => (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => onOpenActivity(plan.id)}
                    className="min-h-[44px] px-4 rounded-xl bg-[#FAF9F6] hover:bg-slate-100 border border-slate-200/80 text-xs sm:text-sm text-slate-800 inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <span className={plan.status === 'ongoing' ? 'font-bold text-[#FF4D29]' : 'font-semibold text-slate-500 tabular-nums'}>
                      {plan.status === 'ongoing' ? 'Live' : `${formatReadableDateLabel(plan.date).split(',')[0]} · ${plan.time}`}
                    </span>
                    <span className="font-semibold truncate max-w-[160px]">{plan.title}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenCalendar}
            data-testid="home-open-calendar-btn"
            className="min-h-[44px] px-4 rounded-xl bg-[#0B132B] hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
          >
            <Calendar className="h-4 w-4 text-[#FF4D29]" />
            <span>Open Calendar</span>
          </button>
        </section>
      )}

      {/* Floating Right-Side One-Page-One-Scroll Step Rail (Desktop XL+) */}
      <nav
        aria-label="Homepage step navigation"
        className="hidden 2xl:flex fixed right-5 top-1/2 -translate-y-1/2 z-20 flex-col gap-2 rounded-2xl bg-white/90 backdrop-blur-md border border-slate-200/90 p-2 shadow-lg"
      >
        {[
          { step: 1 as const, label: 'Area' },
          { step: 2 as const, label: 'Vibe' },
          { step: 3 as const, label: 'Plans' },
        ].map(({ step, label }) => {
          const active = plannerStep === step;
          return (
            <button
              key={step}
              type="button"
              onClick={() => scrollToStep(step)}
              className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all whitespace-nowrap ${
                active
                  ? 'bg-[#0B132B] text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className={active ? 'text-[#FF4D29]' : 'text-slate-400'}>0{step}</span>
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* PAGE 1: FULL-VIEWPORT AREA & TRAVEL RADIUS */}
      <section
        ref={step1Ref}
        data-planner-step="1"
        data-testid="planner-step-1"
        aria-label="Step 1: Choose area and radius"
        className={`relative overflow-hidden rounded-[1.75rem] sm:rounded-[2.75rem] bg-[#0B132B] bg-gradient-to-br from-[#0B132B] via-[#0F172A] to-[#070B19] min-h-[calc(100svh-214px)] md:min-h-[calc(100dvh-172px)] flex flex-col justify-between p-6 sm:p-10 lg:p-12 text-white shadow-2xl border border-white/10 transition-all duration-500 ease-out ${
          plannerStep === 1 ? 'opacity-100 scale-100' : 'opacity-95 scale-[0.995]'
        }`}
      >
        <div
          aria-hidden="true"
          className="absolute -top-36 -right-36 w-[500px] h-[500px] rounded-full bg-gradient-to-br from-[#FF4D29]/25 via-amber-500/10 to-transparent blur-3xl pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-36 -left-36 w-[440px] h-[440px] rounded-full bg-gradient-to-tr from-teal-500/15 via-sky-500/10 to-transparent blur-3xl pointer-events-none"
        />

        {/* Top Row: Step Context + Weather + Quick Step Switcher */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className="text-[11px] sm:text-xs font-black uppercase tracking-widest text-[#FF7A59]">
              01 / 03 · Area &amp; Radius
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="inline-flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm text-slate-300 font-semibold tabular-nums">
              {weather && (
                <>
                  {weather.isRainy ? (
                    <CloudRain className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-cyan-300" />
                  ) : (
                    <Sun className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-amber-300" />
                  )}
                  <strong className="text-white">{weather.temperatureC}°C</strong>
                  <span aria-hidden="true" className="text-slate-600">·</span>
                </>
              )}
              <span>{formatDayWindowLabel()}</span>
            </span>
          </div>

          <nav
            aria-label="Planner steps"
            className="flex items-center gap-1.5 rounded-2xl bg-white/[0.06] border border-white/10 p-1"
          >
            {[
              { step: 1 as const, label: '1. Area' },
              { step: 2 as const, label: '2. Vibe' },
              { step: 3 as const, label: '3. Plans' },
            ].map(({ step, label }) => {
              const isCurrent = plannerStep === step;
              return (
                <button
                  key={step}
                  type="button"
                  onClick={() => scrollToStep(step)}
                  className={`min-h-[44px] px-3 sm:px-3.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                    isCurrent
                      ? 'bg-[#FF4D29] text-white shadow-sm'
                      : 'text-slate-300 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Center Hero Area Selector */}
        <div className="relative z-10 my-auto py-3 sm:py-8 space-y-4 sm:space-y-8 max-w-4xl">
          <div className="space-y-2 sm:space-y-4">
            <h1 className="font-display text-[1.75rem] sm:text-5xl lg:text-[3.5rem] font-black text-white tracking-tight leading-[1.06] text-balance">
              Where do you want to hang out right now, {firstName}?
            </h1>
            <p className="text-xs sm:text-lg text-slate-300 max-w-2xl leading-relaxed">
              Pick your neighbourhood and travel radius first — everything else snaps around real open spots near you.
            </p>
          </div>

          <div className="rounded-2xl sm:rounded-3xl bg-white/[0.07] border border-white/15 p-3.5 sm:p-7 space-y-3.5 sm:space-y-5 backdrop-blur-xs">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={onOpenLocationPicker}
                className="flex-1 sm:flex-none min-h-[46px] sm:min-h-[52px] px-3.5 sm:px-5 rounded-xl sm:rounded-2xl bg-white/[0.12] hover:bg-white/[0.2] border border-white/20 text-white text-xs sm:text-base font-bold inline-flex items-center justify-between sm:justify-start gap-2 transition-colors min-w-0 max-w-full"
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <MapPin className="h-4 w-4 sm:h-5 sm:w-5 text-[#FF4D29] shrink-0" />
                  <span className="truncate max-w-[165px] sm:max-w-[340px]">
                    {activeLocation.source === 'gps' ? 'GPS · ' : ''}
                    {locationDisplayName}
                    {activeLocation.city && !locationDisplayName.includes(activeLocation.city)
                      ? `, ${activeLocation.city}`
                      : ''}
                  </span>
                </span>
                <span className="text-[11px] sm:text-xs text-slate-300 font-semibold shrink-0 ml-1">
                  Change
                </span>
              </button>

              <button
                type="button"
                onClick={handleAutoDetectLocation}
                disabled={detectingGps}
                aria-label="Auto-detect my location"
                className="min-h-[46px] sm:min-h-[52px] px-3.5 sm:px-5 rounded-xl sm:rounded-2xl bg-white/[0.07] hover:bg-white/[0.16] border border-white/15 text-[#FF7A59] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {detectingGps ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Navigation className="h-4 w-4" />
                )}
                <span>{detectingGps ? 'Locating...' : 'Auto GPS'}</span>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 pt-2.5 sm:pt-3 border-t border-white/10">
              <span className="text-xs sm:text-sm font-bold text-slate-300 shrink-0">
                Travel radius:
              </span>
              <div
                role="group"
                aria-label="Travel radius"
                className="grid grid-cols-4 sm:inline-flex items-center gap-1 sm:gap-1.5 rounded-2xl bg-white/[0.06] border border-white/10 p-1 sm:p-1.5 w-full sm:w-auto"
              >
                {RADIUS_OPTIONS.map((r) => {
                  const active = travelRadiusKm === r.km;
                  return (
                    <button
                      key={r.km}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setTravelRadiusKm(r.km)}
                      className={`min-h-[44px] px-2.5 sm:px-5 rounded-xl text-xs sm:text-sm font-bold tabular-nums transition-all whitespace-nowrap shrink-0 flex items-center justify-center ${
                        active
                          ? 'bg-white text-[#0B132B] shadow-sm'
                          : 'text-slate-300 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      {r.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Scroll Cue */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 sm:gap-4 pt-3 border-t border-white/10">
          <button
            type="button"
            onClick={() => scrollToStep(2)}
            className="min-h-[46px] sm:min-h-[50px] px-5 sm:px-7 rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs sm:text-base font-black inline-flex items-center gap-2 shadow-lg shadow-[#FF4D29]/25 transition-transform active:scale-95 whitespace-nowrap"
          >
            <span>Next: Vibe &amp; Crowd</span>
            <ChevronDown className="h-4 w-4" />
          </button>
        
        </div>
      </section>

      {/* PAGE 2: SPACIOUS, SERENE & MINIMALIST CROWD & VIBE */}
      <section
        ref={step2Ref}
        data-planner-step="2"
        data-testid="planner-step-2"
        aria-label="Step 2: Choose crowd, vibe and preferences"
        className={`relative overflow-hidden rounded-[2rem] sm:rounded-[2.75rem] bg-[#0B132B] min-h-[calc(100svh-146px)] md:min-h-[calc(100dvh-100px)] flex flex-col justify-between p-6 sm:p-12 lg:p-14 text-white border border-white/10 transition-all duration-500 ease-out ${
          plannerStep === 2 ? 'opacity-100' : 'opacity-95'
        }`}
      >
        {/* Minimalist Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
          <div className="flex items-center gap-2.5 text-xs">
            <span className="font-bold uppercase tracking-widest text-[#FF7A59]">
              02 / 03 · Crowd &amp; Vibe
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="font-medium text-slate-300 truncate max-w-[180px] sm:max-w-none">
              {locationDisplayName} · {travelRadiusKm} km
            </span>
          </div>

          <button
            type="button"
            onClick={() => scrollToStep(1)}
            className="min-h-[44px] px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs sm:text-sm font-semibold text-slate-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <ChevronLeft className="h-4 w-4" />
            <span>Area</span>
          </button>
        </div>

        {/* Center Editorial Controls — Spacious & Uncluttered */}
        <div className="my-auto py-7 sm:py-9 space-y-9 max-w-5xl">
          {/* 1. Situation Header + Segmented Switch */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div className="space-y-1.5">
              <h2 className="font-display text-2xl sm:text-4xl font-bold text-white tracking-tight">
                Who&apos;s going and what vibe feels right?
              </h2>
            </div>

            <div
              role="group"
              aria-label="Who is going"
              className="grid grid-cols-3 sm:inline-flex items-center gap-1.5 rounded-2xl bg-white/[0.05] border border-white/10 p-1.5 w-full sm:w-auto shrink-0"
            >
              {SITUATION_OPTIONS.map(({ id, label, Icon }) => {
                const active = entryMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      userManuallyChangedModeRef.current = true;
                      setEntryMode(id);
                      if (id === 'just_me' || id === 'meet_people') {
                        setSelectedGroupId(null);
                        setSelectedFriendIds([]);
                        setShowTargetPicker(false);
                      } else if (
                        id === 'with_people' &&
                        !selectedGroupId &&
                        selectedFriendIds.length === 0 &&
                        groups.length > 0
                      ) {
                        setSelectedGroupId(groups[0].id);
                      }
                    }}
                    className={`min-h-[46px] px-3 sm:px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-[#0B132B]'
                        : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#FF4D29]' : 'text-slate-400'}`} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Squad-only minimal action row */}
          {entryMode === 'with_people' && (
            <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
              <button
                type="button"
                onClick={() => setShowTargetPicker(true)}
                className="min-h-[46px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Users className="h-4 w-4 text-[#FF4D29]" />
                <span className="truncate max-w-[160px]">{squadSummaryLabel}</span>
                <ChevronDown className="h-4 w-4 text-slate-300" />
              </button>
              <button
                type="button"
                onClick={() => setShowGroupDecide(true)}
                className="min-h-[46px] px-4 rounded-xl border border-white/15 hover:bg-white/[0.08] text-slate-200 font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Sparkles className="h-4 w-4 text-[#FF7A59]" />
                <span>Decide Together</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenMeetingPoint(selectedGroupId)}
                className="min-h-[46px] px-4 rounded-xl border border-white/15 hover:bg-white/[0.08] text-slate-200 font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <Navigation className="h-4 w-4 text-slate-300" />
                <span>Meet Halfway</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenMealCall({
                    groupId: selectedGroupId,
                    friendIds: selectedGroupId ? [] : selectedFriendIds,
                  })
                }
                className="min-h-[46px] px-4 rounded-xl border border-white/15 hover:bg-white/[0.08] text-slate-200 font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <BellRing className="h-4 w-4 text-slate-300" />
                <span>Ping Squad</span>
              </button>
            </div>
          )}

          {/* 2. Spacious 5-Card Vibe Grid */}
          <div
            role="group"
            aria-label="Pick your vibe"
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5"
          >
            {SMART_VIBES.map((preset) => {
              const active = activeSmartVibeId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSmartVibeSelect(preset)}
                  className={`text-left rounded-2xl border p-4 sm:p-5 transition-all flex flex-col justify-between gap-2.5 min-h-[96px] ${
                    active
                      ? 'bg-[#FF4D29] border-[#FF4D29] text-white'
                      : 'bg-white/[0.04] border-white/10 text-slate-200 hover:bg-white/[0.09] hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-sm font-bold leading-snug">
                      {preset.label}
                    </span>
                    {preset.id === 'surprise' && <Lock className="h-4 w-4 shrink-0 opacity-80" />}
                  </div>
                  <p className={`text-xs leading-snug line-clamp-2 ${active ? 'text-white/90' : 'text-slate-400'}`}>
                    {preset.hint.split('·')[0].trim()}
                  </p>
                </button>
              );
            })}
          </div>

          {/* 3. Serene Inline Constraints (Budget · When · Time) */}
          <div className="flex flex-wrap items-center gap-x-8 gap-y-4 py-4 border-y border-white/10 text-xs sm:text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-slate-400 font-semibold mr-1">Budget</span>
              {BUDGET_OPTIONS.map((b) => {
                const active = budgetPerPerson === b.amount;
                return (
                  <button
                    key={b.amount}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setBudgetPerPerson(b.amount)}
                    className={`min-h-[44px] px-3.5 rounded-xl font-semibold tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-[#0B132B]'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {b.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-slate-400 font-semibold mr-1">When</span>
              {SCHEDULE_MODES.map((s) => {
                const active = scheduleMode === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setScheduleMode(s.id)}
                    className={`min-h-[44px] px-3.5 rounded-xl font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-[#0B132B]'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-slate-400 font-semibold mr-1">Time</span>
              {DURATION_OPTIONS.map((d) => {
                const active = availableMinutes === d.mins;
                return (
                  <button
                    key={d.mins}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setAvailableMinutes(d.mins)}
                    className={`min-h-[44px] px-3.5 rounded-xl font-semibold tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-white text-[#0B132B]'
                        : 'text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Minimalist Prompt Bar + Primary Action */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const currentNames = cards.map((c) => c.exactVenue || c.title).filter(Boolean);
              const nextEx = Array.from(new Set([...excludeTitles, ...currentNames])).slice(-9);
              setExcludeTitles(nextEx);
              fetchAdaptiveCards({
                mode: entryMode,
                mood: selectedMood,
                prompt: intentPrompt,
                exclude: nextEx,
                bumpVariation: true,
              });
              scrollToStep(3);
            }}
            className="flex flex-col sm:flex-row gap-3"
          >
            <div className="flex-1 flex items-center rounded-2xl border border-white/15 bg-white/[0.05] focus-within:bg-white/[0.09] focus-within:border-white/40 pr-2 transition-colors">
              <input
                ref={promptInputRef}
                type="text"
                aria-label="I have an idea"
                value={intentPrompt}
                onChange={(e) => setIntentPrompt(e.target.value)}
                placeholder={`Optional idea: e.g. "quiet coffee under ₹300" or "rooftop snacks"...`}
                className="flex-1 min-h-[54px] bg-transparent px-4 sm:px-5 text-sm sm:text-base text-white placeholder:text-slate-400 focus:outline-none min-w-0"
              />
              <button
                type="submit"
                disabled={loadingRecs}
                aria-label="Plan with my idea"
                className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0 disabled:opacity-50 whitespace-nowrap"
              >
                {loadingRecs ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#FF4D29]" />
                ) : (
                  <Send className="h-4 w-4 text-[#FF4D29]" />
                )}
                <span>Plan It</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => scrollToStep(3)}
              disabled={loadingRecs}
              className="min-h-[54px] px-7 rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60 shrink-0 whitespace-nowrap"
            >
              <span>Show 3 Plans</span>
              <ChevronDown className="h-4 w-4" />
            </button>
          </form>

          {parsedIntent?.clarifyingQuestion && (
            <div className="rounded-2xl bg-white/[0.05] border border-white/15 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs sm:text-sm font-medium text-amber-200">
                {parsedIntent.clarifyingQuestion}
              </p>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {parsedIntent.quickReplies.map((qr) => (
                  <button
                    key={qr}
                    type="button"
                    onClick={() => {
                      const combined = `${intentPrompt.trim()} ${qr}`.trim();
                      setIntentPrompt(combined);
                      fetchAdaptiveCards({ prompt: combined, bumpVariation: true });
                      scrollToStep(3);
                    }}
                    className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-[#FF4D29] text-white text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors"
                  >
                    {qr}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Calm Footer Cue */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/10 text-xs text-slate-400">
          <span>{cards.length > 0 ? `${cards.length} curated plans ready below` : 'Updating options...'}</span>
          {learningSummary?.recentlyEnjoyed?.length ? (
            <span className="truncate max-w-md">
              Taste memory: {learningSummary.recentlyEnjoyed.slice(0, 2).join(' · ')}
            </span>
          ) : (
            <span>Scroll gently for plans</span>
          )}
        </div>
      </section>

      {/* PAGE 3: FULL-PAGE BIGGER & SPACIOUS EXACT PLANS */}
      <section
        ref={experiencesSectionRef}
        data-planner-step="3"
        data-testid="planner-step-3"
        aria-label="Experiences for location"
        className={`min-h-[calc(100svh-142px)] md:min-h-[calc(100dvh-100px)] py-4 sm:py-8 space-y-7 sm:space-y-9 transition-all duration-500 ease-out ${
          plannerStep === 3 ? 'opacity-100 translate-y-0' : 'opacity-95'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5 max-w-3xl">
            <p className="text-xs font-black uppercase tracking-widest text-[#FF4D29]">
              03 / 03 · Exact Plans · {activeSmartVibe.label} · {locationDisplayName} · {travelRadiusKm} km
              {excludedCategories.length > 0 ? ` · Excluding ${excludedCategories.join(', ')}` : ''}
            </p>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-black text-slate-900 tracking-tight text-balance">
              {cards.length > 0 ? `3 exact plans around ${locationDisplayName}` : `Searching ${locationDisplayName}`}
            </h2>
        

            {webSources.length > 0 && (
              <div className="flex flex-wrap items-center gap-2.5 pt-1 text-xs">
                <span className="font-bold text-slate-700">Verified sources:</span>
                {webSources.slice(0, 3).map((src, i) => (
                  <a
                    key={i}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#FF4D29] hover:underline font-semibold"
                  >
                    <span>{src.title}</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0 self-start sm:self-end">
            <button
              type="button"
              onClick={() => scrollToStep(2)}
              className="min-h-[46px] px-4 sm:px-5 rounded-2xl border border-slate-200 bg-white hover:border-slate-900 text-xs sm:text-sm font-bold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Adjust Vibe</span>
            </button>
            <button
              type="button"
              disabled={loadingRecs}
              onClick={handleFreshShuffle}
              className="min-h-[46px] px-5 sm:px-6 rounded-2xl border border-slate-200 bg-white hover:border-slate-900 text-xs sm:text-sm font-bold text-slate-900 inline-flex items-center justify-center gap-2 shadow-2xs whitespace-nowrap"
            >
              <RefreshCw className={`h-4 w-4 text-[#FF4D29] ${loadingRecs ? 'animate-spin' : ''}`} />
              <span>Fresh Set</span>
            </button>
          </div>
        </div>

        {/* Guided Fast Tweaks */}
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs sm:text-sm font-semibold text-slate-500 mr-1">Tweak:</span>
          {GUIDED_REFINEMENTS.map((ref) => (
            <button
              key={ref.id}
              type="button"
              disabled={loadingRecs}
              onClick={() => handleGuidedRefinement(ref.id)}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white hover:border-slate-900 text-xs sm:text-sm font-semibold text-slate-800 whitespace-nowrap shrink-0 transition-colors disabled:opacity-50"
            >
              {ref.label}
            </button>
          ))}
          {excludedCategories.length > 0 && (
            <button
              type="button"
              onClick={() => setExcludedCategories([])}
              className="min-h-[44px] px-4 rounded-xl border border-[#FF4D29]/40 bg-[#FF4D29]/5 text-xs sm:text-sm font-bold text-[#FF4D29] whitespace-nowrap shrink-0"
            >
              Clear exclusions
            </button>
          )}
        </div>

        {/* Honest Limitation Notice */}
        {limitationNotice && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 px-5 py-3.5 text-xs sm:text-sm text-amber-950 flex flex-wrap items-center justify-between gap-3">
            <p className="font-medium">{limitationNotice}</p>
            <button
              type="button"
              onClick={() => {
                setExcludedCategories([]);
                setBudgetPerPerson(600);
                setTravelRadiusKm(20);
                setIntentPrompt('');
              }}
              className="min-h-[44px] px-4 rounded-xl bg-amber-900 text-white text-xs sm:text-sm font-bold whitespace-nowrap shrink-0"
            >
              Relax filters
            </button>
          </div>
        )}

        {/* BIGGER, SPACIOUS 3-PLAN DECK */}
        {loadingRecs && cards.length === 0 ? (
          <div className="rounded-[2.5rem] bg-[#0B132B] text-white p-16 text-center space-y-4 shadow-xl">
            <Loader2 className="h-10 w-10 animate-spin text-[#FF4D29] mx-auto" />
            <p className="font-display text-2xl font-bold">
              Building exact plans around {locationDisplayName}...
            </p>
            <p className="text-sm sm:text-base text-slate-300">
              Checking open hours, distances, and your budget.
            </p>
          </div>
        ) : cards.length === 0 ? (
          <div className="rounded-[2.25rem] border border-slate-200 bg-white p-12 text-center space-y-4">
            <p className="font-display text-2xl font-bold text-slate-900">
              No verified open venues matched every filter right now.
            </p>
            <p className="text-sm sm:text-base text-slate-600 max-w-xl mx-auto">
              {limitationNotice || 'Try widening your travel radius, raising your budget cap, or clearing exclusions.'}
            </p>
            <button
              type="button"
              onClick={() => {
                setExcludedCategories([]);
                setBudgetPerPerson(600);
                setTravelRadiusKm(20);
                setIntentPrompt('');
              }}
              className="min-h-[48px] px-7 rounded-2xl bg-[#FF4D29] text-white text-sm font-bold"
            >
              Reset Filters &amp; Search Again
            </button>
          </div>
        ) : (
          <div className="space-y-8 sm:space-y-10">
            {/* HERO BEST-FIT SPOTLIGHT CARD (LARGE & SPACIOUS) */}
            {heroCard && (() => {
              const card = heroCard;
              const cardKey = card.suggestionKey;
              const given = feedbackGivenByKey[cardKey] || card.myFeedback;
              const venueName = card.exactVenue || card.title;
              const addressText = card.exactAddress || card.location;
              const placeContext = `${venueName} ${addressText}`;
              const photoUrl = resolveSpotImageUrl(card.imageUrl, card.category, placeContext);
              const perPerson = card.costBreakdown?.perPerson ?? card.estimatedBudget;
              const isSurpriseCard =
                experienceLens === 'surprise' ||
                card.experienceLens === 'surprise' ||
                experienceFormat === 'surprise';
              const roleText = card.roleLabel || 'Best fit';
              const pointers = buildExecutablePointers(card, isSurpriseCard, locationDisplayName, 4);
              const whatsappWithWhom =
                entryMode === 'just_me'
                  ? 'Solo'
                  : entryMode === 'meet_people'
                  ? 'Meeting New Locals'
                  : squadSummaryLabel;
              const whatsappUrl = buildWhatsAppShareUrl(card, { withWhomLabel: whatsappWithWhom });

              return (
                <article
                  key={cardKey}
                  data-testid="experience-plan-card-featured"
                  className="bg-white rounded-[2.25rem] border border-slate-200/90 overflow-hidden shadow-md hover:shadow-xl transition-all duration-300 grid grid-cols-1 lg:grid-cols-12 items-stretch"
                >
                  {/* Left Visual Column */}
                  <div className="lg:col-span-5 relative bg-[#0B132B] text-white overflow-hidden min-h-[280px] sm:min-h-[360px] lg:min-h-[460px] flex flex-col justify-end">
                    <img
                      src={photoUrl}
                      alt={isSurpriseCard ? 'Mystery Featured Outing' : venueName}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = getCategoryFallbackImage(card.category, placeContext);
                      }}
                      className={`absolute inset-0 h-full w-full object-cover transition-transform duration-500 ${
                        isSurpriseCard
                          ? 'opacity-30 blur-xl scale-110'
                          : 'opacity-70 hover:scale-105'
                      }`}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0B132B] via-[#0B132B]/70 to-transparent" />

                    <div className="absolute top-6 right-6 z-10 text-xs sm:text-sm font-semibold text-slate-200 tabular-nums">
                      {isSurpriseCard ? (
                        <span className="inline-flex items-center gap-1.5 text-amber-200">
                          <Lock className="h-4 w-4 text-[#FF4D29]" />
                          <span>Destination sealed</span>
                        </span>
                      ) : (
                        <span>
                          {card.openNow === true
                            ? 'Open now'
                            : card.openNow === false
                            ? 'Check hours'
                            : 'Verified pick'}
                          {typeof card.venueRating === 'number' && card.venueRating > 0
                            ? ` · ★ ${card.venueRating.toFixed(1)}`
                            : ''}
                        </span>
                      )}
                    </div>

                    <div className="relative z-10 p-7 sm:p-9 space-y-2.5">
                      <p className="text-xs sm:text-sm font-bold text-[#FF7A59] tabular-nums">
                        {roleText} · {card.category} · {card.durationMinutes}m ·{' '}
                        {perPerson > 0 ? `Est. ₹${perPerson}` : 'Free'}
                      </p>
                      <h3 className="font-display text-3xl sm:text-4xl font-black text-white leading-tight text-balance">
                        {isSurpriseCard ? 'Mystery Outing #1' : venueName}
                      </h3>
                      <p className="text-sm text-slate-300 inline-flex items-center gap-2 min-w-0 truncate">
                        {isSurpriseCard ? (
                          <Compass className="h-4 w-4 text-[#FF4D29] shrink-0" />
                        ) : (
                          <MapPin className="h-4 w-4 text-[#FF4D29] shrink-0" />
                        )}
                        <span className="truncate">
                          {isSurpriseCard
                            ? card.surpriseClues?.directionHint || `Around ${locationDisplayName}`
                            : `${addressText}${typeof card.distanceKm === 'number' ? ` · ${card.distanceKm} km` : ''}`}
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* Right Interactive Pointers & Spot Column */}
                  <div className="lg:col-span-7 p-7 sm:p-10 flex flex-col justify-between gap-6">
                    <div className="space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                        <div className="flex items-center gap-3 text-xs font-semibold text-slate-500 tabular-nums">
                          <span>{card.bestWindow}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {entryMode === 'just_me'
                              ? 'Solo plan'
                              : entryMode === 'meet_people'
                              ? 'Open mixer'
                              : card.idealGroupSize || 'Squad plan'}
                          </span>
                        </div>

                        {!isSurpriseCard && (
                          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200/70">
                            <button
                              type="button"
                              onClick={() =>
                                setCardTabByKey((prev) => ({ ...prev, [cardKey]: 'steps' }))
                              }
                              className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold transition-colors tabular-nums ${
                                (cardTabByKey[cardKey] ?? 'steps') === 'steps'
                                  ? 'bg-white text-slate-900 shadow-2xs'
                                  : 'text-slate-500 hover:text-slate-900'
                              }`}
                            >
                              Steps ({(checkedStepsByKey[cardKey] ?? []).length}/{pointers.length})
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setCardTabByKey((prev) => ({ ...prev, [cardKey]: 'spot' }))
                              }
                              className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold transition-colors ${
                                cardTabByKey[cardKey] === 'spot'
                                  ? 'bg-white text-slate-900 shadow-2xs'
                                  : 'text-slate-500 hover:text-slate-900'
                              }`}
                            >
                              Spot &amp; Backup
                            </button>
                          </div>
                        )}
                      </div>

                      {(cardTabByKey[cardKey] ?? 'steps') === 'steps' ? (
                        <div className="space-y-3">
                          {(card.whatMakesItDifferent || card.description) && (
                            <p className="text-sm font-medium text-slate-600 leading-snug line-clamp-2">
                              {card.whatMakesItDifferent || card.description}
                            </p>
                          )}
                          <ul className="space-y-3" aria-label="Execution steps">
                          {pointers.map((point, idx) => {
                            const checked = (checkedStepsByKey[cardKey] ?? []).includes(idx);
                            return (
                              <li key={idx}>
                                <button
                                  type="button"
                                  onClick={() => toggleCardStep(cardKey, idx)}
                                  className={`w-full min-h-[50px] text-left rounded-2xl border px-4 py-3 flex items-start gap-3 transition-colors ${
                                    checked
                                      ? 'border-emerald-200 bg-emerald-50/50 text-slate-400'
                                      : 'border-slate-200/80 bg-[#FAF9F6]/70 hover:border-slate-400 text-slate-800'
                                  }`}
                                >
                                  <span
                                    className={`mt-0.5 h-5 w-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                                      checked
                                        ? 'bg-emerald-600 border-emerald-600 text-white'
                                        : 'border-slate-300 bg-white text-transparent'
                                    }`}
                                  >
                                    <Check className="h-3.5 w-3.5 stroke-[3]" />
                                  </span>
                                  <span className={`text-sm sm:text-base font-medium leading-snug ${checked ? 'line-through' : ''}`}>
                                    <span className="text-xs font-bold text-[#FF4D29] mr-2 tabular-nums">
                                      0{idx + 1}
                                    </span>
                                    {point}
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                        </div>
                      ) : (
                        <div className="space-y-3 text-sm text-slate-700">
                          {card.whatMakesItDifferent && (
                            <p className="leading-relaxed">{card.whatMakesItDifferent}</p>
                          )}
                          {card.whatToOrder && (
                            <div className="rounded-2xl bg-[#FAF9F6] border border-slate-200/80 px-4 py-3 text-xs sm:text-sm">
                              <strong className="text-slate-900">Try ordering: </strong>
                              <span>{card.whatToOrder}</span>
                            </div>
                          )}
                          {card.backupVenue?.name && (
                            <div className="rounded-2xl bg-[#FAF9F6] border border-slate-200/80 px-4 py-3 text-xs sm:text-sm">
                              <strong className="text-slate-900">Backup option: </strong>
                              <span>
                                {card.backupVenue.name}
                                {card.backupVenue.reason ? ` · ${card.backupVenue.reason}` : ''}
                              </span>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="space-y-3 pt-5 border-t border-slate-100">
                      <div className="flex flex-wrap items-center gap-3.5">
                        {isSurpriseCard ? (
                          <button
                            type="button"
                            onClick={() => setSurpriseRevealTarget({ card, index: 0 })}
                            className="min-h-[52px] px-6 rounded-2xl bg-[#0B132B] hover:bg-slate-800 text-white text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                          >
                            <Eye className="h-4 w-4 text-[#FF4D29]" />
                            <span>Reveal Clues</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setSelectedDetailCard(card)}
                            className="min-h-[52px] px-6 rounded-2xl bg-[#0B132B] hover:bg-slate-800 text-white text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                          >
                            <span>Full Plan</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDirectLockInPlan(card)}
                          className="min-h-[52px] px-7 rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-sm sm:text-base font-black inline-flex items-center justify-center gap-2 transition-colors shadow-sm whitespace-nowrap"
                        >
                          <Zap className="h-4 w-4" />
                          <span>
                            {isSurpriseCard
                              ? 'Lock In Blind'
                              : entryMode === 'just_me'
                              ? 'Lock In Solo'
                              : 'Lock In'}
                          </span>
                        </button>

                        <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-semibold text-slate-600 ml-auto">
                          <a
                            href={whatsappUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[44px] px-2.5 rounded-xl inline-flex items-center gap-1.5 text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50/70 whitespace-nowrap transition-colors"
                          >
                            <Share2 className="h-4 w-4" />
                            <span>WhatsApp</span>
                          </a>
                          <button
                            type="button"
                            disabled={feedbackBusyKey === cardKey}
                            onClick={() => handleCardFeedback(card, 'loved')}
                            className={`min-h-[44px] px-2.5 rounded-xl inline-flex items-center gap-1.5 hover:bg-slate-100 transition-colors whitespace-nowrap ${
                              given === 'loved' ? 'text-[#FF4D29] font-bold' : 'hover:text-slate-900'
                            }`}
                          >
                            <Heart className={`h-4 w-4 ${given === 'loved' ? 'fill-[#FF4D29]' : ''}`} />
                            <span>{given === 'loved' ? 'Saved' : 'Save'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={feedbackBusyKey === cardKey}
                            onClick={() =>
                              setOpenAdjustKey((prev) => (prev === cardKey ? null : cardKey))
                            }
                            className="min-h-[44px] px-2.5 rounded-xl inline-flex items-center gap-1 hover:text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap"
                          >
                            <span>Swap</span>
                            <ChevronDown className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {openAdjustKey === cardKey && (
                        <div className="rounded-xl border border-slate-200 bg-[#F8F9FA] p-2.5 flex flex-wrap gap-2">
                          {ADJUST_REASONS.map((r) => (
                            <button
                              key={r.reason}
                              type="button"
                              onClick={() => {
                                setOpenAdjustKey(null);
                                handleCardFeedback(card, r.reason);
                              }}
                              className="min-h-[44px] px-3.5 rounded-lg bg-white border border-slate-200 hover:border-slate-900 text-xs sm:text-sm font-semibold text-slate-700 whitespace-nowrap"
                            >
                              {r.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })()}

            {/* TWO LARGER, SPACIOUS SECONDARY CARDS SIDE-BY-SIDE */}
            {secondaryCards.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-7 lg:gap-8">
                {secondaryCards.map((card, offsetIdx) => {
                  const cardIdx = offsetIdx + 1;
                  const cardKey = card.suggestionKey;
                  const given = feedbackGivenByKey[cardKey] || card.myFeedback;
                  const venueName = card.exactVenue || card.title;
                  const addressText = card.exactAddress || card.location;
                  const placeContext = `${venueName} ${addressText}`;
                  const photoUrl = resolveSpotImageUrl(card.imageUrl, card.category, placeContext);
                  const perPerson = card.costBreakdown?.perPerson ?? card.estimatedBudget;
                  const isSurpriseCard =
                    experienceLens === 'surprise' ||
                    card.experienceLens === 'surprise' ||
                    experienceFormat === 'surprise';
                  const roleText =
                    card.roleLabel || (cardIdx === 1 ? 'Budget friendly' : 'Unexpected pick');
                  const pointers = buildExecutablePointers(card, isSurpriseCard, locationDisplayName, 3);
                  const whatsappWithWhom =
                    entryMode === 'just_me'
                      ? 'Solo'
                      : entryMode === 'meet_people'
                      ? 'Meeting New Locals'
                      : squadSummaryLabel;
                  const whatsappUrl = buildWhatsAppShareUrl(card, { withWhomLabel: whatsappWithWhom });

                  return (
                    <article
                      key={cardKey}
                      data-testid="experience-plan-card-compact"
                      className="bg-white rounded-[2rem] border border-slate-200/90 overflow-hidden flex flex-col justify-between shadow-sm hover:shadow-lg transition-all duration-300"
                    >
                      <div>
                        {/* Spacious Midnight Cover */}
                        <div className="relative bg-[#0B132B] text-white overflow-hidden h-52 sm:h-60 flex flex-col justify-end">
                          <img
                            src={photoUrl}
                            alt={isSurpriseCard ? `Mystery Experience ${cardIdx + 1}` : venueName}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = getCategoryFallbackImage(card.category, placeContext);
                            }}
                            className={`absolute inset-0 h-full w-full object-cover transition-transform duration-500 ${
                              isSurpriseCard
                                ? 'opacity-30 blur-xl scale-110'
                                : 'opacity-65 hover:scale-105'
                            }`}
                            loading="lazy"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#0B132B] via-[#0B132B]/70 to-transparent" />

                          <div className="relative z-10 p-6 sm:p-7 space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-xs sm:text-sm font-semibold text-slate-200 tabular-nums">
                              <span className="text-[#FF7A59] truncate">
                                {roleText} · {card.category} · {card.durationMinutes}m
                              </span>
                              <span className="text-white font-black shrink-0">
                                {perPerson > 0 ? `Est. ₹${perPerson}` : 'Free'}
                              </span>
                            </div>
                            <h3 className="font-display text-2xl sm:text-[1.65rem] font-black text-white leading-tight truncate">
                              {isSurpriseCard ? `Mystery Outing #${cardIdx + 1}` : venueName}
                            </h3>
                            <p className="text-xs sm:text-sm text-slate-300 truncate">
                              {isSurpriseCard
                                ? card.surpriseClues?.directionHint || `Around ${locationDisplayName}`
                                : `${addressText}${typeof card.distanceKm === 'number' ? ` · ${card.distanceKm} km` : ''}`}
                            </p>
                          </div>
                        </div>

                        {/* Interactive Action Steps / Spot Preview */}
                        <div className="p-6 sm:p-7 space-y-3.5">
                          {!isSurpriseCard && (
                            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                              <span className="text-xs font-semibold text-slate-500 tabular-nums">
                                {(checkedStepsByKey[cardKey] ?? []).length}/{pointers.length} ready
                              </span>
                              <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-slate-100">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCardTabByKey((prev) => ({ ...prev, [cardKey]: 'steps' }))
                                  }
                                  className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                                    (cardTabByKey[cardKey] ?? 'steps') === 'steps'
                                      ? 'bg-white text-slate-900 shadow-2xs'
                                      : 'text-slate-500 hover:text-slate-900'
                                  }`}
                                >
                                  Steps
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCardTabByKey((prev) => ({ ...prev, [cardKey]: 'spot' }))
                                  }
                                  className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                                    cardTabByKey[cardKey] === 'spot'
                                      ? 'bg-white text-slate-900 shadow-2xs'
                                      : 'text-slate-500 hover:text-slate-900'
                                  }`}
                                >
                                  Details
                                </button>
                              </div>
                            </div>
                          )}

                          {(cardTabByKey[cardKey] ?? 'steps') === 'steps' ? (
                            <div className="space-y-2.5">
                              {card.whatMakesItDifferent && (
                                <p className="text-xs sm:text-sm font-medium text-slate-600 leading-snug line-clamp-2">
                                  {card.whatMakesItDifferent}
                                </p>
                              )}
                              <ul className="space-y-2.5" aria-label="Plan steps">
                              {pointers.map((point, idx) => {
                                const checked = (checkedStepsByKey[cardKey] ?? []).includes(idx);
                                return (
                                  <li key={idx}>
                                    <button
                                      type="button"
                                      onClick={() => toggleCardStep(cardKey, idx)}
                                      className={`w-full min-h-[48px] text-left rounded-xl border px-3.5 py-2.5 flex items-start gap-2.5 text-sm transition-colors ${
                                        checked
                                          ? 'border-emerald-200 bg-emerald-50/50 text-slate-400'
                                          : 'border-slate-200/80 bg-[#FAF9F6]/60 hover:border-slate-400 text-slate-700'
                                      }`}
                                    >
                                      <span
                                        className={`mt-0.5 h-4 w-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                                          checked
                                            ? 'bg-emerald-600 border-emerald-600 text-white'
                                            : 'border-slate-300 bg-white text-transparent'
                                        }`}
                                      >
                                        <Check className="h-3 w-3 stroke-[3]" />
                                      </span>
                                      <span className={`font-medium leading-snug ${checked ? 'line-through' : ''}`}>
                                        {point}
                                      </span>
                                    </button>
                                  </li>
                                );
                              })}
                            </ul>
                            </div>
                          ) : (
                            <div className="space-y-2.5 text-xs sm:text-sm text-slate-600">
                              <p className="leading-relaxed">
                                {card.whatMakesItDifferent || card.description}
                              </p>
                              {card.backupVenue?.name && (
                                <p className="text-xs text-slate-500 pt-1">
                                  <strong className="text-slate-800">Backup:</strong> {card.backupVenue.name}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="px-6 sm:px-8 pb-6 sm:pb-8 pt-4 space-y-3.5 border-t border-slate-100 bg-[#F8F9FA]/50">
                        <div className="grid grid-cols-2 gap-3">
                          {isSurpriseCard ? (
                            <button
                              type="button"
                              onClick={() => setSurpriseRevealTarget({ card, index: cardIdx })}
                              className="min-h-[48px] px-4 rounded-xl bg-[#0B132B] hover:bg-slate-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                            >
                              <Eye className="h-4 w-4 text-[#FF4D29]" />
                              <span>Reveal Clues</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setSelectedDetailCard(card)}
                              className="min-h-[48px] px-4 rounded-xl bg-[#0B132B] hover:bg-slate-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                            >
                              <span>Full Plan</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDirectLockInPlan(card)}
                            className="min-h-[48px] px-4 rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 transition-colors shadow-sm whitespace-nowrap"
                          >
                            <Zap className="h-4 w-4" />
                            <span>
                              {isSurpriseCard
                                ? 'Lock In Blind'
                                : entryMode === 'just_me'
                                ? 'Lock In Solo'
                                : 'Lock In'}
                            </span>
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-xs sm:text-sm font-semibold text-slate-600">
                          <a
                            href={whatsappUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[44px] px-2.5 rounded-xl inline-flex items-center gap-1.5 text-emerald-700 hover:bg-emerald-50/70 whitespace-nowrap transition-colors"
                          >
                            <Share2 className="h-4 w-4" />
                            <span>WhatsApp</span>
                          </a>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={feedbackBusyKey === cardKey}
                              onClick={() => handleCardFeedback(card, 'loved')}
                              className={`min-h-[44px] px-2.5 rounded-xl inline-flex items-center gap-1.5 hover:bg-slate-100 whitespace-nowrap transition-colors ${
                                given === 'loved' ? 'text-[#FF4D29] font-bold' : 'hover:text-slate-900'
                              }`}
                            >
                              <Heart className={`h-4 w-4 ${given === 'loved' ? 'fill-[#FF4D29]' : ''}`} />
                              <span>{given === 'loved' ? 'Saved' : 'Save'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={feedbackBusyKey === cardKey}
                              onClick={() =>
                                setOpenAdjustKey((prev) => (prev === cardKey ? null : cardKey))
                              }
                              className="min-h-[44px] px-2.5 rounded-xl inline-flex items-center gap-1 hover:text-slate-900 hover:bg-slate-100 whitespace-nowrap transition-colors"
                            >
                              <span>Swap</span>
                              <ChevronDown className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        {openAdjustKey === cardKey && (
                          <div className="rounded-xl border border-slate-200 bg-white p-2.5 flex flex-wrap gap-2">
                            {ADJUST_REASONS.map((r) => (
                              <button
                                key={r.reason}
                                type="button"
                                onClick={() => {
                                  setOpenAdjustKey(null);
                                  handleCardFeedback(card, r.reason);
                                }}
                                className="min-h-[44px] px-3.5 rounded-lg bg-[#F8F9FA] border border-slate-200 hover:border-slate-900 text-xs sm:text-sm font-semibold text-slate-700 whitespace-nowrap"
                              >
                                {r.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 3. LIVE RADAR: WHERE ARE YOUR FRIENDS RIGHT NOW? */}
      <section className="space-y-4 pt-2">
        <WhereAreYourFriendsMap
          currentLocation={activeLocation}
          onOpenMealCall={onOpenMealCall}
          onMeetHalfway={() => onOpenMeetingPoint(selectedGroupId)}
          onPlanWithFriend={(friend) => {
            userManuallyChangedModeRef.current = true;
            setEntryMode('with_people');
            setSelectedGroupId(null);
            setSelectedFriendIds([friend.id]);
            onShowToast?.(`Selected ${friend.name} — updating your local plans!`);
            experiencesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          onOpenChat={(peerId) => onOpenChat?.(peerId)}
          onShowToast={onShowToast}
        />
      </section>

      {/* 4. Contextual Nudges */}
      {nudges.length > 0 && (
        <section aria-label="Timely social nudges">
          {nudges.slice(0, 1).map((nudge) => (
            <div
              key={nudge.key}
              className="bg-white border border-slate-200 rounded-[2rem] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
            >
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#FF4D29] uppercase tracking-wider">
                  {nudge.title}
                </p>
                <p className="text-sm sm:text-base text-slate-800 mt-1.5 leading-relaxed font-medium">
                  {nudge.body}
                </p>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => handleActivateNudge(nudge)}
                  className="min-h-[46px] px-6 rounded-2xl bg-[#0B132B] hover:bg-slate-800 text-white text-xs sm:text-sm font-bold whitespace-nowrap"
                >
                  {nudge.ctaLabel}
                </button>
                <button
                  type="button"
                  aria-label={`Dismiss ${nudge.title}`}
                  onClick={() => handleDismissNudge(nudge.key)}
                  className="min-h-[46px] min-w-[46px] rounded-2xl text-slate-400 hover:text-slate-700 flex items-center justify-center border border-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* 5. Business Partner Deals & Friend Referral Loop */}
      {(onOpenPartnerDeals || onOpenReferral) && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {onOpenPartnerDeals && (
            <div className="rounded-[2.5rem] bg-[#0B132B] text-white p-8 sm:p-9 flex flex-col justify-between gap-6 shadow-xl">
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#FF4D29]">
                  Partner Venue Perks · {activeLocation.city || 'Nearby'}
                </p>
                <h3 className="font-display text-2xl font-black text-white">
                  Unlock cafe &amp; hangout deals
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Claim verified local vouchers, group discounts, and priority tables when locking in plans with friends.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenPartnerDeals}
                className="min-h-[48px] px-6 rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-sm font-black self-start transition-colors"
              >
                Explore Partner Deals
              </button>
            </div>
          )}

          {onOpenReferral && (
            <div className="rounded-[2.5rem] bg-white border border-slate-200/90 p-8 sm:p-9 flex flex-col justify-between gap-6 shadow-sm">
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#FF4D29]">
                  Grow Your Circle · Earn Credits
                </p>
                <h3 className="font-display text-2xl font-black text-slate-900">
                  Bring accepted friends &amp; unlock rewards
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Earn bonus credits every time you complete outings, invite accepted friends to plans, or share squad memories.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenReferral}
                className="min-h-[48px] px-6 rounded-2xl bg-[#0B132B] hover:bg-slate-800 text-white text-sm font-black self-start transition-colors"
              >
                View Credits &amp; Perks
              </button>
            </div>
          )}
        </section>
      )}

      {/* Target Squad / Friend Picker Modal */}
      <FriendGroupPickerModal
        isOpen={showTargetPicker}
        currentUser={user}
        mode={selectedGroupId ? 'group' : selectedFriendIds.length > 0 ? 'friend' : 'solo'}
        selectedGroupId={selectedGroupId}
        selectedFriendIds={selectedFriendIds}
        groups={groups}
        students={dedupedStudents}
        connections={dedupedConnections}
        personalityNotes={personalityNotes}
        onSaveNote={handleSaveNote}
        onApplySelection={({ mode: nextMode, groupId, friendIds }) => {
          userManuallyChangedModeRef.current = true;
          if (nextMode === 'solo') {
            setEntryMode('just_me');
            setSelectedGroupId(null);
            setSelectedFriendIds([]);
          } else if (nextMode === 'group') {
            setEntryMode('with_people');
            setSelectedGroupId(groupId);
            setSelectedFriendIds([]);
          } else {
            setEntryMode('with_people');
            setSelectedGroupId(null);
            setSelectedFriendIds(friendIds);
          }
          setShowTargetPicker(false);
        }}
        onClose={() => setShowTargetPicker(false)}
      />

      {/* Detailed Full Plan, Experience Engine Side Quest, Live Map, Editable Itinerary & Socialise Negotiator */}
      <ExperienceDetailModal
        card={selectedDetailCard}
        currentUser={user}
        mode={entryMode}
        withWhomLabel={
          entryMode === 'just_me'
            ? 'Just You (Solo)'
            : entryMode === 'meet_people'
            ? 'Meeting New Locals'
            : targetCompatibility?.displayTitle || squadSummaryLabel || 'Your Crew'
        }
        originLat={activeLocation.lat}
        originLng={activeLocation.lng}
        onClose={() => setSelectedDetailCard(null)}
        onLockInPlan={handleDirectLockInPlan}
        onCardUpdated={(updated) => {
          setSelectedDetailCard(updated);
          setCards((prev) => prev.map((c) => (c.suggestionKey === updated.suggestionKey ? updated : c)));
        }}
        onOpenMeetingPoint={
          entryMode === 'with_people'
            ? () => {
                setSelectedDetailCard(null);
                onOpenMeetingPoint(selectedGroupId);
              }
            : undefined
        }
        onShowToast={onShowToast}
      />

      {/* Native Group Consensus & Socialise Negotiator Modal */}
      <GroupDecideModal
        isOpen={showGroupDecide}
        currentUser={user}
        groups={groups}
        friends={dedupedStudents}
        activeLocation={activeLocation}
        initialGroupId={selectedGroupId}
        initialCards={cards}
        onClose={() => setShowGroupDecide(false)}
        onApplyCardsToHome={(nextCards, nextCompromise) => {
          setCards(nextCards.slice(0, 3));
          setGroupCompromise(nextCompromise);
        }}
        onLockInCard={(lockedCard, meta) => {
          onOpenQuickPlan({
            title: lockedCard.exactVenue || lockedCard.title,
            category: lockedCard.category,
            location: lockedCard.exactAddress || lockedCard.location,
            budgetPerPerson: lockedCard.costBreakdown?.perPerson ?? lockedCard.estimatedBudget,
            groupId: meta.groupId,
            inviteeIds: meta.inviteeIds,
            isSolo: false,
            forcePrivate: true,
            startNow: scheduleMode === 'now',
            description: lockedCard.whyItFits || lockedCard.description,
            city: activeLocation.city,
            lat: lockedCard.lat ?? activeLocation.lat,
            lng: lockedCard.lng ?? activeLocation.lng,
            placeId: lockedCard.placeId ?? null,
            cardSnapshot: lockedCard,
          });
        }}
        onShowToast={onShowToast}
      />

      {/* Progressive 3-Stage Surprise Reveal Modal */}
      <SurpriseRevealModal
        card={surpriseRevealTarget?.card ?? null}
        cardIndex={surpriseRevealTarget?.index ?? 0}
        withWhomLabel={
          entryMode === 'just_me'
            ? 'Just You (Solo)'
            : entryMode === 'meet_people'
            ? 'Meeting New Locals'
            : targetCompatibility?.displayTitle || squadSummaryLabel || 'Your Crew'
        }
        onClose={() => setSurpriseRevealTarget(null)}
        onLockInPlan={(lockedCard) => {
          setSurpriseRevealTarget(null);
          handleDirectLockInPlan(lockedCard);
        }}
      />
    </div>
  );
}
