import test from 'node:test';
import assert from 'node:assert/strict';
import { getPlanDirectionsAndGuide } from './planDirections';

test('Murthal dhaba plans provide Gate 2 auto directions and paratha steps', () => {
  const guide = getPlanDirectionsAndGuide({
    title: 'Midnight Murthal Paratha Run',
    category: 'Food',
    location: 'Amrik Sukhdev Dhaba, Murthal',
    isOffCampus: true,
  });
  assert.match(guide.howToGetThere, /Gate 2/i);
  assert.match(guide.meetupPoint, /Gate 2/i);
  assert.equal(guide.steps.length, 4);
  assert.ok(guide.steps.some((s) => /Paratha/i.test(s)));
});

test('Chai Shai plans specify AC04 ground floor entrance directions', () => {
  const guide = getPlanDirectionsAndGuide({
    title: 'Evening Chai Shai',
    category: 'Cafes',
    location: 'Chai Shai / AC04 Atrium',
    isOffCampus: false,
  });
  assert.match(guide.howToGetThere, /AC04/i);
  assert.equal(guide.steps.length >= 3, true);
});

test('Birthday common room plan includes surprise cake steps', () => {
  const guide = getPlanDirectionsAndGuide({
    title: "Ananya's Midnight Birthday Cake",
    category: 'Events',
    location: 'RH-3 Common Room Lounge',
    isOffCampus: false,
  });
  assert.ok(guide.steps.some((s) => /cake/i.test(s)));
  assert.match(guide.exactSpot, /Common Room/i);
});

test('Custom unknown locations still return complete non-empty guide', () => {
  const guide = getPlanDirectionsAndGuide({
    title: 'Random Origami Jam',
    category: 'Arts',
    location: 'Student Lounge Terrace',
    isOffCampus: false,
  });
  assert.ok(guide.exactSpot.length > 5);
  assert.ok(guide.howToGetThere.length > 5);
  assert.ok(guide.meetupPoint.length > 5);
  assert.equal(guide.steps.length, 4);
});
