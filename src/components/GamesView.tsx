import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Flame,
  Gamepad2,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  Sparkles,
  Timer,
  Trophy,
  User,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api.ts';
import {
  ConnectionCandidate,
  GameLeaderboardEntry,
  GameRoomItem,
  GroupItem,
  HotTakeSummary,
  UserProfile,
} from '../types.ts';
import {
  CustomQuestionPack,
  filterGamesByMode,
  GROUP_QUIZ_DECKS,
  loadCustomPacksFromStorage,
  PartyGameId,
  PlayRosterMode,
  saveCustomPacksToStorage,
  WORD_SCRAMBLE_PUZZLES,
} from '../utils/partyGames.ts';
import { PartyGameStage } from './PartyGameStage.tsx';
import { CardGridSkeleton } from './LoadingSkeletons.tsx';

interface GamesViewProps {
  currentUser: UserProfile;
  groups: GroupItem[];
  connections?: ConnectionCandidate[];
  initialGroupId?: number | null;
  activeAiRoom?: GameRoomItem | null;
  onClearAiRoom?: () => void;
  onCreditsUpdated: (nextBalance: number) => void;
  onHostGameNight: (groupId?: number | null) => void;
}

const PATTERN_ICONS = ['🍕', '⚽', '🎸', '☕', '🏔️', '🎲', '🎬', '🛵'];

function buildShuffledDeck(): Array<{ id: number; symbol: string; matched: boolean }> {
  const doubled = [...PATTERN_ICONS, ...PATTERN_ICONS];
  for (let i = doubled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [doubled[i], doubled[j]] = [doubled[j], doubled[i]];
  }
  return doubled.map((symbol, idx) => ({ id: idx, symbol, matched: false }));
}

