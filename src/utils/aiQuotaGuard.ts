export function isRateLimitOrQuotaError(err: unknown): boolean {
  if (!err) return false;
  const anyErr = err as { status?: number; code?: number; message?: string };
  if (anyErr.status === 429 || anyErr.code === 429) return true;
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
      ? err
      : JSON.stringify(err);
  const lower = msg.toLowerCase();
  return (
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota exceeded') ||
    lower.includes('rate-limit') ||
    lower.includes('rate limit')
  );
}

export function parseRetryDelayMs(
  err: unknown,
  defaultCooldownMs = 15 * 60 * 1000
): number {
  const MIN_MS = 60 * 1000;
  const MAX_MS = 24 * 60 * 60 * 1000;
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
      ? err
      : JSON.stringify(err ?? '');

  const match = msg.match(/retryDelay["']?\s*[:=]\s*["']?(\d+(?:\.\d+)?)s/i);
  if (match && match[1]) {
    const seconds = Number(match[1]);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.min(MAX_MS, Math.max(MIN_MS, Math.round(seconds * 1000)));
    }
  }

  return Math.min(MAX_MS, Math.max(MIN_MS, defaultCooldownMs));
}

export class ModelQuotaGuard {
  private cooldownUntilByModel = new Map<string, number>();

  isOnCooldown(modelName: string, now = Date.now()): boolean {
    const until = this.cooldownUntilByModel.get(modelName);
    if (!until) return false;
    if (now >= until) {
      this.cooldownUntilByModel.delete(modelName);
      return false;
    }
    return true;
  }

  markCooldown(
    modelName: string,
    err: unknown,
    now = Date.now()
  ): { enteredCooldown: boolean; cooldownMs: number } {
    const wasOnCooldown = this.isOnCooldown(modelName, now);
    const cooldownMs = parseRetryDelayMs(err);
    const nextUntil = now + cooldownMs;
    const prevUntil = this.cooldownUntilByModel.get(modelName) ?? 0;
    if (nextUntil > prevUntil) {
      this.cooldownUntilByModel.set(modelName, nextUntil);
    }
    return { enteredCooldown: !wasOnCooldown, cooldownMs };
  }

  filterAvailableModels<T extends string>(
    candidates: readonly T[],
    now = Date.now()
  ): T[] {
    return candidates.filter((m) => !this.isOnCooldown(m, now));
  }

  isAnyModelOnCooldown(candidates: readonly string[], now = Date.now()): boolean {
    return candidates.some((m) => this.isOnCooldown(m, now));
  }

  getRetryAfterSeconds(modelName: string, now = Date.now()): number {
    const until = this.cooldownUntilByModel.get(modelName);
    if (!until || now >= until) return 0;
    return Math.ceil((until - now) / 1000);
  }
}

export class TimedLruCache<V> {
  private entries = new Map<string, { value: V; expiresAt: number }>();
  private readonly ttlMs: number;
  private readonly maxEntries: number;

  constructor(ttlMs: number, maxEntries = 80) {
    this.ttlMs = ttlMs;
    this.maxEntries = maxEntries;
  }

  get(key: string, now = Date.now()): V | undefined {
    const hit = this.entries.get(key);
    if (!hit) return undefined;
    if (now >= hit.expiresAt) {
      this.entries.delete(key);
      return undefined;
    }
    this.entries.delete(key);
    this.entries.set(key, hit);
    return hit.value;
  }

  set(key: string, value: V, now = Date.now()): void {
    if (this.entries.has(key)) {
      this.entries.delete(key);
    } else if (this.entries.size >= this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey !== undefined) {
        this.entries.delete(oldestKey);
      }
    }
    this.entries.set(key, { value, expiresAt: now + this.ttlMs });
  }
}
