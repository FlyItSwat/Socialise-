const dhabaImg = new URL('../assets/images/activity_food_dhaba_1795626478366.jpg', import.meta.url).href;
const turfImg = new URL('../assets/images/activity_football_turf_1795626479117.jpg', import.meta.url).href;
const cafeBoardgamesImg = new URL('../assets/images/activity_cafe_boardgames_1795626480298.jpg', import.meta.url).href;
const musicLawnImg = new URL('../assets/images/activity_campus_music_1795626479790.jpg', import.meta.url).href;
const sunriseTrekImg = new URL('../assets/images/activity_sunrise_trek_1795626481013.jpg', import.meta.url).href;
const campusLawnImg = new URL('../assets/images/ashoka_campus_lawn_1795778715106.jpg', import.meta.url).href;
const arcadeNightImg = new URL('../assets/images/bowling_arcade_night_1795778716566.jpg', import.meta.url).href;
const delhiStreetImg = new URL('../assets/images/delhi_street_explore_1795778716382.jpg', import.meta.url).href;
const icedCoffeeImg = new URL('../assets/images/iced_coffee_pour_1795778716017.jpg', import.meta.url).href;
const gamesArcadeImg = new URL('../assets/images/games_night_arcade_1795780159674.jpg', import.meta.url).href;
const cpColonnadeImg = new URL('../assets/images/place_connaught_place_colonade_1797248539998.jpg', import.meta.url).href;
const indiranagarCafeImg = new URL('../assets/images/place_indiranagar_cafe_lane_1797248540735.jpg', import.meta.url).href;
const lodhiGardenImg = new URL('../assets/images/place_lodhi_gardens_arch_1797248539998.jpg', import.meta.url).href;
const khanMarketImg = new URL('../assets/images/place_khan_market_booklane_1797248540343.jpg', import.meta.url).href;
const murthalDhabaImg = new URL('../assets/images/place_murthal_night_dhaba_1797248541684.jpg', import.meta.url).href;
const rooftopTurfImg = new URL('../assets/images/place_rooftop_turf_social_1797248541147.jpg', import.meta.url).href;

const ASSET_PATH_MAP: Record<string, string> = {
  '/src/assets/images/activity_food_dhaba_1795626478366.jpg': dhabaImg,
  '/src/assets/images/activity_football_turf_1795626479117.jpg': turfImg,
  '/src/assets/images/activity_cafe_boardgames_1795626480298.jpg': cafeBoardgamesImg,
  '/src/assets/images/activity_campus_music_1795626479790.jpg': musicLawnImg,
  '/src/assets/images/activity_sunrise_trek_1795626481013.jpg': sunriseTrekImg,
  '/src/assets/images/ashoka_campus_lawn_1795778715106.jpg': campusLawnImg,
  '/src/assets/images/bowling_arcade_night_1795778716566.jpg': arcadeNightImg,
  '/src/assets/images/delhi_street_explore_1795778716382.jpg': delhiStreetImg,
  '/src/assets/images/iced_coffee_pour_1795778716017.jpg': icedCoffeeImg,
  '/src/assets/images/games_night_arcade_1795780159674.jpg': gamesArcadeImg,
  '/src/assets/images/place_connaught_place_colonade_1797248539998.jpg': cpColonnadeImg,
  '/src/assets/images/place_indiranagar_cafe_lane_1797248540735.jpg': indiranagarCafeImg,
  '/src/assets/images/place_lodhi_gardens_arch_1797248539998.jpg': lodhiGardenImg,
  '/src/assets/images/place_khan_market_booklane_1797248540343.jpg': khanMarketImg,
  '/src/assets/images/place_murthal_night_dhaba_1797248541684.jpg': murthalDhabaImg,
  '/src/assets/images/place_rooftop_turf_social_1797248541147.jpg': rooftopTurfImg,
};

const GENERIC_CATEGORY_PATHS = new Set<string>([
  '/src/assets/images/activity_food_dhaba_1795626478366.jpg',
  '/src/assets/images/activity_football_turf_1795626479117.jpg',
  '/src/assets/images/activity_cafe_boardgames_1795626480298.jpg',
  '/src/assets/images/activity_campus_music_1795626479790.jpg',
  '/src/assets/images/activity_sunrise_trek_1795626481013.jpg',
  '/src/assets/images/iced_coffee_pour_1795778716017.jpg',
]);

const CATEGORY_FALLBACK_MAP: Record<string, string> = {
  Food: murthalDhabaImg,
  Sports: rooftopTurfImg,
  Cafes: indiranagarCafeImg,
  'Music & Arts': khanMarketImg,
  Movies: musicLawnImg,
  'Outdoors & Travel': lodhiGardenImg,
  Gaming: arcadeNightImg,
  'Nightlife & Social': cpColonnadeImg,
};

