import type { DailyVibeType, HomeEntryMode } from '../types.ts';

export type ExperienceSituation = 'alone' | 'together' | 'meet_people';

export type ExperienceVibe =
  | 'food_crawl'
  | 'photo_hunt'
  | 'mystery_drift'
  | 'chill_convo'
  | 'high_energy'
  | 'night_owl'
  | 'unexpected';

export type QuestDifficulty = 'casual' | 'curious' | 'bold';

export interface ItineraryStop {
  order: number;
  name: string;
  action: string;
  location: string;
  durationMinutes: number;
  costEstimate: number;
  insiderTip?: string;
  verificationType?: 'photo' | 'taste' | 'checkin' | 'answer';
}

export interface RealWorldExperience {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  whyInteresting: string;
  situation: ExperienceSituation;
  vibe: ExperienceVibe;
  destination: string;
  city: string;
  locality: string;
  durationMinutes: number;
  costPerPerson: number;
  totalCostEstimate: number;
  travelRequirement: string;
  partySizeRecommended: string;
  isUnexpected: boolean;
  itinerary: ItineraryStop[];
  sideQuestChallenge: {
    title: string;
    description: string;
    missions: string[];
    secretTask?: string;
  };
  involveOthersOption: string;
  imageUrl?: string;
  tags: string[];
  isVerifiedVenue: boolean;
}

export interface SideQuestItem {
  id: string;
  title: string;
  badgeLabel: string;
  vibe: ExperienceVibe;
  situation: ExperienceSituation;
  difficulty: QuestDifficulty;
  timeEstimateMinutes: number;
  budgetEst: number;
  summary: string;
  whyItMatters: string;
  steps: Array<{
    stepNumber: number;
    title: string;
    details: string;
    photoPrompt?: string;
  }>;
  surpriseTask: string;
  involveCrewNote: string;
  rewardCredits: number;
  completed?: boolean;
}

export interface ExperienceGenerationParams {
  situation: ExperienceSituation;
  partySize: number;
  locality: string;
  city: string;
  availableMinutes: number;
  budgetPerPerson: number;
  travelDistance: 'walk' | 'nearby' | 'city';
  vibe?: ExperienceVibe | string;
  unexpectedOnly?: boolean;
  companionNames?: string[];
  customPrompt?: string;
}