function dedupePlayers(names: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of names) {
    const clean = raw.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

export function GamesView({
  currentUser,
  groups,
  connections = [],
  initialGroupId,
  activeAiRoom = null,
  onClearAiRoom,
  onCreditsUpdated,
}: GamesViewProps) {
  const acceptedFriends = useMemo(
    () => connections.filter((c) => c.connectionStatus === 'connected'),
    [connections]
  );

  const selfFirst = currentUser.name.split(' ')[0] || 'You';

  // Step 1 Gate: User must choose Play Solo OR pick a Group / Friends before game cards appear
  const [playMode, setPlayMode] = useState<PlayRosterMode | null>(
    initialGroupId ? 'multiplayer' : null
  );
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(initialGroupId ?? null);
  const [selectedFriendIds, setSelectedFriendIds] = useState<number[]>([]);
  const [customGuests, setCustomGuests] = useState<string[]>([]);
  const [newPlayerInput, setNewPlayerInput] = useState('');

  const [selectedGame, setSelectedGame] = useState<PartyGameId | null>(null);
  const [customPacks, setCustomPacks] = useState<CustomQuestionPack[]>(() =>
    loadCustomPacksFromStorage()
  );

  const [leaderboard, setLeaderboard] = useState<GameLeaderboardEntry[]>([]);
  const [hotTakes, setHotTakes] = useState<HotTakeSummary[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  // Pattern Blitz (Solo) state
  const [cards, setCards] = useState(() => buildShuffledDeck());
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [patternStartTime, setPatternStartTime] = useState<number | null>(null);
  const [patternDoneScore, setPatternDoneScore] = useState<number | null>(null);

  // 60s Trivia Sprint (Solo) state
  const soloQuestions = useMemo(
    () => GROUP_QUIZ_DECKS.flatMap((d) => d.questions),
    []
  );
  const [triviaIdx, setTriviaIdx] = useState(0);
  const [triviaSeconds, setTriviaSeconds] = useState(60);
  const [triviaScore, setTriviaScore] = useState(0);
  const [triviaStreak, setTriviaStreak] = useState(0);
  const [triviaPickedIdx, setTriviaPickedIdx] = useState<number | null>(null);
  const [triviaFinished, setTriviaFinished] = useState(false);

  // Campus Word Scramble (Solo) state
  const [scrambleIdx, setScrambleIdx] = useState(0);
  const [scrambleGuess, setScrambleGuess] = useState('');
  const [scrambleShowHint, setScrambleShowHint] = useState(false);
  const [scrambleSolvedCount, setScrambleSolvedCount] = useState(0);
  const [scrambleScore, setScrambleScore] = useState(0);
  const [scrambleFeedback, setScrambleFeedback] = useState<string | null>(null);
  const [scrambleDone, setScrambleDone] = useState(false);

  const [savingScore, setSavingScore] = useState(false);
  const [creditBanner, setCreditBanner] = useState<string | null>(null);

  useEffect(() => {
    if (initialGroupId) {
      setPlayMode('multiplayer');
      setSelectedGroupId(initialGroupId);
      setSelectedFriendIds([]);
    }
  }, [initialGroupId]);

  const players = useMemo(() => {
    if (playMode === 'solo') return [selfFirst];
    const fromGroup = selectedGroupId
      ? groups.find((g) => g.id === selectedGroupId)?.members.map((m) => m.name.split(' ')[0]) ?? []
      : [];
    const fromFriends = acceptedFriends
      .filter((f) => selectedFriendIds.includes(f.id))
      .map((f) => f.name.split(' ')[0]);
    return dedupePlayers([selfFirst, ...fromGroup, ...fromFriends, ...customGuests]);
  }, [playMode, selfFirst, selectedGroupId, groups, acceptedFriends, selectedFriendIds, customGuests]);

  const crewReady = useMemo(() => {
    if (activeAiRoom) return true;
    if (playMode === 'solo') return true;
    if (playMode === 'multiplayer') {
      return (
        selectedGroupId !== null ||
        selectedFriendIds.length > 0 ||
        customGuests.length > 0
      );
    }
    return false;
  }, [activeAiRoom, playMode, selectedGroupId, selectedFriendIds.length, customGuests.length]);

  const activeCatalog = useMemo(() => {
    if (!playMode) return [];
    return filterGamesByMode(playMode);
  }, [playMode]);

  const loadGamesData = useCallback(async () => {
    setLoadingData(true);
    try {
      const res = await apiFetch<{
        leaderboard: GameLeaderboardEntry[];
        hotTakes: HotTakeSummary[];
      }>('/api/games');
      setLeaderboard(res.leaderboard);
      setHotTakes(res.hotTakes);
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    loadGamesData();
  }, [loadGamesData]);

  const handleSaveCustomPacks = (next: CustomQuestionPack[]) => {
    setCustomPacks(next);
    saveCustomPacksToStorage(next);
  };

  const handleAddPlayer = (rawName: string) => {
    const clean = rawName.trim();
    if (!clean) return;
    setCustomGuests((prev) => dedupePlayers([...prev, clean]));
  };

  const submitScore = useCallback(
    async (
      gameKey: 'trivia' | 'pattern_blitz',
      score: number,
      detailLabel: string
    ) => {
      setSavingScore(true);
      setCreditBanner(null);
      try {
        const res = await apiFetch<{ creditsBalance: number }>('/api/games/score', {
          method: 'POST',
          body: JSON.stringify({ gameKey, score, detailLabel }),
        });
        if (res.creditsBalance > currentUser.creditsBalance) {
          onCreditsUpdated(res.creditsBalance);
          setCreditBanner('Earned +1 reward credit for scoring 200+!');
        }
        await loadGamesData();
      } finally {
        setSavingScore(false);
      }
    },
    [currentUser.creditsBalance, loadGamesData, onCreditsUpdated]
  );

  // Solo Trivia Countdown Timer
  useEffect(() => {
    if (selectedGame !== 'solo_trivia_sprint' || triviaFinished) return;
    const timer = window.setInterval(() => {
      setTriviaSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          setTriviaFinished(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [selectedGame, triviaFinished]);

  const resetTriviaSprint = () => {
    setTriviaIdx(0);
    setTriviaSeconds(60);
    setTriviaScore(0);
    setTriviaStreak(0);
    setTriviaPickedIdx(null);
    setTriviaFinished(false);
    setCreditBanner(null);
  };

  const handlePickTriviaAnswer = (optIdx: number) => {
    if (triviaPickedIdx !== null || triviaFinished) return;
    const q = soloQuestions[triviaIdx % soloQuestions.length];
    const isCorrect = optIdx === q.correctIndex;
    setTriviaPickedIdx(optIdx);
    const nextStreak = isCorrect ? triviaStreak + 1 : 0;
    const nextScore = isCorrect ? triviaScore + 60 + nextStreak * 15 : triviaScore;
    setTriviaStreak(nextStreak);
    setTriviaScore(nextScore);

    window.setTimeout(() => {
      const nextIdx = triviaIdx + 1;
      if (nextIdx >= soloQuestions.length) {
        setTriviaFinished(true);
        if (nextScore > 0) {
          submitScore('trivia', nextScore, `60s Sprint · ${nextStreak} streak`);
        }
      } else {
        setTriviaIdx(nextIdx);
        setTriviaPickedIdx(null);
      }
    }, 550);
  };

  useEffect(() => {
    if (selectedGame === 'solo_trivia_sprint' && triviaFinished && triviaSeconds === 0 && triviaScore > 0) {
      submitScore('trivia', triviaScore, `60s Sprint · ${triviaIdx} Qs`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [triviaFinished, triviaSeconds]);

  // Solo Word Scramble Handlers
  const scrambleSubset = useMemo(() => WORD_SCRAMBLE_PUZZLES.slice(0, 5), []);
  const currentScramble = scrambleSubset[scrambleIdx] ?? scrambleSubset[0];

  const resetScramble = () => {
    setScrambleIdx(0);
    setScrambleGuess('');
    setScrambleShowHint(false);
    setScrambleSolvedCount(0);
    setScrambleScore(0);
    setScrambleFeedback(null);
    setScrambleDone(false);
    setCreditBanner(null);
  };

  const advanceScramble = (nextScore: number, nextSolved: number) => {
    if (scrambleIdx + 1 >= scrambleSubset.length) {
      setScrambleDone(true);
      if (nextScore > 0) {
        submitScore('pattern_blitz', nextScore, `Word Scramble · ${nextSolved}/5 solved`);
      }
    } else {
      setScrambleIdx((i) => i + 1);
      setScrambleGuess('');
      setScrambleShowHint(false);
      setScrambleFeedback(null);
    }
  };

  const handleSubmitScramble = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentScramble || scrambleDone) return;
    const clean = scrambleGuess.trim().toUpperCase();
    if (!clean) return;
    if (clean === currentScramble.word) {
      const pts = scrambleShowHint ? 55 : 90;
      const nextScore = scrambleScore + pts;
      const nextSolved = scrambleSolvedCount + 1;
      setScrambleScore(nextScore);
      setScrambleSolvedCount(nextSolved);
      setScrambleFeedback(`Nice! +${pts} pts`);
      window.setTimeout(() => advanceScramble(nextScore, nextSolved), 500);
    } else {
      setScrambleFeedback('Not quite — check the letters or reveal the hint.');
    }
  };

  // Pattern Blitz Handlers
  const handleFlipCard = (idx: number) => {
    if (patternDoneScore !== null) return;
    if (flippedIndices.length >= 2 || flippedIndices.includes(idx) || cards[idx].matched) {
      return;
    }
    if (patternStartTime === null) {
      setPatternStartTime(Date.now());
    }
    const nextFlipped = [...flippedIndices, idx];
    setFlippedIndices(nextFlipped);

    if (nextFlipped.length === 2) {
      const nextMoves = moves + 1;
      setMoves(nextMoves);
      const [a, b] = nextFlipped;
      if (cards[a].symbol === cards[b].symbol) {
        const updated = cards.map((c, i) =>
          i === a || i === b ? { ...c, matched: true } : c
        );
        setCards(updated);
        setFlippedIndices([]);
        if (updated.every((c) => c.matched)) {
          const secs = Math.max(1, Math.round((Date.now() - (patternStartTime ?? Date.now())) / 1000));
          const finalScore = Math.max(180, 1200 - nextMoves * 35 - secs * 6);
          setPatternDoneScore(finalScore);
          submitScore('pattern_blitz', finalScore, `${nextMoves} moves · ${secs}s`);
        }
      } else {
        setTimeout(() => setFlippedIndices([]), 600);
      }
    }
  };

  const resetPattern = () => {
    setCards(buildShuffledDeck());
    setFlippedIndices([]);
    setMoves(0);
    setPatternStartTime(null);
    setPatternDoneScore(null);
    setCreditBanner(null);
  };

  const handleVoteHotTake = async (promptKey: string, stance: 'agree' | 'disagree' | 'spicy') => {
    await apiFetch('/api/games/hot-takes', {
      method: 'POST',
      body: JSON.stringify({ promptKey, stance }),
    });
    await loadGamesData();
  };

  const matchedPairs = useMemo(() => cards.filter((c) => c.matched).length / 2, [cards]);

  const handleSelectPlayMode = (mode: PlayRosterMode) => {
    setPlayMode(mode);
    setSelectedGame(null);
    onClearAiRoom?.();
    if (mode === 'solo') {
      setSelectedGroupId(null);
      setSelectedFriendIds([]);
      setCustomGuests([]);
    }
  };

  return (
    <div className="space-y-8">
      {/* STEP 1: REQUIRED WHO'S PLAYING SELECTOR (SOLO OR GROUP/FRIENDS) */}
      <section
        aria-label="Choose who is playing"
        className="bg-white border border-slate-200/90 rounded-3xl p-6 sm:p-7 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#FF4D29]">
              Step 1 · Who&apos;s Playing?
            </p>
            <h2 className="font-display text-xl font-bold text-slate-900 mt-0.5">
              Choose Solo or pick a Group / Friends to unlock games
            </h2>
          </div>

          {crewReady && !activeAiRoom && (
            <button
              type="button"
              onClick={() => {
                setPlayMode(null);
                setSelectedGroupId(null);
                setSelectedFriendIds([]);
                setCustomGuests([]);
                setSelectedGame(null);
              }}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 hover:border-slate-400 text-xs sm:text-sm font-semibold text-slate-600 whitespace-nowrap"
            >
              Reset selection
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <button
            type="button"
            data-testid="play-mode-solo"
            aria-pressed={playMode === 'solo'}
            onClick={() => handleSelectPlayMode('solo')}
            className={`text-left rounded-2xl border p-5 sm:p-6 transition-all flex items-start justify-between gap-3 min-h-[88px] ${
              playMode === 'solo'
                ? 'border-[#0B132B] bg-[#0B132B] text-white'
                : 'border-slate-200 bg-[#FAF9F6] hover:border-slate-400 text-slate-900'
            }`}
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 font-display text-base font-bold">
                <User className={`h-4 w-4 ${playMode === 'solo' ? 'text-[#FF4D29]' : 'text-slate-700'}`} />
                <span>Play Solo</span>
              </div>
              <p className={`text-xs leading-relaxed ${playMode === 'solo' ? 'text-slate-300' : 'text-slate-500'}`}>
                1-player timed sprints: Pattern Blitz, 60s Trivia &amp; Word Scramble.
              </p>
            </div>
            {playMode === 'solo' && <Check className="h-4 w-4 text-[#FF4D29] shrink-0 mt-1" />}
          </button>

          <button
            type="button"
            data-testid="play-mode-multiplayer"
            aria-pressed={playMode === 'multiplayer'}
            onClick={() => handleSelectPlayMode('multiplayer')}
            className={`text-left rounded-2xl border p-5 sm:p-6 transition-all flex items-start justify-between gap-3 min-h-[88px] ${
              playMode === 'multiplayer'
                ? 'border-[#0B132B] bg-[#0B132B] text-white'
                : 'border-slate-200 bg-[#FAF9F6] hover:border-slate-400 text-slate-900'
            }`}
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 font-display text-base font-bold">
                <Users className={`h-4 w-4 ${playMode === 'multiplayer' ? 'text-[#FF4D29]' : 'text-slate-700'}`} />
                <span>Play with Group or Friends</span>
              </div>
              <p className={`text-xs leading-relaxed ${playMode === 'multiplayer' ? 'text-slate-300' : 'text-slate-500'}`}>
                Pick a squad or accepted friends below to reveal table &amp; party games.
              </p>
            </div>
            {playMode === 'multiplayer' && <Check className="h-4 w-4 text-[#FF4D29] shrink-0 mt-1" />}
          </button>
        </div>

        {/* Group / Friends Crew Picker (shown when Multiplayer is chosen) */}
        {playMode === 'multiplayer' && (
          <div className="pt-4 border-t border-slate-100 space-y-4">
            {groups.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-500">Pick a group:</p>
                <div className="flex flex-wrap gap-2.5">
                  {groups.map((grp) => {
                    const active = selectedGroupId === grp.id;
                    return (
                      <button
                        key={grp.id}
                        type="button"
                        data-testid={`play-group-${grp.id}`}
                        onClick={() =>
                          setSelectedGroupId((prev) => (prev === grp.id ? null : grp.id))
                        }
                        className={`min-h-[44px] px-4 rounded-xl border text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-[#0B132B] border-[#0B132B] text-white'
                            : 'bg-[#FAF9F6] border-slate-200 text-slate-700 hover:border-slate-400'
                        }`}
                      >
                        {grp.name} ({grp.members.length})
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {acceptedFriends.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-500">
                  Or select accepted friends:
                </p>
                <div className="flex flex-wrap gap-2.5">
                  {acceptedFriends.slice(0, 10).map((fr) => {
                    const selected = selectedFriendIds.includes(fr.id);
                    return (
                      <button
                        key={fr.id}
                        type="button"
                        data-testid={`play-friend-${fr.id}`}
                        onClick={() =>
                          setSelectedFriendIds((prev) =>
                            prev.includes(fr.id)
                              ? prev.filter((id) => id !== fr.id)
                              : [...prev, fr.id]
                          )
                        }
                        className={`min-h-[44px] px-4 rounded-xl border text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                          selected
                            ? 'bg-[#FF4D29] border-[#FF4D29] text-white'
                            : 'bg-white border-slate-200 text-slate-700 hover:border-slate-400'
                        }`}
                      >
                        {selected ? `✓ ${fr.name.split(' ')[0]}` : `+ ${fr.name.split(' ')[0]}`}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Add guest / view live roster */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <span className="text-xs font-semibold text-slate-500 mr-1">
                Table ({players.length}):
              </span>
              {players.map((p, idx) => (
                <span
                  key={`${p}-${idx}`}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-100 text-xs font-semibold text-slate-800"
                >
                  <span>{p}</span>
                  {customGuests.includes(p) && (
                    <button
                      type="button"
                      aria-label={`Remove guest ${p}`}
                      onClick={() => setCustomGuests((prev) => prev.filter((g) => g !== p))}
                      className="text-slate-400 hover:text-red-600 p-1"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </span>
              ))}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleAddPlayer(newPlayerInput);
                  setNewPlayerInput('');
                }}
                className="inline-flex items-center gap-2"
              >
                <input
                  type="text"
                  aria-label="Add friend or guest name"
                  value={newPlayerInput}
                  onChange={(e) => setNewPlayerInput(e.target.value)}
                  placeholder="Add player..."
                  className="w-32 min-h-[44px] rounded-xl border border-slate-200 bg-[#FAF9F6] px-3 text-xs sm:text-sm focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-800 inline-flex items-center gap-1.5"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add</span>
                </button>
              </form>
            </div>
          </div>
        )}
      </section>

      {creditBanner && (
        <div className="rounded-2xl bg-teal-50 border border-teal-200 px-4 py-3 text-sm text-teal-900 font-medium">
          {creditBanner}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Game Area */}
        <div className="lg:col-span-8">
          {!crewReady ? (
            <div
              data-testid="play-crew-gate-prompt"
              className="bg-white border border-dashed border-slate-300 rounded-3xl p-10 sm:p-14 text-center space-y-3"
            >
              <Lock className="h-8 w-8 text-slate-400 mx-auto" />
              <h3 className="font-display text-lg font-bold text-slate-900">
                {playMode === 'multiplayer'
                  ? 'Select a group or at least 1 friend above'
                  : 'Choose Play Solo or Group / Friends first'}
              </h3>
              <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
                {playMode === 'multiplayer'
                  ? 'Once your crew is picked, your curated multiplayer table games will appear right here.'
                  : 'We tailor the game lineup cleanly to solo play or your selected circle.'}
              </p>
            </div>
          ) : selectedGame === null && !activeAiRoom ? (
            <div className="space-y-4">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  {playMode === 'solo' ? 'Solo Games' : `Table Games for ${players.slice(0, 3).join(', ')}${players.length > 3 ? ` +${players.length - 3}` : ''}`}
                </h3>
                <span className="text-xs font-medium text-slate-500 tabular-nums">
                  {activeCatalog.length} curated games
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {activeCatalog.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    data-testid={`game-card-${g.id}`}
                    onClick={() => {
                      if (g.id === 'solo_trivia_sprint') resetTriviaSprint();
                      if (g.id === 'word_scramble') resetScramble();
                      if (g.id === 'pattern_blitz') resetPattern();
                      setSelectedGame(g.id);
                    }}
                    className="w-full h-full min-h-[168px] text-left bg-white border border-slate-200/90 hover:border-[#0B132B] rounded-3xl p-6 flex flex-col justify-between gap-4 transition-colors group"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <span className="block text-xs font-semibold text-[#FF4D29] tabular-nums">
                        {g.playersLabel} · {g.durationLabel}
                      </span>
                      <h4 className="font-display text-lg font-bold text-slate-900 group-hover:text-[#FF4D29] transition-colors">
                        {g.title}
                      </h4>
                      <p className="text-sm text-slate-500 leading-relaxed line-clamp-2">
                        {g.tagline}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs font-semibold text-slate-700">
                      <span>{playMode === 'solo' ? 'Single player' : `${players.length} players ready`}</span>
                      <span className="text-[#FF4D29] font-bold">Play →</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-3xl p-5 sm:p-7">
              {selectedGame === 'pattern_blitz' ? (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                    <button
                      type="button"
                      onClick={() => setSelectedGame(null)}
                      className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 bg-[#FAF9F6] text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>All games</span>
                    </button>
                    <div className="flex items-center gap-3">
                      <span className="text-xs text-slate-500 tabular-nums">
                        Matches: {matchedPairs}/8 · Moves: {moves}
                      </span>
                      <button
                        type="button"
                        onClick={resetPattern}
                        className="min-h-[36px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Reset</span>
                      </button>
                    </div>
                  </div>

                  <h3 className="font-display text-xl font-bold text-slate-900 flex items-center gap-2">
                    <Gamepad2 className="h-5 w-5 text-[#FF4D29]" />
                    <span>Pattern Blitz</span>
                  </h3>

                  {patternDoneScore !== null ? (
                    <div className="py-8 text-center space-y-3">
                      <Trophy className="h-10 w-10 text-[#FF4D29] mx-auto" />
                      <p className="font-display text-2xl font-bold text-slate-900 tabular-nums">
                        Cleared in {moves} moves ({patternDoneScore} pts)
                      </p>
                      <button
                        type="button"
                        onClick={resetPattern}
                        className="min-h-[42px] px-5 rounded-xl bg-[#0B132B] text-white text-xs font-semibold"
                      >
                        Play again
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-4 gap-2.5 max-w-md mx-auto">
                      {cards.map((card, idx) => {
                        const revealed = card.matched || flippedIndices.includes(idx);
                        return (
                          <button
                            key={card.id}
                            type="button"
                            aria-label={revealed ? `Card ${card.symbol}` : `Hidden card ${idx + 1}`}
                            onClick={() => handleFlipCard(idx)}
                            className={`aspect-square rounded-2xl border text-2xl font-bold flex items-center justify-center transition-all ${
                              card.matched
                                ? 'bg-teal-50 border-teal-300'
                                : revealed
                                ? 'bg-white border-slate-900 shadow-sm'
                                : 'bg-[#0B132B] border-[#0B132B] text-slate-400 hover:bg-slate-800'
                            }`}
                          >
                            {revealed ? card.symbol : '?'}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : selectedGame === 'solo_trivia_sprint' ? (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                    <button
                      type="button"
                      onClick={() => setSelectedGame(null)}
                      className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 bg-[#FAF9F6] text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>All games</span>
                    </button>
                    <div className="flex items-center gap-4 text-xs font-bold tabular-nums">
                      <span className="inline-flex items-center gap-1 text-[#FF4D29]">
                        <Timer className="h-3.5 w-3.5" />
                        <span>{triviaSeconds}s</span>
                      </span>
                      <span className="text-slate-700">{triviaScore} pts</span>
                      <span className="text-slate-500">Streak {triviaStreak}</span>
                    </div>
                  </div>

                  {triviaFinished ? (
                    <div className="py-8 text-center space-y-3">
                      <Trophy className="h-10 w-10 text-[#FF4D29] mx-auto" />
                      <h3 className="font-display text-2xl font-bold text-slate-900 tabular-nums">
                        Final Score: {triviaScore} pts
                      </h3>
                      <button
                        type="button"
                        onClick={resetTriviaSprint}
                        className="min-h-[42px] px-5 rounded-xl bg-[#0B132B] text-white text-xs font-semibold"
                      >
                        Play another sprint
                      </button>
                    </div>
                  ) : (
                    (() => {
                      const q = soloQuestions[triviaIdx % soloQuestions.length];
                      return (
                        <div className="space-y-4">
                          <p className="text-xs font-semibold text-slate-400 tabular-nums">
                            Question {triviaIdx + 1} of {soloQuestions.length}
                          </p>
                          <h3 className="font-display text-lg sm:text-xl font-bold text-slate-900">
                            {q.question}
                          </h3>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {q.options.map((opt, oIdx) => {
                              const picked = triviaPickedIdx === oIdx;
                              const correct = triviaPickedIdx !== null && oIdx === q.correctIndex;
                              return (
                                <button
                                  key={oIdx}
                                  type="button"
                                  disabled={triviaPickedIdx !== null}
                                  onClick={() => handlePickTriviaAnswer(oIdx)}
                                  className={`min-h-[46px] px-4 py-3 rounded-xl border text-left text-sm font-semibold transition-colors ${
                                    correct
                                      ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                                      : picked
                                      ? 'bg-red-50 border-red-300 text-red-900'
                                      : 'bg-[#FAF9F6] border-slate-200 hover:border-slate-900 text-slate-800'
                                  }`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()
                  )}
                </div>
              ) : selectedGame === 'word_scramble' ? (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
                    <button
                      type="button"
                      onClick={() => setSelectedGame(null)}
                      className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 bg-[#FAF9F6] text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>All games</span>
                    </button>
                    <span className="text-xs font-bold text-slate-600 tabular-nums">
                      Word {scrambleIdx + 1}/5 · {scrambleScore} pts
                    </span>
                  </div>

                  {scrambleDone ? (
                    <div className="py-8 text-center space-y-3">
                      <Trophy className="h-10 w-10 text-[#FF4D29] mx-auto" />
                      <h3 className="font-display text-2xl font-bold text-slate-900 tabular-nums">
                        {scrambleSolvedCount}/5 Solved ({scrambleScore} pts)
                      </h3>
                      <button
                        type="button"
                        onClick={resetScramble}
                        className="min-h-[42px] px-5 rounded-xl bg-[#0B132B] text-white text-xs font-semibold"
                      >
                        Play again
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-5 max-w-md mx-auto text-center py-3">
                      <p className="text-xs font-bold uppercase tracking-wider text-[#FF4D29]">
                        Unscramble the word
                      </p>
                      <p className="font-display text-3xl sm:text-4xl font-black tracking-[0.22em] text-slate-900">
                        {currentScramble.scrambled}
                      </p>
                      {scrambleShowHint && (
                        <p className="text-xs text-slate-600 bg-[#FAF9F6] border border-slate-200 rounded-xl px-3 py-2 inline-block">
                          Hint: {currentScramble.hint}
                        </p>
                      )}
                      {scrambleFeedback && (
                        <p className="text-xs font-semibold text-[#FF4D29]">{scrambleFeedback}</p>
                      )}
                      <form onSubmit={handleSubmitScramble} className="flex gap-2">
                        <input
                          type="text"
                          value={scrambleGuess}
                          onChange={(e) => setScrambleGuess(e.target.value)}
                          placeholder="Type answer..."
                          aria-label="Your unscrambled word"
                          className="flex-1 min-h-[44px] rounded-xl border border-slate-200 px-3.5 text-sm font-semibold uppercase tracking-wider text-center focus:outline-none focus:border-[#0B132B]"
                        />
                        <button
                          type="submit"
                          className="min-h-[44px] px-5 rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs font-bold"
                        >
                          Check
                        </button>
                      </form>
                      <div className="flex items-center justify-center gap-3 text-xs">
                        {!scrambleShowHint && (
                          <button
                            type="button"
                            onClick={() => setScrambleShowHint(true)}
                            className="text-slate-500 hover:text-slate-900 font-semibold inline-flex items-center gap-1"
                          >
                            <Sparkles className="h-3.5 w-3.5 text-[#FF4D29]" />
                            <span>Show hint</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => advanceScramble(scrambleScore, scrambleSolvedCount)}
                          className="text-slate-500 hover:text-slate-900 font-semibold"
                        >
                          Skip word →
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : selectedGame === 'hot_takes' ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
                    <button
                      type="button"
                      onClick={() => setSelectedGame(null)}
                      className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 bg-[#FAF9F6] text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      <span>All games</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <Flame className="h-5 w-5 text-[#FF4D29]" />
                    <h3 className="font-display text-xl font-bold text-slate-900">Hot Takes Arena</h3>
                  </div>

                  <div className="space-y-3">
                    {hotTakes.map((ht) => {
                      const total = ht.counts.agree + ht.counts.disagree + ht.counts.spicy;
                      return (
                        <div key={ht.key} className="rounded-2xl border border-slate-200 p-4 space-y-3">
                          <div className="flex items-center justify-between text-xs text-slate-500">
                            <span className="font-semibold text-[#FF4D29]">{ht.category}</span>
                            <span className="tabular-nums">
                              {total === 1 ? '1 vote' : `${total} votes`}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-slate-900">{ht.statement}</p>
                          <div className="grid grid-cols-3 gap-2">
                            {[
                              { id: 'agree', label: 'Agree', count: ht.counts.agree },
                              { id: 'disagree', label: 'Disagree', count: ht.counts.disagree },
                              { id: 'spicy', label: 'Spicy', count: ht.counts.spicy },
                            ].map((opt) => {
                              const picked = ht.myStance === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => handleVoteHotTake(ht.key, opt.id as any)}
                                  className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-semibold tabular-nums transition-colors ${
                                    picked
                                      ? 'bg-[#0B132B] border-[#0B132B] text-white'
                                      : 'bg-[#FAF9F6] border-slate-200 text-slate-700 hover:border-slate-300'
                                  }`}
                                >
                                  {opt.label} ({opt.count})
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <PartyGameStage
                  gameId={
                    (selectedGame ?? 'custom_packs') as Exclude<
                      PartyGameId,
                      'pattern_blitz' | 'hot_takes' | 'solo_trivia_sprint' | 'word_scramble'
                    >
                  }
                  players={players}
                  customPacks={customPacks}
                  aiPackRoom={activeAiRoom}
                  onSaveCustomPacks={handleSaveCustomPacks}
                  onAddPlayer={handleAddPlayer}
                  onBackToMenu={() => {
                    setSelectedGame(null);
                    onClearAiRoom?.();
                  }}
                  onSubmitQuizScore={(score, detail) => submitScore('trivia', score, detail)}
                />
              )}

              {savingScore && (
                <p className="text-xs text-slate-400 mt-3 flex items-center gap-1.5">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Saving score...</span>
                </p>
              )}
            </div>
          )}
        </div>

        {/* Minimalist Leaderboard */}
        <aside className="lg:col-span-4 bg-white border border-slate-200/80 rounded-3xl p-5 sm:p-6 space-y-4">
          <h3 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
            <Trophy className="h-4 w-4 text-[#FF4D29]" />
            <span>Campus leaderboard</span>
          </h3>

          {loadingData ? (
            <CardGridSkeleton count={2} columns={1} />
          ) : leaderboard.length === 0 ? (
            <p className="text-sm text-slate-500">Be the first on the scoreboard today.</p>
          ) : (
            <div className="divide-y divide-slate-100 border-t border-slate-100">
              {leaderboard.slice(0, 6).map((entry, idx) => (
                <div
                  key={entry.id}
                  className="py-2.5 first:pt-2.5 last:pb-0 flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`h-6 w-6 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 tabular-nums ${
                        idx === 0
                          ? 'bg-[#0B132B] text-white'
                          : idx === 1
                          ? 'bg-slate-200 text-slate-800'
                          : idx === 2
                          ? 'bg-orange-100 text-[#FF4D29]'
                          : 'text-slate-400'
                      }`}
                    >
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                        {entry.userName}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {entry.gameKey === 'trivia' ? 'Trivia' : 'Arcade'} ·{' '}
                        {entry.detailLabel || entry.universityName || 'Campus'}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-[#FF4D29] tabular-nums shrink-0">
                    {entry.score}
                  </span>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
