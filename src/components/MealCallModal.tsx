import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BellRing, Check, Clock, Loader2, MapPin, Send, User, Users, X } from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type { ConnectionCandidate, GroupItem, MealCallAlert, StudentSummary } from '../types.ts';
import {
  getMealCallContext,
  getMealCallPreset,
  MEAL_CALL_PRESETS,
  type MealCallType,
} from '../utils/campusHelpers.ts';
import { Avatar } from './BrandMark.tsx';

interface MealCallModalProps {
  isOpen: boolean;
  groups: GroupItem[];
  students?: StudentSummary[];
  connections?: ConnectionCandidate[];
  currentUserId?: number;
  initialGroupId?: number | null;
  initialFriendIds?: number[];
  onClose: () => void;
  onSent: (alert: MealCallAlert) => Promise<void> | void;
}

export function MealCallModal({
  isOpen,
  groups,
  students = [],
  connections = [],
  currentUserId,
  initialGroupId,
  initialFriendIds = [],
  onClose,
  onSent,
}: MealCallModalProps) {
  const defaultCtx = getMealCallContext();
  const [targetType, setTargetType] = useState<'group' | 'friends'>(
    initialFriendIds.length > 0 && !initialGroupId ? 'friends' : 'group'
  );
  const [groupId, setGroupId] = useState<number>(initialGroupId || groups[0]?.id || 0);
  const [selectedFriendIds, setSelectedFriendIds] = useState<number[]>(initialFriendIds);
  const [friendSearch, setFriendSearch] = useState('');
  const [mealType, setMealType] = useState<MealCallType>(defaultCtx.mealType);
  const [whenText, setWhenText] = useState<string>(defaultCtx.quickTimes[1] || 'In 10 mins');
  const [location, setLocation] = useState<string>(defaultCtx.defaultSpot);
  const [message, setMessage] = useState<string>(defaultCtx.defaultMessage);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    if (wasOpenRef.current) return;
    wasOpenRef.current = true;

    const ctx = getMealCallContext();
    if (initialFriendIds.length > 0 && !initialGroupId) {
      setTargetType('friends');
      setSelectedFriendIds(initialFriendIds);
    } else if (groups.length > 0 || initialGroupId) {
      setTargetType('group');
      setGroupId(initialGroupId || groups[0]?.id || 0);
      setSelectedFriendIds(initialFriendIds);
    } else {
      setTargetType('friends');
      setSelectedFriendIds(initialFriendIds);
    }
    setFriendSearch('');
    setMealType(ctx.mealType);
    setWhenText(ctx.quickTimes[1] || 'In 10 mins');
    setLocation(ctx.defaultSpot);
    setMessage(ctx.defaultMessage);
    setError(null);
  }, [isOpen, initialGroupId, initialFriendIds, groups]);

  const friendOptions = useMemo(() => {
    const map = new Map<
      number,
      { id: number; name: string; batch: string; avatarUrl: string | null; isFriend: boolean }
    >();
    for (const c of connections) {
      if (currentUserId && c.id === currentUserId) continue;
      if (c.connectionStatus !== 'connected') continue;
      map.set(c.id, {
        id: c.id,
        name: c.name,
        batch: c.batch,
        avatarUrl: c.avatarUrl,
        isFriend: true,
      });
    }
    const q = friendSearch.trim().toLowerCase();
    return Array.from(map.values())
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.batch.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [connections, currentUserId, friendSearch]);

  if (!isOpen) return null;

  const activePreset = getMealCallPreset(mealType);
  const selectedGroup = groups.find((g) => g.id === groupId) ?? groups[0];
  const recipientCount =
    targetType === 'group'
      ? Math.max(0, (selectedGroup?.members.length || 1) - 1)
      : selectedFriendIds.length;

  const handleSelectMeal = (nextType: MealCallType) => {
    const preset = getMealCallPreset(nextType);
    setMealType(nextType);
    setLocation(preset.defaultSpot);
    setMessage(preset.defaultMessage);
  };

  const toggleFriend = (fid: number) => {
    setSelectedFriendIds((prev) =>
      prev.includes(fid) ? prev.filter((id) => id !== fid) : [...prev, fid]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (targetType === 'group' && !selectedGroup) {
      setError('Pick a squad or switch to Friends to ring someone for a meal.');
      return;
    }
    if (targetType === 'friends' && selectedFriendIds.length === 0) {
      setError('Select at least one friend to ring for a meal.');
      return;
    }
    setSending(true);
    setError(null);
    try {
      const res = await apiFetch<{ ok: boolean; mealCall: MealCallAlert }>('/api/meal-call', {
        method: 'POST',
        body: JSON.stringify({
          targetType,
          groupId: targetType === 'group' ? selectedGroup?.id : null,
          friendIds: targetType === 'friends' ? selectedFriendIds : undefined,
          mealType,
          whenText: whenText.trim() || 'Right now',
          location: location.trim() || activePreset.defaultSpot,
          message: message.trim() || activePreset.defaultMessage,
        }),
      });
      await onSent(res.mealCall);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Could not ring selected people.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-5 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Ring squad or friend for meal"
    >
      <div className="bg-white w-full sm:max-w-2xl max-h-[92vh] rounded-t-[2rem] sm:rounded-[2.5rem] overflow-hidden flex flex-col shadow-2xl border border-slate-200">
        <div className="px-6 sm:px-8 py-6 border-b border-slate-100 flex items-center justify-between gap-3 bg-[#0B132B] text-white">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-[#FF4D29] text-white flex items-center justify-center shadow-md shadow-[#FF4D29]/25 shrink-0">
              <BellRing className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                {activePreset.emoji} Ring for {activePreset.label}
              </h2>
              <p className="text-xs text-slate-300">
                Alert your squad or accepted friends with sound, spot &amp; time
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close meal call modal"
            className="min-h-[42px] min-w-[42px] rounded-2xl border border-white/15 bg-white/10 flex items-center justify-center text-white hover:bg-white/20"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-5">
          {error && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700"
            >
              {error}
            </div>
          )}

          {/* Target mode toggle: Squad OR Friends */}
          <div>
            <p className="text-xs font-bold text-slate-700 mb-1.5">Who are you ringing?</p>
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-100">
              <button
                type="button"
                onClick={() => setTargetType('group')}
                className={`min-h-[40px] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all ${
                  targetType === 'group'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Users className="h-3.5 w-3.5 text-[#FF4D29]" />
                <span>Squad ({groups.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setTargetType('friends')}
                className={`min-h-[40px] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all ${
                  targetType === 'friends'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <User className="h-3.5 w-3.5 text-[#FF4D29]" />
                <span>Friend(s){selectedFriendIds.length > 0 ? ` (${selectedFriendIds.length})` : ''}</span>
              </button>
            </div>
          </div>

          {targetType === 'group' ? (
            groups.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                No squads yet—switch to <strong>Friend(s)</strong> above to ring anyone directly!
              </div>
            ) : (
              <div>
                <label htmlFor="meal-call-group" className="block text-xs font-bold text-slate-700 mb-1.5">
                  Which squad are you calling?
                </label>
                <select
                  id="meal-call-group"
                  value={selectedGroup?.id ?? ''}
                  onChange={(e) => setGroupId(Number(e.target.value))}
                  className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-[#F8F9FA] px-3.5 text-sm font-semibold text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#FF4D29]/20"
                >
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.members.length} members)
                    </option>
                  ))}
                </select>
              </div>
            )
          ) : (
            <div className="space-y-2">
              <label htmlFor="meal-call-friend-search" className="block text-xs font-bold text-slate-700">
                Pick 1 or more friends to ring
              </label>
              <input
                id="meal-call-friend-search"
                type="text"
                value={friendSearch}
                onChange={(e) => setFriendSearch(e.target.value)}
                placeholder="Search friend by name..."
                className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-[#F8F9FA] px-3.5 text-xs text-slate-900 focus:outline-none focus:bg-white"
              />
              <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto py-0.5">
                {friendOptions.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">
                    Only accepted friends can be rung for meals. Connect with people on Discover first!
                  </p>
                ) : (
                  friendOptions.slice(0, 18).map((f) => {
                    const picked = selectedFriendIds.includes(f.id);
                    return (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => toggleFriend(f.id)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                          picked
                            ? 'bg-[#FF4D29] border-[#FF4D29] text-white'
                            : 'bg-white border-slate-200 text-slate-800 hover:border-slate-300'
                        }`}
                      >
                        <Avatar name={f.name} src={f.avatarUrl} size="xs" />
                        <span>{f.name.split(' ')[0]}</span>
                        {picked && <Check className="h-3.5 w-3.5" />}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* Meal selector */}
          <div>
            <p className="text-xs font-bold text-slate-700 mb-1.5">Meal</p>
            <div className="flex flex-wrap gap-1.5">
              {MEAL_CALL_PRESETS.map((preset) => {
                const active = preset.mealType === mealType;
                return (
                  <button
                    key={preset.mealType}
                    type="button"
                    onClick={() => handleSelectMeal(preset.mealType)}
                    className={`min-h-[36px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-all press-scale ${
                      active
                        ? 'bg-[#FF4D29] border-[#FF4D29] text-white shadow-sm'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span>{preset.emoji}</span>
                    <span>{preset.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* When */}
          <div>
            <label htmlFor="meal-call-when" className="block text-xs font-bold text-slate-700 mb-1.5">
              <Clock className="inline h-3.5 w-3.5 mr-1 text-[#FF4D29]" />
              When are you heading out?
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {activePreset.quickTimes.map((qt) => (
                <button
                  key={qt}
                  type="button"
                  onClick={() => setWhenText(qt)}
                  className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors ${
                    whenText === qt
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-[#F8F9FA] border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {qt}
                </button>
              ))}
            </div>
            <input
              id="meal-call-when"
              type="text"
              required
              value={whenText}
              onChange={(e) => setWhenText(e.target.value)}
              placeholder="e.g. In 10 mins or 1:15 PM"
              className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-[#F8F9FA] px-3.5 text-sm text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#FF4D29]/20"
            />
          </div>

          {/* Where */}
          <div>
            <label htmlFor="meal-call-spot" className="block text-xs font-bold text-slate-700 mb-1.5">
              <MapPin className="inline h-3.5 w-3.5 mr-1 text-[#FF4D29]" />
              Spot
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {activePreset.suggestedSpots.map((spot) => (
                <button
                  key={spot}
                  type="button"
                  onClick={() => setLocation(spot)}
                  className={`px-2.5 py-1 rounded-xl border text-[11px] font-semibold transition-colors ${
                    location === spot
                      ? 'bg-amber-50 border-amber-400 text-amber-900'
                      : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {spot}
                </button>
              ))}
            </div>
            <input
              id="meal-call-spot"
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Where to meet"
              className="w-full min-h-[42px] rounded-2xl border border-slate-200 bg-[#F8F9FA] px-3.5 text-sm text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#FF4D29]/20"
            />
          </div>

          {/* Message */}
          <div>
            <label htmlFor="meal-call-message" className="block text-xs font-bold text-slate-700 mb-1.5">
              Quick note
            </label>
            <textarea
              id="meal-call-message"
              rows={2}
              maxLength={240}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Add table spot or quick note..."
              className="w-full rounded-2xl border border-slate-200 bg-[#F8F9FA] p-3 text-sm text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#FF4D29]/20"
            />
          </div>

          <div className="rounded-2xl bg-amber-50/80 border border-amber-200/80 px-3.5 py-2.5 text-xs text-amber-900">
            Will ring <strong>{recipientCount}</strong>{' '}
            {targetType === 'group'
              ? `${recipientCount === 1 ? 'member' : 'members'} in ${selectedGroup?.name || 'squad'}`
              : `${recipientCount === 1 ? 'friend' : 'friends'} via DM + device chime`}.
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] px-4 rounded-2xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sending || (targetType === 'group' ? !selectedGroup : selectedFriendIds.length === 0)}
              className="flex-1 min-h-[46px] rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-sm font-bold inline-flex items-center justify-center gap-2 press-scale shadow-md shadow-[#FF4D29]/25 disabled:opacity-60"
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              <span>
                Ring {targetType === 'group' ? 'Squad' : 'Friends'} for {activePreset.shortLabel}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
