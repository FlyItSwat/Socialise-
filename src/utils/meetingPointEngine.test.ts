import test from 'node:test';
import assert from 'node:assert/strict';
import {
  estimateFallbackTravelMinutes,
  filterLocalitiesByCity,
  generateCandidateHubs,
  getAllLocalityChoices,
  getNearbyDefaultChoices,
  makeLocalityChoiceKey,
  resolveLocalityChoiceKey,
  scoreMeetingHubs,
  type MeetingParticipantOrigin,
} from './meetingPointEngine';

test('filterLocalitiesByCity returns only matching city choices instead of global Delhi defaults', () => {
  const mumbaiChoices = filterLocalitiesByCity('Mumbai');
  assert.ok(mumbaiChoices.length >= 4);
  assert.ok(mumbaiChoices.every((c) => c.city === 'Mumbai'));

  const unknownFallback = filterLocalitiesByCity('Panchpakhadi');
  assert.equal(unknownFallback.length, getAllLocalityChoices().length);
});

test('resolveLocalityChoiceKey preserves custom non-preset areas without snapping to Delhi NCR', () => {
  const key = resolveLocalityChoiceKey('Thane', 'Panchpakhadi');
  assert.equal(key, 'Thane::Panchpakhadi');

  const presetKey = resolveLocalityChoiceKey('mumbai', 'bandra west');
  assert.equal(presetKey, makeLocalityChoiceKey('Mumbai', 'Bandra West'));
});

test('getNearbyDefaultChoices selects nearby metro areas for custom suburbs like Panchpakhadi', () => {
  const nearby = getNearbyDefaultChoices({
    city: 'Thane',
    locality: 'Panchpakhadi',
    lat: 19.2026,
    lng: 72.9711,
  });
  assert.ok(nearby.length > 0);
  assert.equal(nearby[0].city, 'Mumbai');
  assert.equal(nearby[0].locality, 'Powai');
});

test('generateCandidateHubs includes nearby presets and balanced midpoint fallback for isolated origins', () => {
  const origins: MeetingParticipantOrigin[] = [
    {
      id: 'p1',
      name: 'Shaunak',
      localityLabel: 'Panchpakhadi',
      lat: 19.2026,
      lng: 72.9711,
      travelMode: 'TRANSIT',
      maxTravelMinutes: 45,
    },
    {
      id: 'p2',
      name: 'Riya',
      localityLabel: 'Dadar West',
      lat: 19.0213,
      lng: 72.8424,
      travelMode: 'TRANSIT',
      maxTravelMinutes: 45,
    },
  ];
  const hubs = generateCandidateHubs(origins, 'central');
  assert.ok(hubs.length >= 3);
  assert.ok(hubs.every((h) => h.city === 'Mumbai'));

  const isolated: MeetingParticipantOrigin[] = [
    {
      id: 'a',
      name: 'Alex',
      localityLabel: 'Custom North',
      lat: 22.57,
      lng: 88.36,
      travelMode: 'DRIVE',
    },
    {
      id: 'b',
      name: 'Sam',
      localityLabel: 'Custom South',
      lat: 22.51,
      lng: 88.34,
      travelMode: 'DRIVE',
    },
  ];
  const fallbackHubs = generateCandidateHubs(isolated, 'central');
  assert.ok(fallbackHubs.some((h) => h.id === 'balanced-midpoint'));
});

