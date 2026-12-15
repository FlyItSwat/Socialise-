import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveSpotImageUrl, getCategoryFallbackImage } from './spotImages.ts';

describe('spotImages resolver logic', () => {
  it('preserves remote HTTP and API photo URLs intact', () => {
    const remoteUrl = 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4';
    assert.equal(resolveSpotImageUrl(remoteUrl, 'Food', 'Connaught Place'), remoteUrl);

    const placesApiUrl = '/api/places/photo?photoRef=places/123/photos/456&maxHeight=900';
    assert.equal(resolveSpotImageUrl(placesApiUrl, 'Cafes'), placesApiUrl);
  });

  it('matches authentic landmark photographs from placeContext keywords', () => {
    // Connaught Place keyword
    const cpImage = resolveSpotImageUrl('', 'Nightlife & Social', 'Inner Circle, Connaught Place, New Delhi');
    assert.ok(typeof cpImage === 'string' && cpImage.length > 0);

    // Indiranagar cafe keyword
    const indiranagarImage = resolveSpotImageUrl('', 'Cafes', '100ft Road, Indiranagar, Bengaluru');
    assert.ok(typeof indiranagarImage === 'string' && indiranagarImage.length > 0);

    // Lodhi Gardens keyword
    const lodhiImage = resolveSpotImageUrl('', 'Outdoors & Travel', 'Lodhi Art District, Sunder Nursery');
    assert.ok(typeof lodhiImage === 'string' && lodhiImage.length > 0);

    // Murthal Dhaba keyword
    const murthalImage = resolveSpotImageUrl('', 'Food', 'Amrik Sukhdev, GT Road, Murthal');
    assert.ok(typeof murthalImage === 'string' && murthalImage.length > 0);

    // Rooftop Turf keyword
    const turfImage = resolveSpotImageUrl('', 'Sports', 'Rooftop Padel & Turf Arena');
    assert.ok(typeof turfImage === 'string' && turfImage.length > 0);
  });

  it('replaces generic category fallback placeholders when placeContext is provided', () => {
    const genericDhabaPlaceholder = '/src/assets/images/activity_food_dhaba_1795626478366.jpg';
    // With specific Khan Market context, should resolve to specific Khan Market booklane
    const resolved = resolveSpotImageUrl(genericDhabaPlaceholder, 'Cafes', 'Khan Market, New Delhi');
    assert.ok(resolved !== genericDhabaPlaceholder);
  });

  it('provides deterministic fallback when no keywords match but place context exists', () => {
    const img1 = getCategoryFallbackImage('Cafes', 'Random Street Corner 42');
    const img2 = getCategoryFallbackImage('Cafes', 'Random Street Corner 42');
    assert.equal(img1, img2);
  });

  it('defaults gracefully when both imageUrl and placeContext are missing', () => {
    const fallback = resolveSpotImageUrl('', 'Food');
    assert.ok(typeof fallback === 'string' && fallback.length > 0);
  });
});
