import { ACTIVITY_CATEGORIES, INTERESTS } from '../shared/constants.ts';

export interface McqOption {
  id: string;
  label: string;
  sublabel: string;
}

export interface PersonalityMcqQuestion {
  id: 'q1_friday' | 'q2_role' | 'q3_spot' | 'q4_crowd' | 'q5_budget' | 'q6_memory';
  question: string;
  options: McqOption[];
}

export interface PersonalityQuizAssessment {
  archetype: string;
  tagline: string;
  whyItFitsYou: string;
  socialEnergy: 'introverted' | 'balanced' | 'extroverted';
  competitiveVsRelaxed: 'competitive' | 'balanced' | 'relaxed';
  spontaneousVsPlanned: 'spontaneous' | 'balanced' | 'planned';
  opennessToNewPeople: 'low' | 'medium' | 'high';
  personalityTraits: string[];
  preferredCategories: string[];
  interests: string[];
  preferredEnvironments: string[];
  budgetPreference: number;
}

export const PERSONALITY_MCQ_QUESTIONS: PersonalityMcqQuestion[] = [
  {
    id: 'q1_friday',
    question: "Friday 7 PM and plans fall through. What's your first instinct?",
    options: [
      { id: 'food_run', label: 'Late-night street food or spicy chai run', sublabel: 'Flavor over formality' },
      { id: 'cafe_talk', label: 'Quiet corner cafe & good conversation', sublabel: 'Warm brews, zero rush' },
      { id: 'turf_games', label: 'Turf match, bowling, or a fast game night', sublabel: 'Keep the tempo high' },
      { id: 'random_walk', label: 'Walk an unfamiliar lane with zero plan', sublabel: 'See what turns up' },
    ],
  },
  {
    id: 'q2_role',
    question: 'In a friend crew, which role naturally lands on you?',
    options: [
      { id: 'organizer', label: 'The one who picks a spot and drops the time', sublabel: 'Fast logistics' },
      { id: 'go_with_flow', label: 'Down for anything once someone picks a vibe', sublabel: 'Flexible energy' },
      { id: 'wildcard', label: 'The wildcard proposing weird detours', sublabel: 'No boring repeats' },
      { id: 'anchor', label: 'Low-key anchor who prefers 1-on-1 or tiny crews', sublabel: 'Deep over loud' },
    ],
  },
  {
    id: 'q3_spot',
    question: 'Pick the spot you gravitate toward most:',
    options: [
      { id: 'market_buzz', label: 'Bustling night market & counter stalls', sublabel: 'Bright, loud, hungry' },
      { id: 'indie_roastery', label: 'Indie espresso bar, bookshop, or courtyard', sublabel: 'Calm aesthetic corner' },
      { id: 'courts_arcade', label: 'Floodlit courts, pool tables, or arcades', sublabel: 'Playful rivalry' },
      { id: 'open_trail', label: 'Park trail, lakeside breeze, or sunset ridge', sublabel: 'Fresh air & space' },
    ],
  },
  {
    id: 'q4_crowd',
    question: 'How do you feel about meeting new people out in the wild?',
    options: [
      { id: 'tight_circle', label: 'Close circle first — keep it familiar', sublabel: 'Friends only' },
      { id: 'mutual_intros', label: 'Cool if friends bring along +1s', sublabel: 'Warm intros' },
      { id: 'love_mixers', label: 'Love open pickups, tables & new faces', sublabel: 'Always curious' },
      { id: 'depends', label: 'Depends on my social battery that day', sublabel: 'Balanced mix' },
    ],
  },
  {
    id: 'q5_budget',
    question: 'Comfortable spend per outing right now?',
    options: [
      { id: 'frugal', label: 'Free to ₹150 — keep it street-smart', sublabel: 'Walks, chai, parks' },
      { id: 'moderate', label: '₹200 – ₹400 sweet spot', sublabel: 'Cafes, bites, casual' },
      { id: 'mid_plus', label: '₹450 – ₹750 when the spot earns it', sublabel: 'Diners, bowling, gigs' },
      { id: 'open', label: '₹800+ for standout experiences', sublabel: 'No strict ceiling' },
    ],
  },
  {
    id: 'q6_memory',
    question: 'A hangout only feels great when...',
    options: [
      { id: 'hidden_dish', label: 'You discover an underrated dish or lane', sublabel: 'Street curiosity' },
      { id: 'friendly_win', label: 'There is friendly competition & banter', sublabel: 'Playful stakes' },
      { id: 'story_detour', label: 'A tiny detour turns into an instant story', sublabel: 'Unscripted spin' },
      { id: 'unhurried', label: 'Phones stay tucked away & talks run deep', sublabel: 'Present company' },
    ],
  },
];

