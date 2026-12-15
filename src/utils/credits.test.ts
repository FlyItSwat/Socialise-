import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACTION_CREDIT_COSTS,
  buildReferralLink,
  calculateInviteCredits,
  canAffordCreditAction,
  CREDIT_PACKS,
  formatVoucherCode,
  getGroupEngineCreditCost,
  getTierDetails,
} from './credits.ts';

test('subscription tiers and low-cost student pricing behave as expected', () => {
  assert.equal(getTierDetails('free').monthlyCredits, 30);
  assert.equal(getTierDetails('plus').monthlyPriceInr, 29);
  assert.equal(getTierDetails('pro').monthlyPriceInr, 59);
  assert.equal(CREDIT_PACKS[0].priceInr, 9);
  assert.equal(getGroupEngineCreditCost('free'), 2);
  assert.equal(getGroupEngineCreditCost('plus'), 0);
  assert.equal(getGroupEngineCreditCost('pro'), 0);
  assert.equal(ACTION_CREDIT_COSTS.launch_on_campus, 2);
  assert.equal(ACTION_CREDIT_COSTS.launch_off_campus, 3);
  assert.equal(ACTION_CREDIT_COSTS.ai_concierge_chat, 0);
  assert.equal(ACTION_CREDIT_COSTS.meal_call_ring, 0);
  assert.equal(ACTION_CREDIT_COSTS.live_squad_vote, 0);
});

test('canAffordCreditAction enforces credit balance when cost > 0', () => {
  assert.equal(canAffordCreditAction(5, 2), true);
  assert.equal(canAffordCreditAction(0, 1), false);
  assert.equal(canAffordCreditAction(0, 0), true);
});

test('formatVoucherCode generates clean deterministic partner code', () => {
  const code = formatVoucherCode('SOC', 1, 7);
  assert.match(code, /^SOC-\d{4}$/);
});

test('calculateInviteCredits awards 5 credits per invited friend capped at 20', () => {
  assert.equal(calculateInviteCredits(1), 5);
  assert.equal(calculateInviteCredits(3), 15);
  assert.equal(calculateInviteCredits(0), 0);
  assert.equal(calculateInviteCredits(25), 100);
});

test('buildReferralLink creates proper clean referral query', () => {
  const link = buildReferralLink('riya_sharma');
  assert.equal(link, 'https://socialise.ashoka.edu.in/?ref=riya_sharma');
  const customLink = buildReferralLink('arjun', 'http://localhost:3000');
  assert.equal(customLink, 'http://localhost:3000/?ref=arjun');
});
