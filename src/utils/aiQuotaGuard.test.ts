import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isRateLimitOrQuotaError,
  ModelQuotaGuard,
  parseRetryDelayMs,
  TimedLruCache,
} from './aiQuotaGuard.ts';

describe('aiQuotaGuard', () => {
  it('detects 429 and RESOURCE_EXHAUSTED quota errors', () => {
    const apiErr = new Error(
      '{"error":{"code":429,"message":"You exceeded your current quota","status":"RESOURCE_EXHAUSTED","details":[{"retryDelay":"81492s"}]}}'
    );
    assert.equal(isRateLimitOrQuotaError(apiErr), true);
    assert.equal(isRateLimitOrQuotaError({ status: 429 }), true);
    assert.equal(isRateLimitOrQuotaError(new Error('Network timeout')), false);
  });

  it('parses retryDelay seconds from ApiError messages and bounds cleanly', () => {
    const apiErr = new Error(
      '{"error":{"code":429,"status":"RESOURCE_EXHAUSTED","details":[{"@type":"type.googleapis.com/google.rpc.RetryInfo","retryDelay":"81492s"}]}}'
    );
    assert.equal(parseRetryDelayMs(apiErr), 81492 * 1000);
    assert.equal(parseRetryDelayMs(new Error('retryDelay":"12s"')), 60_000);
    assert.equal(parseRetryDelayMs(new Error('429 plain limit')), 15 * 60 * 1000);
  });

  it('tracks per-model cooldowns, logs entry transition once, and expires cleanly', () => {
    const guard = new ModelQuotaGuard();
    const t0 = 1_000_000;

    assert.deepEqual(
      guard.filterAvailableModels(['gemini-3.1-flash-lite', 'gemini-4-hydrogen'], t0),
      ['gemini-3.1-flash-lite', 'gemini-4-hydrogen']
    );

    const first = guard.markCooldown(
      'gemini-4-hydrogen',
      new Error('{"retryDelay":"120s"}'),
      t0
    );
    assert.equal(first.enteredCooldown, true);
    assert.equal(first.cooldownMs, 120_000);

    const duplicate = guard.markCooldown(
      'gemini-4-hydrogen',
      new Error('{"retryDelay":"120s"}'),
      t0 + 5_000
    );
    assert.equal(duplicate.enteredCooldown, false);

    assert.deepEqual(
      guard.filterAvailableModels(
        ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'],
        t0 + 10_000
      ),
      ['gemini-3.1-flash-lite']
    );
    assert.equal(guard.getRetryAfterSeconds('gemini-4-hydrogen', t0 + 10_000), 115);

    // After cooldown ends
    assert.deepEqual(
      guard.filterAvailableModels(
        ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'],
        t0 + 125_001
      ),
      ['gemini-3.1-flash-lite', 'gemini-4-hydrogen']
    );
  });

  it('evicts oldest entry on capacity and expires after TTL in TimedLruCache', () => {
    const cache = new TimedLruCache<string>(10_000, 2);
    const t0 = 5_000;
    cache.set('a', 'val-a', t0);
    cache.set('b', 'val-b', t0 + 10);
    assert.equal(cache.get('a', t0 + 20), 'val-a');
    cache.set('c', 'val-c', t0 + 30);

    // 'b' should be evicted because 'a' was accessed more recently
    assert.equal(cache.get('b', t0 + 40), undefined);
    assert.equal(cache.get('a', t0 + 40), 'val-a');
    assert.equal(cache.get('c', t0 + 40), 'val-c');

    // TTL expiration
    assert.equal(cache.get('c', t0 + 10_030), undefined);
  });
});
