import type { AdaptiveRecommendationCard } from '../types.ts';

export type HorizontalSwipeAction = 'dismiss_left' | 'mark_read_right' | null;

export function shouldCommitSwipeDismiss(
  deltaX: number,
  velocityPxPerMs = 0,
  thresholdPx = 95
): boolean {
  const absDelta = Math.abs(deltaX);
  const absVelocity = Math.abs(velocityPxPerMs);
  return absDelta >= thresholdPx || (absDelta >= 48 && absVelocity >= 0.55);
}

export function getHorizontalSwipeIntent(
  deltaX: number,
  velocityPxPerMs = 0,
  thresholdPx = 90
): HorizontalSwipeAction {
  if (!shouldCommitSwipeDismiss(deltaX, velocityPxPerMs, thresholdPx)) {
    return null;
  }
  return deltaX < 0 ? 'dismiss_left' : 'mark_read_right';
}

export function clampSwipeOffset(deltaX: number, maxPx = 220): number {
  if (!Number.isFinite(deltaX)) return 0;
  return Math.max(-maxPx, Math.min(maxPx, deltaX));
}

export function formatExperienceShareText(
  card: Partial<AdaptiveRecommendationCard> & Pick<AdaptiveRecommendationCard, 'title'>,
  opts?: { withWhomLabel?: string; originLabel?: string }
): string {
  const venue = (card.exactVenue || card.title).trim();
  const address = (card.exactAddress || card.location || '').trim();
  const perPerson = card.costBreakdown?.perPerson ?? card.estimatedBudget ?? 0;
  const budgetText = perPerson === 0 ? 'Free' : `~₹${perPerson}/person`;
  const lines: string[] = [];

  lines.push(`*${venue}*`);
  if (address) lines.push(address);
  lines.push(
    `${card.bestWindow || 'Flexible time'} · ${card.durationMinutes || 90} min · ${budgetText}${
      opts?.withWhomLabel ? ` · ${opts.withWhomLabel}` : ''
    }`
  );

  if (card.comboPartA || card.comboPartB) {
    lines.push('');
    if (card.comboPartA) lines.push(`Part 1: ${card.comboPartA}`);
    if (card.comboPartB) lines.push(`Part 2: ${card.comboPartB}`);
  }

  if (card.detailedItinerary && card.detailedItinerary.length > 0) {
    lines.push('');
    lines.push('Plan Flow:');
    for (const step of card.detailedItinerary.slice(0, 4)) {
      lines.push(`• ${step.time}: ${step.stepTitle}`);
    }
  }

  if (card.sideQuestChallenge?.title) {
    lines.push('');
    lines.push(`Side Quest: ${card.sideQuestChallenge.title}`);
    if (card.sideQuestChallenge.secretTask) {
      lines.push(`Twist: ${card.sideQuestChallenge.secretTask}`);
    }
  }

  if (card.insiderTip || card.starterTip) {
    lines.push('');
    lines.push(`Tip: ${card.insiderTip || card.starterTip}`);
  }

  if (card.googleMapsUri) {
    lines.push('');
    lines.push(`Directions: ${card.googleMapsUri}`);
  }

  lines.push('');
  lines.push('Shared via SOCIALISE — Make something happen');
  return lines.join('\n');
}

export function buildWhatsAppShareUrl(
  card: Parameters<typeof formatExperienceShareText>[0],
  opts?: Parameters<typeof formatExperienceShareText>[1]
): string {
  const message = formatExperienceShareText(card, opts);
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
