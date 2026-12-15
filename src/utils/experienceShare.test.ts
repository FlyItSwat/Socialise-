import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWhatsAppShareUrl,
  clampSwipeOffset,
  formatExperienceShareText,
  getHorizontalSwipeIntent,
  shouldCommitSwipeDismiss,
} from './experienceShare.ts';

test('formatExperienceShareText produces readable itinerary + maps link without broken placeholders', () => {
  const text = formatExperienceShareText(
    {
      title: 'Upvan Promenade Walk',
      exactVenue: 'Upvan Lake',
      exactAddress: 'Pokhran Rd 2, Thane',
      location: 'Pokhran Rd 2, Thane',
      bestWindow: 'Right Now · 5:30 PM - 7:00 PM',
      durationMinutes: 90,
      estimatedBudget: 150,
      comboPartA: 'Sunset Walk around Upvan Lake',
      comboPartB: 'Followed by Cutting Chai near Viviana',
      whyItFits: 'Matches adventurous evening energy',
      insiderTip: 'Start from the eastern promenade.',
      googleMapsUri: 'https://www.google.com/maps/search/?api=1&query=Upvan%20Lake%2C%20Thane',
      detailedItinerary: [
        { time: '5:30 PM', stepTitle: 'Meet at East Gate', stepDescription: 'Start walk' },
        { time: '6:15 PM', stepTitle: 'Chai Break', stepDescription: 'Vote on photos' },
      ],
      sideQuestChallenge: {
        title: 'Reflection Shot Challenge',
        description: 'Capture water reflections',
        missions: ['Take 3 photos'],
        secretTask: 'No camera zoom allowed',
      },
    },
    { withWhomLabel: 'Travel Buddies' }
  );

  assert.match(text, /\*Upvan Lake\*/);
  assert.match(text, /Pokhran Rd 2, Thane/);
  assert.match(text, /~₹150\/person/);
  assert.match(text, /Travel Buddies/);
  assert.match(text, /Side Quest: Reflection Shot Challenge/);
  assert.match(text, /https:\/\/www\.google\.com\/maps/);
});

test('buildWhatsAppShareUrl encodes full message cleanly onto wa.me', () => {
  const url = buildWhatsAppShareUrl({
    title: 'Cafe Brew & Beats',
    exactVenue: 'Blue Tokai Roasters',
    exactAddress: 'Panchpakhadi, Thane',
    location: 'Thane',
    bestWindow: 'Tonight · 8:00 PM',
    durationMinutes: 60,
    estimatedBudget: 0,
  });

  assert.ok(url.startsWith('https://wa.me/?text='));
  const decoded = decodeURIComponent(url.replace('https://wa.me/?text=', ''));
  assert.match(decoded, /Blue Tokai Roasters/);
  assert.match(decoded, /Free/);
});

test('shouldCommitSwipeDismiss & getHorizontalSwipeIntent differentiate left dismiss vs right mark read', () => {
  assert.equal(shouldCommitSwipeDismiss(110, 0.1), true);
  assert.equal(shouldCommitSwipeDismiss(-105, -0.1), true);
  assert.equal(shouldCommitSwipeDismiss(40, 0.2), false);
  assert.equal(shouldCommitSwipeDismiss(-55, -0.7), true);
  assert.equal(shouldCommitSwipeDismiss(45, 0.9), false);
  assert.equal(getHorizontalSwipeIntent(-105, -0.1), 'dismiss_left');
  assert.equal(getHorizontalSwipeIntent(105, 0.1), 'mark_read_right');
  assert.equal(getHorizontalSwipeIntent(-28, -0.05), null);
  assert.equal(clampSwipeOffset(350), 220);
  assert.equal(clampSwipeOffset(-350), -220);
});
