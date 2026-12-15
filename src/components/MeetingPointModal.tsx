import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bike,
  Car,
  Check,
  Compass,
  Copy,
  Footprints,
  Loader2,
  MapPin,
  Maximize2,
  Minimize2,
  Plus,
  Search,
  Sparkles,
  TrainFront,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import { CITY_PRESETS } from '../utils/locationEngine.ts';
import {
  filterLocalitiesByCity,
  getAllLocalityChoices,
  getNearbyDefaultChoices,
  makeLocalityChoiceKey,
  resolveLocalityChoiceKey,
  type MeetingPreferenceBias,
  type MeetingRankingStrategy,
  type MeetingTravelMode,
  type RankedMeetingHub,
} from '../utils/meetingPointEngine.ts';
import type {
  ActiveLocationState,
  ConnectionCandidate,
  GroupItem,
  LocationAutocompleteItem,
  UserProfile,
} from '../types.ts';
import type { QuickPlanPrefill } from './QuickPlanModal.tsx';

interface MeetingPointModalProps {
  isOpen: boolean;
  currentUser: UserProfile;
  activeLocation: ActiveLocationState;
  groups: GroupItem[];
  connections: ConnectionCandidate[];
  initialGroupId?: number | null;
  onClose: () => void;
  onSelectMidpointLocation?: (loc: {
    city: string;
    locality: string;
    label: string;
    lat: number;
    lng: number;
  }) => void;
  onLaunchQuickPlan: (prefill: QuickPlanPrefill) => void;
  onShowToast?: (msg: string) => void;
}

interface ParticipantRowState {
  id: string;
  userId?: number;
  name: string;
  city: string;
  localityLabel: string;
  lat: number;
  lng: number;
  travelMode: MeetingTravelMode;
  maxTravelMinutes: number;
}

const ALL_LOCALITY_CHOICES = getAllLocalityChoices();

const STRATEGY_TABS: Array<{ id: MeetingRankingStrategy; label: string; hint: string }> = [
  { id: 'fair', label: 'Most Fair', hint: 'Smallest gap between shortest & longest trip' },
  { id: 'fastest', label: 'Fastest for All', hint: 'Lowest combined & max commute time' },
  { id: 'experience', label: 'Best Experience', hint: 'Great social vibe & transit hubs' },
  { id: 'budget', label: 'Budget Friendly', hint: 'Affordable & casual spots nearby' },
];

const TRAVEL_MODES: Array<{ id: MeetingTravelMode; label: string; Icon: typeof TrainFront }> = [
  { id: 'TRANSIT', label: 'Transit', Icon: TrainFront },
  { id: 'DRIVE', label: 'Drive', Icon: Car },
  { id: 'TWO_WHEELER', label: '2-Wheeler', Icon: Bike },
  { id: 'WALK', label: 'Walk', Icon: Footprints },
];