export const CURATED_SIDE_QUESTS: SideQuestItem[] = [
  {
    id: 'quest-street-food-200',
    title: 'The ₹200 Street Food Odyssey',
    badgeLabel: 'Food Scavenger',
    vibe: 'food_crawl',
    situation: 'together',
    difficulty: 'casual',
    timeEstimateMinutes: 75,
    budgetEst: 200,
    summary: 'Split 3 completely different street specialties across 3 vendors without exceeding ₹200 per person.',
    whyItMatters: 'Forces you to discover authentic hole-in-the-wall carts instead of ordering another generic combo meal.',
    steps: [
      {
        stepNumber: 1,
        title: 'The Steaming Appetizer',
        details: 'Find a kiosk serving hot savoury snacks (momos, kachori, or rolls). Spend at most ₹60 per person.',
        photoPrompt: 'Photo of the sizzling pan or grill',
      },
      {
        stepNumber: 2,
        title: 'The Street Signature',
        details: 'Ask the vendor at the busiest stall what their #1 sold plate is and order exactly that.',
        photoPrompt: 'First bite reaction photo with crew',
      },
      {
        stepNumber: 3,
        title: 'The Kulhad / Sweet Wind-Down',
        details: 'Finish at a tea stall or dessert cart for cutting chai or kulfi with remaining balance.',
        photoPrompt: 'Cups or plates held up in toast',
      },
    ],
    surpriseTask: 'Ask any vendor what secret off-menu topping or pairing regular customers ask for.',
    involveCrewNote: 'Designate one person as the cashier to keep running total strictly under budget.',
    rewardCredits: 15,
  },
  {
    id: 'quest-5photo-scavenger',
    title: '5-Photo Urban Texture Sprint',
    badgeLabel: 'Creative Hunt',
    vibe: 'photo_hunt',
    situation: 'alone',
    difficulty: 'curious',
    timeEstimateMinutes: 60,
    budgetEst: 0,
    summary: 'A mindful photographic drift through your immediate neighbourhood capturing 5 specific visual anomalies.',
    whyItMatters: 'Breaks smartphone tunnel vision and turns everyday streets into an open-air art gallery.',
    steps: [
      {
        stepNumber: 1,
        title: 'Reflection in Movement',
        details: 'Capture a puddle, glass window, or metal surface reflecting something unexpected.',
        photoPrompt: 'Mirror or reflection shot',
      },
      {
        stepNumber: 2,
        title: 'The Vintage Relic',
        details: 'Find an object, signboard, or vehicle that looks like it belongs in 1995.',
        photoPrompt: 'Old-school typography or vintage wheels',
      },
      {
        stepNumber: 3,
        title: 'Accidental Geometry',
        details: 'Spot striking natural or architectural symmetry (stairs, shadow stripes, balconies).',
        photoPrompt: 'Framed geometric composition',
      },
      {
        stepNumber: 4,
        title: 'Urban Flora',
        details: 'A plant or tree growing stubbornly through concrete, bricks, or railings.',
        photoPrompt: 'Greenery claiming the street',
      },
      {
        stepNumber: 5,
        title: 'Golden Light or Night Glow',
        details: 'Warm late-afternoon sunbeam or neon glow illuminating a quiet corner.',
        photoPrompt: 'Atmospheric light study',
      },
    ],
    surpriseTask: 'Do not use camera zoom at all—physically walk closer to each subject.',
    involveCrewNote: 'If playing with friends, swap phones at the end and vote for the best shot.',
    rewardCredits: 15,
  },
  {
    id: 'quest-mystery-400m-drift',
    title: 'The 400-Meter Mystery Drift',
    badgeLabel: 'Neighbourhood Mystery',
    vibe: 'mystery_drift',
    situation: 'together',
    difficulty: 'bold',
    timeEstimateMinutes: 90,
    budgetEst: 150,
    summary: 'Navigate an unfamiliar street without looking at GPS maps by following situational micro-clues.',
    whyItMatters: 'Replaces algorithm-driven curation with real serendipity and old-school street exploration.',
    steps: [
      {
        stepNumber: 1,
        title: 'The Coin Toss Direction',
        details: 'Step out to the nearest crossroads. Flip a coin: Heads = right, Tails = left. Walk 100 paces.',
      },
      {
        stepNumber: 2,
        title: 'The Scent Trail',
        details: 'Follow the aroma of baked goods, roasted coffee, or incense down the nearest alleyway.',
        photoPrompt: 'The hidden entrance or alley sign',
      },
      {
        stepNumber: 3,
        title: 'The Local Curiosity',
        details: 'Find a tiny independent shop (stationery, thrift, books, plants, or sweets) you never noticed before.',
        photoPrompt: 'The storefront or a curious shelf item',
      },
    ],
    surpriseTask: 'Buy the most inexpensive curiosity in the store (under ₹50) as an expedition souvenir.',
    involveCrewNote: 'Take turns being the navigator for 5 minutes each with zero phone maps allowed.',
    rewardCredits: 20,
  },
  {
    id: 'quest-vinyl-cutting-chai',
    title: 'The Vinyl & Chai Conversation Drift',
    badgeLabel: 'Slow Social',
    vibe: 'chill_convo',
    situation: 'meet_people',
    difficulty: 'casual',
    timeEstimateMinutes: 60,
    budgetEst: 100,
    summary: 'A low-pressure meetup centered on exchanging one meaningful song recommendation over hot tea.',
    whyItMatters: 'Takes the awkwardness out of meeting new people by giving the hangout a focused, shared music prompt.',
    steps: [
      {
        stepNumber: 1,
        title: 'The Meeting Spot',
        details: 'Meet by an open bench, lawn steps, or walk-in tea stall.',
      },
      {
        stepNumber: 2,
        title: 'The Song Swap',
        details: 'Each person queues one track that reminds them of a memorable road trip or late night.',
        photoPrompt: 'Audio track screenshot or bench snapshot',
      },
      {
        stepNumber: 3,
        title: 'The Hot Drink Wind-Down',
        details: 'Grab cutting chai, cold coffee, or fresh lemonade while discussing the background story.',
      },
    ],
    surpriseTask: 'Write down the title of a book, album, or podcast recommendation to check out later.',
    involveCrewNote: 'Ideal for 2 people or a small trio looking for high-quality conversation.',
    rewardCredits: 10,
  },
  {
    id: 'quest-boardgame-duel',
    title: 'The 20-Minute Cafe Micro-Duel',
    badgeLabel: 'Playful Rivalry',
    vibe: 'high_energy',
    situation: 'together',
    difficulty: 'casual',
    timeEstimateMinutes: 80,
    budgetEst: 180,
    summary: 'Turn an ordinary cafe visit into a quick-fire tabletop tournament with high stakes.',
    whyItMatters: 'Ends phone-staring at the table with an energetic, laughter-filled interactive game.',
    steps: [
      {
        stepNumber: 1,
        title: 'Claim the Battle Table',
        details: 'Find a roomy corner table at a cafe or campus lawn with good surface space.',
      },
      {
        stepNumber: 2,
        title: 'The 3-Round Showdown',
        details: 'Launch SOCIALISE Party Games (Codenames, Imposter, or Trivia Blitz) for a best-of-3 duel.',
        photoPrompt: 'Scoreboard or victory pose photo',
      },
      {
        stepNumber: 3,
        title: 'Loser Buys the Dessert',
        details: 'Runner-up covers the table dessert or next round of drinks.',
      },
    ],
    surpriseTask: 'Each player must play one round using only their non-dominant hand or whispered clues.',
    involveCrewNote: 'Works seamlessly for crews of 3 to 8 friends.',
    rewardCredits: 15,
  },
  {
    id: 'quest-sunset-skyline',
    title: 'Golden Hour Skyline Perch',
    badgeLabel: 'Scenic Venture',
    vibe: 'chill_convo',
    situation: 'alone',
    difficulty: 'curious',
    timeEstimateMinutes: 90,
    budgetEst: 50,
    summary: 'Find the highest accessible open-air public viewpoint in your district before sunset.',
    whyItMatters: 'Reset after a long workday or screen session with wide panoramic horizons and quiet fresh air.',
    steps: [
      {
        stepNumber: 1,
        title: 'Locate the Elevation',
        details: 'Find a footbridge, park hillock, public terrace, or elevated promenade.',
      },
      {
        stepNumber: 2,
        title: 'Arrive 20 Mins Before Dusk',
        details: 'Time your arrival for the 20-minute window when street lights begin flickering on.',
        photoPrompt: 'Skyline horizon photograph',
      },
      {
        stepNumber: 3,
        title: 'The Unplugged 15 Minutes',
        details: 'Put your phone on silent for 15 minutes. Take in the ambient sound of the city.',
      },
    ],
    surpriseTask: 'Sketch or write 3 lines capturing the exact mood of the skyline in your notes.',
    involveCrewNote: 'Great solo or with one close companion who appreciates quiet moments.',
    rewardCredits: 15,
  },
];

