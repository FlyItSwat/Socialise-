const UNAPPEALING_OSM_PATTERN =
  /\b(mental\s+hospital|hospital|clinic|nursing\s+home|cemetery|crematorium|graveyard|mortuary|morgue|landfill|slaughterhouse|garbage|sewage|dump|jail|prison|police\s+station|ward\s+\d+|taluk|subdivision|district|constituency|assembly|tehsil|vidhan|lok\s+sabha|municipal|high\s+school|primary\s+school|convent\s+school|junior\s+college|railway\s+station|metro\s+station)\b/i;

const VENUE_NOUN_PATTERN =
  /\b(cafe|coffee|tea|chai|bakery|bistro|restaurant|kitchen|dhaba|dining|eatery|bar|pub|lounge|grill|pizza|burger|ice\s*cream|sweets|hotel|mall|plaza|arcade|bowling|turf|arena|stadium|club|park|garden|lake|talao|fort|beach|museum|gallery|temple|mandir|church|market|bazaar|theatre|theater|cinema|plex|house|hub|corner|studio|roasters|bookshop|bookstore)\b/i;

const BARE_GENERIC_NAMES = new Set([
  'cafe',
  'coffee',
  'restaurant',
  'park',
  'garden',
  'bakery',
  'hotel',
  'shop',
  'bar',
  'pub',
  'mall',
  'cinema',
  'market',
  'unknown',
  'food',
  'ground',
  'playground',
  'temple',
  'store',
]);

export function isCleanRealVenueName(rawName: string, areaName?: string, cityName?: string): boolean {
  const trimmed = (rawName || '').trim();
  if (trimmed.length < 3) return false;
  // Reject bare plot/building numbers (e.g. "2614") or numbers paired with a generic word ("1311 Restaurant")
  if (!/[a-zA-Z]{2,}/.test(trimmed)) return false;
  const lower = trimmed.toLowerCase();
  if (/^\d+\s+(cafe|coffee|tea|chai|bakery|restaurant|dining|shop|store|hotel|park|hub|spot)\b/i.test(lower)) {
    return false;
  }
  if (BARE_GENERIC_NAMES.has(lower)) return false;
  if (UNAPPEALING_OSM_PATTERN.test(lower)) return false;
  if (areaName && lower === areaName.trim().toLowerCase()) return false;
  if (cityName && lower === cityName.trim().toLowerCase()) return false;
  // Reject bare "Locality, City" patterns (e.g. "Chandanwadi, Thane" or "Khopat, Thane") when no venue noun is present
  if (trimmed.includes(',') && !VENUE_NOUN_PATTERN.test(lower)) {
    return false;
  }
  return true;
}

export function normalizeVenueKey(name: string): string {
  const norm = (name || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (norm === 'ccd') return 'cafe coffee day';
  return norm;
}

export function dedupeVenues<T extends { name: string; lat?: number | null; lng?: number | null }>(
  items: T[],
  areaName?: string,
  cityName?: string
): T[] {
  const accepted: T[] = [];
  const seenKeys = new Set<string>();

  for (const item of items) {
    if (!isCleanRealVenueName(item.name, areaName, cityName)) continue;
    const norm = normalizeVenueKey(item.name);
    if (!norm || seenKeys.has(norm)) continue;

    // Also skip near-duplicate variants within 45 meters with overlapping token prefix
    const tooCloseDuplicate = accepted.some((existing) => {
      const existingNorm = normalizeVenueKey(existing.name);
      if (existingNorm === norm) return true;
      const sharePrefix =
        existingNorm.length >= 6 &&
        norm.length >= 6 &&
        (existingNorm.includes(norm) || norm.includes(existingNorm));
      if (
        sharePrefix &&
        typeof existing.lat === 'number' &&
        typeof existing.lng === 'number' &&
        typeof item.lat === 'number' &&
        typeof item.lng === 'number'
      ) {
        const dLat = Math.abs(existing.lat - item.lat);
        const dLng = Math.abs(existing.lng - item.lng);
        return dLat < 0.0005 && dLng < 0.0005;
      }
      return sharePrefix;
    });

    if (tooCloseDuplicate) continue;
    seenKeys.add(norm);
    accepted.push(item);
  }

  return accepted;
}

function getUserNameTokens(rawName: string): string[] {
  return (rawName || '')
    .replace(/\([^)]*\)/g, ' ')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function getCanonicalPersonSignature(rawName: string): string {
  const tokens = getUserNameTokens(rawName);
  if (tokens.length === 0) return '';
  if (tokens.length === 1) return tokens[0];
  return `${tokens[0]}|${tokens[tokens.length - 1]}`;
}

export interface DedupeUserLike {
  id: number;
  name: string;
  username?: string | null;
  avatarUrl?: string | null;
  isFriend?: boolean;
  connectionStatus?: string | null;
  currentActivity?: unknown;
  liveActivityId?: number | null;
  isDemo?: boolean;
}

function computeUserRichnessScore(u: DedupeUserLike): number {
  let score = 0;
  if (u.connectionStatus === 'connected' || u.isFriend) score += 100;
  if (u.connectionStatus === 'pending_received' || u.connectionStatus === 'pending_sent') score += 40;
  if (u.currentActivity || u.liveActivityId) score += 25;
  if (u.avatarUrl) score += 10;
  if (u.isDemo === false) score += 4;
  // Prefer cleaner display names without ALL CAPS or "(Founder)" noise
  const hasParen = /\([^)]*\)/.test(u.name || '');
  const isAllCaps = (u.name || '') === (u.name || '').toUpperCase() && /[A-Z]/.test(u.name || '');
  if (!hasParen) score += 6;
  if (!isAllCaps) score += 6;
  // Strongly prefer full names (e.g. "Shaunak Rohan Padhye" / "Rhea Sen") over bare mononyms ("Shaunak")
  const tokLen = getUserNameTokens(u.name).length;
  if (tokLen >= 2) score += 14;
  return score;
}

