import type { ConnectionCandidate } from '../types.ts';

export function getAcceptedFriendIdSet(
  connections: ReadonlyArray<Pick<ConnectionCandidate, 'id' | 'connectionStatus'>>
): Set<number> {
  const ids = new Set<number>();
  for (const candidate of connections) {
    if (candidate && candidate.connectionStatus === 'connected' && Number.isFinite(candidate.id)) {
      ids.add(Number(candidate.id));
    }
  }
  return ids;
}

export function filterToAcceptedFriends<T extends { id: number }>(
  items: ReadonlyArray<T>,
  acceptedFriendIds: ReadonlySet<number>,
  excludeIds?: ReadonlySet<number>
): T[] {
  return items.filter((item) => {
    if (!item || !Number.isFinite(item.id)) return false;
    if (excludeIds?.has(item.id)) return false;
    return acceptedFriendIds.has(item.id);
  });
}

export function partitionFriendOnlySelection(
  requestedIds: ReadonlyArray<number>,
  acceptedFriendIds: ReadonlySet<number>,
  selfUserId?: number
): { allowedIds: number[]; rejectedIds: number[] } {
  const seen = new Set<number>();
  const allowedIds: number[] = [];
  const rejectedIds: number[] = [];

  for (const rawId of requestedIds) {
    const num = Number(rawId);
    if (!Number.isInteger(num) || num <= 0) continue;
    if (selfUserId && num === selfUserId) continue;
    if (seen.has(num)) continue;
    seen.add(num);

    if (acceptedFriendIds.has(num)) {
      allowedIds.push(num);
    } else {
      rejectedIds.push(num);
    }
  }

  return { allowedIds, rejectedIds };
}
