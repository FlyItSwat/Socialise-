export interface MoodOption {
  id: string;
  label: string;
  subtitle: string;
  emoji: string;
  accent: string;
}

export const INSTANT_MOODS: MoodOption[] = [
  { id: 'bored', label: 'Bored', subtitle: 'Break the scroll loop', emoji: '😴', accent: '#4F46E5' },
  { id: 'hungry', label: 'Hungry', subtitle: 'Food, dhabas & snacks', emoji: '🍕', accent: '#FF4D29' },
  { id: 'energetic', label: 'Energetic', subtitle: 'Move, play & floodlights', emoji: '⚡', accent: '#059669' },
  { id: 'social', label: 'Social', subtitle: 'Group energy & mingling', emoji: '🙌', accent: '#DB2777' },
  { id: 'chill', label: 'Just chill', subtitle: 'Cafes, lawns & slow talks', emoji: '☕', accent: '#0D9488' },
  { id: 'surprise', label: 'Up for anything', subtitle: 'Pick for us right now', emoji: '🎲', accent: '#111827' },
];

export const COLLECTIVE_MOODS: MoodOption[] = [
  { id: 'bored', label: 'Bored', subtitle: 'Break the scroll loop fast', emoji: '😴', accent: '#4F46E5' },
  { id: 'hungry', label: 'Hungry', subtitle: 'Street food, dhabas & chai', emoji: '🍕', accent: '#FF4D29' },
  { id: 'adventurous', label: 'Adventurous', subtitle: 'Trails, cycles & detours', emoji: '🧭', accent: '#7C3AED' },
  { id: 'relaxed', label: 'Relaxed', subtitle: 'Easy pace, zero pressure', emoji: '🌿', accent: '#0D9488' },
  { id: 'energetic', label: 'Energetic', subtitle: 'Turf, courts & high tempo', emoji: '⚡', accent: '#059669' },
  { id: 'social', label: 'Social', subtitle: 'Big crew energy & banter', emoji: '🙌', accent: '#DB2777' },
  { id: 'competitive', label: 'Competitive', subtitle: 'Scores, stakes & bragging rights', emoji: '🏆', accent: '#EA580C' },
  { id: 'romantic', label: 'Romantic', subtitle: 'Cozy corners & golden hour', emoji: '✨', accent: '#E11D48' },
  { id: 'productive', label: 'Productive', subtitle: 'Co-work, sketch or study jam', emoji: '📚', accent: '#2563EB' },
  { id: 'chill', label: 'Just chill', subtitle: 'Cafes, books & slow talks', emoji: '☕', accent: '#0F766E' },
  { id: 'explore', label: 'Want to explore', subtitle: 'New spots off the usual loop', emoji: '🗺️', accent: '#D97706' },
  { id: 'surprise', label: 'Up for anything', subtitle: 'Blend surprises for the crew', emoji: '🎲', accent: '#111827' },
];

export const MOODS: MoodOption[] = COLLECTIVE_MOODS;

export const GROUP_ACCENT_COLORS = [
  { id: 'coral', label: 'Sunset Coral', hex: '#FF4D29' },
  { id: 'teal', label: 'Campus Teal', hex: '#0D9488' },
  { id: 'indigo', label: 'Midnight Indigo', hex: '#4F46E5' },
  { id: 'amber', label: 'Saffron Gold', hex: '#D97706' },
  { id: 'rose', label: 'Berry Rose', hex: '#BE185D' },
  { id: 'slate', label: 'Obsidian', hex: '#111827' },
] as const;

export const GROUP_COVER_PRESETS = [
  { label: 'Dhaba Nights', url: '/src/assets/images/place_murthal_night_dhaba_1797248541684.jpg' },
  { label: 'Rooftop Turf & Lounge', url: '/src/assets/images/place_rooftop_turf_social_1797248541147.jpg' },
  { label: 'Garden Heritage Trail', url: '/src/assets/images/place_lodhi_gardens_arch_1797248539998.jpg' },
  { label: 'Indie Bookshop Lane', url: '/src/assets/images/place_khan_market_booklane_1797248540343.jpg' },
  { label: 'Colonnade Cafe Walk', url: '/src/assets/images/place_connaught_place_colonade_1797248539998.jpg' },
  { label: 'Tree-Lined Roastery', url: '/src/assets/images/place_indiranagar_cafe_lane_1797248540735.jpg' },
] as const;

