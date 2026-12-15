import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bookmark,
  Check,
  Compass,
  Loader2,
  MapPin,
  Navigation,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { CITY_PRESETS } from '../utils/locationEngine.ts';
import type {
  ActiveLocationState,
  LocationAutocompleteItem,
  SavedLocationItem,
} from '../types.ts';

export interface LocationPickerModalProps {
  isOpen: boolean;
  currentLocation: ActiveLocationState;
  onClose: () => void;
  onLocationUpdated: (next: ActiveLocationState) => void;
}

export function LocationPickerModal({
  isOpen,
  currentLocation,
  onClose,
  onLocationUpdated,
}: LocationPickerModalProps) {
  const [selectedCity, setSelectedCity] = useState(currentLocation.city || CITY_PRESETS[0].city);
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<LocationAutocompleteItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [hideExact, setHideExact] = useState(currentLocation.hideExactLocation !== false);
  const [showSaveBar, setShowSaveBar] = useState(false);
  const [saveLabel, setSaveLabel] = useState('');
  const [saveKind, setSaveKind] = useState<'home' | 'campus' | 'hangout' | 'custom'>('hangout');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const matchingPreset = CITY_PRESETS.find(
      (c) => c.city.toLowerCase() === currentLocation.city.toLowerCase()
    );
    setSelectedCity(matchingPreset ? matchingPreset.city : CITY_PRESETS[0].city);
    setHideExact(currentLocation.hideExactLocation !== false);
    setGpsStatus(null);
    setErrorMsg(null);
    setQuery('');
    setSuggestions([]);
  }, [isOpen, currentLocation]);

  useEffect(() => {
    if (!isOpen) return;
    if (debounceRef.current) window.clearTimeout(debounceRef.current);
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    debounceRef.current = window.setTimeout(async () => {
      try {
        const res = await apiFetch<{ suggestions: LocationAutocompleteItem[] }>(
          '/api/maps/autocomplete',
          {
            method: 'POST',
            body: JSON.stringify({
              query: trimmed,
              lat: currentLocation.lat,
              lng: currentLocation.lng,
            }),
          }
        );
        setSuggestions(res.suggestions ?? []);
      } catch {
        setSuggestions([]);
      } finally {
        setSearching(false);
      }
    }, 340);

    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, [isOpen, query, currentLocation.lat, currentLocation.lng]);

  if (!isOpen || typeof document === 'undefined') return null;

  const commitLocation = async (payload: {
    city: string;
    locality: string;
    label: string;
    lat?: number;
    lng?: number;
    source: 'manual' | 'preset' | 'gps' | 'map_pin';
    hideExactLocation?: boolean;
  }) => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ location: ActiveLocationState }>('/api/location', {
        method: 'PUT',
        body: JSON.stringify({
          ...payload,
          hideExactLocation: payload.hideExactLocation ?? hideExact,
        }),
      });
      onLocationUpdated(res.location);
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not update your active location.');
    } finally {
      setSaving(false);
    }
  };

  const handleSelectSuggestion = async (item: LocationAutocompleteItem) => {
    if (typeof item.lat === 'number' && typeof item.lng === 'number' && Number.isFinite(item.lat) && Number.isFinite(item.lng)) {
      await commitLocation({
        city: item.city || item.locality,
        locality: item.locality,
        label: item.label || item.locality,
        lat: item.lat,
        lng: item.lng,
        source: item.source === 'preset' ? 'preset' : 'manual',
      });
      return;
    }
    if (item.placeId) {
      setSaving(true);
      setErrorMsg(null);
      try {
        const details = await apiFetch<{
          place: { label: string; city: string; locality: string; lat: number; lng: number };
        }>('/api/maps/place-details', {
          method: 'POST',
          body: JSON.stringify({ placeId: item.placeId }),
        });
        await commitLocation({
          city: details.place.city,
          locality: details.place.locality,
          label: details.place.label,
          lat: details.place.lat,
          lng: details.place.lng,
          source: 'manual',
        });
      } catch (err: any) {
        setSaving(false);
        setErrorMsg(err?.message || 'Could not resolve that location.');
      }
      return;
    }
    await commitLocation({
      city: item.city || item.locality,
      locality: item.locality,
      label: item.label || item.locality,
      lat: currentLocation.lat,
      lng: currentLocation.lng,
      source: 'manual',
    });
  };

  const handleOptionalGps = () => {
    setGpsStatus(null);
    setErrorMsg(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus(
        'GPS is unavailable in this browser — pick any city or locality preset below instead.'
      );
      return;
    }
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          const rev = await apiFetch<{
            city: string;
            locality: string;
            label: string;
            lat: number;
            lng: number;
          }>('/api/maps/reverse-geocode', {
            method: 'POST',
            body: JSON.stringify({ lat, lng }),
          });
          await commitLocation({
            city: rev.city,
            locality: rev.locality,
            label: rev.label,
            lat: rev.lat,
            lng: rev.lng,
            source: 'gps',
          });
        } catch {
          setGpsStatus('Could not match GPS coordinates. Pick a neighbourhood below.');
        } finally {
          setGpsBusy(false);
        }
      },
      () => {
        setGpsBusy(false);
        setGpsStatus(
          "Location access wasn't granted — no problem! Search any neighbourhood or choose a preset below."
        );
      },
      { enableHighAccuracy: false, timeout: 7000, maximumAge: 60000 }
    );
  };

  const handleSaveCurrentPlace = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = saveLabel.trim() || currentLocation.locality;
    setSaving(true);
    try {
      const res = await apiFetch<{ savedLocations: SavedLocationItem[] }>('/api/location/saved', {
        method: 'POST',
        body: JSON.stringify({
          label: clean,
          city: currentLocation.city,
          locality: currentLocation.locality,
          lat: currentLocation.lat,
          lng: currentLocation.lng,
          kind: saveKind,
        }),
      });
      onLocationUpdated({
        ...currentLocation,
        savedLocations: res.savedLocations,
      });
      setSaveLabel('');
      setShowSaveBar(false);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not save place.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSaved = async (id: string) => {
    try {
      const res = await apiFetch<{ savedLocations: SavedLocationItem[] }>(
        `/api/location/saved/${encodeURIComponent(id)}`,
        { method: 'DELETE' }
      );
      onLocationUpdated({
        ...currentLocation,
        savedLocations: res.savedLocations,
      });
    } catch {
      // Ignore
    }
  };

  const activePreset = CITY_PRESETS.find((c) => c.city === selectedCity) ?? CITY_PRESETS[0];

  return createPortal(
    <div
      className="fixed inset-0 z-[90] bg-slate-950/70 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-5 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Choose your active city or neighbourhood"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white w-full sm:max-w-3xl max-h-[92dvh] flex flex-col rounded-t-[2rem] sm:rounded-[2.5rem] border border-slate-200 overflow-hidden shadow-2xl animate-spring-pop">
        {/* Midnight Navy Hero Header */}
        <div className="bg-gradient-to-br from-[#0B132B] via-[#0F172A] to-[#080D1F] p-6 sm:p-8 text-white shrink-0">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <p className="text-xs font-bold text-[#FF4D29] uppercase tracking-wider flex items-center gap-1.5">
                <Compass className="h-4 w-4" />
                <span>Your Social Location · GPS never required</span>
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-black text-white leading-tight">
                Where are you hanging out?
              </h2>
              <p className="text-xs sm:text-sm text-slate-300">
                Active right now: <span className="font-bold text-white">{currentLocation.label}</span>
              </p>
            </div>
            <button
              type="button"
              aria-label="Close location picker"
              onClick={onClose}
              className="min-h-[46px] min-w-[46px] rounded-2xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6">

        {/* Manual Search + Optional GPS */}
        <div className="space-y-2.5">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && query.trim().length >= 2 && !saving) {
                    e.preventDefault();
                    if (suggestions.length > 0) {
                      handleSelectSuggestion(suggestions[0]);
                    } else {
                      const typed = query.trim();
                      commitLocation({
                        city: typed,
                        locality: typed,
                        label: typed,
                        source: 'manual',
                      });
                    }
                  }
                }}
                placeholder="Type any neighbourhood, landmark, campus, or city (e.g. Bandra West, Koramangala)..."
                className="w-full min-h-[44px] pl-10 pr-9 rounded-xl border border-slate-200 bg-[#F8F9FA] text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF4D29]/25 focus:border-[#FF4D29]"
              />
              {searching && (
                <Loader2 className="h-4 w-4 animate-spin text-[#FF4D29] absolute right-3 top-1/2 -translate-y-1/2" />
              )}
            </div>
            <button
              type="button"
              disabled={gpsBusy || saving}
              onClick={handleOptionalGps}
              className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white hover:border-slate-400 text-xs font-semibold text-slate-800 inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {gpsBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#FF4D29]" />
              ) : (
                <Navigation className="h-3.5 w-3.5 text-[#FF4D29]" />
              )}
              <span>Use GPS (optional)</span>
            </button>
          </div>

          {gpsStatus && (
            <p className="text-xs text-slate-700 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
              {gpsStatus}
            </p>
          )}

          {errorMsg && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
              {errorMsg}
            </p>
          )}

          {query.trim().length >= 2 && (
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                const typed = query.trim();
                commitLocation({
                  city: typed,
                  locality: typed,
                  label: typed,
                  source: 'manual',
                });
              }}
              className="w-full min-h-[50px] px-4 py-3 rounded-2xl border border-orange-200 bg-orange-50/70 hover:bg-orange-50 text-left flex items-center justify-between gap-2 text-xs sm:text-sm font-semibold text-slate-900 transition-colors"
            >
              <span className="truncate">
                Use custom place: <strong className="text-[#FF4D29]">&ldquo;{query.trim()}&rdquo;</strong>
              </span>
              <span className="text-xs font-bold text-[#FF4D29] shrink-0">Set location →</span>
            </button>
          )}

          {/* Autocomplete Results */}
          {suggestions.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-[#F8F9FA] divide-y divide-slate-200/70 overflow-hidden">
              {suggestions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  disabled={saving}
                  onClick={() => handleSelectSuggestion(s)}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-white transition-colors flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex items-center gap-2.5">
                    <MapPin className="h-4 w-4 text-[#FF4D29] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{s.locality}</p>
                      <p className="text-xs text-slate-500 truncate">{s.label}</p>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold text-slate-500 shrink-0">
                    {s.source === 'preset' ? 'City Hub' : 'Place Match'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* City Tabs & Neighbourhood Presets */}
        <div className="space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Quick City & Neighbourhood Presets
          </p>
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {CITY_PRESETS.map((preset) => {
              const active = selectedCity === preset.city;
              return (
                <button
                  key={preset.city}
                  type="button"
                  onClick={() => setSelectedCity(preset.city)}
                  className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                  }`}
                >
                  {preset.city}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {activePreset.localities.map((loc) => {
              const isCurrent =
                currentLocation.locality.toLowerCase() === loc.locality.toLowerCase() &&
                currentLocation.city.toLowerCase() === activePreset.city.toLowerCase();
              return (
                <button
                  key={`${activePreset.city}-${loc.locality}`}
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    commitLocation({
                      city: activePreset.city,
                      locality: loc.locality,
                      label: `${loc.locality}, ${activePreset.city}`,
                      lat: loc.lat,
                      lng: loc.lng,
                      source: 'preset',
                    })
                  }
                  className={`min-h-[54px] rounded-2xl border p-3 text-left transition-all flex items-center justify-between gap-2 ${
                    isCurrent
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-[#F8F9FA] border-slate-200 text-slate-900 hover:border-slate-400 hover:bg-white'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">{loc.locality}</p>
                    <p className={`text-xs truncate ${isCurrent ? 'text-slate-300' : 'text-slate-500'}`}>
                      {loc.label}
                    </p>
                  </div>
                  {isCurrent && <Check className="h-4 w-4 text-[#FF4D29] shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Saved Places + Privacy */}
        <div className="pt-3 border-t border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Bookmark className="h-3.5 w-3.5 text-[#FF4D29]" />
              <span>Saved Places</span>
            </p>
            <button
              type="button"
              onClick={() => setShowSaveBar((s) => !s)}
              className="text-xs font-semibold text-[#FF4D29] hover:underline"
            >
              {showSaveBar ? 'Cancel' : '+ Save current area'}
            </button>
          </div>

          {showSaveBar && (
            <form onSubmit={handleSaveCurrentPlace} className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={saveLabel}
                onChange={(e) => setSaveLabel(e.target.value)}
                placeholder={`Label (e.g. "My Neighbourhood", "${currentLocation.locality}")`}
                className="flex-1 min-w-[160px] min-h-[40px] rounded-xl border border-slate-200 px-3 text-xs bg-[#F8F9FA] focus:bg-white focus:outline-none focus:border-[#FF4D29]"
              />
              <select
                value={saveKind}
                onChange={(e) => setSaveKind(e.target.value as any)}
                className="min-h-[40px] rounded-xl border border-slate-200 px-2.5 text-xs bg-white text-slate-700"
              >
                <option value="hangout">Hangout Spot</option>
                <option value="campus">University / Work</option>
                <option value="home">Home</option>
                <option value="custom">Custom</option>
              </select>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[40px] px-3.5 rounded-xl bg-slate-900 text-white text-xs font-bold"
              >
                Save
              </button>
            </form>
          )}

          {currentLocation.savedLocations.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {currentLocation.savedLocations.map((saved) => (
                <div
                  key={saved.id}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-[#F8F9FA] pl-3 pr-1.5 py-1.5 text-xs"
                >
                  <button
                    type="button"
                    onClick={() =>
                      commitLocation({
                        city: saved.city,
                        locality: saved.locality,
                        label: `${saved.label}, ${saved.city}`,
                        lat: saved.lat,
                        lng: saved.lng,
                        source: 'manual',
                      })
                    }
                    className="font-semibold text-slate-800 hover:text-[#FF4D29]"
                  >
                    {saved.label} · {saved.city}
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${saved.label}`}
                    onClick={() => handleDeleteSaved(saved.id)}
                    className="p-1 rounded-lg text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              No saved places yet. Switch to your home neighbourhood, university, or weekend hub and save it for one-tap switching.
            </p>
          )}

          <label className="flex items-start gap-2.5 pt-2 cursor-pointer">
            <input
              type="checkbox"
              checked={hideExact}
              onChange={(e) => setHideExact(e.target.checked)}
              className="mt-0.5 rounded border-slate-300 text-[#FF4D29] focus:ring-[#FF4D29]"
            />
            <span className="text-xs text-slate-600 flex items-start gap-1.5">
              <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>
                Mask exact street addresses — show only my neighbourhood or area to friends and meeting-point plans.
              </span>
            </span>
          </label>
        </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