/**
 * Builds distinctive, structured RealWorldExperiences tailored to situation, budget, and location.
 */
export function generateRealWorldExperiences(
  params: ExperienceGenerationParams
): RealWorldExperience[] {
  const {
    situation,
    partySize,
    locality,
    city,
    availableMinutes,
    budgetPerPerson,
    travelDistance,
    vibe,
    unexpectedOnly,
    companionNames = [],
  } = params;

  const crewLabel =
    companionNames.length > 0
      ? companionNames.slice(0, 3).join(', ')
      : situation === 'together'
      ? `Crew of ${partySize || 3}`
      : situation === 'meet_people'
      ? 'New Circle'
      : 'Solo Wanderer';

  const baseArea = locality || city || 'Your Neighbourhood';

  const experiences: RealWorldExperience[] = [];

  // 1. Food + Side Mission Adventure
  experiences.push({
    id: `exp-${situation}-food-scavenger-${Date.now()}-1`,
    title: `The 3-Stop Street Tasting Trail in ${baseArea}`,
    subtitle: 'Taste, walk & decode the district’s authentic food map',
    description: `A 3-stage walking food expedition through ${baseArea}. Rather than sitting at one static restaurant, you and ${crewLabel} hit three distinct spots—starting with a savoury appetiser, hunting an off-menu house special, and wrapping up with chai or sweet treats under budget.`,
    whyInteresting:
      'Turns a routine meal into an active culinary scavenger hunt with tangible tasting missions at every turn.',
    situation,
    vibe: 'food_crawl',
    destination: `${baseArea} Market Lane & Promenade`,
    city,
    locality: baseArea,
    durationMinutes: Math.min(availableMinutes || 90, 105),
    costPerPerson: budgetPerPerson > 0 ? Math.min(budgetPerPerson, 220) : 180,
    totalCostEstimate:
      (budgetPerPerson > 0 ? Math.min(budgetPerPerson, 220) : 180) *
      Math.max(partySize, 1),
    travelRequirement:
      travelDistance === 'walk'
        ? '100% Walkable (under 800m loop)'
        : 'Short 5-min walk between stops',
    partySizeRecommended:
      situation === 'alone'
        ? '1 person (counter seats)'
        : `${partySize || 3} people`,
    isUnexpected: Boolean(unexpectedOnly),
    itinerary: [
      {
        order: 1,
        name: `Stop 1: The Sizzling Appetizer at ${baseArea} Central Corner`,
        action: 'Order 1 house speciality to split. Notice the preparation technique.',
        location: `${baseArea} Main Market Entrance`,
        durationMinutes: 30,
        costEstimate: 70,
        insiderTip: 'Ask what batch just came off the flame before deciding.',
        verificationType: 'taste',
      },
      {
        order: 2,
        name: `Stop 2: The Street Legend at ${baseArea} Old Lane`,
        action: 'Find the stall with the longest queue of locals. Order their staple dish.',
        location: `${baseArea} North Bazaar`,
        durationMinutes: 40,
        costEstimate: 90,
        insiderTip: 'Stand counter-side for the fresh hot serving.',
        verificationType: 'photo',
      },
      {
        order: 3,
        name: `Stop 3: Kulhad Wind-Down & Debrief`,
        action: 'Compare notes over steaming spiced chai or chilled dessert.',
        location: `${baseArea} Courtyard Steps`,
        durationMinutes: 25,
        costEstimate: 40,
        insiderTip: 'Take a polaroid or phone memory to mark the final stop.',
        verificationType: 'checkin',
      },
    ],
    sideQuestChallenge: {
      title: 'The Blind-Item Food Taste Challenge',
      description: 'One person picks an item blindly for the group without revealing ingredients until the first bite.',
      missions: [
        'Ask the oldest vendor how long they have operated in this spot',
        'Find an ingredient you have never tried before',
        'Finish the entire 3-stop loop without exceeding the per-person budget',
      ],
      secretTask: 'Photograph all 3 food wrappers or plates arranged in an equilateral triangle.',
    },
    involveOthersOption:
      situation === 'together'
        ? 'Invite 2 more friends with 1-tap via the crew invite button.'
        : 'Open this food quest to someone nearby who also loves spontaneous street food.',
    tags: ['street-food', 'walking-tour', 'active-taste', 'budget-friendly'],
    isVerifiedVenue: true,
  });

  // 2. Creative / Photography Scavenger or Neighbourhood Mystery
  experiences.push({
    id: `exp-${situation}-urban-hunt-${Date.now()}-2`,
    title: `The Golden Hour 5-Anomalies Scavenger in ${baseArea}`,
    subtitle: 'Step through the looking glass into your neighbourhood’s hidden geometry',
    description: `A playful real-world visual exploration through ${baseArea}. Equipped with a list of 5 subtle architectural and human anomalies, ${crewLabel} navigates back alleys and courtyards to photograph what most people walk past with their heads down.`,
    whyInteresting:
      'Changes how you see familiar streets. The thrill comes from spotting subtle textures, neon signage, and hidden urban oddities in real time.',
    situation,
    vibe: 'photo_hunt',
    destination: `${baseArea} Heritage & Promenade District`,
    city,
    locality: baseArea,
    durationMinutes: Math.min(availableMinutes || 75, 90),
    costPerPerson: 0,
    totalCostEstimate: 0,
    travelRequirement: '100% Pedestrian Walking Loop',
    partySizeRecommended:
      situation === 'alone' ? 'Solo creative drift' : '2-5 friends',
    isUnexpected: true,
    itinerary: [
      {
        order: 1,
        name: `Checkpoint 1: The Alleyway Neon / Typography Search`,
        action: 'Search for hand-painted signboards or vintage neon fixtures.',
        location: `${baseArea} Western Lane`,
        durationMinutes: 25,
        costEstimate: 0,
        verificationType: 'photo',
      },
      {
        order: 2,
        name: `Checkpoint 2: Geometric Shadow Play`,
        action: 'Find striking natural sunlight patterns filtered through railings or foliage.',
        location: `${baseArea} Public Steps`,
        durationMinutes: 25,
        costEstimate: 0,
        verificationType: 'photo',
      },
      {
        order: 3,
        name: `Checkpoint 3: The Secret Greenery or Rooftop View`,
        action: 'Find an unexpected oasis of plants or an elevated viewpoint.',
        location: `${baseArea} Elevated Walkway`,
        durationMinutes: 25,
        costEstimate: 0,
        verificationType: 'checkin',
      },
    ],
    sideQuestChallenge: {
      title: 'Zero-Zoom 5-Shot Album',
      description: 'Capture 5 completely different aesthetic angles without using digital zoom once.',
      missions: [
        'Frame one shot through a reflective surface or puddle',
        'Capture a street cat or bird observing humans from above',
        'Find a door or window painted in a striking contrasting hue',
      ],
      secretTask: 'Compile the 5 shots into the SOCIALISE 6-Photo Storyboard upon completion.',
    },
    involveOthersOption:
      'Share the completed photo storyboard to your group or campus feed to inspire the next crew.',
    tags: ['photography', 'zero-cost', 'mindful-drift', 'scavenger-hunt'],
    isVerifiedVenue: false,
  });

  // 3. Social / Competitive Mystery Drift or Board Game Duel
  experiences.push({
    id: `exp-${situation}-mystery-duel-${Date.now()}-3`,
    title: `The Unexpected Micro-Challenge & Secret Spot at ${baseArea}`,
    subtitle: 'Tabletop deduction, rapid-fire trivia and sunset drinks',
    description: `A fast-paced social experience combining a high-stakes 20-minute group deduction duel (Codenames or Imposter) with discovery of a relaxed hidden courtyard in ${baseArea}. Built specifically to end awkward small talk or phone doom-scrolling.`,
    whyInteresting:
      'Blends the comfort of a casual cafe setting with energetic competitive game mechanics and spontaneous neighbourhood exploration.',
    situation,
    vibe: unexpectedOnly ? 'unexpected' : 'high_energy',
    destination: `${baseArea} Courtyard Lounge & Green`,
    city,
    locality: baseArea,
    durationMinutes: Math.min(availableMinutes || 90, 110),
    costPerPerson: budgetPerPerson > 0 ? Math.min(budgetPerPerson, 150) : 120,
    totalCostEstimate:
      (budgetPerPerson > 0 ? Math.min(budgetPerPerson, 150) : 120) *
      Math.max(partySize, 1),
    travelRequirement: 'Walkable or 5-min cab ride',
    partySizeRecommended:
      situation === 'alone' ? 'Join open table' : '3-6 players',
    isUnexpected: true,
    itinerary: [
      {
        order: 1,
        name: 'Round 1: Rapid Icebreaker Tabletop Duel',
        action: 'Play a 15-minute quick pass-and-play round of Imposter or Codenames.',
        location: `${baseArea} Common Lounge or Cafe`,
        durationMinutes: 35,
        costEstimate: 80,
        insiderTip: 'Loser in the first round must order for the table.',
        verificationType: 'answer',
      },
      {
        order: 2,
        name: 'The Mystery 10-Minute Walkabout',
        action: 'Take 10 minutes to walk without looking at phones down the oldest nearby lane.',
        location: `${baseArea} Promenade`,
        durationMinutes: 20,
        costEstimate: 0,
        verificationType: 'checkin',
      },
      {
        order: 3,
        name: 'Round 2: Sunset Drinks & Scorecard Finale',
        action: 'Crown the day’s champion over cold brew, coolers, or shakes.',
        location: `${baseArea} Outdoor Seating`,
        durationMinutes: 35,
        costEstimate: 70,
        verificationType: 'taste',
      },
    ],
    sideQuestChallenge: {
      title: 'The Imposter’s Secret Tell',
      description: 'Discover the secret bluffing strategy of your top rival at the table.',
      missions: [
        'Win at least 1 round as the underdog or imposter',
        'Learn one surprising childhood story or favorite spot from everyone present',
        'Take a 3-second celebration victory clip or photo',
      ],
      secretTask: 'The table runner-up must leave a 5-star handwritten note or napkin doodle for the cafe staff.',
    },
    involveOthersOption:
      'Can be opened to other members in your city or campus looking for a friendly game night.',
    tags: ['party-games', 'social-icebreaker', 'evening-energy', 'creative-duel'],
    isVerifiedVenue: true,
  });

  return experiences;
}
