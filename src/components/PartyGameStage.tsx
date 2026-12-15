import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  Music,
  Play,
  Plus,
  RotateCcw,
  Shield,
  Shuffle,
  Trash2,
  Trophy,
  Users,
  Volume2,
} from 'lucide-react';
import {
  assignImposterRoles,
  assignMafiaRoles,
  CHARADES_PROMPTS,
  CONVERSATION_STARTERS,
  createCustomPackItem,
  CustomPackTargetMode,
  CustomQuestionPack,
  evaluateMafiaWinner,
  GROUP_DILEMMA_CARDS,
  GROUP_QUIZ_DECKS,
  GUESS_WHO_CHARACTERS,
  ICEBREAKERS,
  IMPOSTER_WORD_PAIRS,
  ImposterPlayerAssignment,
  MAFIA_ROLE_DESCRIPTIONS,
  MafiaPlayerState,
  MOST_LIKELY_TO_PROMPTS,
  MUSIC_GUESS_TRACKS,
  NEVER_HAVE_I_EVER_PROMPTS,
  PartyGameId,
  PERSONALITY_GUESS_CARDS,
  playMusicSnippet,
  playSynthNote,
  RAPID_FIRE_PROMPTS,
  TRUTH_DARE_PROMPTS,
  TWENTY_QUESTIONS_TARGETS,
  TWO_TRUTHS_STARTERS,
  WORD_ASSOCIATION_STARTERS,
  WOULD_YOU_RATHER_PROMPTS,
} from '../utils/partyGames.ts';
import type { GameRoomItem } from '../types.ts';

interface PartyGameStageProps {
  gameId: Exclude<PartyGameId, 'pattern_blitz' | 'hot_takes' | 'solo_trivia_sprint' | 'word_scramble'>;
  players: string[];
  customPacks: CustomQuestionPack[];
  aiPackRoom?: GameRoomItem | null;
  onSaveCustomPacks: (next: CustomQuestionPack[]) => void;
  onAddPlayer: (name: string) => void;
  onBackToMenu: () => void;
  onSubmitQuizScore: (score: number, detailLabel: string) => Promise<void>;
}