export const INTERESTS = [
  'Food',
  'Sports',
  'Music',
  'Movies',
  'Gaming',
  'Travel',
  'Fitness',
  'Outdoor activities',
  'Parties and nightlife',
  'Cafes and conversations',
  'Arts and culture',
] as const;

export const PERSONALITY_TRAITS = [
  'Spontaneous & Impulsive',
  'Chill & Deep Talks',
  'Foodie Explorer',
  'Competitive & Sporty',
  'Night Owl',
  'Music & Artsy',
  'Low-Budget Hunter',
  'Adventure Seeker',
] as const;

export const ACTIVITY_CATEGORIES = [
  'Food',
  'Sports',
  'Cafes',
  'Music & Arts',
  'Movies',
  'Outdoors & Travel',
  'Gaming',
  'Nightlife & Social',
] as const;

export type TimeSlot = 'any' | 'morning' | 'afternoon' | 'evening' | 'night';
export type AudienceFilter = 'all' | 'friends' | 'new_people';
export type GroupSizeFilter = 'any' | 'duo' | 'small' | 'squad';

export const CATEGORY_DEFAULT_IMAGES: Record<string, string> = {
  Food: '/src/assets/images/place_murthal_night_dhaba_1797248541684.jpg',
  Sports: '/src/assets/images/place_rooftop_turf_social_1797248541147.jpg',
  Cafes: '/src/assets/images/place_indiranagar_cafe_lane_1797248540735.jpg',
  'Music & Arts': '/src/assets/images/place_khan_market_booklane_1797248540343.jpg',
  Movies: '/src/assets/images/activity_campus_music_1795626479790.jpg',
  'Outdoors & Travel': '/src/assets/images/place_lodhi_gardens_arch_1797248539998.jpg',
  Gaming: '/src/assets/images/bowling_arcade_night_1795778716566.jpg',
  'Nightlife & Social': '/src/assets/images/place_connaught_place_colonade_1797248539998.jpg',
};

export interface FunKit {
  carryItems: string[];
  makeItFunTips: string[];
  ashokaSpotDetail: string;
}

export interface CuratedSuggestion {
  id: string;
  title: string;
  description: string;
  category: string;
  relatedInterests: string[];
  moodTags: string[];
  estimatedBudget: number;
  suggestedTimeSlot: Exclude<TimeSlot, 'any'>;
  suitableTimeSlots: Array<Exclude<TimeSlot, 'any'>>;
  suggestedTimeLabel: string;
  locationPreference: string;
  isOffCampus: boolean;
  minGroupSize: number;
  maxGroupSize: number;
  audienceType: 'friends' | 'new_people' | 'both';
  imageUrl: string;
  funKit?: FunKit;
  durationLabel?: string;
  durationMinutes?: number;
  energyLevel?: 'low' | 'medium' | 'high';
  indoorOrOutdoor?: 'indoor' | 'outdoor' | 'both';
  travelScope?: 'campus_only' | 'sonipat_nearby' | 'delhi_ncr';
  requiresTransport?: boolean;
  requiresBooking?: boolean;
  spontaneous?: boolean;
  safetyNotes?: string;
}

