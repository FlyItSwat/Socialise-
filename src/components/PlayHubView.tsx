import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Gamepad2,
  Loader2,
  Play,
  Sparkles,
  Trophy,
  Wand2,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import type {
  CampusChallengeItem,
  ConnectionCandidate,
  GameRoomItem,
  GroupItem,
  UserProfile,
} from '../types.ts';
import { GamesView } from './GamesView.tsx';

interface PlayHubViewProps {
  currentUser: UserProfile;
  groups: GroupItem[];
  connections?: ConnectionCandidate[];
  initialGroupId?: number | null;
  onCreditsUpdated: (nextBalance: number) => void;
  onHostGameNight: (groupId?: number | null) => void;
  onShowToast?: (msg: string) => void;
}

type PlayHubTab = 'games' | 'ai_studio' | 'challenges';
type AiGameType = 'quiz' | 'would_you_rather' | 'imposter' | 'icebreaker';

const AI_GAME_TYPES: Array<{ id: AiGameType; label: string }> = [
  { id: 'quiz', label: 'Trivia Quiz' },
  { id: 'would_you_rather', label: 'Would You Rather' },
  { id: 'imposter', label: 'Imposter Pack' },
  { id: 'icebreaker', label: 'Icebreakers' },
];

const AI_PRESETS = [
  'Our Hostel Floor Inside Jokes & 2 AM Food',
  '90s & 2000s Bollywood Road Trip Classics',
  'Weird Science, Economics & Campus Debates',
  'First-Meetup Fun Icebreakers for New Friends',
];

