export type LocationSource = 'manual' | 'preset' | 'gps' | 'map_pin' | 'search';

export interface ActiveLocation {
  city: string;
  locality: string;
  label: string;
  lat: number;
  lng: number;
  source: LocationSource;
  placeId?: string | null;
  countryCode?: string;
}

export interface SavedLocationItem extends ActiveLocation {
  id: string;
  tag: 'Campus' | 'Home' | 'Hangout' | 'Custom';
  isDefault?: boolean;
  savedAt: string;
}

export interface CityPreset {
  city: string;
  regionLabel: string;
  center: { lat: number; lng: number };
  localities: Array<{
    locality: string;
    label: string;
    lat: number;
    lng: number;
    transitFriendly: boolean;
    budgetFriendly: boolean;
    vibeTags: string[];
  }>;
}

export const CITY_PRESETS: CityPreset[] = [
  {
    city: 'Delhi NCR',
    regionLabel: 'Delhi · Gurugram · Noida',
    center: { lat: 28.6139, lng: 77.209 },
    localities: [
      {
        locality: 'Connaught Place',
        label: 'Connaught Place (CP), New Delhi',
        lat: 28.6315,
        lng: 77.2167,
        transitFriendly: true,
        budgetFriendly: false,
        vibeTags: ['cafes', 'central', 'shopping', 'metro_hub'],
      },
      {
        locality: 'Hauz Khas',
        label: 'Hauz Khas Village & SDA, South Delhi',
        lat: 28.5494,
        lng: 77.2001,
        transitFriendly: true,
        budgetFriendly: true,
        vibeTags: ['parks', 'cafes', 'art', 'music'],
      },
      {
        locality: 'Khan Market',
        label: 'Khan Market, Central Delhi',
        lat: 28.6001,
        lng: 77.227,
        transitFriendly: true,
        budgetFriendly: false,
        vibeTags: ['food', 'bookstores', 'quiet_cafes'],
      },
      {
        locality: 'North Campus (Hudson Lane)',
        label: 'Hudson Lane & Kamla Nagar, North Delhi',
        lat: 28.6952,
        lng: 77.2063,
        transitFriendly: true,
        budgetFriendly: true,
        vibeTags: ['student_hub', 'budget_food', 'street_food'],
      },
      {
        locality: 'CyberHub, Gurugram',
        label: 'DLF CyberHub, Gurugram',
        lat: 28.495,
        lng: 77.0895,
        transitFriendly: true,
        budgetFriendly: false,
        vibeTags: ['dining', 'bowling', 'evening'],
      },
      {
        locality: 'Majnu Ka Tilla',
        label: 'Majnu Ka Tilla, North Delhi',
        lat: 28.7024,
        lng: 77.2273,
        transitFriendly: true,
        budgetFriendly: true,
        vibeTags: ['cafes', 'riverside', 'budget_food'],
      },
    ],
  },
  {
    city: 'Mumbai',
    regionLabel: 'Mumbai Metropolitan Region',
    center: { lat: 19.076, lng: 72.8777 },
    localities: [
      {
        locality: 'Bandra West',
        label: 'Bandra West (Chapel Road & Carter Road)',
        lat: 19.0596,
        lng: 72.8295,
        transitFriendly: true,
        budgetFriendly: false,
        vibeTags: ['cafes', 'seaside', 'walk'],
      },
      {
        locality: 'Lower Parel',
        label: 'Lower Parel (Kamala Mills & High Street)',
        lat: 19.0005,
        lng: 72.8277,
        transitFriendly: true,
        budgetFriendly: false,
        vibeTags: ['games', 'food', 'central'],
      },
      {
        locality: 'Dadar West',
        label: 'Dadar West & Shivaji Park',
        lat: 19.0213,
        lng: 72.8424,
        transitFriendly: true,
        budgetFriendly: true,
        vibeTags: ['rail_hub', 'budget_food', 'parks'],
      },
      {
        locality: 'Powai',
        label: 'Powai Lake & Hiranandani',
        lat: 19.1176,
        lng: 72.906,
        transitFriendly: false,
        budgetFriendly: true,
        vibeTags: ['campus', 'lakeside', 'cafes'],
      },
      {
        locality: 'Colaba',
        label: 'Colaba & Fort, South Mumbai',
        lat: 18.922,
        lng: 72.8347,
        transitFriendly: true,
        budgetFriendly: false,
        vibeTags: ['culture', 'heritage', 'cafes'],
      },
    ],
  },
  {
    city: 'Bengaluru',
    regionLabel: 'Bengaluru Urban',
    center: { lat: 12.9716, lng: 77.5946 },
    localities: [
      {
        locality: 'Indiranagar',
        label: '100 Feet Road, Indiranagar',
        lat: 12.9784,
        lng: 77.6408,
        transitFriendly: true,
        budgetFriendly: false,
        vibeTags: ['cafes', 'boardgames', 'metro_hub'],
      },
      {
        locality: 'Koramangala',
        label: '4th Block, Koramangala',
        lat: 12.9352,
        lng: 77.6245,
        transitFriendly: false,
        budgetFriendly: true,
        vibeTags: ['student_hub', 'food', 'games'],
      },
      {
        locality: 'Church Street / MG Road',
        label: 'Church Street & Cubbon Park',
        lat: 12.9756,
        lng: 77.6046,
        transitFriendly: true,
        budgetFriendly: true,
        vibeTags: ['central', 'parks', 'bookstores', 'metro_hub'],
      },
      {
        locality: 'Jayanagar',
        label: '4th Block, Jayanagar',
        lat: 12.9299,
        lng: 77.5848,
        transitFriendly: true,
        budgetFriendly: true,
        vibeTags: ['budget_food', 'parks', 'quiet'],
      },
    ],
  },
  {
    city: 'Jaipur',
    regionLabel: 'Jaipur Pink City & South',
    center: { lat: 26.9124, lng: 75.7873 },
    localities: [
      {
        locality: 'C-Scheme',
        label: 'C-Scheme, Jaipur',
        lat: 26.9065,
        lng: 75.7985,
        transitFriendly: true,
        budgetFriendly: true,
        vibeTags: ['cafes', 'central', 'food'],
      },
      {
        locality: 'MI Road & Badi Chaupar',
        label: 'MI Road & Old City Heritage',
        lat: 26.9196,
        lng: 75.8165,
        transitFriendly: true,
        budgetFriendly: true,
        vibeTags: ['heritage', 'metro_hub', 'street_food'],
      },
      {
        locality: 'Malviya Nagar',
        label: 'Malviya Nagar & Jawahar Circle',
        lat: 26.8549,
        lng: 75.8243,
        transitFriendly: false,
        budgetFriendly: true,
        vibeTags: ['parks', 'hangout', 'budget_food'],
      },
    ],
  },
  {
    city: 'Pune',
    regionLabel: 'Pune Metro',
    center: { lat: 18.5204, lng: 73.8567 },
    localities: [
      {
        locality: 'FC Road & Shivajinagar',
        label: 'Fergusson College Road, Pune',
        lat: 18.5236,
        lng: 73.8415,
        transitFriendly: true,
        budgetFriendly: true,
        vibeTags: ['student_hub', 'budget_food', 'metro_hub'],
      },
      {
        locality: 'Koregaon Park',
        label: 'Koregaon Park (KP), Pune',
        lat: 18.5362,
        lng: 73.8939,
        transitFriendly: false,
        budgetFriendly: false,
        vibeTags: ['cafes', 'parks', 'music'],
      },
    ],
  },
];