export const CURATED_SUGGESTIONS: CuratedSuggestion[] = [
  {
    id: 'curated-dhaba-run',
    title: 'Late-Night Street Food & Chai Run',
    description: 'Split warm comfort food, street snacks, and hot spiced tea at a nearby late-night spot.',
    category: 'Food',
    relatedInterests: ['Food', 'Parties and nightlife'],
    moodTags: ['hungry', 'outgoing', 'social', 'bored', 'explore'],
    estimatedBudget: 250,
    suggestedTimeSlot: 'night',
    suitableTimeSlots: ['evening', 'night'],
    suggestedTimeLabel: '9:30 PM',
    locationPreference: 'Local Food Street / Night Diner',
    isOffCampus: true,
    minGroupSize: 3,
    maxGroupSize: 10,
    audienceType: 'both',
    imageUrl: '/src/assets/images/activity_food_dhaba_1795626478366.jpg',
    durationLabel: '90–120 mins',
    durationMinutes: 105,
    energyLevel: 'medium',
    indoorOrOutdoor: 'both',
    travelScope: 'sonipat_nearby',
    requiresTransport: true,
    requiresBooking: false,
    spontaneous: true,
    funKit: {
      ashokaSpotDetail: 'Pick an easy late-night food hub 10–15 minutes from where you are.',
      carryItems: ['Shared playlist for the ride', 'UPI or split-bill app'],
      makeItFunTips: [
        'Run a 10-minute hot-take round on the way there',
        'Order one giant shared platter + drinks per 3 people',
        'Whoever picks the best carpool song skips clearing the split bill',
      ],
    },
  },
  {
    id: 'curated-hostel-maggi-chai',
    title: 'Corner Cafe Chai & Quick Bite Run',
    description: 'Zero-hassle local sprint for toasted sandwiches, noodles, and hot tea or coffee.',
    category: 'Food',
    relatedInterests: ['Food', 'Cafes and conversations'],
    moodTags: ['hungry', 'chill', 'relaxed', 'bored'],
    estimatedBudget: 90,
    suggestedTimeSlot: 'night',
    suitableTimeSlots: ['evening', 'night'],
    suggestedTimeLabel: 'Right now',
    locationPreference: 'Nearby Corner Tea & Snack Spot',
    isOffCampus: false,
    minGroupSize: 2,
    maxGroupSize: 10,
    audienceType: 'both',
    imageUrl: '/src/assets/images/activity_food_dhaba_1795626478366.jpg',
    durationLabel: '30–45 mins',
    durationMinutes: 40,
    energyLevel: 'low',
    indoorOrOutdoor: 'outdoor',
    travelScope: 'campus_only',
    requiresTransport: false,
    requiresBooking: false,
    spontaneous: true,
    funKit: {
      ashokaSpotDetail: 'Any quick-serve street stall or late cafe within a 5-minute walk.',
      carryItems: ['Pocket Uno or card deck', 'Light layer if sitting outdoors'],
      makeItFunTips: [
        'Deal a fast 10-minute card round while food is being prepped',
        'Loser buys iced tea or dessert cones for the group',
        'Take the scenic loop back through the main plaza or park',
      ],
    },
  },
  {
    id: 'curated-street-food',
    title: 'Neighborhood Market Snack Crawl',
    description: 'Share crispy local snacks, loaded fries, and fresh shakes across two or three stalls.',
    category: 'Food',
    relatedInterests: ['Food', 'Cafes and conversations'],
    moodTags: ['hungry', 'bored', 'outgoing', 'social'],
    estimatedBudget: 160,
    suggestedTimeSlot: 'evening',
    suitableTimeSlots: ['afternoon', 'evening'],
    suggestedTimeLabel: '6:00 PM',
    locationPreference: 'Central Market / Food Courtyard',
    isOffCampus: false,
    minGroupSize: 2,
    maxGroupSize: 8,
    audienceType: 'both',
    imageUrl: '/src/assets/images/activity_food_dhaba_1795626478366.jpg',
    durationLabel: '45 mins',
    durationMinutes: 45,
    energyLevel: 'low',
    indoorOrOutdoor: 'both',
    travelScope: 'campus_only',
    requiresTransport: false,
    requiresBooking: false,
    spontaneous: true,
    funKit: {
      ashokaSpotDetail: 'Pick a walkable food court or local market strip nearby.',
      carryItems: ['Reusable bottle', 'Deck of cards or Codenames'],
      makeItFunTips: [
        'Everyone picks 1 small dish from a different stall and splits family-style',
        'Rate each snack out of 10 in a quick group poll',
        'Wrap up with fresh juice or gelato nearby',
      ],
    },
  },
  {
    id: 'curated-dessert-outing',
    title: 'High Street Waffle & Gelato Run',
    description: 'Quick hop to the local high street for warm waffles, sundaes, and late conversations.',
    category: 'Food',
    relatedInterests: ['Food', 'Cafes and conversations'],
    moodTags: ['hungry', 'chill', 'relaxed', 'romantic', 'outgoing', 'explore'],
    estimatedBudget: 350,
    suggestedTimeSlot: 'night',
    suitableTimeSlots: ['evening', 'night'],
    suggestedTimeLabel: '9:15 PM',
    locationPreference: 'Local High Street / Dessert Bar',
    isOffCampus: true,
    minGroupSize: 2,
    maxGroupSize: 6,
    audienceType: 'friends',
    imageUrl: '/src/assets/images/activity_cafe_boardgames_1795626480298.jpg',
    durationLabel: '75–90 mins',
    durationMinutes: 85,
    energyLevel: 'low',
    indoorOrOutdoor: 'indoor',
    travelScope: 'sonipat_nearby',
    requiresTransport: true,
    requiresBooking: false,
    spontaneous: true,
    funKit: {
      ashokaSpotDetail: 'Head to the nearest commercial plaza or dessert parlor open late.',
      carryItems: ['Light jacket', 'Phone with 6 memory photo slots ready'],
      makeItFunTips: [
        'Swap dessert orders—nobody eats what they ordered themselves',
        'Take one group Polaroid-style snapshot in Memories before heading back',
      ],
    },
  },
  {
    id: 'curated-cafe-boardgames',
    title: 'Cozy Cafe & Catan / Uno Session',
    description: 'Grab croissants and filter coffee, then claim a corner lounge table for board games.',
    category: 'Cafes',
    relatedInterests: ['Cafes and conversations', 'Gaming', 'Food'],
    moodTags: ['chill', 'relaxed', 'bored', 'hungry', 'social', 'competitive'],
    estimatedBudget: 140,
    suggestedTimeSlot: 'afternoon',
    suitableTimeSlots: ['morning', 'afternoon', 'evening'],
    suggestedTimeLabel: '4:00 PM',
    locationPreference: 'Board Game Cafe / Common Lounge',
    isOffCampus: false,
    minGroupSize: 2,
    maxGroupSize: 8,
    audienceType: 'both',
    imageUrl: '/src/assets/images/activity_cafe_boardgames_1795626480298.jpg',
    durationLabel: '60–90 mins',
    durationMinutes: 75,
    energyLevel: 'low',
    indoorOrOutdoor: 'indoor',
    travelScope: 'campus_only',
    requiresTransport: false,
    requiresBooking: false,
    spontaneous: true,
    funKit: {
      ashokaSpotDetail: 'Any air-conditioned coffee shop or neighborhood lounge table.',
      carryItems: ['Uno / Catan / Monopoly Deal box', 'Snacks & drinks', 'Portable speaker'],
      makeItFunTips: [
        'Set custom house rules: 2-stacking +2s in Uno or zero-mercy Catan trades',
        'Winner gets first pick of tonight’s movie or dinner spot',
        'Keep iced drinks and shared snacks coming for overtime rounds',
      ],
    },
  },
  {
    id: 'curated-turf-football',
    title: 'Floodlight 5-a-Side Turf Football',
    description: 'Fast 60-minute pickup match on a local floodlit turf pitch with balanced mixed squads.',
    category: 'Sports',
    relatedInterests: ['Sports', 'Fitness', 'Outdoor activities'],
    moodTags: ['sporty', 'energetic', 'competitive', 'social', 'bored', 'outgoing'],
    estimatedBudget: 0,
    suggestedTimeSlot: 'evening',
    suitableTimeSlots: ['morning', 'evening', 'night'],
    suggestedTimeLabel: '6:30 PM',
    locationPreference: 'Local Sports Turf / Community Ground',
    isOffCampus: false,
    minGroupSize: 4,
    maxGroupSize: 12,
    audienceType: 'new_people',
    imageUrl: '/src/assets/images/activity_football_turf_1795626479117.jpg',
    durationLabel: '60 mins',
    durationMinutes: 60,
    energyLevel: 'high',
    indoorOrOutdoor: 'outdoor',
    travelScope: 'campus_only',
    requiresTransport: false,
    requiresBooking: false,
    spontaneous: true,
    funKit: {
      ashokaSpotDetail: 'Nearest floodlit outdoor turf or park field.',
      carryItems: ['Turf shoes or trainers', 'Refill water bottle', 'Spare bib or light/dark tee'],
      makeItFunTips: [
        'Play 7-minute winner-stays-on matches if extra players show up',
        'Losing squad covers cold lime sodas or post-game shakes',
        'Cool down with a 5-minute penalty shootout at the end',
      ],
    },
  },
  {
    id: 'curated-badminton-doubles',
    title: 'Indoor Badminton, Squash & Pool Doubles',
    description: 'Fast rally sets on wooden courts followed by a casual frame of pool or table tennis.',
    category: 'Sports',
    relatedInterests: ['Sports', 'Fitness'],
    moodTags: ['sporty', 'energetic', 'competitive', 'bored', 'social'],
    estimatedBudget: 0,
    suggestedTimeSlot: 'afternoon',
    suitableTimeSlots: ['afternoon', 'evening', 'night'],
    suggestedTimeLabel: 'Right now',
    locationPreference: 'Nearby Indoor Sports Club / Courts',
    isOffCampus: false,
    minGroupSize: 2,
    maxGroupSize: 8,
    audienceType: 'both',
    imageUrl: '/src/assets/images/activity_football_turf_1795626479117.jpg',
    durationLabel: '50 mins',
    durationMinutes: 50,
    energyLevel: 'high',
    indoorOrOutdoor: 'indoor',
    travelScope: 'campus_only',
    requiresTransport: false,
    requiresBooking: false,
    spontaneous: true,
    funKit: {
      ashokaSpotDetail: 'Book an hour at your closest indoor badminton/squash complex.',
      carryItems: ['Non-marking court shoes', 'Racket & shuttles', 'Gym towel'],
      makeItFunTips: [
        'Rotate partners every 11-point badminton set so nobody sits out',
        'Follow with a sudden-death pool or ping-pong doubles match',
      ],
    },
  },
  {
    id: 'curated-lawn-jam',
    title: 'Golden Hour Lawn Walk & Acoustic Jam',
    description: 'Catch the breeze on an open park lawn or amphitheatre steps with a guitar and coffee.',
    category: 'Music & Arts',
    relatedInterests: ['Music', 'Arts and culture', 'Cafes and conversations'],
    moodTags: ['chill', 'relaxed', 'romantic', 'bored', 'social'],
    estimatedBudget: 0,
    suggestedTimeSlot: 'evening',
    suitableTimeSlots: ['morning', 'afternoon', 'evening', 'night'],
    suggestedTimeLabel: 'Right now',
    locationPreference: 'Central Park Lawn / Open Amphitheatre',
    isOffCampus: false,
    minGroupSize: 2,
    maxGroupSize: 15,
    audienceType: 'both',
    imageUrl: '/src/assets/images/activity_campus_music_1795626479790.jpg',
    durationLabel: '45–60 mins',
    durationMinutes: 55,
    energyLevel: 'low',
    indoorOrOutdoor: 'outdoor',
    travelScope: 'campus_only',
    requiresTransport: false,
    requiresBooking: false,
    spontaneous: true,
    funKit: {
      ashokaSpotDetail: 'Pick an open green lawn, waterfront steps, or quiet plaza bench.',
      carryItems: ['Acoustic guitar / portable speaker', 'Mosquito roll-on in the evening', 'Thermos of chai'],
      makeItFunTips: [
        'Play 10 rounds of Song Guessing or Who’s Most Likely To outdoors',
        'Queue alternating songs (everyone gets 1 wild-card pick)',
        'Grab fresh bakery cookies or chai halfway through',
      ],
    },
  },
  {
    id: 'curated-breakfast-mess',
    title: 'Morning Bakery & Filter Coffee Catch-up',
    description: 'Pair warm croissants or masala dosas with iced filter coffee to start the day right.',
    category: 'Food',
    relatedInterests: ['Food', 'Cafes and conversations'],
    moodTags: ['hungry', 'chill', 'relaxed', 'productive'],
    estimatedBudget: 120,
    suggestedTimeSlot: 'morning',
    suitableTimeSlots: ['morning'],
    suggestedTimeLabel: '9:00 AM',
    locationPreference: 'Neighborhood Bakery & Coffee Bar',
    isOffCampus: false,
    minGroupSize: 2,
    maxGroupSize: 8,
    audienceType: 'both',
    imageUrl: '/src/assets/images/activity_cafe_boardgames_1795626480298.jpg',
    durationLabel: '35 mins',
    durationMinutes: 35,
    energyLevel: 'low',
    indoorOrOutdoor: 'indoor',
    travelScope: 'campus_only',
    requiresTransport: false,
    requiresBooking: false,
    spontaneous: true,
    funKit: {
      ashokaSpotDetail: 'Any sunny morning bakery or espresso bar near your current spot.',
      carryItems: ['Screens down — no work slides at the breakfast table'],
      makeItFunTips: [
        'Do a rapid 5-minute Hot Takes round over morning coffee',
        'Grab an extra pastry to stash for the afternoon slump',
      ],
    },
  },
  {
    id: 'curated-sunrise-trek',
    title: 'Morning Trail Walk & Sunrise Chai',
    description: 'Early brisk loop around a local trail or park path ending with hot chai and breakfast.',
    category: 'Outdoors & Travel',
    relatedInterests: ['Travel', 'Outdoor activities', 'Fitness'],
    moodTags: ['adventurous', 'explore', 'sporty', 'energetic', 'outgoing'],
    estimatedBudget: 150,
    suggestedTimeSlot: 'morning',
    suitableTimeSlots: ['morning'],
    suggestedTimeLabel: '6:15 AM',
    locationPreference: 'Local Park Trail / Scenic Loop',
    isOffCampus: true,
    minGroupSize: 3,
    maxGroupSize: 8,
    audienceType: 'both',
    imageUrl: '/src/assets/images/activity_sunrise_trek_1795626481013.jpg',
    durationLabel: '75 mins',
    durationMinutes: 75,
    energyLevel: 'high',
    indoorOrOutdoor: 'outdoor',
    travelScope: 'sonipat_nearby',
    requiresTransport: false,
    requiresBooking: false,
    spontaneous: true,
    funKit: {
      ashokaSpotDetail: 'Meet at the trailhead or park gate 10 minutes before sunrise.',
      carryItems: ['Comfortable walking shoes', 'Filled water bottle', 'Sunglasses / cap'],
      makeItFunTips: [
        'Stop at the first open chai or coffee stall on the return leg',
        'Snap at least 2 golden-hour photos for your Memories roll',
      ],
    },
  },
  {
    id: 'curated-indie-movie',
    title: 'Living Room Screening & Pizza Night',
    description: 'Hook up a projector or big screen in the lounge with shared pizza platters and popcorn.',
    category: 'Movies',
    relatedInterests: ['Movies', 'Arts and culture'],
    moodTags: ['chill', 'relaxed', 'romantic', 'bored', 'hungry'],
    estimatedBudget: 180,
    suggestedTimeSlot: 'night',
    suitableTimeSlots: ['afternoon', 'evening', 'night'],
    suggestedTimeLabel: 'Tonight',
    locationPreference: 'Cozy Lounge / Screening Room',
    isOffCampus: false,
    minGroupSize: 2,
    maxGroupSize: 16,
    audienceType: 'both',
    imageUrl: '/src/assets/images/activity_campus_music_1795626479790.jpg',
    durationLabel: '120 mins',
    durationMinutes: 120,
    energyLevel: 'low',
    indoorOrOutdoor: 'indoor',
    travelScope: 'campus_only',
    requiresTransport: false,
    requiresBooking: false,
    spontaneous: true,
    funKit: {
      ashokaSpotDetail: 'Grab any TV lounge or backyard projector setup with snacks.',
      carryItems: ['HDMI cable / adapter', 'Shared pizza box', 'Throw pillows'],
      makeItFunTips: [
        'Pitch 3 movies in 30 seconds each and take a quick 1-tap vote',
        'Do a 3-minute spoiler-laden mini critique right when credits roll',
      ],
    },
  },
  {
    id: 'curated-campus-cycling',
    title: 'Park Lawn Ultimate Frisbee & Juice Bar',
    description: 'High-energy Ultimate Frisbee pickup on the nearest open field, cooled off with fresh juice.',
    category: 'Outdoors & Travel',
    relatedInterests: ['Outdoor activities', 'Fitness', 'Sports'],
    moodTags: ['adventurous', 'energetic', 'competitive', 'sporty', 'chill'],
    estimatedBudget: 80,
    suggestedTimeSlot: 'morning',
    suitableTimeSlots: ['morning', 'evening'],
    suggestedTimeLabel: '5:30 PM',
    locationPreference: 'Public Mini-Field / Open Park Greens',
    isOffCampus: false,
    minGroupSize: 4,
    maxGroupSize: 12,
    audienceType: 'new_people',
    imageUrl: '/src/assets/images/activity_sunrise_trek_1795626481013.jpg',
    durationLabel: '60 mins',
    durationMinutes: 60,
    energyLevel: 'high',
    indoorOrOutdoor: 'outdoor',
    travelScope: 'campus_only',
    requiresTransport: false,
    requiresBooking: false,
    spontaneous: true,
    funKit: {
      ashokaSpotDetail: 'Any flat grassy lawn or neighborhood mini-field.',
      carryItems: ['175g Ultimate disc', '4 bottles or shoes as endzone cones', 'Water bottle'],
      makeItFunTips: [
        'Play Callahan-rules to 7 points with mixed teams',
        'Walk straight to the nearest fresh juice stand afterward!',
      ],
    },
  },
  {
    id: 'curated-live-gig',
    title: 'Downtown Cafe Hop & Live Indie Set',
    description: 'Explore a bustling neighborhood district for specialty coffee, street bites, and live evening sets.',
    category: 'Nightlife & Social',
    relatedInterests: ['Music', 'Parties and nightlife', 'Food'],
    moodTags: ['outgoing', 'social', 'adventurous', 'explore', 'hungry', 'romantic'],
    estimatedBudget: 500,
    suggestedTimeSlot: 'night',
    suitableTimeSlots: ['evening', 'night'],
    suggestedTimeLabel: '6:00 PM',
    locationPreference: 'Downtown Cultural District / Indie Strip',
    isOffCampus: true,
    minGroupSize: 3,
    maxGroupSize: 10,
    audienceType: 'both',
    imageUrl: '/src/assets/images/activity_campus_music_1795626479790.jpg',
    durationLabel: '3 hrs',
    durationMinutes: 180,
    energyLevel: 'medium',
    indoorOrOutdoor: 'both',
    travelScope: 'delhi_ncr',
    requiresTransport: true,
    requiresBooking: false,
    spontaneous: false,
    funKit: {
      ashokaSpotDetail: 'Head to the liveliest walkable cultural strip in your city.',
      carryItems: ['Transit card / UPI', 'Tote bag for local finds'],
      makeItFunTips: [
        'Split plates at two different spots instead of staying at one',
        'Challenge everyone to capture 1 candid street shot in your 6-slot Memories roll',
      ],
    },
  },
  {
    id: 'curated-thrift-gallery',
    title: 'Bowling Lanes & Arcade Squad Night',
    description: 'Head to a nearby entertainment plaza for bowling frames, arcade challenges, and cold coffee.',
    category: 'Gaming',
    relatedInterests: ['Gaming', 'Cafes and conversations', 'Parties and nightlife'],
    moodTags: ['outgoing', 'competitive', 'bored', 'chill', 'hungry', 'explore'],
    estimatedBudget: 450,
    suggestedTimeSlot: 'afternoon',
    suitableTimeSlots: ['afternoon', 'evening', 'night'],
    suggestedTimeLabel: '4:30 PM',
    locationPreference: 'Local Entertainment Mall / Bowling Alley',
    isOffCampus: true,
    minGroupSize: 2,
    maxGroupSize: 8,
    audienceType: 'both',
    imageUrl: '/src/assets/images/activity_cafe_boardgames_1795626480298.jpg',
    durationLabel: '90 mins',
    durationMinutes: 90,
    energyLevel: 'medium',
    indoorOrOutdoor: 'indoor',
    travelScope: 'sonipat_nearby',
    requiresTransport: true,
    requiresBooking: false,
    spontaneous: true,
    funKit: {
      ashokaSpotDetail: 'Grab a lane at the nearest bowling alley or arcade.',
      carryItems: ['Crew socks for bowling shoes', 'Quick split-bill UPI'],
      makeItFunTips: [
        'Bottom-score bowler covers cold coffees or arcade air-hockey rematch',
        'Record a celebratory spare/strike photo for the group Memories',
      ],
    },
  },
];