export function PlayHubView({
  currentUser,
  groups,
  connections = [],
  initialGroupId,
  onCreditsUpdated,
  onHostGameNight,
  onShowToast,
}: PlayHubViewProps) {
  const [hubTab, setHubTab] = useState<PlayHubTab>('games');
  const [rooms, setRooms] = useState<GameRoomItem[]>([]);
  const [activeAiRoom, setActiveAiRoom] = useState<GameRoomItem | null>(null);
  const [challenges, setChallenges] = useState<
    Array<CampusChallengeItem & { cadence?: 'daily' | 'weekly'; rewardCredits?: number }>
  >([]);
  const [loadingExtras, setLoadingExtras] = useState(true);

  const [aiPrompt, setAiPrompt] = useState('');
  const [aiType, setAiType] = useState<AiGameType>('quiz');
  const [aiGroupId, setAiGroupId] = useState<number | null>(initialGroupId ?? null);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  const [completingKey, setCompletingKey] = useState<string | null>(null);

  const loadHubExtras = useCallback(async () => {
    setLoadingExtras(true);
    try {
      const [roomsRes, chalRes] = await Promise.all([
        apiFetch<{ rooms: GameRoomItem[] }>('/api/games/rooms').catch(() => ({ rooms: [] })),
        apiFetch<{
          challenges: Array<
            CampusChallengeItem & { cadence?: 'daily' | 'weekly'; rewardCredits?: number }
          >;
        }>('/api/challenges').catch(() => ({ challenges: [] })),
      ]);
      setRooms(roomsRes.rooms ?? []);
      setChallenges(chalRes.challenges ?? []);
    } finally {
      setLoadingExtras(false);
    }
  }, []);

  useEffect(() => {
    loadHubExtras();
  }, [loadHubExtras]);

  const handleGenerateAiGame = async (e: React.FormEvent) => {
    e.preventDefault();
    const promptClean = aiPrompt.trim();
    if (promptClean.length < 3) {
      setGenError('Describe a topic or vibe (at least 3 characters).');
      return;
    }
    setGenerating(true);
    setGenError(null);
    try {
      const res = await apiFetch<{ room: GameRoomItem }>('/api/games/ai-generate', {
        method: 'POST',
        body: JSON.stringify({
          prompt: promptClean,
          gameType: aiType,
          groupId: aiGroupId,
        }),
      });
      setRooms((prev) => [res.room, ...prev]);
      setActiveAiRoom(res.room);
      setAiPrompt('');
      setHubTab('games');
      onShowToast?.(`Created "${res.room.title}" (${res.room.roomCode})`);
    } catch (err: any) {
      setGenError(err.message || 'Could not generate custom AI game.');
    } finally {
      setGenerating(false);
    }
  };

  const handleCompleteChallenge = async (key: string) => {
    setCompletingKey(key);
    try {
      const res = await apiFetch<{ ok: boolean; creditsBalance?: number }>(
        `/api/challenges/${encodeURIComponent(key)}/complete`,
        {
          method: 'POST',
          body: JSON.stringify({
            note: 'Completed in Play Hub',
            withNames: '',
          }),
        }
      );
      if (typeof res.creditsBalance === 'number') {
        onCreditsUpdated(res.creditsBalance);
      }
      await loadHubExtras();
      onShowToast?.('Challenge completed and reward credits added.');
    } catch (err: any) {
      onShowToast?.(err.message || 'Could not log challenge.');
    } finally {
      setCompletingKey(null);
    }
  };

  const completedChallengeCount = challenges.filter((c) => c.completedByMe).length;

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-10">
      {/* Minimalist Play Hub Header + Single Clean Navigation Rail */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-6 border-b border-slate-200/80">
        <div className="space-y-1.5 max-w-xl">
          <p className="text-xs font-bold text-[#FF4D29] uppercase tracking-wider inline-flex items-center gap-1.5">
            <Gamepad2 className="h-4 w-4" />
            <span>Solo &amp; Table Games</span>
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
            Play Hub
          </h1>
          <p className="text-sm text-slate-500 leading-relaxed">
            Pick solo sprints or select your group or friends first to unlock your table games.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div
            role="tablist"
            aria-label="Play Hub sections"
            className="inline-flex items-center gap-1 p-1 rounded-2xl bg-white border border-slate-200/90"
          >
            {[
              { id: 'games' as const, label: 'Games' },
              { id: 'ai_studio' as const, label: 'Custom AI Pack' },
              {
                id: 'challenges' as const,
                label:
                  challenges.length > 0
                    ? `Challenges (${completedChallengeCount}/${challenges.length})`
                    : 'Challenges',
              },
            ].map((t) => {
              const active = hubTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setHubTab(t.id)}
                  className={`min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-[#0B132B] text-white'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onHostGameNight(aiGroupId)}
            className="min-h-[44px] px-4 rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Sparkles className="h-4 w-4" />
            <span>Schedule game night</span>
          </button>
        </div>
      </section>

      {/* TAB 1: Curated Solo & Crew-Gated Games */}
      {hubTab === 'games' && (
        <div id="games-catalog-stage">
          <GamesView
            currentUser={currentUser}
            groups={groups}
            connections={connections}
            initialGroupId={initialGroupId}
            activeAiRoom={activeAiRoom}
            onClearAiRoom={() => setActiveAiRoom(null)}
            onCreditsUpdated={onCreditsUpdated}
            onHostGameNight={onHostGameNight}
          />
        </div>
      )}

      {/* TAB 2: AI Custom Pack Generator + Saved Rooms */}
      {hubTab === 'ai_studio' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleGenerateAiGame}
            className="lg:col-span-7 bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 space-y-5"
          >
            <div>
              <p className="text-xs font-bold text-[#FF4D29] uppercase tracking-wider inline-flex items-center gap-1.5">
                <Wand2 className="h-4 w-4" />
                <span>Custom Table Deck</span>
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 mt-1">
                Build a custom pack for your table
              </h2>
            </div>

            {genError && (
              <div
                role="alert"
                className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700"
              >
                {genError}
              </div>
            )}

            <div className="flex flex-wrap gap-2.5">
              {AI_GAME_TYPES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setAiType(t.id)}
                  className={`min-h-[44px] px-4 rounded-xl text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap ${
                    aiType === t.id
                      ? 'bg-[#0B132B] border-[#0B132B] text-white'
                      : 'bg-[#FAF9F6] border-slate-200 text-slate-700 hover:border-slate-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="space-y-3">
              <input
                type="text"
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="e.g. Quiz about 2010s Bollywood & hostel memes..."
                className="w-full min-h-[46px] rounded-xl border border-slate-200 bg-[#FAF9F6] px-4 text-sm text-slate-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#FF4D29]/25 focus:border-[#FF4D29]"
              />
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                {groups.length > 0 ? (
                  <select
                    aria-label="Optional squad for AI game"
                    value={aiGroupId ?? ''}
                    onChange={(e) => setAiGroupId(e.target.value ? Number(e.target.value) : null)}
                    className="min-h-[44px] flex-1 sm:flex-initial min-w-[160px] rounded-xl border border-slate-200 bg-white px-3.5 text-xs sm:text-sm font-medium text-slate-700"
                  >
                    <option value="">Any circle</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span />
                )}
                <button
                  type="submit"
                  disabled={generating}
                  className="min-h-[44px] px-5 rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  {generating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  <span>Generate &amp; open</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              {AI_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAiPrompt(preset)}
                  className="min-h-[44px] px-3.5 py-1.5 rounded-xl bg-[#FAF9F6] border border-slate-200 hover:border-slate-400 text-xs font-medium text-slate-700 text-left"
                >
                  {preset}
                </button>
              ))}
            </div>
          </form>

          <div className="lg:col-span-5 bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-slate-900">Saved game rooms</h3>
              <span className="text-xs font-semibold text-slate-500 tabular-nums">
                {rooms.length} saved
              </span>
            </div>

            {loadingExtras ? (
              <p className="text-xs text-slate-500">Loading rooms...</p>
            ) : rooms.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-[#FAF9F6] p-4 text-xs text-slate-500 leading-relaxed">
                Generate a custom pack on the left to save a playable room code for your group.
              </div>
            ) : (
              <div className="space-y-3 max-h-[320px] overflow-y-auto pr-1">
                {rooms.slice(0, 8).map((room) => (
                  <div
                    key={room.id}
                    className="rounded-2xl border border-slate-200 bg-[#FAF9F6] p-4 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-[#FF4D29] tabular-nums">
                        {room.roomCode} · {room.isAiGenerated ? 'AI Custom' : room.gameId}
                      </p>
                      <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                        {room.title}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveAiRoom(room);
                        setHubTab('games');
                      }}
                      className="min-h-[44px] px-4 rounded-xl bg-[#0B132B] hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 shrink-0"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>Open</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* TAB 3: Spontaneous Social Challenges */}
      {hubTab === 'challenges' && (
        <section className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900 flex items-center gap-2">
                <Trophy className="h-5 w-5 text-[#FF4D29]" />
                <span>Spontaneous Social Challenges</span>
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                Real offline prompts that reward bonus credits when logged.
              </p>
            </div>
            <span className="text-xs font-semibold text-slate-600 tabular-nums">
              {completedChallengeCount}/{challenges.length} completed
            </span>
          </div>

          {challenges.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">No active challenges right now.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {challenges.map((ch) => (
                <div
                  key={ch.key}
                  className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 ${
                    ch.completedByMe
                      ? 'border-teal-200 bg-teal-50/40'
                      : 'border-slate-200 bg-[#FAF9F6]'
                  }`}
                >
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-[#FF4D29] tabular-nums">
                      {(ch.cadence || 'weekly').toUpperCase()} · {ch.category} · +{ch.rewardCredits ?? 2} cr
                    </p>
                    <p className="text-sm font-bold text-slate-900">{ch.title}</p>
                    <p className="text-xs text-slate-600 leading-relaxed">{ch.description}</p>
                  </div>

                  {ch.completedByMe ? (
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 pt-1">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Completed</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={completingKey === ch.key}
                      onClick={() => handleCompleteChallenge(ch.key)}
                      className="min-h-[44px] w-full px-4 rounded-xl bg-[#0B132B] hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                    >
                      {completingKey === ch.key ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Award className="h-4 w-4 text-[#FF7A59]" />
                      )}
                      <span>Complete &amp; claim +{ch.rewardCredits ?? 2} cr</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