export function calculateHaversineKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number }
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function formatDistanceLabel(distanceKm: number): string {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) return '';
  if (distanceKm < 1) {
    return `${Math.max(50, Math.round(distanceKm * 1000 / 10) * 10)} m`;
  }
  return `${distanceKm.toFixed(1)} km`;
}

export function resolveDefaultUserLocation(params: {
  locationCity?: string | null;
  locationLocality?: string | null;
  locationLabel?: string | null;
  locationLat?: number | null;
  locationLng?: number | null;
  locationSource?: string | null;
  universityName?: string | null;
}): ActiveLocation {
  if (
    typeof params.locationLat === 'number' &&
    typeof params.locationLng === 'number' &&
    Number.isFinite(params.locationLat) &&
    Number.isFinite(params.locationLng) &&
    params.locationCity
  ) {
    return {
      city: params.locationCity,
      locality: params.locationLocality || params.locationCity,
      label: params.locationLabel || `${params.locationLocality || params.locationCity}, ${params.locationCity}`,
      lat: params.locationLat,
      lng: params.locationLng,
      source: (params.locationSource as LocationSource) || 'preset',
      countryCode: 'IN',
    };
  }

  const cp = CITY_PRESETS[0].localities[0];
  return {
    city: 'Delhi NCR',
    locality: cp.locality,
    label: cp.label,
    lat: cp.lat,
    lng: cp.lng,
    source: 'preset',
    countryCode: 'IN',
  };
}