export type ActivityType = 'hangout' | 'sports' | 'event' | 'game_night';

export interface TriviaQuestion {
  id: string;
  topic: string;
  question: string;
  options: string[];
  correctIndex: number;
}

export const CAMPUS_TRIVIA_QUESTIONS: TriviaQuestion[] = [
  {
    id: 'q1',
    topic: 'Cafe Culture',
    question: 'Which classic Italian espresso drink tops equal parts espresso and steamed milk with a thin layer of microfoam?',
    options: ['Flat White', 'Americano', 'Cortado', 'Macchiato'],
    correctIndex: 0,
  },
  {
    id: 'q2',
    topic: 'Sports & Rec',
    question: 'In standard 5-a-side turf football, how many outfield players (excluding the keeper) play on each team?',
    options: ['3', '4', '5', '6'],
    correctIndex: 1,
  },
  {
    id: 'q3',
    topic: 'Board Games',
    question: 'In Settlers of Catan, which dice total triggers the Robber instead of producing resources?',
    options: ['2', '7', '11', '12'],
    correctIndex: 1,
  },
  {
    id: 'q4',
    topic: 'Indian Coffee & Chai',
    question: 'Which state produces the largest share of India’s specialty Arabica and Robusta coffee?',
    options: ['Kerala', 'Tamil Nadu', 'Karnataka', 'Assam'],
    correctIndex: 2,
  },
  {
    id: 'q5',
    topic: 'Music & Indie Culture',
    question: 'Which city hosts the annual NH7 Weekender music festival edition most closely associated with its origin?',
    options: ['Pune', 'Jaipur', 'Kochi', 'Chandigarh'],
    correctIndex: 0,
  },
];

