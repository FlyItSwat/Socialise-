import { CITY_PRESETS, calculateHaversineKm } from './locationEngine.ts';

export type MeetingTravelMode = 'DRIVE' | 'TRANSIT' | 'WALK' | 'TWO_WHEELER';
export type MeetingRankingStrategy = 'fair' | 'fastest' | 'experience' | 'budget';
export type MeetingPreferenceBias = 'central' | 'near_transit' | 'near_participant' | 'easiest_transit';

export interface MeetingParticipantOrigin {
  id: string;
  name: string;
  localityLabel: string; // privacy-safe area label only (never exact street address)
  lat: number;
  lng: number;
  travelMode: MeetingTravelMode;
  maxTravelMinutes?: number;
}

export interface LocalityPresetChoice {
  key: string;
  city: string;
  locality: string;
  lat: number;
  lng: number;
}

export function makeLocalityChoiceKey(city: string, locality: string): string {
  return `${city.trim()}::${locality.trim()}`;
}

export function getAllLocalityChoices(): LocalityPresetChoice[] {
  return CITY_PRESETS.flatMap((c) =>
    c.localities.map((l) => ({
      key: makeLocalityChoiceKey(c.city, l.locality),
      city: c.city,
      locality: l.locality,
      lat: l.lat,
      lng: l.lng,
    }))
  );
}

export function filterLocalitiesByCity(city: string): LocalityPresetChoice[] {
  const all = getAllLocalityChoices();
  const normalized = city.trim().toLowerCase();
  const matches = all.filter((c) => c.city.toLowerCase() === normalized);
  return matches.length > 0 ? matches : all;
}

export function resolveLocalityChoiceKey(
  city: string,
  locality: string,
  choices: LocalityPresetChoice[] = getAllLocalityChoices()
): string {
  const normCity = city.trim().toLowerCase();
  const normLocality = locality.trim().toLowerCase();
  const exact = choices.find(
    (c) => c.city.toLowerCase() === normCity && c.locality.toLowerCase() === normLocality
  );
  if (exact) return exact.key;
  const localityOnly = choices.find((c) => c.locality.toLowerCase() === normLocality);
  if (localityOnly) return localityOnly.key;
  return makeLocalityChoiceKey(city || 'Local Area', locality || 'Current Area');
}

export function getNearbyDefaultChoices(activeLocation: {
  city: string;
  locality: string;
  lat: number;
  lng: number;
}): LocalityPresetChoice[] {
  const all = getAllLocalityChoices();
  const normLocality = activeLocation.locality.trim().toLowerCase();
  const sameCity = filterLocalitiesByCity(activeLocation.city).filter(
    (c) => c.locality.toLowerCase() !== normLocality
  );
  if (sameCity.length > 0 && sameCity.length < all.length) {
    return sameCity;
  }

  // When user is in a custom suburb/city (e.g. Panchpakhadi, Thane), pick nearest preset areas within ~75 km
  const sortedByProximity = [...all]
    .filter((c) => c.locality.toLowerCase() !== normLocality)
    .map((c) => ({
      choice: c,
      km: calculateHaversineKm(activeLocation, { lat: c.lat, lng: c.lng }),
    }))
    .sort((a, b) => a.km - b.km);

  const nearby = sortedByProximity.filter((x) => x.km <= 75).map((x) => x.choice);
  if (nearby.length > 0) return nearby;
  return sortedByProximity.slice(0, 4).map((x) => x.choice);
}

export interface MeetingHubCandidate {
  id: string;
  name: string;
  city: string;
  locality: string;
  lat: number;
  lng: number;
  transitFriendly: boolean;
  budgetFriendly: boolean;
  vibeTags: string[];
}

export interface ParticipantLegMetric {
  participantId: string;
  participantName: string;
  originLocality: string;
  travelMode: MeetingTravelMode;
  durationMinutes: number;
  distanceKm: number;
  withinCap: boolean;
  dataSource: 'osrm_free_routes' | 'estimated_fallback';
}

export interface RankedMeetingHub {
  hub: MeetingHubCandidate;
  score: number;
  strategy: MeetingRankingStrategy;
  averageMinutes: number;
  maxMinutes: number;
  minMinutes: number;
  totalMinutes: number;
  fairnessSpreadMinutes: number;
  allWithinCap: boolean;
  dataSource: 'osrm_free_routes' | 'estimated_fallback';
  summaryReason: string;
  reasons: string[];
  legs: ParticipantLegMetric[];
}