export function maskExactLocationLabel(
  location: Pick<ActiveLocation, 'city' | 'locality' | 'label'>,
  hideExactLocation: boolean
): string {
  if (!hideExactLocation) return location.label || `${location.locality}, ${location.city}`;
  if (location.locality && location.city && location.locality !== location.city) {
    return `${location.locality}, ${location.city}`;
  }
  return location.city || location.locality;
}

export function findCityPreset(cityName: string): CityPreset | null {
  const normalized = cityName.trim().toLowerCase();
  return (
    CITY_PRESETS.find(
      (c) =>
        c.city.toLowerCase() === normalized ||
        normalized.includes(c.city.toLowerCase()) ||
        c.localities.some((l) => l.locality.toLowerCase() === normalized)
    ) ?? null
  );
}

export function matchPresetLocalities(query: string): Array<ActiveLocation & { regionLabel: string }> {
  const q = query.trim().toLowerCase();
  const out: Array<ActiveLocation & { regionLabel: string }> = [];
  for (const preset of CITY_PRESETS) {
    for (const loc of preset.localities) {
      const hay = `${preset.city} ${preset.regionLabel} ${loc.locality} ${loc.label} ${loc.vibeTags.join(' ')}`.toLowerCase();
      if (!q || hay.includes(q)) {
        out.push({
          city: preset.city,
          locality: loc.locality,
          label: loc.label,
          lat: loc.lat,
          lng: loc.lng,
          source: 'preset',
          countryCode: 'IN',
          regionLabel: preset.regionLabel,
        });
      }
    }
  }
  return out;
}

export function upsertSavedLocations(
  existing: SavedLocationItem[],
  candidate: Omit<SavedLocationItem, 'id' | 'savedAt'> & { id?: string }
): SavedLocationItem[] {
  const cleanLabel = candidate.label.trim();
  const nowIso = new Date().toISOString();
  const matchedExisting = existing.find(
    (item) =>
      (candidate.id && item.id === candidate.id) ||
      (item.locality.toLowerCase() === candidate.locality.toLowerCase() &&
        item.city.toLowerCase() === candidate.city.toLowerCase())
  );

  const nextId =
    matchedExisting?.id ||
    candidate.id ||
    `loc-${candidate.locality.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`;

  const nextItem: SavedLocationItem = {
    ...candidate,
    label: cleanLabel || `${candidate.locality}, ${candidate.city}`,
    id: nextId,
    savedAt: nowIso,
  };

  const filtered = existing.filter((item) => item.id !== nextId);
  const merged = [nextItem, ...filtered].slice(0, 8);
  if (nextItem.isDefault) {
    return merged.map((item) => ({ ...item, isDefault: item.id === nextId }));
  }
  return merged;
}

export function formatWeatherConditionLabel(weatherCode: number): {
  label: string;
  isRainOrStorm: boolean;
  isHotOutdoor: boolean;
} {
  if (weatherCode === 0) return { label: 'Clear sky', isRainOrStorm: false, isHotOutdoor: false };
  if (weatherCode >= 1 && weatherCode <= 3) return { label: 'Partly cloudy', isRainOrStorm: false, isHotOutdoor: false };
  if (weatherCode >= 45 && weatherCode <= 48) return { label: 'Misty / foggy', isRainOrStorm: false, isHotOutdoor: false };
  if (weatherCode >= 51 && weatherCode <= 67) return { label: 'Rainy', isRainOrStorm: true, isHotOutdoor: false };
  if (weatherCode >= 71 && weatherCode <= 77) return { label: 'Snowy / cold', isRainOrStorm: true, isHotOutdoor: false };
  if (weatherCode >= 80 && weatherCode <= 99) return { label: 'Showers / storms', isRainOrStorm: true, isHotOutdoor: false };
  return { label: 'Mild conditions', isRainOrStorm: false, isHotOutdoor: false };
}