const CATEGORY_IMAGE_POOLS: Record<string, string[]> = {
  Food: [murthalDhabaImg, dhabaImg, delhiStreetImg, cpColonnadeImg],
  Sports: [rooftopTurfImg, turfImg, arcadeNightImg, campusLawnImg],
  Cafes: [indiranagarCafeImg, icedCoffeeImg, khanMarketImg, cafeBoardgamesImg],
  'Music & Arts': [khanMarketImg, musicLawnImg, cpColonnadeImg, campusLawnImg],
  Movies: [arcadeNightImg, musicLawnImg, khanMarketImg],
  'Outdoors & Travel': [lodhiGardenImg, sunriseTrekImg, campusLawnImg, cpColonnadeImg],
  Gaming: [arcadeNightImg, gamesArcadeImg, cafeBoardgamesImg, rooftopTurfImg],
  'Nightlife & Social': [cpColonnadeImg, khanMarketImg, murthalDhabaImg, rooftopTurfImg],
};

const PLACE_KEYWORD_MATCHERS: Array<{ pattern: RegExp; image: string }> = [
  { pattern: /\b(connaught|janpath|outer circle|inner circle|palika|bengali market|india gate|cp)\b/i, image: cpColonnadeImg },
  { pattern: /\b(lodhi|lodi|sunder nursery|humayun|mehrauli|tomb|garden|park|lake|cubbon|lalbagh|sanctuary|botanical)\b/i, image: lodhiGardenImg },
  { pattern: /\b(khan market|church street|bookshop|bookstore|vinyl|gallery|museum|espresso lane|bahrisons|blossoms)\b/i, image: khanMarketImg },
  { pattern: /\b(indiranagar|koramangala|100ft|12th main|hsr|jayanagar|bandra|pali|courtyard|roastery|third wave|araku|blue tokai|subko)\b/i, image: indiranagarCafeImg },
  { pattern: /\b(murthal|amrik|sukhdev|highway|dhaba|kulhad|paratha|chandni|old delhi|chaat|street food|karim|chai)\b/i, image: murthalDhabaImg },
  { pattern: /\b(rooftop|terrace|turf|futsal|football|cricket|badminton|padel|pickleball|sports complex)\b/i, image: rooftopTurfImg },
  { pattern: /\b(bowling|arcade|laser|vr|pool|snooker|billiards|karting|go-kart|smash|smaaash)\b/i, image: arcadeNightImg },
  { pattern: /\b(board game|chess|uno|trivia|dice|tabletop|quiz)\b/i, image: cafeBoardgamesImg },
  { pattern: /\b(music|gig|karaoke|jazz|comedy|open mic|concert|jam|amphitheatre|auditorium)\b/i, image: musicLawnImg },
  { pattern: /\b(trek|trail|ridge|hike|sunrise|cycling|fort|rock|waterfall)\b/i, image: sunriseTrekImg },
  { pattern: /\b(iced coffee|cold brew|matcha|croissant|gelato|ice cream|bakery|patisserie|brew)\b/i, image: icedCoffeeImg },
  { pattern: /\b(hauz khas|majnu|bazaar|market|heritage|lane|walk|promenade)\b/i, image: delhiStreetImg },
];

function deterministicHash(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function getCategoryFallbackImage(category?: string, placeContext?: string): string {
  const ctx = (placeContext || '').trim();
  if (ctx) {
    for (const matcher of PLACE_KEYWORD_MATCHERS) {
      if (matcher.pattern.test(ctx)) {
        return matcher.image;
      }
    }
    const pool = CATEGORY_IMAGE_POOLS[category || ''] || CATEGORY_IMAGE_POOLS.Cafes;
    if (pool && pool.length > 0) {
      return pool[deterministicHash(ctx) % pool.length];
    }
  }
  return CATEGORY_FALLBACK_MAP[category || 'Food'] || cpColonnadeImg;
}

export function resolveSpotImageUrl(
  imageUrl?: string | null,
  category?: string,
  placeContext?: string
): string {
  const trimmed = (imageUrl || '').trim();
  if (trimmed) {
    // Authentic fetched remote/API photos take highest priority
    if (/^(https?:\/\/|data:|\/api\/places\/photo)/i.test(trimmed)) {
      return trimmed;
    }
    // If imageUrl is only a generic category fallback path and we have place context, pick an authentic place/landmark photo
    if (placeContext && placeContext.trim() && GENERIC_CATEGORY_PATHS.has(trimmed)) {
      return getCategoryFallbackImage(category, placeContext);
    }
    if (ASSET_PATH_MAP[trimmed]) {
      return ASSET_PATH_MAP[trimmed];
    }
    if (trimmed.startsWith('/')) {
      return trimmed;
    }
  }
  return getCategoryFallbackImage(category, placeContext);
}