/**
 * Deduplicates duplicate accounts representing the same person across the site
 * (e.g. multiple "Rhea Sen" rows or mononym + full-name variants like "Shaunak" / "Shaunak Padhye (Founder)" / "Shaunak Rohan Padhye"),
 * preserving the highest-priority / connected profile without colliding distinct people who happen to share a first name.
 */
export function dedupePeopleList<T extends DedupeUserLike>(usersList: T[]): T[] {
  // Pre-collect all multi-token signatures per first name so mononyms collapse regardless of arrival order
  const fullSigsByFirstToken = new Map<string, Set<string>>();
  const connectedFirstTokens = new Set<string>();
  for (const u of usersList) {
    const tokens = getUserNameTokens(u.name);
    const sig = getCanonicalPersonSignature(u.name);
    if (tokens[0] && (u.isFriend || u.connectionStatus === 'connected')) {
      connectedFirstTokens.add(tokens[0]);
    }
    if (tokens.length >= 2 && sig && tokens[0]) {
      const set = fullSigsByFirstToken.get(tokens[0]) ?? new Set<string>();
      set.add(sig);
      fullSigsByFirstToken.set(tokens[0], set);
    }
  }

  const sorted = [...usersList].sort(
    (a, b) => computeUserRichnessScore(b) - computeUserRichnessScore(a) || a.id - b.id
  );

  const kept: T[] = [];
  const seenIds = new Set<number>();
  const seenSignatures = new Set<string>();
  const seenUsernames = new Set<string>();

  for (const item of sorted) {
    if (seenIds.has(item.id)) continue;
    const tokens = getUserNameTokens(item.name);
    const sig = getCanonicalPersonSignature(item.name);
    const cleanUsername = (item.username || '').toLowerCase().replace(/\d+$/, '');

    if (sig && seenSignatures.has(sig)) continue;
    // Skip mononym ("Shaunak") whenever a full-name person with that first name exists
    if (tokens.length === 1 && tokens[0]) {
      const existingFullSigs = fullSigsByFirstToken.get(tokens[0]);
      if (existingFullSigs && existingFullSigs.size >= 1) {
        continue;
      }
    }
    if (cleanUsername && seenUsernames.has(`${tokens[0] || ''}:${cleanUsername}`)) {
      continue;
    }

    seenIds.add(item.id);
    if (sig) {
      seenSignatures.add(sig);
    }
    if (cleanUsername) {
      seenUsernames.add(`${tokens[0] || ''}:${cleanUsername}`);
    }
    kept.push(
      tokens.length >= 2 && tokens[0] && connectedFirstTokens.has(tokens[0]) && !item.isFriend && (fullSigsByFirstToken.get(tokens[0])?.size ?? 0) === 1
        ? { ...item, isFriend: true, connectionStatus: item.connectionStatus || 'connected' }
        : item
    );
  }

  return kept;
}

export function dedupeByNormalizedKey<T>(items: T[], getKey: (item: T) => string): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of items) {
    const key = getKey(item).trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}