export function PartyGameStage({
  gameId,
  players,
  customPacks,
  aiPackRoom = null,
  onSaveCustomPacks,
  onAddPlayer,
  onBackToMenu,
  onSubmitQuizScore,
}: PartyGameStageProps) {
  const uniquePlayers = Array.from(new Set(players.map((p) => p.trim()).filter(Boolean)));
  const safePlayers =
    uniquePlayers.length > 0 ? uniquePlayers : ['You', 'Player 2', 'Player 3', 'Player 4'];

  // Shared turn / deck index
  const [turnIndex, setTurnIndex] = useState(0);
  const [deckIdx, setDeckIdx] = useState(0);

  // Truth or Dare
  const [tdIntensity, setTdIntensity] = useState<'all' | 'chill' | 'bold'>('all');
  const [tdMode, setTdMode] = useState<'truth' | 'dare'>('truth');

  // Never Have I Ever
  const [nhieScores, setNhieScores] = useState<Record<string, number>>({});
  const [activeCustomPackId, setActiveCustomPackId] = useState<string | null>(null);

  // Would You Rather
  const [wyrVotes, setWyrVotes] = useState<{ a: number; b: number }>({ a: 0, b: 0 });

  // Two Truths and a Lie
  const [ttStage, setTtStage] = useState<'setup' | 'guess' | 'revealed'>('setup');
  const [ttItems, setTtItems] = useState<string[]>([
    TWO_TRUTHS_STARTERS[0].truths[0],
    TWO_TRUTHS_STARTERS[0].truths[1],
    TWO_TRUTHS_STARTERS[0].lie,
  ]);
  const [ttLieIndex, setTtLieIndex] = useState(2);
  const [ttGuessCounts, setTtGuessCounts] = useState<[number, number, number]>([0, 0, 0]);

  // Who's Most Likely To?
  const [mltVotes, setMltVotes] = useState<Record<string, number>>({});

  // Mafia & Social Deduction
  const [mafiaPhase, setMafiaPhase] = useState<'lobby' | 'reveal' | 'board'>('lobby');
  const [mafiaPlayers, setMafiaPlayers] = useState<MafiaPlayerState[]>([]);
  const [mafiaRevealIdx, setMafiaRevealIdx] = useState(0);
  const [mafiaRoleVisible, setMafiaRoleVisible] = useState(false);
  const [mafiaCycle, setMafiaCycle] = useState<'Night' | 'Day'>('Night');
  const [mafiaRound, setMafiaRound] = useState(1);
  const [mafiaQuickPlayer, setMafiaQuickPlayer] = useState('');
  const [mafiaError, setMafiaError] = useState<string | null>(null);

  // Group Quizzes
  const [selectedQuizDeckId, setSelectedQuizDeckId] = useState(GROUP_QUIZ_DECKS[0].id);
  const [quizQIdx, setQuizQIdx] = useState(0);
  const [quizScore, setQuizScore] = useState(0);
  const [quizStreak, setQuizStreak] = useState(0);
  const [quizCorrect, setQuizCorrect] = useState(0);
  const [quizPicked, setQuizPicked] = useState<number | null>(null);
  const [quizDone, setQuizDone] = useState(false);

  // Music Guessing Game
  const [musicIdx, setMusicIdx] = useState(0);
  const [musicPicked, setMusicPicked] = useState<number | null>(null);
  const [musicShowHint, setMusicShowHint] = useState(false);
  const [musicScore, setMusicScore] = useState(0);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const stopMusicRef = useRef<(() => void) | null>(null);

  // Conversation Starters & Icebreakers
  const [convoFilter, setConvoFilter] = useState<'all' | 'light' | 'deep'>('all');
  const [iceFilter, setIceFilter] = useState<'all' | 'quick_talk' | 'mini_challenge'>('all');
  const [iceTimerSec, setIceTimerSec] = useState<number | null>(null);

  // Custom Question Packs
  const [packTitle, setPackTitle] = useState('');
  const [packMode, setPackMode] = useState<CustomPackTargetMode>('never_have_i_ever');
  const [packRawPrompts, setPackRawPrompts] = useState('');
  const [packError, setPackError] = useState<string | null>(null);
  const [playingPack, setPlayingPack] = useState<CustomQuestionPack | null>(null);
  const [playingPackIdx, setPlayingPackIdx] = useState(0);

  // Imposter state
  const [imposterPhase, setImposterPhase] = useState<'lobby' | 'reveal' | 'board'>('lobby');
  const [imposterPairIdx, setImposterPairIdx] = useState(0);
  const [imposterPlayers, setImposterPlayers] = useState<ImposterPlayerAssignment[]>([]);
  const [imposterRevealIdx, setImposterRevealIdx] = useState(0);
  const [imposterWordVisible, setImposterWordVisible] = useState(false);
  const [imposterVotedId, setImposterVotedId] = useState<string | null>(null);
  const [imposterError, setImposterError] = useState<string | null>(null);

  // Charades, Rapid Fire & Word Association timers
  const [charadesTimer, setCharadesTimer] = useState<number | null>(null);
  const [charadesScore, setCharadesScore] = useState(0);
  const [twentyQAsked, setTwentyQAsked] = useState(0);
  const [twentyQSecretVisible, setTwentyQSecretVisible] = useState(false);
  const [guessWhoRevealed, setGuessWhoRevealed] = useState(false);
  const [sprintTimer, setSprintTimer] = useState<number | null>(null);
  const [rapidScore, setRapidScore] = useState(0);
  const [personalityVotes, setPersonalityVotes] = useState<Record<string, number>>({});
  const [dilemmaVotes, setDilemmaVotes] = useState<{ a: number; b: number }>({ a: 0, b: 0 });

  // AI Room playback
  const [aiRoomIdx, setAiRoomIdx] = useState(0);
  const [aiQuizPicked, setAiQuizPicked] = useState<number | null>(null);
  const [aiQuizScore, setAiQuizScore] = useState(0);

  useEffect(() => {
    setDeckIdx(0);
    setTurnIndex(0);
    setWyrVotes({ a: 0, b: 0 });
    setMltVotes({});
    setActiveCustomPackId(null);
    setPlayingPack(null);
    setImposterPhase('lobby');
    setImposterVotedId(null);
    setCharadesTimer(null);
    setCharadesScore(0);
    setTwentyQAsked(0);
    setTwentyQSecretVisible(false);
    setGuessWhoRevealed(false);
    setSprintTimer(null);
    setRapidScore(0);
    setPersonalityVotes({});
    setDilemmaVotes({ a: 0, b: 0 });
    setAiRoomIdx(0);
    setAiQuizPicked(null);
    setAiQuizScore(0);
    if (stopMusicRef.current) {
      stopMusicRef.current();
      stopMusicRef.current = null;
    }
  }, [gameId, aiPackRoom?.id]);

  useEffect(() => {
    if (iceTimerSec === null || iceTimerSec <= 0) return;
    const t = window.setTimeout(() => {
      setIceTimerSec((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          playSynthNote(659.25, 0.25);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearTimeout(t);
  }, [iceTimerSec]);

  useEffect(() => {
    if (charadesTimer === null || charadesTimer <= 0) return;
    const t = window.setTimeout(() => {
      setCharadesTimer((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          playSynthNote(587.33, 0.25);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearTimeout(t);
  }, [charadesTimer]);

  useEffect(() => {
    if (sprintTimer === null || sprintTimer <= 0) return;
    const t = window.setTimeout(() => {
      setSprintTimer((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          playSynthNote(783.99, 0.22);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearTimeout(t);
  }, [sprintTimer]);

  useEffect(() => {
    return () => {
      if (stopMusicRef.current) stopMusicRef.current();
    };
  }, []);

  const currentPlayer = safePlayers[turnIndex % safePlayers.length];

  // Filtered Truth/Dare deck
  const tdPool = useMemo(() => {
    const byType = TRUTH_DARE_PROMPTS.filter((p) => p.type === tdMode);
    if (tdIntensity === 'all') return byType;
    return byType.filter((p) => p.intensity === tdIntensity);
  }, [tdMode, tdIntensity]);

  // Filtered Convo Starters
  const convoPool = useMemo(() => {
    if (convoFilter === 'all') return CONVERSATION_STARTERS;
    return CONVERSATION_STARTERS.filter((c) => c.mood === convoFilter);
  }, [convoFilter]);

  // Filtered Icebreakers
  const icePool = useMemo(() => {
    if (iceFilter === 'all') return ICEBREAKERS;
    return ICEBREAKERS.filter((i) => i.type === iceFilter);
  }, [iceFilter]);

  // Combined NHIE prompts (built-in or active custom pack)
  const activeCustomPack = useMemo(
    () => customPacks.find((p) => p.id === activeCustomPackId) || null,
    [customPacks, activeCustomPackId]
  );

  const mafiaWinner = useMemo(() => {
    if (mafiaPlayers.length === 0) return null;
    return evaluateMafiaWinner(mafiaPlayers);
  }, [mafiaPlayers]);

  const currentQuizDeck = useMemo(
    () => GROUP_QUIZ_DECKS.find((d) => d.id === selectedQuizDeckId) || GROUP_QUIZ_DECKS[0],
    [selectedQuizDeckId]
  );

  const handleDealMafia = () => {
    setMafiaError(null);
    try {
      const assigned = assignMafiaRoles(players);
      setMafiaPlayers(assigned);
      setMafiaRevealIdx(0);
      setMafiaRoleVisible(false);
      setMafiaCycle('Night');
      setMafiaRound(1);
      setMafiaPhase('reveal');
      playSynthNote(523.25, 0.14);
    } catch (err: any) {
      setMafiaError(err.message || 'Add at least 4 players to start Mafia.');
    }
  };

  const handlePickQuizAnswer = (optIdx: number) => {
    if (quizPicked !== null || quizDone) return;
    setQuizPicked(optIdx);
    const q = currentQuizDeck.questions[quizQIdx];
    const ok = optIdx === q.correctIndex;
    const nextStreak = ok ? quizStreak + 1 : 0;
    const nextScore = quizScore + (ok ? 100 + nextStreak * 25 : 0);
    const nextCorrect = quizCorrect + (ok ? 1 : 0);

    playSynthNote(ok ? 659.25 : 220, 0.14);
    setQuizStreak(nextStreak);
    setQuizScore(nextScore);
    setQuizCorrect(nextCorrect);

    window.setTimeout(() => {
      if (quizQIdx + 1 < currentQuizDeck.questions.length) {
        setQuizQIdx((i) => i + 1);
        setQuizPicked(null);
      } else {
        setQuizDone(true);
        onSubmitQuizScore(
          nextScore,
          `${currentQuizDeck.title} · ${nextCorrect}/${currentQuizDeck.questions.length}`
        ).catch(() => {});
      }
    }, 650);
  };

  const handlePlayMusicHook = () => {
    const track = MUSIC_GUESS_TRACKS[musicIdx % MUSIC_GUESS_TRACKS.length];
    if (stopMusicRef.current) stopMusicRef.current();
    setMusicPlaying(true);
    stopMusicRef.current = playMusicSnippet(track.notesHz, track.stepMs);
    window.setTimeout(() => setMusicPlaying(false), track.notesHz.length * track.stepMs + 100);
  };

  const handleCreateCustomPack = (e: React.FormEvent) => {
    e.preventDefault();
    setPackError(null);
    try {
      const created = createCustomPackItem({
        title: packTitle,
        targetMode: packMode,
        rawPrompts: packRawPrompts,
      });
      const updated = [created, ...customPacks];
      onSaveCustomPacks(updated);
      setPackTitle('');
      setPackRawPrompts('');
      setPlayingPack(created);
      setPlayingPackIdx(0);
    } catch (err: any) {
      setPackError(err.message || 'Could not create pack.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Bar inside Stage */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <button
          type="button"
          onClick={onBackToMenu}
          className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-slate-200 bg-[#F8F9FA] hover:bg-slate-100 text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>All games</span>
        </button>

        <div className="text-xs font-medium text-slate-500 tabular-nums">
          {safePlayers.length} players ready · Turn: <span className="font-semibold text-slate-900">{currentPlayer}</span>
        </div>
      </div>

      {/* 1. TRUTH OR DARE */}
      {gameId === 'truth_or_dare' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">Truth or Dare</h2>
              <p className="text-xs text-slate-500">Pick Truth or Dare for {currentPlayer}, or hit Next Player.</p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              {[
                { id: 'all', label: 'All' },
                { id: 'chill', label: 'Chill' },
                { id: 'bold', label: 'Bold' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setTdIntensity(opt.id as any);
                    setDeckIdx(0);
                  }}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold ${
                    tdIntensity === opt.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 max-w-sm">
            <button
              type="button"
              onClick={() => {
                setTdMode('truth');
                setDeckIdx((i) => i + 1);
                playSynthNote(523.25, 0.1);
              }}
              className={`min-h-[46px] rounded-2xl border text-sm font-bold transition-colors ${
                tdMode === 'truth'
                  ? 'bg-slate-900 border-slate-900 text-white'
                  : 'bg-white border-slate-200 text-slate-800 hover:border-slate-400'
              }`}
            >
              Truth
            </button>
            <button
              type="button"
              onClick={() => {
                setTdMode('dare');
                setDeckIdx((i) => i + 1);
                playSynthNote(659.25, 0.1);
              }}
              className={`min-h-[46px] rounded-2xl border text-sm font-bold transition-colors ${
                tdMode === 'dare'
                  ? 'bg-[#FF4D29] border-[#FF4D29] text-white'
                  : 'bg-white border-slate-200 text-slate-800 hover:border-slate-400'
              }`}
            >
              Dare
            </button>
          </div>

          <div className="rounded-3xl bg-[#111827] text-white p-6 sm:p-8 space-y-4">
            <p className="text-xs font-semibold text-orange-300">
              {tdMode === 'truth' ? 'Truth' : 'Dare'} ·{' '}
              {tdPool[deckIdx % tdPool.length]?.intensity === 'bold' ? 'Bold vibe' : 'Chill vibe'} · For {currentPlayer}
            </p>
            <p className="font-display text-xl sm:text-2xl font-bold leading-snug">
              {tdPool[deckIdx % tdPool.length]?.text}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setDeckIdx((i) => i + 1);
                setTurnIndex((t) => t + 1);
                playSynthNote(587.33, 0.1);
              }}
              className="min-h-[44px] px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
            >
              <Shuffle className="h-4 w-4" />
              <span>Next player &amp; deal card</span>
            </button>
          </div>
        </div>
      )}

      {/* 2. NEVER HAVE I EVER */}
      {gameId === 'never_have_i_ever' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">Never Have I Ever</h2>
              <p className="text-xs text-slate-500">
                Read the card aloud. Tap any player who HAS done it, then deal the next card.
              </p>
            </div>

            {customPacks.filter((p) => p.targetMode === 'never_have_i_ever').length > 0 && (
              <select
                aria-label="Choose question deck"
                value={activeCustomPackId || ''}
                onChange={(e) => {
                  setActiveCustomPackId(e.target.value || null);
                  setDeckIdx(0);
                }}
                className="min-h-[38px] rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800"
              >
                <option value="">Built-in Campus Deck</option>
                {customPacks
                  .filter((p) => p.targetMode === 'never_have_i_ever')
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      Pack: {p.title} ({p.prompts.length})
                    </option>
                  ))}
              </select>
            )}
          </div>

          {(() => {
            const prompts = activeCustomPack ? activeCustomPack.prompts : NEVER_HAVE_I_EVER_PROMPTS;
            const currentPrompt = prompts[deckIdx % prompts.length];
            return (
              <div className="rounded-3xl bg-[#111827] text-white p-6 sm:p-8 space-y-3">
                <p className="text-xs font-semibold text-teal-300 tabular-nums">
                  Card {(deckIdx % prompts.length) + 1} of {prompts.length}
                </p>
                <p className="font-display text-xl sm:text-2xl font-bold leading-snug">
                  {currentPrompt}
                </p>
              </div>
            );
          })()}

          <div>
            <p className="text-xs font-semibold text-slate-600 mb-2">Tap players who HAVE done this:</p>
            <div className="flex flex-wrap gap-2">
              {safePlayers.map((p, idx) => {
                const count = nhieScores[p] || 0;
                return (
                  <button
                    key={`${p}-${idx}`}
                    type="button"
                    onClick={() => {
                      setNhieScores((prev) => ({ ...prev, [p]: (prev[p] || 0) + 1 }));
                      playSynthNote(440, 0.08);
                    }}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-[#F8F9FA] hover:border-slate-900 text-xs font-semibold text-slate-900 tabular-nums"
                  >
                    {p} · {count}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setDeckIdx((i) => i + 1);
                playSynthNote(523.25, 0.1);
              }}
              className="min-h-[44px] px-5 rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs sm:text-sm font-semibold"
            >
              Next card
            </button>
            <button
              type="button"
              onClick={() => setNhieScores({})}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Reset tallies
            </button>
          </div>
        </div>
      )}

      {/* 3. WOULD YOU RATHER */}
      {gameId === 'would_you_rather' && (
        <div className="space-y-5">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">Would You Rather</h2>
            <p className="text-xs text-slate-500">Tap each option to count votes around the table.</p>
          </div>

          {(() => {
            const card = WOULD_YOU_RATHER_PROMPTS[deckIdx % WOULD_YOU_RATHER_PROMPTS.length];
            const total = wyrVotes.a + wyrVotes.b;
            const pctA = total > 0 ? Math.round((wyrVotes.a / total) * 100) : 50;
            const pctB = total > 0 ? 100 - pctA : 50;
            return (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      setWyrVotes((v) => ({ ...v, a: v.a + 1 }));
                      playSynthNote(523.25, 0.1);
                    }}
                    className="min-h-[140px] rounded-3xl border border-slate-200 bg-[#111827] text-white p-6 text-left flex flex-col justify-between hover:opacity-95"
                  >
                    <span className="text-xs font-semibold text-orange-300">Option A</span>
                    <span className="font-display text-lg font-bold leading-snug mt-2">{card.optionA}</span>
                    <span className="text-xs text-slate-300 tabular-nums mt-4">
                      {wyrVotes.a} votes ({pctA}%)
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setWyrVotes((v) => ({ ...v, b: v.b + 1 }));
                      playSynthNote(659.25, 0.1);
                    }}
                    className="min-h-[140px] rounded-3xl border border-slate-200 bg-[#F8F9FA] text-slate-900 p-6 text-left flex flex-col justify-between hover:border-slate-900"
                  >
                    <span className="text-xs font-semibold text-[#FF4D29]">Option B</span>
                    <span className="font-display text-lg font-bold leading-snug mt-2">{card.optionB}</span>
                    <span className="text-xs text-slate-600 tabular-nums mt-4">
                      {wyrVotes.b} votes ({pctB}%)
                    </span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setDeckIdx((i) => i + 1);
                    setWyrVotes({ a: 0, b: 0 });
                  }}
                  className="min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-semibold"
                >
                  Next dilemma
                </button>
              </div>
            );
          })()}
        </div>
      )}

      {/* 4. TWO TRUTHS AND A LIE */}
      {gameId === 'two_truths' && (
        <div className="space-y-5">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">Two Truths and a Lie</h2>
            <p className="text-xs text-slate-500">
              {ttStage === 'setup'
                ? `${currentPlayer} enters (or picks) 3 statements secretly and marks the lie, then passes the screen.`
                : 'Group votes on which statement is the lie, then hit Reveal.'}
            </p>
          </div>

          {ttStage === 'setup' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#FF4D29]">Player: {currentPlayer}</span>
                <button
                  type="button"
                  onClick={() => {
                    const tpl = TWO_TRUTHS_STARTERS[Math.floor(Math.random() * TWO_TRUTHS_STARTERS.length)];
                    setTtItems([tpl.truths[0], tpl.truths[1], tpl.lie]);
                    setTtLieIndex(2);
                  }}
                  className="text-xs font-semibold text-slate-700 hover:text-slate-900 underline"
                >
                  Fill example statements
                </button>
              </div>

              <div className="space-y-2.5">
                {[0, 1, 2].map((idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      aria-label={`Statement ${idx + 1}`}
                      value={ttItems[idx]}
                      onChange={(e) =>
                        setTtItems((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                      }
                      placeholder={`Statement ${idx + 1}`}
                      className="flex-1 min-h-[42px] rounded-xl border border-slate-200 px-3.5 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setTtLieIndex(idx)}
                      className={`min-h-[42px] px-3 rounded-xl border text-xs font-semibold whitespace-nowrap ${
                        ttLieIndex === idx
                          ? 'bg-[#FF4D29] border-[#FF4D29] text-white'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      {ttLieIndex === idx ? 'This is the lie' : 'Mark as lie'}
                    </button>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  if (ttItems.some((s) => s.trim().length < 3)) return;
                  // Shuffle order before presenting to the group
                  const tagged = ttItems.map((text, idx) => ({ text, isLie: idx === ttLieIndex }));
                  for (let i = tagged.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [tagged[i], tagged[j]] = [tagged[j], tagged[i]];
                  }
                  setTtItems(tagged.map((t) => t.text));
                  setTtLieIndex(tagged.findIndex((t) => t.isLie));
                  setTtGuessCounts([0, 0, 0]);
                  setTtStage('guess');
                  playSynthNote(523.25, 0.12);
                }}
                className="min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-semibold"
              >
                Shuffle &amp; let group guess
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2.5">
                {ttItems.map((stmt, idx) => {
                  const isLie = idx === ttLieIndex;
                  const revealed = ttStage === 'revealed';
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={revealed}
                      onClick={() =>
                        setTtGuessCounts((prev) =>
                          prev.map((c, i) => (i === idx ? c + 1 : c)) as [number, number, number]
                        )
                      }
                      className={`w-full min-h-[54px] rounded-2xl border p-4 text-left flex items-center justify-between gap-3 transition-colors ${
                        revealed
                          ? isLie
                            ? 'bg-red-50 border-red-400 text-red-950'
                            : 'bg-teal-50 border-teal-400 text-teal-950'
                          : 'bg-[#F8F9FA] border-slate-200 hover:border-slate-900 text-slate-900'
                      }`}
                    >
                      <span className="text-sm font-semibold">
                        {idx + 1}. {stmt}
                      </span>
                      <span className="text-xs font-semibold tabular-nums shrink-0">
                        {revealed
                          ? isLie
                            ? `LIE · ${ttGuessCounts[idx]} guesses`
                            : `TRUTH · ${ttGuessCounts[idx]} guesses`
                          : `Tap to vote (${ttGuessCounts[idx]})`}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-3">
                {ttStage === 'guess' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setTtStage('revealed');
                      playSynthNote(659.25, 0.18);
                    }}
                    className="min-h-[44px] px-5 rounded-xl bg-[#FF4D29] text-white text-xs sm:text-sm font-semibold"
                  >
                    Reveal the lie
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setTurnIndex((t) => t + 1);
                      setTtItems(['', '', '']);
                      setTtLieIndex(2);
                      setTtStage('setup');
                    }}
                    className="min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-semibold"
                  >
                    Next player&apos;s turn
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. WHO'S MOST LIKELY TO? */}
      {gameId === 'most_likely_to' && (
        <div className="space-y-5">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">Who&apos;s Most Likely To?</h2>
            <p className="text-xs text-slate-500">Tap names as everyone votes to see who takes the crown.</p>
          </div>

          <div className="rounded-3xl bg-[#111827] text-white p-6 sm:p-8 space-y-2">
            <p className="text-xs font-semibold text-orange-300 tabular-nums">
              Prompt {(deckIdx % MOST_LIKELY_TO_PROMPTS.length) + 1} of {MOST_LIKELY_TO_PROMPTS.length}
            </p>
            <p className="font-display text-xl sm:text-2xl font-bold leading-snug">
              {MOST_LIKELY_TO_PROMPTS[deckIdx % MOST_LIKELY_TO_PROMPTS.length]}
            </p>
          </div>

          {(() => {
            const maxVotes = Math.max(0, ...safePlayers.map((p) => mltVotes[p] || 0));
            return (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {safePlayers.map((p, idx) => {
                  const votes = mltVotes[p] || 0;
                  const isLeader = maxVotes > 0 && votes === maxVotes;
                  return (
                    <button
                      key={`${p}-${idx}`}
                      type="button"
                      onClick={() => {
                        setMltVotes((prev) => ({ ...prev, [p]: (prev[p] || 0) + 1 }));
                        playSynthNote(587.33, 0.08);
                      }}
                      className={`min-h-[48px] px-4 py-2.5 rounded-2xl border text-left flex items-center justify-between gap-2 transition-colors ${
                        isLeader
                          ? 'bg-[#FF4D29] border-[#FF4D29] text-white'
                          : 'bg-[#F8F9FA] border-slate-200 text-slate-900 hover:border-slate-900'
                      }`}
                    >
                      <span className="text-xs sm:text-sm font-semibold truncate">{p}</span>
                      <span className="text-xs font-bold tabular-nums shrink-0">{votes}</span>
                    </button>
                  );
                })}
              </div>
            );
          })()}

          <button
            type="button"
            onClick={() => {
              setDeckIdx((i) => i + 1);
              setMltVotes({});
            }}
            className="min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-semibold"
          >
            Next prompt
          </button>
        </div>
      )}

      {/* 6. MAFIA & SOCIAL DEDUCTION */}
      {gameId === 'mafia' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">Mafia &amp; Social Deduction</h2>
              <p className="text-xs text-slate-500">
                Pass-the-phone private role deal + live moderator round tracker (min 4 players).
              </p>
            </div>
            {mafiaPhase !== 'lobby' && (
              <button
                type="button"
                onClick={() => setMafiaPhase('lobby')}
                className="min-h-[38px] px-3 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                New deal
              </button>
            )}
          </div>

          {mafiaError && (
            <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700">
              {mafiaError}
            </div>
          )}

          {mafiaPhase === 'lobby' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-[#F8F9FA] p-4 space-y-3">
                <p className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Users className="h-4 w-4 text-[#FF4D29]" />
                  <span>Players in this round ({players.length})</span>
                </p>
                <p className="text-xs text-slate-600">{players.join(' · ')}</p>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    aria-label="Add player name for Mafia"
                    value={mafiaQuickPlayer}
                    onChange={(e) => setMafiaQuickPlayer(e.target.value)}
                    placeholder="Add player name..."
                    className="flex-1 min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (mafiaQuickPlayer.trim()) {
                        onAddPlayer(mafiaQuickPlayer.trim());
                        setMafiaQuickPlayer('');
                      }
                    }}
                    className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800"
                  >
                    + Add
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={handleDealMafia}
                className="min-h-[46px] px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
              >
                <Shield className="h-4 w-4" />
                <span>Deal secret roles ({players.length} players)</span>
              </button>
            </div>
          )}

          {mafiaPhase === 'reveal' && mafiaPlayers[mafiaRevealIdx] && (
            <div className="rounded-3xl bg-[#111827] text-white p-6 sm:p-8 text-center space-y-5">
              <p className="text-xs font-semibold text-orange-300 tabular-nums">
                Role Reveal · Player {mafiaRevealIdx + 1} of {mafiaPlayers.length}
              </p>
              <h3 className="font-display text-2xl font-bold">
                Pass the screen to {mafiaPlayers[mafiaRevealIdx].name}
              </h3>

              {mafiaRoleVisible ? (
                <div className="rounded-2xl bg-white/10 border border-white/15 p-5 max-w-md mx-auto space-y-2">
                  <p className="text-xs font-semibold text-teal-300">
                    {MAFIA_ROLE_DESCRIPTIONS[mafiaPlayers[mafiaRevealIdx].role].team}
                  </p>
                  <p className="font-display text-3xl font-bold">
                    {MAFIA_ROLE_DESCRIPTIONS[mafiaPlayers[mafiaRevealIdx].role].label}
                  </p>
                  <p className="text-xs text-slate-200">
                    {MAFIA_ROLE_DESCRIPTIONS[mafiaPlayers[mafiaRevealIdx].role].instruction}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-300">Make sure no one else is peeking at your screen.</p>
              )}

              <div className="flex justify-center gap-3">
                {!mafiaRoleVisible ? (
                  <button
                    type="button"
                    onClick={() => setMafiaRoleVisible(true)}
                    className="min-h-[44px] px-5 rounded-xl bg-[#FF4D29] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
                  >
                    <Eye className="h-4 w-4" />
                    <span>Reveal my role</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMafiaRoleVisible(false);
                      if (mafiaRevealIdx + 1 < mafiaPlayers.length) {
                        setMafiaRevealIdx((i) => i + 1);
                      } else {
                        setMafiaPhase('board');
                      }
                    }}
                    className="min-h-[44px] px-5 rounded-xl bg-white text-slate-900 text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
                  >
                    <EyeOff className="h-4 w-4" />
                    <span>
                      {mafiaRevealIdx + 1 < mafiaPlayers.length
                        ? 'Hide & pass to next player'
                        : 'Hide & start Round 1'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          )}

          {mafiaPhase === 'board' && (
            <div className="space-y-4">
              {mafiaWinner && (
                <div className="rounded-2xl border border-teal-300 bg-teal-50 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-teal-800">Game Over</p>
                    <p className="font-display text-lg font-bold text-teal-950">
                      {mafiaWinner === 'town' ? 'Citizens win! All Mafia eliminated.' : 'Mafia wins! They outnumber the town.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDealMafia}
                    className="min-h-[38px] px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold"
                  >
                    Play again
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-[#F8F9FA] p-3.5">
                <span className="text-xs font-bold text-slate-900 tabular-nums">
                  Round {mafiaRound} · {mafiaCycle} phase
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (mafiaCycle === 'Night') {
                      setMafiaCycle('Day');
                    } else {
                      setMafiaCycle('Night');
                      setMafiaRound((r) => r + 1);
                    }
                  }}
                  className="min-h-[36px] px-3.5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
                >
                  Advance to {mafiaCycle === 'Night' ? 'Day discussion' : `Night ${mafiaRound + 1}`}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {mafiaPlayers.map((mp) => (
                  <div
                    key={mp.id}
                    className={`rounded-2xl border p-3.5 flex items-center justify-between gap-2 ${
                      mp.alive ? 'bg-white border-slate-200' : 'bg-slate-100 border-slate-200 opacity-75'
                    }`}
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900">{mp.name}</p>
                      <p className="text-xs text-slate-500">
                        Status: {mp.alive ? 'Alive' : 'Eliminated'}
                        {mafiaWinner ? ` · Role: ${MAFIA_ROLE_DESCRIPTIONS[mp.role].label}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setMafiaPlayers((prev) =>
                          prev.map((x) => (x.id === mp.id ? { ...x, alive: !x.alive } : x))
                        )
                      }
                      className="min-h-[36px] px-3 rounded-xl border border-slate-200 bg-[#F8F9FA] text-xs font-semibold text-slate-800 hover:border-slate-900"
                    >
                      {mp.alive ? 'Eliminate' : 'Revive'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 7. GROUP QUIZZES */}
      {gameId === 'group_quiz' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">Group Quizzes</h2>
              <p className="text-xs text-slate-500">Pick a topic deck, call out answers together, and log your score.</p>
            </div>
            <span className="text-xs font-bold text-slate-900 tabular-nums">
              Score: {quizScore} · Q{Math.min(quizQIdx + 1, currentQuizDeck.questions.length)}/{currentQuizDeck.questions.length}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {GROUP_QUIZ_DECKS.map((deck) => (
              <button
                key={deck.id}
                type="button"
                onClick={() => {
                  setSelectedQuizDeckId(deck.id);
                  setQuizQIdx(0);
                  setQuizScore(0);
                  setQuizStreak(0);
                  setQuizCorrect(0);
                  setQuizPicked(null);
                  setQuizDone(false);
                }}
                className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-semibold ${
                  selectedQuizDeckId === deck.id
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-white border-slate-200 text-slate-700'
                }`}
              >
                {deck.title}
              </button>
            ))}
          </div>

          {quizDone ? (
            <div className="py-8 text-center space-y-3 rounded-3xl bg-[#F8F9FA] border border-slate-200 p-6">
              <Trophy className="h-10 w-10 text-[#FF4D29] mx-auto" />
              <h3 className="font-display text-2xl font-bold text-slate-900 tabular-nums">
                Final score: {quizScore} pts
              </h3>
              <p className="text-sm text-slate-600">
                {quizCorrect} of {currentQuizDeck.questions.length} correct in {currentQuizDeck.title}.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuizQIdx(0);
                  setQuizScore(0);
                  setQuizStreak(0);
                  setQuizCorrect(0);
                  setQuizPicked(null);
                  setQuizDone(false);
                }}
                className="min-h-[42px] px-5 rounded-xl bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Play quiz again</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="font-display text-lg sm:text-xl font-bold text-slate-900">
                {currentQuizDeck.questions[quizQIdx].question}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {currentQuizDeck.questions[quizQIdx].options.map((opt, idx) => {
                  const isPicked = quizPicked === idx;
                  const isCorrect = idx === currentQuizDeck.questions[quizQIdx].correctIndex;
                  let style = 'border-slate-200 bg-[#F8F9FA] text-slate-900 hover:border-slate-400';
                  if (quizPicked !== null) {
                    if (isCorrect) style = 'border-teal-600 bg-teal-50 text-teal-950';
                    else if (isPicked) style = 'border-red-500 bg-red-50 text-red-950';
                  }
                  return (
                    <button
                      key={`${opt}-${idx}`}
                      type="button"
                      disabled={quizPicked !== null}
                      onClick={() => handlePickQuizAnswer(idx)}
                      className={`min-h-[52px] px-4 py-3 rounded-2xl border text-left text-sm font-semibold transition-colors ${style}`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 8. MUSIC GUESSING GAME */}
      {gameId === 'music_guess' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">Music Guessing Game</h2>
              <p className="text-xs text-slate-500">
                Play the synth melody hook, read the lyric line, and race your friends to name the track.
              </p>
            </div>
            <span className="text-xs font-bold text-[#FF4D29] tabular-nums">
              Score: {musicScore} · Track {(musicIdx % MUSIC_GUESS_TRACKS.length) + 1}/{MUSIC_GUESS_TRACKS.length}
            </span>
          </div>

          {(() => {
            const track = MUSIC_GUESS_TRACKS[musicIdx % MUSIC_GUESS_TRACKS.length];
            return (
              <div className="space-y-4">
                <div className="rounded-3xl bg-[#111827] text-white p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-orange-300">
                      {track.era} · {track.vibe}
                    </span>
                    <button
                      type="button"
                      onClick={handlePlayMusicHook}
                      className="min-h-[40px] px-4 rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Volume2 className="h-4 w-4" />
                      <span>{musicPlaying ? 'Playing melody...' : 'Play synth hook'}</span>
                    </button>
                  </div>

                  <p className="font-display text-lg sm:text-xl font-bold leading-snug">
                    {track.lyricClue}
                  </p>

                  {musicShowHint ? (
                    <p className="text-xs text-teal-300">Hint: {track.hint}</p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setMusicShowHint(true)}
                      className="text-xs font-semibold text-slate-300 hover:text-white underline"
                    >
                      Show clue hint
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {track.options.map((opt, idx) => {
                    const isPicked = musicPicked === idx;
                    const isCorrect = idx === track.correctIndex;
                    let cls = 'border-slate-200 bg-[#F8F9FA] text-slate-900 hover:border-slate-400';
                    if (musicPicked !== null) {
                      if (isCorrect) cls = 'border-teal-600 bg-teal-50 text-teal-950';
                      else if (isPicked) cls = 'border-red-500 bg-red-50 text-red-950';
                    }
                    return (
                      <button
                        key={`${opt}-${idx}`}
                        type="button"
                        disabled={musicPicked !== null}
                        onClick={() => {
                          setMusicPicked(idx);
                          const ok = idx === track.correctIndex;
                          playSynthNote(ok ? 659.25 : 220, 0.14);
                          if (ok) setMusicScore((s) => s + 100);
                        }}
                        className={`min-h-[48px] px-4 py-2.5 rounded-2xl border text-left text-sm font-semibold flex items-center gap-2 ${cls}`}
                      >
                        <Music className="h-4 w-4 shrink-0 opacity-70" />
                        <span>{opt}</span>
                      </button>
                    );
                  })}
                </div>

                {musicPicked !== null && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <p className="text-xs font-semibold text-slate-800">
                      Answer: {track.title} — {track.artist}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setMusicIdx((i) => i + 1);
                        setMusicPicked(null);
                        setMusicShowHint(false);
                      }}
                      className="min-h-[42px] px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold"
                    >
                      Next track
                    </button>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* 9. CONVERSATION STARTERS */}
      {gameId === 'conversation_starters' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">Conversation Starters</h2>
              <p className="text-xs text-slate-500">Great for café tables, post-dinner walks, and late-night chai.</p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              {[
                { id: 'all', label: 'All' },
                { id: 'light', label: 'Light & funny' },
                { id: 'deep', label: 'Thoughtful' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setConvoFilter(opt.id as any);
                    setDeckIdx(0);
                  }}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold ${
                    convoFilter === opt.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-3xl bg-[#111827] text-white p-6 sm:p-8 space-y-3">
            <p className="text-xs font-semibold text-teal-300">
              {convoPool[deckIdx % convoPool.length].mood === 'deep' ? 'Thoughtful talk' : 'Light & fun'}
            </p>
            <p className="font-display text-xl sm:text-2xl font-bold leading-snug">
              {convoPool[deckIdx % convoPool.length].prompt}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setDeckIdx((i) => i + 1)}
            className="min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-semibold"
          >
            Next conversation card
          </button>
        </div>
      )}

      {/* 10. ICEBREAKERS */}
      {gameId === 'icebreakers' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">Icebreakers</h2>
              <p className="text-xs text-slate-500">30-second table prompts when new faces just met up.</p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              {[
                { id: 'all', label: 'All' },
                { id: 'quick_talk', label: 'Quick talk' },
                { id: 'mini_challenge', label: 'Mini challenge' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setIceFilter(opt.id as any);
                    setDeckIdx(0);
                  }}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold ${
                    iceFilter === opt.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {(() => {
            const card = icePool[deckIdx % icePool.length];
            return (
              <div className="space-y-4">
                <div className="rounded-3xl bg-[#111827] text-white p-6 sm:p-8 space-y-2.5">
                  <p className="text-xs font-semibold text-orange-300">
                    {card.type === 'mini_challenge' ? 'Group Mini-Challenge' : 'Quick Icebreaker'} · {card.title}
                  </p>
                  <p className="font-display text-xl sm:text-2xl font-bold leading-snug">{card.prompt}</p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setDeckIdx((i) => i + 1);
                      setIceTimerSec(null);
                    }}
                    className="min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-semibold"
                  >
                    Next icebreaker
                  </button>
                  <button
                    type="button"
                    onClick={() => setIceTimerSec(30)}
                    className="min-h-[44px] px-4 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 tabular-nums"
                  >
                    {iceTimerSec === null
                      ? 'Start 30s timer'
                      : iceTimerSec === 0
                      ? 'Time up! Restart 30s'
                      : `Timer: ${iceTimerSec}s`}
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* 11. CUSTOMISABLE QUESTION PACKS */}
      {gameId === 'custom_packs' && (
        <div className="space-y-6">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">Customisable Question Packs</h2>
            <p className="text-xs text-slate-500">
              Build your own deck of inside jokes, hostel truths, or icebreakers and play it in 1 click.
            </p>
          </div>

          {playingPack ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#FF4D29]">Playing pack: {playingPack.title}</span>
                <button
                  type="button"
                  onClick={() => setPlayingPack(null)}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 underline"
                >
                  Back to packs
                </button>
              </div>
              <div className="rounded-3xl bg-[#111827] text-white p-6 sm:p-8 space-y-3">
                <p className="text-xs text-slate-300 tabular-nums">
                  Card {(playingPackIdx % playingPack.prompts.length) + 1} of {playingPack.prompts.length}
                </p>
                <p className="font-display text-xl sm:text-2xl font-bold leading-snug">
                  {playingPack.prompts[playingPackIdx % playingPack.prompts.length]}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPlayingPackIdx((i) => i + 1)}
                className="min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-xs sm:text-sm font-semibold"
              >
                Next card in pack
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              {/* Saved Packs */}
              <div className="md:col-span-6 space-y-3">
                <p className="text-xs font-semibold text-slate-700">Your saved decks ({customPacks.length})</p>
                {customPacks.map((pack) => (
                  <div
                    key={pack.id}
                    className="rounded-2xl border border-slate-200 bg-[#F8F9FA] p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-display text-base font-bold text-slate-900">{pack.title}</p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {pack.prompts.length} prompts · {pack.targetMode.replace(/_/g, ' ')}
                        </p>
                      </div>
                      <button
                        type="button"
                        aria-label={`Delete pack ${pack.title}`}
                        onClick={() =>
                          onSaveCustomPacks(customPacks.filter((p) => p.id !== pack.id))
                        }
                        className="min-h-[34px] min-w-[34px] rounded-lg text-slate-400 hover:text-red-600 flex items-center justify-center"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPlayingPack(pack);
                        setPlayingPackIdx(0);
                      }}
                      className="min-h-[38px] px-3.5 rounded-xl bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>Play pack</span>
                    </button>
                  </div>
                ))}
              </div>

              {/* Create New Pack */}
              <form
                onSubmit={handleCreateCustomPack}
                className="md:col-span-6 rounded-2xl border border-slate-200 bg-white p-4 space-y-3"
              >
                <p className="font-display text-base font-bold text-slate-900">Create a new question pack</p>
                {packError && (
                  <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                    {packError}
                  </div>
                )}
                <div>
                  <label htmlFor="cp-title" className="block text-xs font-semibold text-slate-700 mb-1">
                    Pack name
                  </label>
                  <input
                    id="cp-title"
                    type="text"
                    required
                    value={packTitle}
                    onChange={(e) => setPackTitle(e.target.value)}
                    placeholder="e.g. Roomies Inside Jokes"
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="cp-mode" className="block text-xs font-semibold text-slate-700 mb-1">
                    Game style
                  </label>
                  <select
                    id="cp-mode"
                    value={packMode}
                    onChange={(e) => setPackMode(e.target.value as CustomPackTargetMode)}
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3 text-sm"
                  >
                    <option value="never_have_i_ever">Never Have I Ever</option>
                    <option value="truth_or_dare">Truth or Dare</option>
                    <option value="most_likely_to">Who&apos;s Most Likely To?</option>
                    <option value="conversation_starters">Conversation Starters</option>
                    <option value="icebreakers">Icebreakers</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="cp-prompts" className="block text-xs font-semibold text-slate-700 mb-1">
                    Questions / prompts (one per line, at least 2)
                  </label>
                  <textarea
                    id="cp-prompts"
                    rows={4}
                    required
                    value={packRawPrompts}
                    onChange={(e) => setPackRawPrompts(e.target.value)}
                    placeholder={'Who still owes chai from last Friday?\nNever have I ever slept through a 10 AM lab.'}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full min-h-[42px] rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <Plus className="h-4 w-4" />
                  <span>Save &amp; play pack</span>
                </button>
              </form>
            </div>
          )}
        </div>
      )}

      {/* 11. IMPOSTER (PASS-AND-PLAY SECRET WORD DEDUCTION) */}
      {!aiPackRoom && gameId === 'imposter' && (
        <div className="space-y-5">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
              Imposter (Word Deduction)
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Everyone sees the same secret word except one undercover Imposter who gets a subtle decoy.
            </p>
          </div>

          {imposterError && (
            <div role="alert" className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
              {imposterError}
            </div>
          )}

          {imposterPhase === 'lobby' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-[#F8F9FA] p-4 space-y-3">
                <p className="text-xs font-semibold text-slate-700">
                  Word pack category ({IMPOSTER_WORD_PAIRS[imposterPairIdx % IMPOSTER_WORD_PAIRS.length].category})
                </p>
                <div className="flex flex-wrap gap-2">
                  {IMPOSTER_WORD_PAIRS.map((pair, idx) => (
                    <button
                      key={pair.category}
                      type="button"
                      onClick={() => setImposterPairIdx(idx)}
                      className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border transition-colors ${
                        imposterPairIdx === idx
                          ? 'bg-slate-900 border-slate-900 text-white'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      {pair.category}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-500">
                  Players ({safePlayers.length}): {safePlayers.join(', ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setImposterError(null);
                  try {
                    const pair = IMPOSTER_WORD_PAIRS[imposterPairIdx % IMPOSTER_WORD_PAIRS.length];
                    const assigned = assignImposterRoles(safePlayers, pair);
                    setImposterPlayers(assigned);
                    setImposterRevealIdx(0);
                    setImposterWordVisible(false);
                    setImposterVotedId(null);
                    setImposterPhase('reveal');
                    playSynthNote(523.25, 0.14);
                  } catch (err: any) {
                    setImposterError(err.message || 'Need at least 3 players.');
                  }
                }}
                className="min-h-[44px] px-5 rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-sm font-bold"
              >
                Deal secret words ({safePlayers.length} players)
              </button>
            </div>
          )}

          {imposterPhase === 'reveal' && imposterPlayers[imposterRevealIdx] && (
            <div className="rounded-3xl bg-[#111827] text-white p-6 sm:p-8 text-center space-y-5">
              <p className="text-xs text-slate-300 tabular-nums">
                Pass the phone to {imposterPlayers[imposterRevealIdx].name} ({imposterRevealIdx + 1}/
                {imposterPlayers.length})
              </p>
              {imposterWordVisible ? (
                <div className="space-y-2 py-3">
                  <p className="text-xs font-semibold text-[#FF7A59]">Your secret word</p>
                  <p className="font-display text-2xl sm:text-3xl font-bold">
                    {imposterPlayers[imposterRevealIdx].word}
                  </p>
                  <p className="text-xs text-slate-300">
                    Give a 1-word clue without giving away the exact word.
                  </p>
                </div>
              ) : (
                <div className="py-4">
                  <p className="text-sm text-slate-300">Make sure no one else can see the screen.</p>
                </div>
              )}

              <div className="flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setImposterWordVisible((v) => !v)}
                  className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {imposterWordVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  <span>{imposterWordVisible ? 'Hide word' : 'Reveal my word'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setImposterWordVisible(false);
                    if (imposterRevealIdx + 1 < imposterPlayers.length) {
                      setImposterRevealIdx((i) => i + 1);
                    } else {
                      setImposterPhase('board');
                    }
                  }}
                  className="min-h-[44px] px-5 rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs font-bold"
                >
                  {imposterRevealIdx + 1 < imposterPlayers.length ? 'Next player' : 'Start clue round'}
                </button>
              </div>
            </div>
          )}

          {imposterPhase === 'board' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#F8F9FA] border border-slate-200 p-4 space-y-3">
                <p className="text-sm font-bold text-slate-900">
                  Go around the circle giving 1-word clues, then tap who you vote as Imposter:
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {imposterPlayers.map((p) => {
                    const voted = imposterVotedId === p.id;
                    const isRealImposter = imposterVotedId !== null && p.isImposter;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setImposterVotedId(p.id)}
                        className={`min-h-[48px] px-3 py-2 rounded-xl border text-left transition-colors ${
                          isRealImposter
                            ? 'bg-teal-50 border-teal-500 text-teal-950'
                            : voted
                            ? 'bg-slate-900 border-slate-900 text-white'
                            : 'bg-white border-slate-200 text-slate-800 hover:border-slate-400'
                        }`}
                      >
                        <p className="text-xs font-bold">{p.name}</p>
                        {imposterVotedId && (
                          <p className="text-[11px] opacity-80">
                            {p.isImposter ? 'Imposter!' : `Citizen (${p.word})`}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setImposterPairIdx((i) => i + 1);
                  setImposterPhase('lobby');
                }}
                className="min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
              >
                New round
              </button>
            </div>
          )}
        </div>
      )}

      {/* 12. CHARADES SPRINT */}
      {!aiPackRoom && gameId === 'charades' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                Campus Charades Sprint
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Act it out without talking — 45 seconds per round.
              </p>
            </div>
            <span className="text-xs font-bold text-[#FF4D29] tabular-nums">
              Actor: {currentPlayer} · Score: {charadesScore}
            </span>
          </div>

          <div className="rounded-3xl bg-[#111827] text-white p-6 sm:p-8 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>{CHARADES_PROMPTS[deckIdx % CHARADES_PROMPTS.length].category}</span>
              <span className="tabular-nums font-bold text-[#FF7A59]">
                {charadesTimer === null ? '45s ready' : `${charadesTimer}s left`}
              </span>
            </div>
            <p className="font-display text-xl sm:text-2xl font-bold leading-snug">
              {CHARADES_PROMPTS[deckIdx % CHARADES_PROMPTS.length].word}
            </p>
            <p className="text-xs text-slate-300">
              Hint: {CHARADES_PROMPTS[deckIdx % CHARADES_PROMPTS.length].hint}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => setCharadesTimer(45)}
              className="min-h-[44px] px-4 rounded-xl bg-slate-900 text-white text-xs font-bold"
            >
              Start 45s timer
            </button>
            <button
              type="button"
              onClick={() => {
                setCharadesScore((s) => s + 1);
                setDeckIdx((i) => i + 1);
                playSynthNote(659.25, 0.12);
              }}
              className="min-h-[44px] px-4 rounded-xl bg-[#FF4D29] text-white text-xs font-bold"
            >
              Got it (+1) &amp; Next card
            </button>
            <button
              type="button"
              onClick={() => {
                setDeckIdx((i) => i + 1);
                setTurnIndex((t) => t + 1);
              }}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
            >
              Next actor
            </button>
          </div>
        </div>
      )}

      {/* 13. 20 QUESTIONS */}
      {!aiPackRoom && gameId === 'twenty_questions' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                20 Questions
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                One person peeks at the secret; the crew gets 20 yes/no questions.
              </p>
            </div>
            <span className="text-xs font-bold text-[#FF4D29] tabular-nums">
              {twentyQAsked} / 20 asked
            </span>
          </div>

          <div className="rounded-3xl bg-[#111827] text-white p-6 sm:p-8 space-y-3">
            <p className="text-xs font-semibold text-[#FF7A59]">
              Category: {TWENTY_QUESTIONS_TARGETS[deckIdx % TWENTY_QUESTIONS_TARGETS.length].category}
            </p>
            <p className="font-display text-xl sm:text-2xl font-bold">
              {twentyQSecretVisible
                ? TWENTY_QUESTIONS_TARGETS[deckIdx % TWENTY_QUESTIONS_TARGETS.length].secret
                : 'Secret hidden — only the answerer should tap Reveal'}
            </p>
            <p className="text-xs text-slate-300">
              Clue: {TWENTY_QUESTIONS_TARGETS[deckIdx % TWENTY_QUESTIONS_TARGETS.length].clue}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => setTwentyQSecretVisible((v) => !v)}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5"
            >
              {twentyQSecretVisible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              <span>{twentyQSecretVisible ? 'Hide secret' : 'Reveal secret'}</span>
            </button>
            <button
              type="button"
              onClick={() => setTwentyQAsked((c) => Math.min(20, c + 1))}
              className="min-h-[44px] px-4 rounded-xl bg-slate-900 text-white text-xs font-bold"
            >
              Log question (+1)
            </button>
            <button
              type="button"
              onClick={() => {
                setDeckIdx((i) => i + 1);
                setTwentyQAsked(0);
                setTwentyQSecretVisible(false);
              }}
              className="min-h-[44px] px-4 rounded-xl bg-[#FF4D29] text-white text-xs font-bold"
            >
              New secret target
            </button>
          </div>
        </div>
      )}

      {/* 14. GUESS WHO (CAMPUS ARCHETYPES) */}
      {!aiPackRoom && gameId === 'guess_who' && (
        <div className="space-y-5">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
              Guess Who? (Campus Edition)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Read the 3 clues aloud — who in your circle fits this archetype?
            </p>
          </div>

          <div className="rounded-3xl bg-[#111827] text-white p-6 sm:p-8 space-y-3">
            <p className="text-xs font-semibold text-[#FF7A59]">Clue traits</p>
            <ul className="space-y-1.5 text-base sm:text-lg font-medium">
              {GUESS_WHO_CHARACTERS[deckIdx % GUESS_WHO_CHARACTERS.length].traits.map((t) => (
                <li key={t}>· {t}</li>
              ))}
            </ul>
            {guessWhoRevealed && (
              <p className="pt-2 font-display text-xl font-bold text-teal-300">
                Archetype: {GUESS_WHO_CHARACTERS[deckIdx % GUESS_WHO_CHARACTERS.length].name}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => setGuessWhoRevealed(true)}
              className="min-h-[44px] px-4 rounded-xl bg-slate-900 text-white text-xs font-bold"
            >
              Reveal archetype
            </button>
            <button
              type="button"
              onClick={() => {
                setDeckIdx((i) => i + 1);
                setGuessWhoRevealed(false);
              }}
              className="min-h-[44px] px-4 rounded-xl bg-[#FF4D29] text-white text-xs font-bold"
            >
              Next clues
            </button>
          </div>
        </div>
      )}

      {/* 15. WORD ASSOCIATION SPRINT */}
      {!aiPackRoom && gameId === 'word_association' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                Word Association Sprint
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Say a linked word in 5 seconds or pass the phone!
              </p>
            </div>
            <span className="text-xs font-bold text-[#FF4D29] tabular-nums">Turn: {currentPlayer}</span>
          </div>

          <div className="rounded-3xl bg-[#111827] text-white p-6 sm:p-8 text-center space-y-2">
            <p className="text-xs text-slate-300">Starter word</p>
            <p className="font-display text-3xl font-bold">
              {WORD_ASSOCIATION_STARTERS[deckIdx % WORD_ASSOCIATION_STARTERS.length]}
            </p>
            <p className="text-lg font-bold text-[#FF7A59] tabular-nums">
              {sprintTimer === null ? '5s timer ready' : sprintTimer === 0 ? 'Time up!' : `${sprintTimer}s`}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => {
                setTurnIndex((t) => t + 1);
                setSprintTimer(5);
              }}
              className="min-h-[44px] px-5 rounded-xl bg-[#FF4D29] text-white text-xs font-bold"
            >
              Linked! Next player (5s)
            </button>
            <button
              type="button"
              onClick={() => {
                setDeckIdx((i) => i + 1);
                setSprintTimer(5);
              }}
              className="min-h-[44px] px-4 rounded-xl bg-slate-900 text-white text-xs font-semibold"
            >
              New starter word
            </button>
          </div>
        </div>
      )}

      {/* 16. 30-SECOND RAPID FIRE */}
      {!aiPackRoom && gameId === 'rapid_fire' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
                30-Second Rapid Fire
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Hot seat: answer as many fast questions as you can in 30 seconds.
              </p>
            </div>
            <span className="text-xs font-bold text-[#FF4D29] tabular-nums">
              Hot seat: {currentPlayer} · Answered: {rapidScore}
            </span>
          </div>

          <div className="rounded-3xl bg-[#111827] text-white p-6 sm:p-8 space-y-3">
            <p className="text-xs font-bold text-[#FF7A59] tabular-nums">
              {sprintTimer === null ? '30s timer' : sprintTimer === 0 ? 'Time up!' : `${sprintTimer}s remaining`}
            </p>
            <p className="font-display text-xl sm:text-2xl font-bold leading-snug">
              {RAPID_FIRE_PROMPTS[deckIdx % RAPID_FIRE_PROMPTS.length]}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => {
                setRapidScore(0);
                setSprintTimer(30);
              }}
              className="min-h-[44px] px-4 rounded-xl bg-slate-900 text-white text-xs font-bold"
            >
              Start 30s hot seat
            </button>
            <button
              type="button"
              onClick={() => {
                setRapidScore((s) => s + 1);
                setDeckIdx((i) => i + 1);
              }}
              className="min-h-[44px] px-5 rounded-xl bg-[#FF4D29] text-white text-xs font-bold"
            >
              Answered (+1) &amp; Next question
            </button>
            <button
              type="button"
              onClick={() => {
                setTurnIndex((t) => t + 1);
                setRapidScore(0);
                setSprintTimer(null);
              }}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
            >
              Switch player
            </button>
          </div>
        </div>
      )}

      {/* 17. PERSONALITY GUESS */}
      {!aiPackRoom && gameId === 'personality_guess' && (
        <div className="space-y-5">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
              Personality Guess
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tap the friend in your circle who matches this social habit best!
            </p>
          </div>

          <div className="rounded-3xl bg-[#111827] text-white p-6 sm:p-8 space-y-2">
            <p className="text-xs font-semibold text-[#FF7A59]">
              {PERSONALITY_GUESS_CARDS[deckIdx % PERSONALITY_GUESS_CARDS.length].clueCategory}
            </p>
            <p className="font-display text-xl sm:text-2xl font-bold leading-snug">
              {PERSONALITY_GUESS_CARDS[deckIdx % PERSONALITY_GUESS_CARDS.length].scenario}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {safePlayers.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPersonalityVotes((prev) => ({ ...prev, [p]: (prev[p] || 0) + 1 }))}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 bg-white hover:border-[#FF4D29] text-xs font-bold text-slate-900 tabular-nums"
              >
                {p} ({personalityVotes[p] || 0})
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              setDeckIdx((i) => i + 1);
              setPersonalityVotes({});
            }}
            className="min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
          >
            Next personality card
          </button>
        </div>
      )}

      {/* 18. GROUP DILEMMAS */}
      {!aiPackRoom && gameId === 'group_dilemmas' && (
        <div className="space-y-5">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900">
              Group Dilemmas
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Debate real campus group dilemmas and vote as a table.
            </p>
          </div>

          {(() => {
            const card = GROUP_DILEMMA_CARDS[deckIdx % GROUP_DILEMMA_CARDS.length];
            return (
              <div className="space-y-4">
                <div className="rounded-3xl bg-[#F8F9FA] border border-slate-200 p-5 sm:p-6 space-y-2">
                  <p className="text-xs font-bold text-[#FF4D29]">{card.title}</p>
                  <p className="text-base sm:text-lg font-semibold text-slate-900 leading-snug">
                    {card.dilemma}
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setDilemmaVotes((v) => ({ ...v, a: v.a + 1 }))}
                    className="min-h-[72px] p-4 rounded-2xl border border-slate-200 bg-white hover:border-slate-900 text-left space-y-1.5"
                  >
                    <p className="text-xs font-bold text-[#FF4D29] tabular-nums">
                      Option A · {dilemmaVotes.a} votes
                    </p>
                    <p className="text-sm font-medium text-slate-900">{card.optionA}</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDilemmaVotes((v) => ({ ...v, b: v.b + 1 }))}
                    className="min-h-[72px] p-4 rounded-2xl border border-slate-200 bg-white hover:border-slate-900 text-left space-y-1.5"
                  >
                    <p className="text-xs font-bold text-teal-700 tabular-nums">
                      Option B · {dilemmaVotes.b} votes
                    </p>
                    <p className="text-sm font-medium text-slate-900">{card.optionB}</p>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDeckIdx((i) => i + 1);
                    setDilemmaVotes({ a: 0, b: 0 });
                  }}
                  className="min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
                >
                  Next dilemma
                </button>
              </div>
            );
          })()}
        </div>
      )}

      {/* 19. AI-GENERATED CUSTOM ROOM PLAYER */}
      {aiPackRoom && (
        <div className="space-y-5">
          <div>
            <p className="text-xs font-semibold text-[#FF4D29] tabular-nums">
              AI Room {aiPackRoom.roomCode}
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 mt-0.5">
              {aiPackRoom.title}
            </h2>
          </div>

          {(() => {
            const pack = aiPackRoom.aiPack as {
              gameType?: string;
              items?: any[];
            } | null;
            const items = Array.isArray(pack?.items) ? pack!.items : [];
            if (items.length === 0) {
              return <p className="text-sm text-slate-500">No items found in this AI room.</p>;
            }
            const cur = items[aiRoomIdx % items.length];

            if (pack?.gameType === 'quiz' && cur && Array.isArray(cur.options)) {
              return (
                <div className="space-y-4">
                  <div className="rounded-3xl bg-[#F8F9FA] border border-slate-200 p-5 sm:p-6 space-y-2">
                    <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                      <span>
                        Question {(aiRoomIdx % items.length) + 1} of {items.length}
                      </span>
                      <span className="font-bold text-[#FF4D29]">Score: {aiQuizScore}</span>
                    </div>
                    <p className="font-display text-lg sm:text-xl font-bold text-slate-900">
                      {cur.question}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(cur.options as string[]).map((opt, idx) => {
                      const picked = aiQuizPicked === idx;
                      const isCorrect = idx === cur.correctIndex;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            if (aiQuizPicked !== null) return;
                            setAiQuizPicked(idx);
                            if (isCorrect) {
                              setAiQuizScore((s) => s + 100);
                              playSynthNote(659.25, 0.14);
                            } else {
                              playSynthNote(220, 0.14);
                            }
                          }}
                          className={`min-h-[48px] px-4 py-2.5 rounded-xl border text-left text-xs sm:text-sm font-semibold transition-colors ${
                            aiQuizPicked === null
                              ? 'bg-white border-slate-200 hover:border-slate-900 text-slate-900'
                              : isCorrect
                              ? 'bg-teal-50 border-teal-500 text-teal-950'
                              : picked
                              ? 'bg-red-50 border-red-400 text-red-900'
                              : 'bg-slate-50 border-slate-200 text-slate-500'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAiQuizPicked(null);
                      setAiRoomIdx((i) => i + 1);
                    }}
                    className="min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
                  >
                    Next AI question
                  </button>
                </div>
              );
            }

            if (pack?.gameType === 'would_you_rather' && cur?.optionA) {
              return (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-2xl bg-[#111827] text-white p-5 space-y-1.5">
                      <p className="text-xs font-bold text-[#FF7A59]">Option A</p>
                      <p className="text-base font-bold">{cur.optionA}</p>
                    </div>
                    <div className="rounded-2xl bg-slate-800 text-white p-5 space-y-1.5">
                      <p className="text-xs font-bold text-teal-300">Option B</p>
                      <p className="text-base font-bold">{cur.optionB}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAiRoomIdx((i) => i + 1)}
                    className="min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
                  >
                    Next dilemma ({(aiRoomIdx % items.length) + 1}/{items.length})
                  </button>
                </div>
              );
            }

            if (pack?.gameType === 'imposter' && cur?.citizenWord) {
              return (
                <div className="space-y-4">
                  <div className="rounded-3xl bg-[#111827] text-white p-6 space-y-2">
                    <p className="text-xs text-[#FF7A59] font-semibold">
                      Pair {(aiRoomIdx % items.length) + 1} · {cur.category || 'Custom'}
                    </p>
                    <p className="text-base font-semibold">
                      Citizens word: <span className="font-bold text-white">{cur.citizenWord}</span>
                    </p>
                    <p className="text-sm text-slate-300">
                      Imposter decoy: <span className="font-bold text-teal-300">{cur.imposterWord}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAiRoomIdx((i) => i + 1)}
                    className="min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
                  >
                    Next word pair
                  </button>
                </div>
              );
            }

            return (
              <div className="space-y-4">
                <div className="rounded-3xl bg-[#111827] text-white p-6 sm:p-8 space-y-2">
                  <p className="text-xs text-slate-300 tabular-nums">
                    Prompt {(aiRoomIdx % items.length) + 1} of {items.length}
                  </p>
                  <p className="font-display text-xl sm:text-2xl font-bold leading-snug">
                    {typeof cur === 'string' ? cur : JSON.stringify(cur)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAiRoomIdx((i) => i + 1)}
                  className="min-h-[44px] px-5 rounded-xl bg-slate-900 text-white text-xs font-semibold"
                >
                  Next prompt
                </button>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
