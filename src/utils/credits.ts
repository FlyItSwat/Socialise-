export type SubscriptionTier = 'free' | 'plus' | 'pro';

export interface SubscriptionPlanInfo {
  id: SubscriptionTier;
  name: string;
  monthlyPriceInr: number;
  monthlyCredits: number;
  groupEngineCost: number;
  tagline: string;
  perks: string[];
}

export const SUBSCRIPTION_PLANS: SubscriptionPlanInfo[] = [
  {
    id: 'free',
    name: 'Campus Free',
    monthlyPriceInr: 0,
    monthlyCredits: 30,
    groupEngineCost: 2,
    tagline: 'Free AI Squad Concierge, Meal Rings, Live 3-Card Voting, and 30 monthly plan credits.',
    perks: [
      'AI Squad Concierge matching friend personalities & hobbies (0 credits)',
      'Ring squads or individual friends for instant meal calls (0 credits)',
      '30 monthly plan-launch credits (2 cr/launch · + earn +10 per completed hangout)',
    ],
  },
  {
    id: 'plus',
    name: 'Socialise Plus',
    monthlyPriceInr: 29,
    monthlyCredits: 80,
    groupEngineCost: 0,
    tagline: 'Cheaper than a cup of chai — built for crews hanging out every week.',
    perks: [
      '80 monthly plan credits + unused rollover',
      'Unlimited adaptive AI Concierge & Squad Decide runs (0 credits)',
      'Priority hangout boosts, private-to-campus locks & 2 dating waves/mo',
    ],
  },
  {
    id: 'pro',
    name: 'Campus Pro',
    monthlyPriceInr: 59,
    monthlyCredits: 200,
    groupEngineCost: 0,
    tagline: 'For club leads, sports captains, and campus organisers.',
    perks: [
      '200 monthly credits for big squad outings, Murthal runs & events',
      'Unlimited adaptive AI Concierge + Featured Event placement',
      'Priority organiser support for fests, society mixers & tournaments',
    ],
  },
];

export interface CreditPack {
  id: string;
  credits: number;
  priceInr: number;
  label: string;
}

export const CREDIT_PACKS: CreditPack[] = [
  { id: 'pack_15', credits: 25, priceInr: 9, label: 'Chai Pack' },
  { id: 'pack_40', credits: 75, priceInr: 19, label: 'Squad Pack' },
  { id: 'pack_100', credits: 200, priceInr: 39, label: 'Semester Pack' },
];

export function getTierDetails(tier: string): SubscriptionPlanInfo {
  return SUBSCRIPTION_PLANS.find((p) => p.id === tier) ?? SUBSCRIPTION_PLANS[0];
}

export function getGroupEngineCreditCost(tier: string): number {
  return getTierDetails(tier).groupEngineCost;
}

export const ACTION_CREDIT_COSTS = {
  ai_concierge_chat: 0,
  meal_call_ring: 0,
  live_squad_vote: 0,
  launch_on_campus: 2,
  launch_off_campus: 3,
  launch_combo: 3,
  decide_recommendation: 2,
  dating_priority_wave: 2,
  dating_like: 0,
  create_plan_poll: 2,
  reward_complete_activity: 10,
  reward_share_story: 5,
  reward_photo_capture: 2,
  reward_invite_friend_plan: 5,
  reward_invite_referral: 10,
  reward_referral_signup: 15,
  reward_connection_request: 2,
} as const;

/**
 * Dynamic credit cost depending on the activity type, scale, and location.
 */
export function getActivityCreditCost(activity: {
  isOffCampus?: boolean;
  locationType?: string;
  category?: string;
  minimumBudget?: number;
}): number {
  if (activity.locationType === 'delhi_ncr' || (activity.minimumBudget && activity.minimumBudget >= 500)) {
    return ACTION_CREDIT_COSTS.launch_off_campus; // 3 credits
  }
  if (activity.locationType === 'sonipat_murthal' || activity.isOffCampus) {
    return 2; // 2 credits
  }
  return ACTION_CREDIT_COSTS.launch_on_campus; // 2 credits standard
}

export function canAffordCreditAction(balance: number, cost: number): boolean {
  return cost <= 0 || balance >= cost;
}

export function calculateInviteCredits(friendCount: number): number {
  const safeCount = Math.max(0, Math.min(friendCount, 20));
  return safeCount * ACTION_CREDIT_COSTS.reward_invite_friend_plan;
}

export function buildReferralLink(username: string, baseUrl?: string): string {
  const cleanUser = encodeURIComponent(username?.trim() || 'student');
  const base = baseUrl ? baseUrl.replace(/\/$/, '') : 'https://socialise.ashoka.edu.in';
  return `${base}/?ref=${cleanUser}`;
}

export function formatVoucherCode(prefix: string, userId: number, redemptionId: number): string {
  const cleanPrefix = prefix.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 6) || 'SOC';
  const suffix = String(1000 + ((userId * 31 + redemptionId * 17) % 9000));
  return `${cleanPrefix}-${suffix}`;
}