export function computeBaselinePersonalityFromMcq(
  answers: Record<string, string>
): PersonalityQuizAssessment {
  const q1 = answers.q1_friday || 'cafe_talk';
  const q2 = answers.q2_role || 'go_with_flow';
  const q3 = answers.q3_spot || 'indie_roastery';
  const q4 = answers.q4_crowd || 'mutual_intros';
  const q5 = answers.q5_budget || 'moderate';
  const q6 = answers.q6_memory || 'story_detour';

  let extroScore = 0;
  let compScore = 0;
  let spontScore = 0;

  if (q1 === 'turf_games') {
    extroScore += 1;
    compScore += 2;
  } else if (q1 === 'random_walk') {
    spontScore += 2;
  } else if (q1 === 'cafe_talk') {
    extroScore -= 1;
    compScore -= 1;
  } else if (q1 === 'food_run') {
    extroScore += 1;
    spontScore += 1;
  }

  if (q2 === 'anchor') extroScore -= 2;
  if (q2 === 'organizer') {
    extroScore += 1;
    spontScore -= 1;
  }
  if (q2 === 'wildcard') spontScore += 2;

  if (q3 === 'courts_arcade') compScore += 2;
  if (q3 === 'indie_roastery') extroScore -= 1;
  if (q3 === 'market_buzz') extroScore += 1;
  if (q3 === 'open_trail') compScore -= 1;

  if (q6 === 'friendly_win') compScore += 2;
  if (q6 === 'story_detour') spontScore += 2;
  if (q6 === 'unhurried') {
    extroScore -= 1;
    compScore -= 1;
  }

  const socialEnergy: PersonalityQuizAssessment['socialEnergy'] =
    extroScore >= 2 ? 'extroverted' : extroScore <= -2 ? 'introverted' : 'balanced';

  const competitiveVsRelaxed: PersonalityQuizAssessment['competitiveVsRelaxed'] =
    compScore >= 2 ? 'competitive' : compScore <= -1 ? 'relaxed' : 'balanced';

  const spontaneousVsPlanned: PersonalityQuizAssessment['spontaneousVsPlanned'] =
    spontScore >= 2 ? 'spontaneous' : spontScore <= -1 ? 'planned' : 'balanced';

  const opennessToNewPeople: PersonalityQuizAssessment['opennessToNewPeople'] =
    q4 === 'love_mixers' ? 'high' : q4 === 'tight_circle' ? 'low' : 'medium';

  const budgetMap: Record<string, number> = {
    frugal: 150,
    moderate: 350,
    mid_plus: 650,
    open: 1000,
  };
  const budgetPreference = budgetMap[q5] ?? 350;

  const traits: string[] = [];
  if (spontaneousVsPlanned === 'spontaneous') traits.push('Spontaneous & Impulsive');
  if (competitiveVsRelaxed === 'competitive') traits.push('Competitive & Sporty');
  if (q1 === 'food_run' || q3 === 'market_buzz' || q6 === 'hidden_dish') traits.push('Foodie Explorer');
  if (socialEnergy === 'introverted' || q6 === 'unhurried' || q1 === 'cafe_talk') {
    traits.push('Chill & Deep Talks');
  }
  if (q1 === 'random_walk' || q3 === 'open_trail') traits.push('Adventure Seeker');
  if (q5 === 'frugal') traits.push('Low-Budget Hunter');
  if (traits.length < 2) traits.push('Spontaneous & Impulsive', 'Chill & Deep Talks');

  const catScores = new Map<string, number>();
  const bumpCat = (cat: string, pts: number) => catScores.set(cat, (catScores.get(cat) ?? 0) + pts);

  if (q1 === 'food_run' || q3 === 'market_buzz' || q6 === 'hidden_dish') bumpCat('Food', 3);
  if (q1 === 'cafe_talk' || q3 === 'indie_roastery' || q6 === 'unhurried') bumpCat('Cafes', 3);
  if (q1 === 'turf_games' || q3 === 'courts_arcade' || q6 === 'friendly_win') {
    bumpCat('Sports', 3);
    bumpCat('Gaming', 2);
  }
  if (q1 === 'random_walk' || q3 === 'open_trail' || q6 === 'story_detour') {
    bumpCat('Outdoors & Travel', 3);
  }
  if (q4 === 'love_mixers' || q2 === 'organizer') bumpCat('Nightlife & Social', 2);

  const validCats = new Set<string>(ACTIVITY_CATEGORIES);
  const preferredCategories = [...catScores.entries()]
    .filter(([c]) => validCats.has(c))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([c]) => c);
  if (preferredCategories.length === 0) preferredCategories.push('Cafes', 'Food');

  const interestSet = new Set<string>();
  if (preferredCategories.includes('Food')) interestSet.add('Food');
  if (preferredCategories.includes('Cafes')) interestSet.add('Cafes and conversations');
  if (preferredCategories.includes('Sports')) {
    interestSet.add('Sports');
    interestSet.add('Fitness');
  }
  if (preferredCategories.includes('Gaming')) interestSet.add('Gaming');
  if (preferredCategories.includes('Outdoors & Travel')) {
    interestSet.add('Outdoor activities');
    interestSet.add('Travel');
  }
  if (q3 === 'indie_roastery') interestSet.add('Arts and culture');
  if (q1 === 'turf_games' || q4 === 'love_mixers') interestSet.add('Music');
  const validInterests = new Set<string>(INTERESTS);
  const interests = [...interestSet].filter((i) => validInterests.has(i)).slice(0, 4);
  if (interests.length === 0) interests.push('Food', 'Cafes and conversations');

  const envs = new Set<string>();
  if (q3 === 'open_trail' || q1 === 'random_walk') envs.add('outdoors');
  if (q3 === 'indie_roastery' || q1 === 'cafe_talk') {
    envs.add('indoors');
    envs.add('quiet');
  }
  if (q3 === 'courts_arcade' || q3 === 'market_buzz' || compScore >= 1) envs.add('energetic');
  if (envs.size === 0) envs.add('indoors');

  let archetype = 'Curated Local Explorer';
  let tagline = 'You balance easy conversations with sudden neighborhood detours.';
  let whyItFitsYou = 'Plans will mix walkable neighborhood cafes with spontaneous side stops.';

  if (competitiveVsRelaxed === 'competitive') {
    archetype = 'Competitive Turf Spark';
    tagline = 'Friendly rivalries, active courts, and post-match milkshakes drive your best nights.';
    whyItFitsYou = 'Expect fast 3-round brackets, pickup sports, and playful scoreboards.';
  } else if (q1 === 'food_run' || q6 === 'hidden_dish') {
    archetype = 'Street Flavor Scout';
    tagline = 'You turn ordinary cravings into late-night trails and off-menu wins.';
    whyItFitsYou = 'Expect spicy street pockets, blind bite swaps, and tight walk loops.';
  } else if (socialEnergy === 'introverted' || q6 === 'unhurried') {
    archetype = 'Low-Key Corner Curator';
    tagline = 'Unhurried brews, thoughtful company, and zero-noise aesthetics suit you best.';
    whyItFitsYou = 'Expect indie cafes, counter seats, quiet trails, and small-group picks.';
  } else if (spontaneousVsPlanned === 'spontaneous') {
    archetype = 'Spontaneous Side-Quest Scout';
    tagline = 'Same-old plans bore you—one unexpected turn makes your week.';
    whyItFitsYou = 'Expect mystery stops, off-routine pivots, and under-45m walk loops.';
  }

  return {
    archetype,
    tagline,
    whyItFitsYou,
    socialEnergy,
    competitiveVsRelaxed,
    spontaneousVsPlanned,
    opennessToNewPeople,
    personalityTraits: traits.slice(0, 3),
    preferredCategories,
    interests,
    preferredEnvironments: [...envs],
    budgetPreference,
  };
}
