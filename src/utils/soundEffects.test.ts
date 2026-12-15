import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getClickSoundEnvelope,
  getMealCallRingEnvelope,
  getNotificationChimeEnvelope,
  isInteractiveTagOrRole,
} from './soundEffects.ts';

test('getClickSoundEnvelope defines crisp short tactile click under 50ms', () => {
  const click = getClickSoundEnvelope();
  assert.ok(click.durationSec > 0 && click.durationSec <= 0.05);
  assert.ok(click.frequencyStart > click.frequencyEnd);
  assert.ok(click.gainPeak > 0 && click.gainPeak <= 0.12);
});

test('getNotificationChimeEnvelope defines ascending two-tone alert chime', () => {
  const notes = getNotificationChimeEnvelope();
  assert.equal(notes.length, 2);
  assert.ok(notes[1].frequencyStart > notes[0].frequencyStart);
  assert.ok(notes[1].delaySec > notes[0].delaySec);
});

test('getMealCallRingEnvelope defines multi-note ascending ring chime stronger than standard ping', () => {
  const notes = getMealCallRingEnvelope();
  assert.ok(notes.length >= 4);
  assert.ok(notes[0].gainPeak > getClickSoundEnvelope().gainPeak);
  assert.ok(notes[notes.length - 1].delaySec > notes[0].delaySec);
});

test('isInteractiveTagOrRole detects active interactive elements and skips disabled/plain divs', () => {
  assert.equal(isInteractiveTagOrRole('BUTTON', null, false), true);
  assert.equal(isInteractiveTagOrRole('a', null, false), true);
  assert.equal(isInteractiveTagOrRole('div', 'tab', false), true);
  assert.equal(isInteractiveTagOrRole('div', 'button', false), true);
  assert.equal(isInteractiveTagOrRole('button', null, true), false);
  assert.equal(isInteractiveTagOrRole('div', null, false), false);
  assert.equal(isInteractiveTagOrRole('p', null, false), false);
});

