import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateHaversineKm,
  formatDistanceLabel,
  formatWeatherConditionLabel,
  maskExactLocationLabel,
  matchPresetLocalities,
  resolveDefaultUserLocation,
  upsertSavedLocations,
} from './locationEngine';

test('resolveDefaultUserLocation works without GPS permission', () => {
  const defaultLoc = resolveDefaultUserLocation({ universityName: 'Any University' });
  assert.equal(defaultLoc.city, 'Delhi NCR');
  assert.equal(defaultLoc.locality, 'Connaught Place');
  assert.equal(defaultLoc.source, 'preset');

  const general = resolveDefaultUserLocation({ universityName: 'Delhi University' });
  assert.equal(general.city, 'Delhi NCR');
  assert.equal(general.locality, 'Connaught Place');

  const saved = resolveDefaultUserLocation({
    locationCity: 'Mumbai',
    locationLocality: 'Bandra West',
    locationLabel: 'Bandra West (Chapel Road & Carter Road)',
    locationLat: 19.0596,
    locationLng: 72.8295,
    locationSource: 'manual',
  });
  assert.equal(saved.city, 'Mumbai');
  assert.equal(saved.locality, 'Bandra West');
  assert.equal(saved.source, 'manual');
});

test('maskExactLocationLabel hides street-level detail when hideExactLocation is true', () => {
  const masked = maskExactLocationLabel(
    { city: 'Mumbai', locality: 'Bandra West', label: 'Flat 402, 14th Road, Bandra West' },
    true
  );
  assert.equal(masked, 'Bandra West, Mumbai');

  const unmasked = maskExactLocationLabel(
    { city: 'Mumbai', locality: 'Bandra West', label: 'Flat 402, 14th Road, Bandra West' },
    false
  );
  assert.equal(unmasked, 'Flat 402, 14th Road, Bandra West');
});

test('calculateHaversineKm and formatDistanceLabel produce realistic distances', () => {
  const cp = { lat: 28.6315, lng: 77.2167 };
  const hk = { lat: 28.5494, lng: 77.2001 };
  const km = calculateHaversineKm(cp, hk);
  assert.ok(km > 8 && km < 11);
  assert.equal(formatDistanceLabel(0.45), '450 m');
  assert.equal(formatDistanceLabel(3.42), '3.4 km');
});

test('matchPresetLocalities and upsertSavedLocations handle non-GPS manual search & saved places', () => {
  const matches = matchPresetLocalities('Jaipur');
  assert.ok(matches.length >= 2);
  assert.ok(matches.every((m) => m.city === 'Jaipur'));

  const first = upsertSavedLocations([], {
    city: 'Bengaluru',
    locality: 'Indiranagar',
    label: '100 Feet Road, Indiranagar',
    lat: 12.9784,
    lng: 77.6408,
    source: 'preset',
    tag: 'Hangout',
    isDefault: true,
  });
  assert.equal(first.length, 1);
  assert.equal(first[0].isDefault, true);

  const second = upsertSavedLocations(first, {
    city: 'Bengaluru',
    locality: 'Koramangala',
    label: '4th Block, Koramangala',
    lat: 12.9352,
    lng: 77.6245,
    source: 'manual',
    tag: 'Custom',
    isDefault: true,
  });
  assert.equal(second.length, 2);
  assert.equal(second[0].locality, 'Koramangala');
  assert.equal(second[0].isDefault, true);
  assert.equal(second[1].isDefault, false);
});

test('formatWeatherConditionLabel flags rainy conditions cleanly', () => {
  assert.equal(formatWeatherConditionLabel(63).isRainOrStorm, true);
  assert.equal(formatWeatherConditionLabel(0).isRainOrStorm, false);
});