test('scoreMeetingHubs respects fair, fastest, and near_participant preferences', () => {
  const origins: MeetingParticipantOrigin[] = [
    {
      id: 'u1',
      name: 'Shaunak',
      localityLabel: 'Bandra West',
      lat: 19.0596,
      lng: 72.8295,
      travelMode: 'DRIVE',
      maxTravelMinutes: 45,
    },
    {
      id: 'u2',
      name: 'Kabir',
      localityLabel: 'Lower Parel',
      lat: 19.0005,
      lng: 72.8277,
      travelMode: 'DRIVE',
      maxTravelMinutes: 45,
    },
  ];

  const fairHub = {
    id: 'dadar',
    name: 'Dadar West',
    city: 'Mumbai',
    locality: 'Dadar West',
    lat: 19.0213,
    lng: 72.8424,
    transitFriendly: true,
    budgetFriendly: true,
    vibeTags: ['cafes', 'parks'],
  };
  const skewedHub = {
    id: 'bandra-near',
    name: 'Bandra Edge',
    city: 'Mumbai',
    locality: 'Bandra West',
    lat: 19.0596,
    lng: 72.8295,
    transitFriendly: false,
    budgetFriendly: false,
    vibeTags: ['cafes'],
  };

  const rankedFair = scoreMeetingHubs({
    origins,
    hubsWithLegs: [
      {
        hub: skewedHub,
        legs: [
          {
            participantId: 'u1',
            participantName: 'Shaunak',
            originLocality: 'Bandra West',
            travelMode: 'DRIVE',
            durationMinutes: 5,
            distanceKm: 0.4,
            withinCap: true,
            dataSource: 'estimated_fallback',
          },
          {
            participantId: 'u2',
            participantName: 'Kabir',
            originLocality: 'Lower Parel',
            travelMode: 'DRIVE',
            durationMinutes: 34,
            distanceKm: 8.5,
            withinCap: true,
            dataSource: 'estimated_fallback',
          },
        ],
      },
      {
        hub: fairHub,
        legs: [
          {
            participantId: 'u1',
            participantName: 'Shaunak',
            originLocality: 'Bandra West',
            travelMode: 'DRIVE',
            durationMinutes: 16,
            distanceKm: 4.5,
            withinCap: true,
            dataSource: 'estimated_fallback',
          },
          {
            participantId: 'u2',
            participantName: 'Kabir',
            originLocality: 'Lower Parel',
            travelMode: 'DRIVE',
            durationMinutes: 14,
            distanceKm: 3.1,
            withinCap: true,
            dataSource: 'estimated_fallback',
          },
        ],
      },
    ],
    strategy: 'fair',
    preference: 'central',
  });

  assert.equal(rankedFair[0].hub.id, 'dadar');
  assert.equal(rankedFair[0].fairnessSpreadMinutes, 2);

  const rankedNearU1 = scoreMeetingHubs({
    origins,
    hubsWithLegs: [
      {
        hub: fairHub,
        legs: [
          {
            participantId: 'u1',
            participantName: 'Shaunak',
            originLocality: 'Bandra West',
            travelMode: 'DRIVE',
            durationMinutes: 16,
            distanceKm: 4.5,
            withinCap: true,
            dataSource: 'estimated_fallback',
          },
          {
            participantId: 'u2',
            participantName: 'Kabir',
            originLocality: 'Lower Parel',
            travelMode: 'DRIVE',
            durationMinutes: 14,
            distanceKm: 3.1,
            withinCap: true,
            dataSource: 'estimated_fallback',
          },
        ],
      },
      {
        hub: skewedHub,
        legs: [
          {
            participantId: 'u1',
            participantName: 'Shaunak',
            originLocality: 'Bandra West',
            travelMode: 'DRIVE',
            durationMinutes: 5,
            distanceKm: 0.4,
            withinCap: true,
            dataSource: 'estimated_fallback',
          },
          {
            participantId: 'u2',
            participantName: 'Kabir',
            originLocality: 'Lower Parel',
            travelMode: 'DRIVE',
            durationMinutes: 34,
            distanceKm: 8.5,
            withinCap: true,
            dataSource: 'estimated_fallback',
          },
        ],
      },
    ],
    strategy: 'fair',
    preference: 'near_participant',
    nearParticipantId: 'u1',
  });
  assert.equal(rankedNearU1[0].hub.id, 'bandra-near');
  assert.ok(estimateFallbackTravelMinutes(4, 'WALK') > estimateFallbackTravelMinutes(4, 'DRIVE'));
});