export function estimateFallbackTravelMinutes(
  distanceKm: number,
  travelMode: MeetingTravelMode
): number {
  const safeKm = Math.max(0.2, distanceKm);
  // Realistic urban road detour multiplier (~1.32x straight-line distance)
  const routeKm = safeKm * 1.32;
  switch (travelMode) {
    case 'WALK':
      return Math.max(3, Math.round((routeKm / 4.8) * 60));
    case 'TWO_WHEELER':
      return Math.max(5, Math.round((routeKm / 24) * 60 + 3));
    case 'TRANSIT':
      return Math.max(8, Math.round((routeKm / 23) * 60 + 7));
    case 'DRIVE':
    default:
      return Math.max(6, Math.round((routeKm / 21) * 60 + 4));
  }
}

export function generateCandidateHubs(
  origins: MeetingParticipantOrigin[],
  preference: MeetingPreferenceBias = 'central',
  nearParticipantId?: string | null
): MeetingHubCandidate[] {
  if (origins.length === 0) return [];

  const avgLat = origins.reduce((s, o) => s + o.lat, 0) / origins.length;
  const avgLng = origins.reduce((s, o) => s + o.lng, 0) / origins.length;

  // Gather matching city presets within ~65 km of group's center
  const candidates: MeetingHubCandidate[] = [];
  const seen = new Set<string>();

  for (const preset of CITY_PRESETS) {
    for (const loc of preset.localities) {
      const dist = calculateHaversineKm({ lat: avgLat, lng: avgLng }, { lat: loc.lat, lng: loc.lng });
      if (dist <= 65) {
        const id = `${preset.city}-${loc.locality}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
        if (!seen.has(id)) {
          seen.add(id);
          candidates.push({
            id,
            name: loc.locality,
            city: preset.city,
            locality: loc.locality,
            lat: loc.lat,
            lng: loc.lng,
            transitFriendly: loc.transitFriendly,
            budgetFriendly: loc.budgetFriendly,
            vibeTags: loc.vibeTags,
          });
        }
      }
    }
  }

  // Always include a midpoint geographic reference area if distant from presets or near a participant
  const nearTarget =
    preference === 'near_participant' && nearParticipantId
      ? origins.find((o) => o.id === nearParticipantId) ?? null
      : null;

  if (nearTarget) {
    const id = `near-${nearTarget.id}`;
    candidates.unshift({
      id,
      name: `${nearTarget.localityLabel} Hub`,
      city: 'Local Area',
      locality: nearTarget.localityLabel,
      lat: nearTarget.lat,
      lng: nearTarget.lng,
      transitFriendly: true,
      budgetFriendly: true,
      vibeTags: ['near_participant', 'easy_meet'],
    });
  }

  if (candidates.length < 3) {
    candidates.push({
      id: 'balanced-midpoint',
      name: 'Balanced Central Area',
      city: 'Central Zone',
      locality: 'Midway Zone',
      lat: Number(avgLat.toFixed(5)),
      lng: Number(avgLng.toFixed(5)),
      transitFriendly: true,
      budgetFriendly: true,
      vibeTags: ['central'],
    });
    // Also add each origin's area as fallback candidate if spread across non-preset cities
    for (const origin of origins.slice(0, 3)) {
      const oid = `area-${origin.id}`;
      if (!candidates.some((c) => c.id === oid)) {
        candidates.push({
          id: oid,
          name: `${origin.localityLabel} Area`,
          city: 'Local Area',
          locality: origin.localityLabel,
          lat: origin.lat,
          lng: origin.lng,
          transitFriendly: false,
          budgetFriendly: true,
          vibeTags: ['local_hub'],
        });
      }
    }
  }

  // Sort candidate hubs so transit-friendly come up cleanly when transit is preferred, up to 6 hubs max to keep Route Matrix snappy & quota-safe
  return candidates
    .sort((a, b) => {
      if (preference === 'near_transit' || preference === 'easiest_transit') {
        const diff = Number(b.transitFriendly) - Number(a.transitFriendly);
        if (diff !== 0) return diff;
      }
      const distA = calculateHaversineKm({ lat: avgLat, lng: avgLng }, a);
      const distB = calculateHaversineKm({ lat: avgLat, lng: avgLng }, b);
      return distA - distB;
    })
    .slice(0, 6);
}

export function scoreMeetingHubs(params: {
  origins: MeetingParticipantOrigin[];
  hubsWithLegs: Array<{
    hub: MeetingHubCandidate;
    legs: ParticipantLegMetric[];
  }>;
  strategy: MeetingRankingStrategy;
  preference: MeetingPreferenceBias;
  nearParticipantId?: string | null;
}): RankedMeetingHub[] {
  const { origins, hubsWithLegs, strategy, preference, nearParticipantId } = params;

  const ranked = hubsWithLegs.map(({ hub, legs }) => {
    const durations = legs.map((l) => l.durationMinutes);
    const minMinutes = durations.length ? Math.min(...durations) : 0;
    const maxMinutes = durations.length ? Math.max(...durations) : 0;
    const totalMinutes = durations.reduce((s, d) => s + d, 0);
    const averageMinutes = durations.length ? Math.round(totalMinutes / durations.length) : 0;
    const fairnessSpreadMinutes = Math.max(0, maxMinutes - minMinutes);
    const allWithinCap = legs.every((l) => l.withinCap);
    const hasLiveRoutes = legs.some((l) => l.dataSource === 'osrm_free_routes');
    const dataSource: 'osrm_free_routes' | 'estimated_fallback' = hasLiveRoutes ? 'osrm_free_routes' : 'estimated_fallback';

    // Score out of 100 (higher is better)
    let penalty = 0;
    let bonus = 0;

    if (strategy === 'fair') {
      // Strongly penalize spread & worst-off participant time
      penalty = fairnessSpreadMinutes * 2.1 + maxMinutes * 0.9 + averageMinutes * 0.4;
      if (fairnessSpreadMinutes <= 8 && preference !== 'near_participant') bonus += 10;
    } else if (strategy === 'fastest') {
      penalty = averageMinutes * 1.65 + maxMinutes * 0.65 + fairnessSpreadMinutes * 0.3;
    } else if (strategy === 'experience') {
      penalty = averageMinutes * 0.9 + fairnessSpreadMinutes * 0.8 + maxMinutes * 0.3;
      if (hub.vibeTags.some((t) => ['cafes', 'food', 'parks', 'games', 'art'].includes(t))) {
        bonus += 14;
      }
      if (hub.transitFriendly) bonus += 6;
    } else {
      // budget
      penalty = averageMinutes * 1.0 + fairnessSpreadMinutes * 0.7;
      if (hub.budgetFriendly) bonus += 18;
      if (hub.transitFriendly) bonus += 10;
    }

    if ((preference === 'near_transit' || preference === 'easiest_transit') && hub.transitFriendly) {
      bonus += 14;
    }
    let nearTargetReason: string | null = null;
    if (preference === 'near_participant' && nearParticipantId) {
      const targetOrigin = origins.find((o) => o.id === nearParticipantId);
      const targetLeg = legs.find((l) => l.participantId === nearParticipantId);
      if (targetOrigin && targetLeg) {
        // Prioritize minimal commute for anchored participant cleanly without saturating score at 99
        penalty = penalty * 0.25 + targetLeg.durationMinutes * 2.4;
        bonus += Math.max(0, 22 - targetLeg.durationMinutes);
        if (targetLeg.durationMinutes <= 12) bonus += 10;
        if (hub.id === `near-${nearParticipantId}`) bonus += 8;
        nearTargetReason = `Close to ${targetOrigin.name} (~${targetLeg.durationMinutes} min for them)`;
      }
    }
    if (!allWithinCap) {
      penalty += 18;
    }

    const unclampedScore = 90 + bonus - penalty;
    const rawScore = Math.max(12, Math.min(99, Math.round(unclampedScore)));

    const reasons: string[] = [];
    if (nearTargetReason) {
      reasons.push(nearTargetReason);
    } else if (fairnessSpreadMinutes <= 10 && origins.length > 1) {
      reasons.push(`Balanced travel: everyone is within ${fairnessSpreadMinutes} min of each other`);
    } else if (origins.length > 1) {
      reasons.push(`Travel range ${minMinutes}-${maxMinutes} min across ${origins.length} people`);
    }
    if (hub.transitFriendly) {
      reasons.push('Direct metro / transit access nearby');
    }
    if (hub.budgetFriendly) {
      reasons.push('Casual & budget-friendly spots around this hub');
    }
    if (!allWithinCap) {
      reasons.push('At least one travel time exceeds the preferred cap');
    }

    let summaryReason = `~${averageMinutes} min average commute`;
    if (strategy === 'fair') {
      summaryReason = `Only ${fairnessSpreadMinutes} min gap between fastest & longest trip`;
    } else if (strategy === 'fastest') {
      summaryReason = `Lowest combined commute (~${averageMinutes} min avg, max ${maxMinutes} min)`;
    } else if (strategy === 'budget') {
      summaryReason = hub.budgetFriendly
        ? `Low-cost hangout zone · ~${averageMinutes} min avg commute`
        : `Accessible hub · ~${averageMinutes} min avg commute`;
    } else if (strategy === 'experience') {
      summaryReason = `Rich social vibe (${hub.vibeTags.slice(0, 2).join(', ').replace(/_/g, ' ')}) · ~${averageMinutes} min avg`;
    }

    return {
      _unclamped: unclampedScore,
      result: {
        hub,
        score: rawScore,
        strategy,
        averageMinutes,
        maxMinutes,
        minMinutes,
        totalMinutes,
        fairnessSpreadMinutes,
        allWithinCap,
        dataSource,
        summaryReason,
        reasons,
        legs,
      },
    };
  });

  return ranked
    .sort((a, b) => b.result.score - a.result.score || b._unclamped - a._unclamped)
    .map((entry) => entry.result);
}