export function MeetingPointModal({
  isOpen,
  currentUser,
  activeLocation,
  groups,
  connections,
  initialGroupId = null,
  onClose,
  onSelectMidpointLocation,
  onLaunchQuickPlan,
  onShowToast,
}: MeetingPointModalProps) {
  const [groupMode, setGroupMode] = useState<'pair' | 'group'>('pair');
  const [activeSquadId, setActiveSquadId] = useState<number | null>(initialGroupId ?? null);
  const [participants, setParticipants] = useState<ParticipantRowState[]>([]);
  const [strategy, setStrategy] = useState<MeetingRankingStrategy>('fair');
  const [preference, setPreference] = useState<MeetingPreferenceBias>('central');
  const [nearParticipantId, setNearParticipantId] = useState<string>('');
  const [venueHint, setVenueHint] = useState('');
  const [calculating, setCalculating] = useState(false);
  const [applyingLocation, setApplyingLocation] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rankedHubs, setRankedHubs] = useState<RankedMeetingHub[]>([]);
  const [dataSource, setDataSource] = useState<'osrm_free_routes' | 'estimated_fallback'>('estimated_fallback');
  const [selectedHubId, setSelectedHubId] = useState<string | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Per-participant inline custom area search
  const [searchingRowId, setSearchingRowId] = useState<string | null>(null);
  const [rowSearchQuery, setRowSearchQuery] = useState('');
  const [rowSearchResults, setRowSearchResults] = useState<LocationAutocompleteItem[]>([]);
  const [rowSearchingBusy, setRowSearchingBusy] = useState(false);

  const nearbyDefaultChoices = useMemo(
    () =>
      getNearbyDefaultChoices({
        city: activeLocation.city,
        locality: activeLocation.locality,
        lat: activeLocation.lat,
        lng: activeLocation.lng,
      }),
    [activeLocation.city, activeLocation.locality, activeLocation.lat, activeLocation.lng]
  );

  const sameCityLocalities = useMemo(
    () => filterLocalitiesByCity(activeLocation.city),
    [activeLocation.city]
  );

  const customChoices = useMemo(() => {
    const presetKeys = new Set(ALL_LOCALITY_CHOICES.map((c) => c.key.toLowerCase()));
    const extras = new Map<string, { key: string; city: string; locality: string }>();

    const activeKey = makeLocalityChoiceKey(activeLocation.city, activeLocation.locality);
    if (!presetKeys.has(activeKey.toLowerCase())) {
      extras.set(activeKey.toLowerCase(), {
        key: activeKey,
        city: activeLocation.city,
        locality: activeLocation.locality,
      });
    }

    for (const p of participants) {
      const k = makeLocalityChoiceKey(p.city, p.localityLabel);
      if (!presetKeys.has(k.toLowerCase()) && !extras.has(k.toLowerCase())) {
        extras.set(k.toLowerCase(), {
          key: k,
          city: p.city || 'Custom Area',
          locality: p.localityLabel,
        });
      }
    }

    return Array.from(extras.values());
  }, [activeLocation.city, activeLocation.locality, participants]);

  const buildParticipantsForSquad = (group: GroupItem): ParticipantRowState[] => {
    const defaultFriend = nearbyDefaultChoices[0] ?? sameCityLocalities[0] ?? ALL_LOCALITY_CHOICES[0];
    const groupMembers = group.members.filter((m) => m.status === 'active').slice(0, 5);
    return groupMembers.map((m, idx) => {
      const isMe = m.userId === currentUser.id;
      const choice =
        nearbyDefaultChoices[idx % nearbyDefaultChoices.length] ??
        sameCityLocalities[(idx + 1) % sameCityLocalities.length] ??
        defaultFriend;
      return {
        id: `u-${m.userId}`,
        userId: m.userId,
        name: isMe ? `You (${currentUser.name.split(' ')[0]})` : m.name.split(' ')[0],
        city: isMe ? activeLocation.city : choice.city,
        localityLabel: isMe ? activeLocation.locality : choice.locality,
        lat: isMe ? activeLocation.lat : choice.lat,
        lng: isMe ? activeLocation.lng : choice.lng,
        travelMode: 'TRANSIT',
        maxTravelMinutes: 45,
      };
    });
  };

  const buildPairParticipants = (): ParticipantRowState[] => {
    const connectedFriends = connections.filter((c) => c.connectionStatus === 'connected');
    const firstFriend = connectedFriends[0];
    const friendName = firstFriend ? firstFriend.name.split(' ')[0] : 'Friend';
    const defaultFriend = nearbyDefaultChoices[0] ?? sameCityLocalities[0] ?? ALL_LOCALITY_CHOICES[1];
    return [
      {
        id: `u-${currentUser.id}`,
        userId: currentUser.id,
        name: `You (${currentUser.name.split(' ')[0]})`,
        city: activeLocation.city,
        localityLabel: activeLocation.locality,
        lat: activeLocation.lat,
        lng: activeLocation.lng,
        travelMode: 'TRANSIT',
        maxTravelMinutes: 45,
      },
      {
        id: firstFriend ? `u-${firstFriend.id}` : 'guest-2',
        userId: firstFriend?.id,
        name: friendName,
        city: defaultFriend.city,
        localityLabel: defaultFriend.locality,
        lat: defaultFriend.lat,
        lng: defaultFriend.lng,
        travelMode: 'TRANSIT',
        maxTravelMinutes: 45,
      },
    ];
  };

  const prevIsOpenRef = useRef(false);
  const prevGroupIdRef = useRef<number | null | undefined>(undefined);
  const calcRequestSeqRef = useRef(0);

  const acceptedFriends = useMemo(
    () => connections.filter((c) => c.connectionStatus === 'connected'),
    [connections]
  );

  const runCalculation = async (
    overrideStrategy?: MeetingRankingStrategy,
    overridePreference?: MeetingPreferenceBias,
    overrideParticipants?: ParticipantRowState[],
    overrideNearId?: string
  ) => {
    const list = overrideParticipants ?? participants;
    if (list.length < 2) {
      setErrorMsg('Add at least 2 starting areas to find a fair meeting spot.');
      return;
    }
    const reqSeq = ++calcRequestSeqRef.current;
    const useStrat = overrideStrategy ?? strategy;
    const usePref = overridePreference ?? preference;
    const useNearId = overrideNearId ?? nearParticipantId;
    setCalculating(true);
    setErrorMsg(null);
    try {
      const res = await apiFetch<{
        hubs: RankedMeetingHub[];
        dataSource: 'osrm_free_routes' | 'estimated_fallback';
      }>('/api/meeting-point/calculate', {
        method: 'POST',
        body: JSON.stringify({
          origins: list.map((p) => ({
            id: p.id,
            name: p.name,
            localityLabel: p.localityLabel,
            lat: p.lat,
            lng: p.lng,
            travelMode: p.travelMode,
            maxTravelMinutes: p.maxTravelMinutes,
          })),
          strategy: useStrat,
          preference: usePref,
          nearParticipantId: usePref === 'near_participant' ? useNearId : null,
          venueTypeHint: venueHint.trim(),
        }),
      });
      if (reqSeq !== calcRequestSeqRef.current) return;
      setRankedHubs(res.hubs ?? []);
      setDataSource(res.dataSource || 'estimated_fallback');
      setSelectedHubId(res.hubs?.[0]?.hub.id ?? null);
    } catch (err: any) {
      if (reqSeq !== calcRequestSeqRef.current) return;
      setErrorMsg(err?.message || 'Could not calculate meeting points.');
    } finally {
      if (reqSeq === calcRequestSeqRef.current) {
        setCalculating(false);
      }
    }
  };

  useEffect(() => {
    if (!isOpen) {
      prevIsOpenRef.current = false;
      calcRequestSeqRef.current += 1;
      setSearchingRowId(null);
      return;
    }

    const isJustOpening = !prevIsOpenRef.current;
    const isGroupChanged = prevGroupIdRef.current !== initialGroupId;

    if (!isJustOpening && !isGroupChanged) {
      return;
    }

    prevIsOpenRef.current = true;
    prevGroupIdRef.current = initialGroupId;

    const selectedGroup = initialGroupId
      ? groups.find((g) => g.id === initialGroupId) ?? null
      : null;

    let initialRows: ParticipantRowState[] = [];
    if (selectedGroup && selectedGroup.members.length >= 2) {
      setActiveSquadId(selectedGroup.id);
      setGroupMode('group');
      initialRows = buildParticipantsForSquad(selectedGroup);
    } else {
      setActiveSquadId(null);
      setGroupMode('pair');
      initialRows = buildPairParticipants();
    }

    setParticipants(initialRows);
    const defaultNear = initialRows[1]?.id || initialRows[0]?.id || '';
    setNearParticipantId(defaultNear);
    setRankedHubs([]);
    setSelectedHubId(null);
    setErrorMsg(null);
    setCopiedSummary(false);

    if (initialRows.length >= 2) {
      runCalculation(strategy, preference, initialRows, defaultNear);
    }
  }, [isOpen, initialGroupId]);

  // Inline custom area autocomplete search for any participant row
  useEffect(() => {
    if (!searchingRowId) {
      setRowSearchResults([]);
      return;
    }
    const clean = rowSearchQuery.trim();
    if (clean.length < 2) {
      setRowSearchResults([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      setRowSearchingBusy(true);
      try {
        const res = await apiFetch<{ suggestions: LocationAutocompleteItem[] }>(
          '/api/maps/autocomplete',
          {
            method: 'POST',
            body: JSON.stringify({
              query: clean,
              lat: activeLocation.lat,
              lng: activeLocation.lng,
            }),
          }
        );
        setRowSearchResults(res.suggestions ?? []);
      } catch {
        setRowSearchResults([]);
      } finally {
        setRowSearchingBusy(false);
      }
    }, 280);
    return () => window.clearTimeout(timer);
  }, [searchingRowId, rowSearchQuery, activeLocation.lat, activeLocation.lng]);

  if (!isOpen || typeof document === 'undefined') return null;

  const updateParticipantLocality = (rowId: string, compositeKey: string) => {
    const presetFound = ALL_LOCALITY_CHOICES.find((c) => c.key === compositeKey);
    const customIsActive =
      compositeKey.toLowerCase() ===
      makeLocalityChoiceKey(activeLocation.city, activeLocation.locality).toLowerCase();

    if (!presetFound && !customIsActive) return;

    const nextList = participants.map((p) => {
      if (p.id !== rowId) return p;
      if (presetFound) {
        return {
          ...p,
          city: presetFound.city,
          localityLabel: presetFound.locality,
          lat: presetFound.lat,
          lng: presetFound.lng,
        };
      }
      return {
        ...p,
        city: activeLocation.city,
        localityLabel: activeLocation.locality,
        lat: activeLocation.lat,
        lng: activeLocation.lng,
      };
    });
    setParticipants(nextList);
    if (nextList.length >= 2) {
      runCalculation(strategy, preference, nextList);
    }
  };

  const applyCustomAreaToRow = (
    rowId: string,
    area: { city: string; locality: string; lat: number; lng: number }
  ) => {
    const nextList = participants.map((p) =>
      p.id === rowId
        ? {
            ...p,
            city: area.city,
            localityLabel: area.locality,
            lat: area.lat,
            lng: area.lng,
          }
        : p
    );
    setParticipants(nextList);
    setSearchingRowId(null);
    setRowSearchQuery('');
    setRowSearchResults([]);
    if (nextList.length >= 2) {
      runCalculation(strategy, preference, nextList);
    }
  };

  const makeNextParticipantRow = (existingList: ParticipantRowState[]): ParticipantRowState => {
    const connectedFriends = connections.filter((c) => c.connectionStatus === 'connected');
    const usedIds = new Set(existingList.map((p) => p.userId).filter(Boolean));
    const nextFriend = connectedFriends.find((f) => !usedIds.has(f.id));
    const fallbackLoc =
      nearbyDefaultChoices[existingList.length % nearbyDefaultChoices.length] ??
      sameCityLocalities[existingList.length % sameCityLocalities.length] ??
      ALL_LOCALITY_CHOICES[0];

    return {
      id: nextFriend ? `u-${nextFriend.id}` : `guest-${Date.now()}-${existingList.length}`,
      userId: nextFriend?.id,
      name: nextFriend ? nextFriend.name.split(' ')[0] : `Friend ${existingList.length + 1}`,
      city: fallbackLoc.city,
      localityLabel: fallbackLoc.locality,
      lat: fallbackLoc.lat,
      lng: fallbackLoc.lng,
      travelMode: 'TRANSIT',
      maxTravelMinutes: 45,
    };
  };

  const handleAddParticipant = () => {
    if (participants.length >= 6) return;
    const nextList = [...participants, makeNextParticipantRow(participants)];
    setParticipants(nextList);
    setGroupMode(nextList.length > 2 ? 'group' : 'pair');
    setActiveSquadId(null);
    runCalculation(strategy, preference, nextList);
  };

  const handleRemoveParticipant = (rowId: string) => {
    if (participants.length <= 2) return;
    const nextList = participants.filter((row) => row.id !== rowId);
    setParticipants(nextList);
    setGroupMode(nextList.length > 2 ? 'group' : 'pair');
    const nextNear = nextList.some((p) => p.id === nearParticipantId)
      ? nearParticipantId
      : nextList[0]?.id || '';
    setNearParticipantId(nextNear);
    runCalculation(strategy, preference, nextList, nextNear);
  };

  const handleSwitchMode = (nextMode: 'pair' | 'group') => {
    setSearchingRowId(null);
    setGroupMode(nextMode);
    if (nextMode === 'pair') {
      setActiveSquadId(null);
      const nextList =
        participants.length >= 2 ? participants.slice(0, 2) : buildPairParticipants();
      setParticipants(nextList);
      const nextNear = nextList.some((p) => p.id === nearParticipantId)
        ? nearParticipantId
        : nextList[1]?.id || nextList[0]?.id || '';
      setNearParticipantId(nextNear);
      runCalculation(strategy, preference, nextList, nextNear);
    } else {
      let nextList = [...participants];
      if (nextList.length < 3) {
        nextList = [...nextList, makeNextParticipantRow(nextList)];
      }
      setParticipants(nextList);
      const nextNear = nextList.some((p) => p.id === nearParticipantId)
        ? nearParticipantId
        : nextList[1]?.id || nextList[0]?.id || '';
      setNearParticipantId(nextNear);
      runCalculation(strategy, preference, nextList, nextNear);
    }
  };

  const handleLoadSquad = (grp: GroupItem) => {
    setSearchingRowId(null);
    setActiveSquadId(grp.id);
    const rows = buildParticipantsForSquad(grp);
    if (rows.length >= 2) {
      setGroupMode(rows.length > 2 ? 'group' : 'pair');
      setParticipants(rows);
      const nextNear = rows[1]?.id || rows[0]?.id || '';
      setNearParticipantId(nextNear);
      runCalculation(strategy, preference, rows, nextNear);
    } else {
      onShowToast?.(`${grp.name} needs at least 2 members to calculate a midpoint.`);
    }
  };

  const selectedRankedHub =
    rankedHubs.find((h) => h.hub.id === selectedHubId) ?? rankedHubs[0] ?? null;

  const handleCopyHalfwaySummary = async () => {
    if (!selectedRankedHub) return;
    const legLines = selectedRankedHub.legs
      .map((l) => `- ${l.participantName}: ~${l.durationMinutes} min (${l.distanceKm} km from ${l.originLocality})`)
      .join('\n');
    const text = `Meet Halfway Hub: ${selectedRankedHub.hub.name}, ${selectedRankedHub.hub.city}\n${selectedRankedHub.summaryReason}\n\nTravel Breakdown:\n${legLines}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSummary(true);
      onShowToast?.('Halfway meetup breakdown copied!');
      window.setTimeout(() => setCopiedSummary(false), 2200);
    } catch {
      onShowToast?.('Could not copy summary.');
    }
  };

  const handleUseMidpointLocation = async () => {
    if (!selectedRankedHub) return;
    const hub = selectedRankedHub.hub;
    const nextLoc = {
      city: hub.city,
      locality: hub.locality || hub.name,
      label: `${hub.locality || hub.name}, ${hub.city}`,
      lat: hub.lat,
      lng: hub.lng,
    };
    setApplyingLocation(true);
    try {
      await apiFetch('/api/location', {
        method: 'PUT',
        body: JSON.stringify({
          ...nextLoc,
          source: 'search',
        }),
      }).catch(() => {});
      onSelectMidpointLocation?.(nextLoc);
      onClose();
      onShowToast?.(`Active area set to ${nextLoc.label} — generating plans for this midpoint!`);
    } finally {
      setApplyingLocation(false);
    }
  };

  const handleLaunchHubPlan = () => {
    if (!selectedRankedHub) return;
    const inviteeIds = participants
      .map((p) => p.userId)
      .filter((id): id is number => typeof id === 'number' && id !== currentUser.id);
    const friendNames = participants
      .filter((p) => p.id !== `u-${currentUser.id}`)
      .map((p) => p.name);

    onClose();
    onLaunchQuickPlan({
      title: `${selectedRankedHub.hub.name} Halfway Hangout`,
      description: `Smart Meeting Point (${selectedRankedHub.summaryReason})${
        friendNames.length ? ` with ${friendNames.join(', ')}` : ''
      }.`,
      category:
        venueHint.toLowerCase().includes('food') || venueHint.toLowerCase().includes('dinner')
          ? 'Food'
          : 'Cafes',
      location: `${selectedRankedHub.hub.locality}, ${selectedRankedHub.hub.city}`,
      city: selectedRankedHub.hub.city,
      lat: selectedRankedHub.hub.lat,
      lng: selectedRankedHub.hub.lng,
      budgetPerPerson: strategy === 'budget' ? 200 : 300,
      groupId: activeSquadId ?? undefined,
      inviteeIds,
      startNow: false,
      forcePrivate: inviteeIds.length > 0 || Boolean(activeSquadId),
    });
    onShowToast?.(`Meeting point pre-filled at ${selectedRankedHub.hub.name}!`);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[90] bg-slate-950/70 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-5 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Smart Common Meeting Point Engine"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`bg-white w-full ${
          isMaximized ? 'sm:max-w-5xl' : 'sm:max-w-md'
        } max-h-[90dvh] flex flex-col rounded-t-[2rem] sm:rounded-[2rem] border border-slate-200 overflow-hidden shadow-2xl animate-spring-pop transition-[max-width] duration-200`}
      >
        {/* Midnight Navy Hero Header */}
        <div
          className={`bg-gradient-to-br from-[#0B132B] via-[#0F172A] to-[#080D1F] ${
            isMaximized ? 'p-6 sm:p-9' : 'p-5 sm:p-6'
          } text-white shrink-0`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <p className="text-[11px] font-bold text-[#FF4D29] uppercase tracking-wider flex items-center gap-1.5">
                <Compass className="h-3.5 w-3.5" />
                <span>Halfway Meeting Engine</span>
              </p>
              <h2
                className={`font-display font-black text-white leading-tight ${
                  isMaximized ? 'text-2xl sm:text-3xl' : 'text-lg sm:text-xl'
                }`}
              >
                Meet halfway
              </h2>
              {isMaximized && (
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-2xl">
                  Compares commute times, travel fairness, and live local venues across transit, car, 2-wheeler, or walk — without exposing exact street addresses.
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                aria-label={isMaximized ? 'Minimize halfway popup' : 'Maximize halfway planner'}
                title={isMaximized ? 'Compact view' : 'Expand full planner'}
                onClick={() => setIsMaximized((v) => !v)}
                className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 transition-colors"
              >
                {isMaximized ? (
                  <Minimize2 className="h-4 w-4" />
                ) : (
                  <Maximize2 className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                aria-label="Close meeting point calculator"
                onClick={onClose}
                className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable Content */}
        <div
          className={`flex-1 overflow-y-auto ${
            isMaximized ? 'p-6 sm:p-9 space-y-7' : 'p-4 sm:p-5 space-y-4'
          }`}
        >
          {/* Mode Switch + Quick Squad Loader + Add Person */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-2xl border border-slate-200 bg-[#F8F9FA] p-1.5 gap-1.5">
              <button
                type="button"
                onClick={() => handleSwitchMode('pair')}
                className={`min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                  groupMode === 'pair' ? 'bg-[#0B132B] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                2-Person Quick
              </button>
              <button
                type="button"
                onClick={() => handleSwitchMode('group')}
                className={`min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                  groupMode === 'group' ? 'bg-[#0B132B] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Multi-Person Group ({participants.length})
              </button>
            </div>

            {participants.length < 6 && (
              <button
                type="button"
                onClick={handleAddParticipant}
                className="min-h-[44px] px-4 rounded-2xl border border-slate-200 bg-white hover:border-slate-900 text-xs sm:text-sm font-bold text-slate-900 inline-flex items-center gap-2 transition-colors"
              >
                <Plus className="h-4 w-4 text-[#FF4D29]" />
                <span>Add person</span>
              </button>
            )}
          </div>

          {groups.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap shrink-0 mr-1">
                Load Squad:
              </span>
              {groups.slice(0, 5).map((grp) => {
                const isLoaded = activeSquadId === grp.id;
                return (
                  <button
                    key={grp.id}
                    type="button"
                    onClick={() => handleLoadSquad(grp)}
                    className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-bold whitespace-nowrap transition-colors ${
                      isLoaded
                        ? 'bg-[#FF4D29] border-[#FF4D29] text-white'
                        : 'bg-[#F8F9FA] border-slate-200 text-slate-700 hover:border-slate-400'
                    }`}
                  >
                    {grp.name} ({grp.members.filter((m) => m.status === 'active').length})
                  </button>
                );
              })}
            </div>
          )}

          {acceptedFriends.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider whitespace-nowrap shrink-0 mr-1">
                Accepted Friends:
              </span>
              {acceptedFriends.slice(0, 6).map((f) => {
                const alreadyIn = participants.some((p) => p.userId === f.id);
                return (
                  <button
                    key={f.id}
                    type="button"
                    disabled={alreadyIn || participants.length >= 6}
                    onClick={() => {
                      if (alreadyIn || participants.length >= 6) return;
                      const fallbackLoc =
                        nearbyDefaultChoices[participants.length % nearbyDefaultChoices.length] ??
                        sameCityLocalities[participants.length % sameCityLocalities.length] ??
                        ALL_LOCALITY_CHOICES[0];
                      const nextRow: ParticipantRowState = {
                        id: `u-${f.id}`,
                        userId: f.id,
                        name: f.name.split(' ')[0],
                        city: fallbackLoc.city,
                        localityLabel: fallbackLoc.locality,
                        lat: fallbackLoc.lat,
                        lng: fallbackLoc.lng,
                        travelMode: 'TRANSIT',
                        maxTravelMinutes: 45,
                      };
                      const nextList = [...participants, nextRow];
                      setParticipants(nextList);
                      setGroupMode(nextList.length > 2 ? 'group' : 'pair');
                      setActiveSquadId(null);
                      runCalculation(strategy, preference, nextList);
                    }}
                    className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold whitespace-nowrap transition-colors ${
                      alreadyIn
                        ? 'bg-[#0B132B] border-[#0B132B] text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                    }`}
                  >
                    {alreadyIn ? `${f.name.split(' ')[0]} · Added` : `+ ${f.name.split(' ')[0]}`}
                  </button>
                );
              })}
            </div>
          )}

          {/* Participant Starting Areas + Modes */}
          <div className="space-y-3.5">
            {participants.map((p, idx) => {
              const currentChoiceKey = resolveLocalityChoiceKey(
                p.city,
                p.localityLabel,
                ALL_LOCALITY_CHOICES
              );
              const isSearchingThisRow = searchingRowId === p.id;

              return (
                <div
                  key={p.id}
                  className="rounded-2xl sm:rounded-3xl border border-slate-200 bg-[#F8F9FA] p-3.5 sm:p-4 space-y-2.5"
                >
                  <div
                    className={
                      isMaximized
                        ? 'grid grid-cols-1 sm:grid-cols-12 gap-3 items-center'
                        : 'flex flex-col gap-2.5'
                    }
                  >
                    <div className={isMaximized ? 'sm:col-span-3 flex items-center gap-2.5' : 'flex items-center gap-2'}>
                      <span className="h-7 w-7 rounded-full bg-[#0B132B] text-white text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                        {idx + 1}
                      </span>
                      <input
                        type="text"
                        aria-label={`Participant ${idx + 1} name`}
                        value={p.name}
                        onChange={(e) =>
                          setParticipants((prev) =>
                            prev.map((row) => (row.id === p.id ? { ...row, name: e.target.value } : row))
                          )
                        }
                        className="flex-1 min-w-0 min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-xs sm:text-sm font-bold text-slate-900 focus:outline-none focus:border-[#FF4D29]"
                      />
                      {!isMaximized && participants.length > 2 && (
                        <button
                          type="button"
                          aria-label={`Remove ${p.name}`}
                          onClick={() => handleRemoveParticipant(p.id)}
                          className="min-h-[40px] min-w-[40px] rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center shrink-0 transition-colors"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    <div className={isMaximized ? 'sm:col-span-5 flex items-center gap-2' : 'flex items-center gap-2'}>
                      <select
                        aria-label={`Starting area for ${p.name}`}
                        value={currentChoiceKey}
                        onChange={(e) => updateParticipantLocality(p.id, e.target.value)}
                        className="flex-1 min-w-0 min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none focus:border-[#FF4D29]"
                      >
                        {customChoices.length > 0 && (
                          <optgroup label="Active & Custom Areas">
                            {customChoices.map((c) => (
                              <option key={c.key} value={c.key}>
                                {c.locality} ({c.city})
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {CITY_PRESETS.map((cityGroup) => (
                          <optgroup key={cityGroup.city} label={cityGroup.city}>
                            {cityGroup.localities.map((loc) => (
                              <option
                                key={`${cityGroup.city}::${loc.locality}`}
                                value={`${cityGroup.city}::${loc.locality}`}
                              >
                                {loc.locality} ({cityGroup.city})
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>

                      <button
                        type="button"
                        aria-label={`Search custom area for ${p.name}`}
                        title="Type any area or neighbourhood"
                        onClick={() => {
                          setSearchingRowId(isSearchingThisRow ? null : p.id);
                          setRowSearchQuery('');
                          setRowSearchResults([]);
                        }}
                        className={`min-h-[40px] min-w-[40px] rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
                          isSearchingThisRow
                            ? 'bg-[#FF4D29] border-[#FF4D29] text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-900'
                        }`}
                      >
                        <Search className="h-4 w-4" />
                      </button>
                    </div>

                    <div
                      className={
                        isMaximized
                          ? 'sm:col-span-3 flex items-center gap-1.5'
                          : 'grid grid-cols-4 gap-1.5'
                      }
                    >
                      {TRAVEL_MODES.map(({ id: mId, label, Icon }) => {
                        const active = p.travelMode === mId;
                        return (
                          <button
                            key={mId}
                            type="button"
                            title={label}
                            aria-label={`${p.name} travel mode: ${label}`}
                            onClick={() => {
                              const nextList = participants.map((row) =>
                                row.id === p.id ? { ...row, travelMode: mId } : row
                              );
                              setParticipants(nextList);
                              runCalculation(strategy, preference, nextList);
                            }}
                            className={`flex-1 min-h-[38px] rounded-xl border flex items-center justify-center transition-colors ${
                              active
                                ? 'bg-[#0B132B] border-[#0B132B] text-white'
                                : 'bg-white border-slate-200 text-slate-600 hover:border-slate-400'
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                          </button>
                        );
                      })}
                    </div>

                    {isMaximized && (
                      <div className="sm:col-span-1 flex justify-end">
                        {participants.length > 2 && (
                          <button
                            type="button"
                            aria-label={`Remove ${p.name}`}
                            onClick={() => handleRemoveParticipant(p.id)}
                            className="min-h-[44px] min-w-[44px] rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 flex items-center justify-center transition-colors"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Inline Area Autocomplete Picker */}
                  {isSearchingThisRow && (
                    <div className="pt-2 border-t border-slate-200/80 space-y-2">
                      <div className="relative">
                        <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          autoFocus
                          value={rowSearchQuery}
                          onChange={(e) => setRowSearchQuery(e.target.value)}
                          placeholder={`Search neighbourhood or station for ${p.name} (e.g. Thane, Vashi, Bandra)...`}
                          className="w-full min-h-[44px] pl-10 pr-9 rounded-xl border border-slate-300 bg-white text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-[#FF4D29]"
                        />
                        {rowSearchingBusy && (
                          <Loader2 className="h-4 w-4 animate-spin text-[#FF4D29] absolute right-3 top-1/2 -translate-y-1/2" />
                        )}
                      </div>

                      {rowSearchResults.length > 0 && (
                        <div className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100 max-h-44 overflow-y-auto">
                          {rowSearchResults.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                if (typeof item.lat === 'number' && typeof item.lng === 'number') {
                                  applyCustomAreaToRow(p.id, {
                                    city: item.city || item.locality,
                                    locality: item.locality,
                                    lat: item.lat,
                                    lng: item.lng,
                                  });
                                }
                              }}
                              className="w-full px-3.5 py-2.5 text-left hover:bg-[#F8F9FA] flex items-center justify-between gap-2 text-xs"
                            >
                              <span className="inline-flex items-center gap-2 min-w-0">
                                <MapPin className="h-3.5 w-3.5 text-[#FF4D29] shrink-0" />
                                <span className="font-bold text-slate-900 truncate">{item.locality}</span>
                                <span className="text-slate-500 truncate">({item.label})</span>
                              </span>
                              <span className="text-[11px] font-bold text-[#FF4D29] shrink-0">Select</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Ranking Strategy & Flexible Preference */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-1">
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Optimise for
              </p>
              <div className="grid grid-cols-2 gap-2">
                {STRATEGY_TABS.map((tab) => {
                  const active = strategy === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setStrategy(tab.id);
                        runCalculation(tab.id, preference);
                      }}
                      className={`min-h-[44px] px-3.5 rounded-2xl border text-xs sm:text-sm font-bold text-left transition-colors ${
                        active
                          ? 'bg-[#0B132B] border-[#0B132B] text-white'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Flexible preference
              </p>
              <div className="flex flex-wrap gap-2">
                {[
                  { id: 'central', label: 'Balanced Midpoint' },
                  { id: 'near_transit', label: 'Near Metro / Transit' },
                  { id: 'near_participant', label: 'Near someone' },
                ].map((pref) => {
                  const active = preference === pref.id;
                  return (
                    <button
                      key={pref.id}
                      type="button"
                      onClick={() => {
                        const nextPref = pref.id as MeetingPreferenceBias;
                        setPreference(nextPref);
                        runCalculation(strategy, nextPref);
                      }}
                      className={`min-h-[44px] px-4 rounded-2xl border text-xs sm:text-sm font-bold transition-colors ${
                        active
                          ? 'bg-[#FF4D29] border-[#FF4D29] text-white'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                      }`}
                    >
                      {pref.label}
                    </button>
                  );
                })}
              </div>

              {preference === 'near_participant' && (
                <select
                  aria-label="Choose person to keep meetup closest to"
                  value={nearParticipantId}
                  onChange={(e) => {
                    const nextNear = e.target.value;
                    setNearParticipantId(nextNear);
                    runCalculation(strategy, preference, participants, nextNear);
                  }}
                  className="w-full min-h-[44px] rounded-2xl border border-slate-200 bg-[#F8F9FA] px-3.5 text-xs sm:text-sm font-semibold text-slate-800"
                >
                  {participants.map((p) => (
                    <option key={p.id} value={p.id}>
                      Keep meetup closest to {p.name} ({p.localityLabel})
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Venue Type Hint + Calculate Button */}
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              value={venueHint}
              onChange={(e) => setVenueHint(e.target.value)}
              placeholder="Optional vibe or spot type (e.g. 'specialty cafe', 'bowling', 'quiet dinner')..."
              className="flex-1 min-h-[52px] rounded-2xl border border-slate-200 bg-[#F8F9FA] px-4 text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-[#FF4D29]"
            />
            <button
              type="button"
              disabled={calculating}
              onClick={() => runCalculation()}
              className="min-h-[52px] px-6 rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-sm font-black inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-sm disabled:opacity-60"
            >
              {calculating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              <span>Find best meeting spot</span>
            </button>
          </div>

          {errorMsg && (
            <p className="text-xs sm:text-sm text-red-700 bg-red-50 border border-red-200 rounded-2xl px-4 py-3">
              {errorMsg}
            </p>
          )}

          {/* Results */}
          {rankedHubs.length > 0 && selectedRankedHub && (
            <div className="space-y-5 pt-4 border-t border-slate-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Top Ranked Meeting Hubs
                </p>
                <span className="text-xs font-semibold text-slate-600">
                  {dataSource === 'osrm_free_routes'
                    ? 'Route & travel time comparison'
                    : 'Estimated commute & distance matrix'}
                </span>
              </div>

              <div
                className={
                  isMaximized
                    ? 'grid grid-cols-1 md:grid-cols-3 gap-4'
                    : 'grid grid-cols-1 gap-2.5'
                }
              >
                {rankedHubs.slice(0, 3).map((item, idx) => {
                  const isSelected = selectedRankedHub.hub.id === item.hub.id;
                  return (
                    <button
                      key={item.hub.id}
                      type="button"
                      onClick={() => setSelectedHubId(item.hub.id)}
                      className={`rounded-3xl border p-5 text-left transition-all space-y-2.5 ${
                        isSelected
                          ? 'bg-[#0B132B] border-[#0B132B] text-white shadow-md'
                          : 'bg-[#F8F9FA] border-slate-200 text-slate-900 hover:border-slate-400'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p
                            className={`text-xs font-bold uppercase tracking-wider tabular-nums ${
                              isSelected ? 'text-[#FF4D29]' : 'text-slate-500'
                            }`}
                          >
                            #{idx + 1} · {item.score}/100 fit
                          </p>
                          <h3 className="font-display text-lg font-black mt-0.5">{item.hub.name}</h3>
                        </div>
                        {isSelected && <Check className="h-5 w-5 text-[#FF4D29] shrink-0" />}
                      </div>
                      <p className={`text-xs sm:text-sm ${isSelected ? 'text-slate-300' : 'text-slate-600'}`}>
                        {item.summaryReason}
                      </p>
                      <div className="pt-1 text-xs font-semibold tabular-nums flex flex-wrap gap-x-2.5 gap-y-1">
                        {item.legs.map((leg, lIdx) => (
                          <span
                            key={leg.participantId}
                            className={isSelected ? 'text-slate-200' : 'text-slate-700'}
                          >
                            {leg.participantName.split(' ')[0]}: {leg.durationMinutes}m
                            {lIdx < item.legs.length - 1 ? ' ·' : ''}
                          </span>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Detailed Breakdown for Selected Hub */}
              <div className="rounded-3xl border border-slate-200 bg-[#F8F9FA] p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <h4 className="font-display text-xl font-black text-slate-900">
                      {selectedRankedHub.hub.name} · {selectedRankedHub.hub.city}
                    </h4>
                    <p className="text-xs sm:text-sm text-slate-600">
                      {selectedRankedHub.reasons.join(' · ')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleCopyHalfwaySummary}
                      className="min-h-[44px] px-4 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
                    >
                      {copiedSummary ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4 text-[#FF4D29]" />}
                      <span>{copiedSummary ? 'Copied' : 'Copy Plan'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={applyingLocation}
                      onClick={handleUseMidpointLocation}
                      className="min-h-[44px] px-5 rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs sm:text-sm font-black inline-flex items-center gap-1.5 disabled:opacity-60"
                    >
                      {applyingLocation ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <MapPin className="h-4 w-4" />
                      )}
                      <span>Use This Location &amp; Show Plans</span>
                    </button>
                  </div>
                </div>

                {/* Per-participant trip rows */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {selectedRankedHub.legs.map((leg) => (
                    <div
                      key={leg.participantId}
                      className="rounded-2xl border border-slate-200 bg-white px-4 py-3 flex items-center justify-between gap-2 text-xs sm:text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate">{leg.participantName}</p>
                        <p className="text-xs text-slate-500 truncate">From {leg.originLocality}</p>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <p className="font-black text-[#0B132B]">{leg.durationMinutes} min</p>
                        <p className="text-[11px] text-slate-500">{leg.distanceKm} km · {leg.travelMode.toLowerCase()}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Bottom Result Bar */}
        {rankedHubs.length > 0 && selectedRankedHub && (
          <div className="px-6 sm:px-9 py-4 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Chosen Midpoint Hub · {selectedRankedHub.score}/100 fit
              </p>
              <p className="font-display text-base sm:text-lg font-black text-slate-900 truncate">
                {selectedRankedHub.hub.name}, {selectedRankedHub.hub.city}
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleLaunchHubPlan}
                className="min-h-[44px] px-4 rounded-2xl border border-slate-200 bg-[#F8F9FA] hover:bg-slate-100 text-xs sm:text-sm font-bold text-slate-800 inline-flex items-center gap-1.5"
              >
                <Users className="h-4 w-4 text-[#0B132B]" />
                <span>Quick Plan Here</span>
              </button>
              <button
                type="button"
                disabled={applyingLocation}
                onClick={handleUseMidpointLocation}
                className="min-h-[44px] px-5 rounded-2xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs sm:text-sm font-black inline-flex items-center gap-1.5 shadow-sm press-scale disabled:opacity-60"
              >
                {applyingLocation ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <MapPin className="h-4 w-4" />
                )}
                <span>Use This Location &amp; Show Plans</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
