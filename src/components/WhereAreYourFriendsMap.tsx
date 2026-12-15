import React, { useCallback, useEffect, useState, useMemo } from 'react';
import {
  Compass,
  MapPin,
  Navigation,
  RefreshCw,
  Sparkles,
  Users,
  BellRing,
  MessageCircle,
  CalendarPlus,
  Radio,
  ExternalLink,
  ChevronRight,
  Filter,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { ActiveLocationState, FriendLiveLocationItem } from '../types.ts';
import { dedupePeopleList } from '../utils/dedupe.ts';
import { Avatar } from './BrandMark.tsx';

interface WhereAreYourFriendsMapProps {
  currentLocation: ActiveLocationState;
  onOpenMealCall: (target: { friendIds?: number[]; groupId?: number | null }) => void;
  onMeetHalfway: (friend: FriendLiveLocationItem) => void;
  onPlanWithFriend: (friend: FriendLiveLocationItem) => void;
  onOpenChat: (peerId: number) => void;
  onShowToast?: (msg: string) => void;
}

export function WhereAreYourFriendsMap({
  currentLocation,
  onOpenMealCall,
  onMeetHalfway,
  onPlanWithFriend,
  onOpenChat,
}: WhereAreYourFriendsMapProps) {
  const [friends, setFriends] = useState<FriendLiveLocationItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [filterMode, setFilterMode] = useState<'all' | 'close' | 'friends'>('all');
  const [selectedFriend, setSelectedFriend] = useState<FriendLiveLocationItem | null>(null);

  const fetchLiveLocations = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await apiFetch<{
        myLocation: { city: string; locality: string; lat: number; lng: number };
        friends: FriendLiveLocationItem[];
      }>('/api/friends/live-locations');
      if (Array.isArray(res.friends)) {
        setFriends(dedupePeopleList(res.friends));
      }
    } catch {
      // Graceful fallback
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchLiveLocations(false);
    const interval = setInterval(() => {
      fetchLiveLocations(true);
    }, 15000);
    return () => clearInterval(interval);
  }, [fetchLiveLocations, currentLocation.locality, currentLocation.city]);

  const filteredFriends = useMemo(() => {
    return dedupePeopleList(friends).filter((f) => {
      if (filterMode === 'close') return f.distanceKm <= 5;
      if (filterMode === 'friends') return f.isFriend;
      return true;
    });
  }, [friends, filterMode]);

  // Compute radar coordinates relative to my location (within a 10km circle)
  const radarRadiusKm = 10;
  const friendPositions = useMemo(() => {
    return filteredFriends.map((f) => {
      const dLat = (f.locationLat - currentLocation.lat) * 111; // approx km
      const dLng = (f.locationLng - currentLocation.lng) * 111 * Math.cos((currentLocation.lat * Math.PI) / 180);
      
      // Calculate angle and distance
      const dist = Math.sqrt(dLat * dLat + dLng * dLng) || f.distanceKm || 1;
      const angle = Math.atan2(dLat, dLng);

      // Clamp visual distance to fit inside 90% radius of radar
      const normalizedDist = Math.min(dist / radarRadiusKm, 0.95);
      // Map to percentage within 50% center
      const xPercent = 50 + normalizedDist * 42 * Math.cos(angle);
      const yPercent = 50 - normalizedDist * 42 * Math.sin(angle);

      return {
        friend: f,
        xPercent,
        yPercent,
        dist,
      };
    });
  }, [filteredFriends, currentLocation.lat, currentLocation.lng]);

  return (
    <section className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FF4D29]/10 text-[#FF4D29] text-xs font-bold uppercase tracking-wider">
            <Radio className="h-3.5 w-3.5 animate-pulse" />
            <span>Live Friend Radar</span>
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-black text-slate-900 tracking-tight mt-1">
            Where Are Your Friends?
          </h2>
          <p className="text-sm text-slate-600">
            Updated live based on the real spots you and your crew set or detect.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Filter Pills */}
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 gap-1">
            {[
              { id: 'all', label: 'All Active' },
              { id: 'close', label: '< 5 km' },
              { id: 'friends', label: 'Friends' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilterMode(t.id as any)}
                className={`min-h-[44px] px-3.5 py-1 rounded-lg text-xs sm:text-sm font-bold transition-all whitespace-nowrap ${
                  filterMode === t.id
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => fetchLiveLocations(false)}
            title="Refresh radar"
            className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-600 transition-colors"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-[#FF4D29]' : ''}`} />
          </button>
        </div>
      </div>

      {/* Main Interactive Map & Radar Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Dark Midnight Navy Radar Map Canvas (7 cols) */}
        <div className="lg:col-span-7 rounded-[2.5rem] bg-[#0B132B] bg-gradient-to-br from-[#0B132B] via-[#0F172A] to-[#080D1F] border border-slate-800 p-6 sm:p-8 text-white shadow-xl relative overflow-hidden min-h-[420px] flex flex-col justify-between">
          <div className="relative z-10 flex items-center justify-between text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Compass className="h-3.5 w-3.5 text-[#FF4D29]" />
              <span>Radius · 10 km around {currentLocation.locality || currentLocation.city}</span>
            </span>
            <span className="font-mono text-[11px] text-slate-400">Live Signal</span>
          </div>

          {/* Interactive Concentric Dark Radar Screen */}
          <div className="relative w-full aspect-square max-w-[340px] sm:max-w-[380px] mx-auto my-4 flex items-center justify-center bg-slate-950/60 rounded-full border border-white/10 shadow-inner">
            {/* Concentric distance circles */}
            <div className="absolute inset-0 rounded-full border border-white/10" />
            <div className="absolute inset-8 rounded-full border border-white/10" />
            <div className="absolute inset-16 rounded-full border border-white/15 border-dashed" />
            <div className="absolute inset-28 rounded-full border border-white/15" />

            {/* Crosshairs */}
            <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-[1px] bg-white/10" />
            <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-[1px] bg-white/10" />

            {/* Range markers */}
            <span className="absolute top-2 left-1/2 -translate-x-1/2 text-[9px] font-mono text-slate-400">10 km</span>
            <span className="absolute top-10 left-1/2 -translate-x-1/2 text-[9px] font-mono text-slate-400">5 km</span>
            <span className="absolute top-20 left-1/2 -translate-x-1/2 text-[9px] font-mono text-slate-400">2 km</span>

            {/* CENTER PIN: YOU */}
            <div className="relative z-20 flex flex-col items-center">
              <div className="h-9 w-9 rounded-full bg-[#FF4D29] text-white flex items-center justify-center font-bold text-xs ring-4 ring-[#FF4D29]/30 shadow-lg shadow-[#FF4D29]/30 animate-pulse">
                <MapPin className="h-5 w-5" />
              </div>
              <div className="mt-1 px-2.5 py-0.5 rounded-full bg-white text-[10px] font-bold text-[#0B132B] whitespace-nowrap shadow-sm">
                You ({currentLocation.locality || 'Here'})
              </div>
            </div>

            {/* DYNAMIC FRIEND PINS */}
            {friendPositions.map(({ friend, xPercent, yPercent }) => {
              const isSelected = selectedFriend?.id === friend.id;
              return (
                <div
                  key={friend.id}
                  style={{
                    position: 'absolute',
                    left: `${xPercent}%`,
                    top: `${yPercent}%`,
                    transform: 'translate(-50%, -50%)',
                    zIndex: isSelected ? 30 : 25,
                  }}
                  className="group cursor-pointer transition-all"
                  onClick={() => setSelectedFriend(friend)}
                >
                  <div
                    className={`relative p-0.5 rounded-full transition-transform ${
                      isSelected
                        ? 'ring-4 ring-[#FF4D29] scale-110 shadow-md'
                        : 'ring-2 ring-white/40 hover:scale-110 hover:ring-white bg-slate-900'
                    }`}
                  >
                    <Avatar name={friend.name} src={friend.avatarUrl} size="sm" />
                    {friend.todayMood && (
                      <span className="absolute -bottom-1 -right-1 text-[11px] bg-slate-900 border border-white/20 rounded-full px-0.5 shadow-xs">
                        {friend.todayMood === 'Hungry' ? '🍕' : friend.todayMood === 'Social' ? '🎉' : '⚡'}
                      </span>
                    )}
                  </div>

                  {/* Pin label tooltip */}
                  <div className="absolute top-full left-1/2 -translate-x-1/2 mt-1 px-2 py-0.5 rounded-md bg-slate-950/90 border border-white/15 text-[10px] font-bold text-white whitespace-nowrap opacity-90 group-hover:opacity-100 shadow-md">
                    {friend.name.split(' ')[0]} · {friend.distanceKm}km
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom Live Notice */}
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 pt-3 border-t border-white/10">
            <span>{friends.length} active people on your network radar</span>
            <span>Tap any pin to ping or plan together</span>
          </div>
        </div>

        {/* Selected Friend Spotlight & Live List (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          {/* Spotlight Card (if selected) */}
          {selectedFriend ? (
            <div className="rounded-3xl border-2 border-[#FF4D29] bg-white p-6 shadow-md space-y-5 animate-fade-in">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <Avatar name={selectedFriend.name} src={selectedFriend.avatarUrl} size="md" />
                  <div>
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      {selectedFriend.name}
                    </h3>
                    <p className="text-xs text-slate-500 font-mono">@{selectedFriend.username}</p>
                  </div>
                </div>
                <div className="text-right">
                  <span className="inline-block px-2.5 py-1 rounded-full bg-[#FFF5F2] text-[#FF4D29] text-xs font-bold">
                    {selectedFriend.distanceKm} km away
                  </span>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    {selectedFriend.lastActiveMinutesAgo}m ago
                  </p>
                </div>
              </div>

              {/* Location & Status Info */}
              <div className="space-y-2 py-3 border-y border-slate-100 text-xs">
                <div className="flex items-center gap-2 text-slate-700">
                  <MapPin className="h-4 w-4 text-[#FF4D29] shrink-0" />
                  <strong className="font-semibold text-slate-900">
                    {selectedFriend.locationLocality}, {selectedFriend.locationCity}
                  </strong>
                </div>
                {selectedFriend.currentActivity && (
                  <div className="flex items-center gap-2 text-emerald-700">
                    <Sparkles className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>In activity: <strong>{selectedFriend.currentActivity.title}</strong></span>
                  </div>
                )}
                {selectedFriend.todayMood && (
                  <div className="text-slate-600">
                    Today's Vibe: <span className="font-bold text-slate-900">{selectedFriend.todayMood}</span>
                    {selectedFriend.todayMoodNote ? ` ("${selectedFriend.todayMoodNote}")` : ''}
                  </div>
                )}
              </div>

              {/* 1-Tap Action Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => onOpenMealCall({ friendIds: [selectedFriend.id] })}
                  className="min-h-[42px] px-3 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <BellRing className="h-3.5 w-3.5 text-[#FF4D29]" />
                  <span>Ping</span>
                </button>

                <button
                  type="button"
                  onClick={() => onPlanWithFriend(selectedFriend)}
                  className="min-h-[42px] px-3 rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  <span>Plan Hangout</span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenChat(selectedFriend.id)}
                  className="min-h-[42px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>Direct Chat</span>
                </button>
              </div>
            </div>
          ) : null}

          {/* Friends List Cards */}
          <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Live Friend Coordinates ({filteredFriends.length})
              </span>
              <span className="text-[11px] text-slate-400 font-mono">Real-time GPS / Set</span>
            </div>

            <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
              {filteredFriends.map((friend) => (
                <div
                  key={friend.id}
                  onClick={() => setSelectedFriend(friend)}
                  className={`p-3 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                    selectedFriend?.id === friend.id
                      ? 'border-[#FF4D29] bg-[#FFF5F2]'
                      : 'border-slate-100 bg-[#FAF9F6] hover:bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={friend.name} src={friend.avatarUrl} size="sm" />
                    <div className="min-w-0">
                      <p className="font-display text-xs font-bold text-slate-900 truncate">
                        {friend.name}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {friend.locationLocality || friend.locationCity}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-mono font-bold text-[#FF4D29]">
                      {friend.distanceKm} km
                    </span>
                    <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