export interface HotTakePrompt {
  key: string;
  category: string;
  statement: string;
}

export const HOT_TAKE_PROMPTS: HotTakePrompt[] = [
  {
    key: 'ht_murthal_midnight',
    category: 'Food',
    statement: 'A spontaneous 11 PM street food & chai run beats any planned weekend fancy dinner.',
  },
  {
    key: 'ht_turf_over_gym',
    category: 'Sports',
    statement: 'One chaotic 5-a-side turf match is better fitness than three solo gym sessions.',
  },
  {
    key: 'ht_coffee_first_date',
    category: 'Dating & Social',
    statement: 'A 30-minute neighborhood iced coffee walk is a better first date than a formal dinner.',
  },
  {
    key: 'ht_catan_friendships',
    category: 'Games',
    statement: 'Trading sheep for ore in Catan tests friendships more than group projects do.',
  },
];

export interface SocialChallengeDefinition {
  key: string;
  cadence: 'daily' | 'weekly';
  title: string;
  description: string;
  spot: string;
  category: string;
  rewardCredits: number;
}

export const SOCIAL_CHALLENGES: SocialChallengeDefinition[] = [
  {
    key: 'ch_chai_break',
    cadence: 'daily',
    title: 'Spontaneous Chai & Catch-Up',
    description: 'Invite a friend or squad member for a 20-minute chai or coffee break off-screen.',
    spot: 'Any Nearby Cafe',
    category: 'Social',
    rewardCredits: 2,
  },
  {
    key: 'ch_new_spot',
    cadence: 'daily',
    title: 'Try Something Outside Your Routine',
    description: 'Pick an activity category or spot near you that you haven’t logged this month.',
    spot: 'Any Local Spot',
    category: 'Explorer',
    rewardCredits: 3,
  },
  {
    key: 'ch_five_person_game',
    cadence: 'weekly',
    title: '5-Player Group Game Night',
    description: 'Play Mafia, Imposter, Charades, or Most Likely To with at least 5 people.',
    spot: 'Common Lounge / Play Hub',
    category: 'Games',
    rewardCredits: 4,
  },
  {
    key: 'ch_cross_batch_meet',
    cadence: 'weekly',
    title: 'Meet Someone New Nearby',
    description: 'Join an open badminton, board-game, or dining session with someone outside your usual circle.',
    spot: 'Open Table / Local Court',
    category: 'Community',
    rewardCredits: 4,
  },
  {
    key: 'ch_explore_spot',
    cadence: 'weekly',
    title: 'Neighborhood Explorer',
    description: 'Visit a new hangout spot and snap at least 1 shared memory photo with your crew.',
    spot: 'Local High Street / Park',
    category: 'Adventure',
    rewardCredits: 3,
  },
  {
    key: 'ch_teach_skill',
    cadence: 'weekly',
    title: 'Teach or Host Something',
    description: 'Host a beginner-friendly badminton rally, guitar jam, or study co-work table.',
    spot: 'Park Lawn / Cafe Table',
    category: 'Host',
    rewardCredits: 5,
  },
];


