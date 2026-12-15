import { CURATED_SUGGESTIONS, type CuratedSuggestion } from '../shared/constants.ts';
import type { ActivitySummary } from '../types.ts';
import { isActivityUpcoming } from './scheduleExperience.ts';

export type PartyGameId =
  | 'truth_or_dare'
  | 'never_have_i_ever'
  | 'would_you_rather'
  | 'two_truths'
  | 'most_likely_to'
  | 'mafia'
  | 'imposter'
  | 'charades'
  | 'twenty_questions'
  | 'guess_who'
  | 'word_association'
  | 'rapid_fire'
  | 'personality_guess'
  | 'group_dilemmas'
  | 'group_quiz'
  | 'music_guess'
  | 'conversation_starters'
  | 'icebreakers'
  | 'custom_packs'
  | 'pattern_blitz'
  | 'solo_trivia_sprint'
  | 'word_scramble'
  | 'hot_takes';

export type PlayRosterMode = 'solo' | 'multiplayer';

export interface GameCatalogItem {
  id: PartyGameId;
  title: string;
  tagline: string;
  playersLabel: string;
  durationLabel: string;
  category: 'party' | 'deduction_quiz' | 'arcade';
  mode: PlayRosterMode;
  featured?: boolean;
}

export const GAME_CATALOG: GameCatalogItem[] = [
  {
    id: 'pattern_blitz',
    title: 'Pattern Blitz',
    tagline: 'Timed memory grid match speedrun with streak scoring.',
    playersLabel: '1 player',
    durationLabel: '2-3 min',
    category: 'arcade',
    mode: 'solo',
    featured: true,
  },
  {
    id: 'solo_trivia_sprint',
    title: '60s Trivia Sprint',
    tagline: 'Beat the clock across fast campus, pop-culture & music rounds.',
    playersLabel: '1 player',
    durationLabel: '1 min',
    category: 'deduction_quiz',
    mode: 'solo',
    featured: true,
  },
  {
    id: 'word_scramble',
    title: 'Campus Word Scramble',
    tagline: 'Unscramble iconic hangout words and food spots under time pressure.',
    playersLabel: '1 player',
    durationLabel: '2 min',
    category: 'arcade',
    mode: 'solo',
    featured: true,
  },
  {
    id: 'truth_or_dare',
    title: 'Truth or Dare',
    tagline: 'Spontaneous icebreakers with chill or bold modes.',
    playersLabel: '2+ players',
    durationLabel: '5-15 min',
    category: 'party',
    mode: 'multiplayer',
    featured: true,
  },
  {
    id: 'imposter',
    title: 'Imposter Word Game',
    tagline: 'Everyone gets the secret word except the hidden Imposter. Give 1-word clues and vote.',
    playersLabel: '3-10 players',
    durationLabel: '5-10 min',
    category: 'deduction_quiz',
    mode: 'multiplayer',
    featured: true,
  },
  {
    id: 'hot_takes',
    title: 'Hot Takes Arena',
    tagline: 'Spicy opinion showdowns & instant group voting.',
    playersLabel: '2+ players',
    durationLabel: '5 min',
    category: 'party',
    mode: 'multiplayer',
    featured: true,
  },
  {
    id: 'would_you_rather',
    title: 'Would You Rather',
    tagline: 'Split the table with quick A/B dilemmas and vote streaks.',
    playersLabel: '2+ players',
    durationLabel: '5 min',
    category: 'party',
    mode: 'multiplayer',
    featured: true,
  },
];

export function filterGamesByMode(mode: PlayRosterMode): GameCatalogItem[] {
  return GAME_CATALOG.filter((g) => g.mode === mode);
}

export interface WordScramblePuzzle {
  word: string;
  scrambled: string;
  hint: string;
}

export const WORD_SCRAMBLE_PUZZLES: WordScramblePuzzle[] = [
  { word: 'ESPRESSO', scrambled: 'SOESPRES', hint: 'Quick coffee bar shot' },
  { word: 'FLOODLIGHT', scrambled: 'GLOHDTOLFI', hint: 'Evening turf match glow' },
  { word: 'PARATHA', scrambled: 'ATPAHAR', hint: 'Late-night dhaba staple' },
  { word: 'POLAROID', scrambled: 'LODIAROP', hint: 'Instant square snapshot' },
  { word: 'BADMINTON', scrambled: 'DNIMTONAB', hint: 'Indoor court rally sport' },
  { word: 'ACOUSTIC', scrambled: 'CUOSTIAC', hint: 'Unplugged lawn guitar jam' },
  { word: 'CROISSANT', scrambled: 'SANTSICOR', hint: 'Flaky pastry beside iced coffee' },
  { word: 'CATAN', scrambled: 'ANTCA', hint: 'Board game of sheep and brick trades' },
];

export interface TruthDarePrompt {
  type: 'truth' | 'dare';
  intensity: 'chill' | 'bold';
  text: string;
}

export const TRUTH_DARE_PROMPTS: TruthDarePrompt[] = [
  { type: 'truth', intensity: 'chill', text: 'What is the weirdest 2 AM food combo you genuinely enjoy?' },
  { type: 'truth', intensity: 'chill', text: 'Who in this group takes the longest to reply before a plan actually happens?' },
  { type: 'truth', intensity: 'chill', text: 'What is a tiny excuse you used to skip a morning lecture this semester?' },
  { type: 'truth', intensity: 'chill', text: 'Which song in your playlist would embarrass you if someone hit play right now?' },
  { type: 'truth', intensity: 'bold', text: 'What is the boldest spontaneous plan you said yes to on zero sleep?' },
  { type: 'truth', intensity: 'bold', text: 'If you had to swap phones unlocked with someone in this circle for 60 seconds, who would you pick?' },
  { type: 'truth', intensity: 'bold', text: 'What is one rumor or first impression about someone here that turned out totally wrong?' },
  { type: 'truth', intensity: 'bold', text: 'Have you ever pretended to leave campus just to nap in your room undisturbed?' },
  { type: 'dare', intensity: 'chill', text: 'Let the person on your left pick the next snack or drink order for the table.' },
  { type: 'dare', intensity: 'chill', text: 'Read your last three search queries out loud without explaining them.' },
  { type: 'dare', intensity: 'chill', text: 'Do your best 10-second impression of a campus professor or hostel warden.' },
  { type: 'dare', intensity: 'chill', text: 'Send a voice note in your group chat saying "I have an announcement" and nothing else for 2 minutes.' },
  { type: 'dare', intensity: 'bold', text: 'Let the group craft a dramatic 1-sentence bio for your profile for the next hour.' },
  { type: 'dare', intensity: 'bold', text: 'Sing the chorus of the last song you hummed without looking up the lyrics.' },
  { type: 'dare', intensity: 'bold', text: 'Do 15 squats right here or treat the winner of the next round to kulhad chai.' },
  { type: 'dare', intensity: 'bold', text: 'Pitch a fake startup idea in 20 seconds using three random objects on this table.' },
];

export const NEVER_HAVE_I_EVER_PROMPTS: string[] = [
  'Never have I ever gone to Murthal or a highway dhaba past midnight on a weekday.',
  'Never have I ever walked into the wrong lecture hall and stayed for 15 minutes out of awkwardness.',
  'Never have I ever set 6 alarms and slept through all of them.',
  'Never have I ever joined a campus club just for the free pizza or chai.',
  'Never have I ever said "I am 5 minutes away" while still in bed.',
  'Never have I ever pulled an all-nighter and finished zero actual work.',
  'Never have I ever waved back at someone who was waving at the person behind me.',
  'Never have I ever argued for 20 minutes over where to eat only to end up at the usual canteen.',
  'Never have I ever lost my student ID card inside my own backpack.',
  'Never have I ever planned a spontaneous trip that actually left the group chat.',
  'Never have I ever eaten someone else’s leftovers from the hostel fridge by "mistake".',
  'Never have I ever sung loudly with headphones on and realized someone heard me.',
];

export interface WouldYouRatherPrompt {
  id: string;
  optionA: string;
  optionB: string;
}

export const WOULD_YOU_RATHER_PROMPTS: WouldYouRatherPrompt[] = [
  { id: 'wyr1', optionA: 'Free midnight dhaba runs for all of college', optionB: 'Never have an 8:30 AM class ever again' },
  { id: 'wyr2', optionA: 'Always know the exact vibe of every hangout before arriving', optionB: 'Have unlimited spontaneous ₹500 hangout credits every weekend' },
  { id: 'wyr3', optionA: 'Play a 3-hour Catan marathon with intense rules', optionB: 'Two chaotic 45-minute Mafia rounds with 10 people' },
  { id: 'wyr4', optionA: 'Solo travel a new city for a week', optionB: 'Road trip with 6 friends in a cramped hatchback' },
  { id: 'wyr5', optionA: 'Only drink iced coffee for a year', optionB: 'Only drink cutting kulhad chai for a year' },
  { id: 'wyr6', optionA: 'Live in a dorm with zero Wi-Fi but amazing roommates', optionB: 'Gigabit Wi-Fi in a silent single room far from everyone' },
  { id: 'wyr7', optionA: 'Always be the designated DJ on car rides', optionB: 'Always be in charge of ordering food for the group' },
  { id: 'wyr8', optionA: 'Relive your funniest hostel memory tonight', optionB: 'Make a mystery bucket-list memory with strangers today' },
];

export const TWO_TRUTHS_STARTERS: Array<{ truths: [string, string]; lie: string }> = [
  {
    truths: ['I once accidentally crashed a wedding reception.', 'I can solve a Rubik’s cube under 2 minutes.'],
    lie: 'I have never eaten street momos in my life.',
  },
  {
    truths: ['I fell asleep during an open-book exam.', 'I know the lyrics to 30+ 2000s Bollywood songs.'],
    lie: 'I once won a state-level chess trophy.',
  },
  {
    truths: ['I booked a train ticket for the wrong month.', 'I have tried 5 different sports this year.'],
    lie: 'I drink black coffee with zero sugar every morning.',
  },
];

export const MOST_LIKELY_TO_PROMPTS: string[] = [
  "Who's most likely to turn a quick chai break into a 3-hour road trip?",
  "Who's most likely to show up 40 minutes late holding an iced coffee?",
  "Who's most likely to accidentally become friends with the café barista?",
  "Who's most likely to be the Mafia and convince everyone they're innocent?",
  "Who's most likely to take 47 blurry photos for Memories and forget to post them?",
  "Who's most likely to suggest food 20 minutes after eating a full meal?",
  "Who's most likely to start a group poll for a ₹50 decision?",
  "Who's most likely to win an impromptu trivia night without studying?",
  "Who's most likely to adopt a stray campus dog by Friday?",
  "Who's most likely to say 'just one more round' at 2:30 AM?",
];

export const CONVERSATION_STARTERS: Array<{ mood: 'light' | 'deep'; prompt: string }> = [
  { mood: 'light', prompt: 'What small thing instantly makes a mediocre week feel worth it?' },
  { mood: 'light', prompt: 'If our group opened a campus café or food stall, what would its signature item be?' },
  { mood: 'light', prompt: 'What is an oddly specific hill you are willing to die on?' },
  { mood: 'light', prompt: 'Which movie or series comfort-rewatch can you quote word for word?' },
  { mood: 'deep', prompt: 'What is something you changed your mind about completely in the last year?' },
  { mood: 'deep', prompt: 'Which unplanned memory from college do you think you will still tell stories about in 10 years?' },
  { mood: 'deep', prompt: 'What kind of hangout leaves you feeling genuinely recharged instead of drained?' },
  { mood: 'deep', prompt: 'If everyone here had a free Saturday with zero deadlines, what would your ideal day look like?' },
];

export const ICEBREAKERS: Array<{ type: 'quick_talk' | 'mini_challenge'; title: string; prompt: string }> = [
  {
    type: 'quick_talk',
    title: '60-Second Peak',
    prompt: 'Everyone goes around in 15 seconds: share the best thing that happened to you this week—even if it was tiny.',
  },
  {
    type: 'mini_challenge',
    title: 'Two-Word Vibe Check',
    prompt: 'Describe your current energy in exactly two words—no explanations allowed until everyone goes.',
  },
  {
    type: 'quick_talk',
    title: 'Unpopular Food Opinion',
    prompt: 'Drop your hottest harmless food take right now. Everyone else votes thumbs up or thumbs down.',
  },
  {
    type: 'mini_challenge',
    title: 'Photo Roulette',
    prompt: 'Open your camera roll and describe (without showing) the 5th most recent photo you took.',
  },
  {
    type: 'quick_talk',
    title: 'Instant Bucket List',
    prompt: 'Name one thing within 30 minutes of campus you still haven’t tried yet—bonus points if the group does it this week.',
  },
  {
    type: 'mini_challenge',
    title: 'Word Chain Sprint',
    prompt: 'Pick a category (foods, cities, or movies). Go in a circle naming one each in 3 seconds—first hesitation loses!',
  },
];

export interface QuizDeck {
  id: string;
  title: string;
  subtitle: string;
  questions: Array<{
    question: string;
    options: string[];
    correctIndex: number;
  }>;
}

export const GROUP_QUIZ_DECKS: QuizDeck[] = [
  {
    id: 'campus_life',
    title: 'Campus & Hangout Lore',
    subtitle: 'Hostel life, road trips, board games & campus culture',
    questions: [
      {
        question: 'Which highway stretch near Sonipat is legendary among Delhi NCR students for 2 AM parathas?',
        options: ['NH-44 Murthal', 'NH-48 Manesar', 'Eastern Peripheral', 'Ring Road'],
        correctIndex: 0,
      },
      {
        question: 'In Settlers of Catan, which dice sum activates the Robber?',
        options: ['2', '7', '10', '12'],
        correctIndex: 1,
      },
      {
        question: 'In 5-a-side turf football, how many outfield players (excluding goalkeeper) play per side?',
        options: ['3', '4', '5', '6'],
        correctIndex: 1,
      },
      {
        question: 'Which social game starts with "Night falls, everyone close your eyes"?',
        options: ['Uno', 'Mafia', 'Monopoly Deal', 'Codenames'],
        correctIndex: 1,
      },
    ],
  },
  {
    id: 'food_india',
    title: 'Chai, Coffee & Street Food',
    subtitle: 'Regional favourites, snacks & late-night cravings',
    questions: [
      {
        question: 'Which Indian state produces the largest share of specialty coffee?',
        options: ['Kerala', 'Karnataka', 'Tamil Nadu', 'Assam'],
        correctIndex: 1,
      },
      {
        question: 'Authentic Amritsari kulcha is traditionally baked in which oven?',
        options: ['Tandoor', 'Deck oven', 'Tawa skillet', 'Bamboo steamer'],
        correctIndex: 0,
      },
      {
        question: 'Filter kaapi in South India is famously poured between a davara and what?',
        options: ['Kulhad', 'Tumbler', 'Matka', 'Kettle'],
        correctIndex: 1,
      },
      {
        question: 'Which Mumbai street snack layers spiced mashed potato inside a buttered pav with chutneys?',
        options: ['Dabeli', 'Vada Pav', 'Bhel Puri', 'Kathi Roll'],
        correctIndex: 1,
      },
    ],
  },
  {
    id: 'music_pop',
    title: 'Pop Culture, Cinema & Music',
    subtitle: 'Festivals, soundtracks & classic movies',
    questions: [
      {
        question: 'Which city is the original home of India’s NH7 Weekender music festival?',
        options: ['Pune', 'Jaipur', 'Goa', 'Shillong'],
        correctIndex: 0,
      },
      {
        question: 'In the film "Zindagi Na Milegi Dobara", which three friends go on the bachelor road trip?',
        options: [
          'Kabir, Arjun & Imran',
          'Sid, Akash & Sameer',
          'Bunny, Avi & Kabir',
          'Rancho, Farhan & Raju',
        ],
        correctIndex: 0,
      },
      {
        question: 'Which instrument gives Prateek Kuhad’s "Cold/Mess" its intimate acoustic foundation?',
        options: ['Guitar', 'Tabla', 'Saxophone', 'Sitar'],
        correctIndex: 0,
      },
      {
        question: 'What tempo (BPM) roughly drives classic upbeat disco & dance-pop anthems?',
        options: ['65 BPM', '90 BPM', '120 BPM', '175 BPM'],
        correctIndex: 2,
      },
    ],
  },
];

export interface MusicGuessTrack {
  id: string;
  era: string;
  vibe: string;
  lyricClue: string;
  hint: string;
  title: string;
  artist: string;
  options: string[];
  correctIndex: number;
  notesHz: number[];
  stepMs: number;
}

export const MUSIC_GUESS_TRACKS: MusicGuessTrack[] = [
  {
    id: 'mg1',
    era: '2013 Bollywood',
    vibe: 'Road Trip Anthem',
    lyricClue: '"Yun toh akela hi aksar, gir ke sambhal sakta hoon main..."',
    hint: 'Sung by Arijit Singh for a Manali trekking & coming-of-age film.',
    title: 'Ilahi',
    artist: 'Arijit Singh (Yeh Jawaani Hai Deewani)',
    options: ['Ilahi', 'Kabira', 'Safarnama', 'Sooraj Dooba Hai'],
    correctIndex: 0,
    notesHz: [329.63, 392.0, 440.0, 392.0, 523.25, 493.88, 440.0],
    stepMs: 240,
  },
  {
    id: 'mg2',
    era: '2018 Indian Indie',
    vibe: 'Acoustic Rain',
    lyricClue: '"I wish I could leave you my love, but my heart is a mess..."',
    hint: 'Minimal acoustic breakup ballad that blew up across every campus lawn.',
    title: 'Cold/Mess',
    artist: 'Prateek Kuhad',
    options: ['Kasoor', 'Cold/Mess', 'Alag Aasmaan', 'Baarishein'],
    correctIndex: 1,
    notesHz: [261.63, 329.63, 392.0, 329.63, 293.66, 349.23, 329.63],
    stepMs: 310,
  },
  {
    id: 'mg3',
    era: '2001 Classic',
    vibe: 'Friendship Road Trip',
    lyricClue: '"Hum hain naye, andaaz kyun ho puraana..."',
    hint: 'Three friends driving down to Goa in a black convertible.',
    title: 'Dil Chahta Hai',
    artist: 'Shankar-Ehsaan-Loy',
    options: ['Dil Chahta Hai', 'Senorita', 'Koi Kahe Kehta Rahe', 'Mitwa'],
    correctIndex: 0,
    notesHz: [392.0, 440.0, 493.88, 523.25, 587.33, 523.25, 493.88],
    stepMs: 220,
  },
  {
    id: 'mg4',
    era: '2019 Global Pop',
    vibe: 'Synthwave Night Drive',
    lyricClue: '"I said, ooh, I’m blinded by the lights — no, I can’t sleep until I feel your touch"',
    hint: '80s synth-pop revival mega-hit with an iconic upbeat keyboard riff.',
    title: 'Blinding Lights',
    artist: 'The Weeknd',
    options: ['Levitating', 'Starboy', 'Blinding Lights', 'As It Was'],
    correctIndex: 2,
    notesHz: [349.23, 349.23, 311.13, 349.23, 392.0, 261.63, 311.13],
    stepMs: 210,
  },
  {
    id: 'mg5',
    era: '2020 Desi Indie',
    vibe: 'Hostel Jam',
    lyricClue: '"Udta hi phiroon in hawaon mein kahin, ya main jhool jaoon in ghataon mein..."',
    hint: 'Anuv Jain gentle acoustic daydream about floating through clouds.',
    title: 'Alag Aasmaan',
    artist: 'Anuv Jain',
    options: ['Husn', 'Gul', 'Alag Aasmaan', 'Choo Lo'],
    correctIndex: 2,
    notesHz: [293.66, 349.23, 440.0, 392.0, 349.23, 329.63, 293.66],
    stepMs: 280,
  },
  {
    id: 'mg6',
    era: '2007 Rock / Pop',
    vibe: 'Stadium Singalong',
    lyricClue: '"Some nights I stay up cashing in my bad luck..." / "We are the ones who will not be broken"',
    hint: 'No, wait—try this iconic chorus: "Khada hoon aaj bhi wahin, ke tera intezaar hai"',
    title: 'Choo Lo',
    artist: 'The Local Train',
    options: ['Choo Lo', 'Aaoge Tum Kabhi', 'Dil Mere', 'Kho Gaye Hum Kahan'],
    correctIndex: 0,
    notesHz: [329.63, 392.0, 440.0, 493.88, 440.0, 392.0, 329.63],
    stepMs: 250,
  },
];

// --- MAFIA & SOCIAL DEDUCTION ---

export type MafiaRole = 'mafia' | 'detective' | 'doctor' | 'villager';

export interface MafiaPlayerState {
  id: string;
  name: string;
  role: MafiaRole;
  alive: boolean;
}

export function assignMafiaRoles(
  playerNames: string[],
  randomFn: () => number = Math.random
): MafiaPlayerState[] {
  const cleanNames = playerNames.map((n) => n.trim()).filter(Boolean);
  if (cleanNames.length < 4) {
    throw new Error('Mafia needs at least 4 players.');
  }

  const mafiaCount = cleanNames.length >= 9 ? 3 : cleanNames.length >= 6 ? 2 : 1;
  const roles: MafiaRole[] = [];
  for (let i = 0; i < mafiaCount; i++) roles.push('mafia');
  roles.push('detective');
  roles.push('doctor');
  while (roles.length < cleanNames.length) {
    roles.push('villager');
  }

  // Fisher-Yates shuffle
  for (let i = roles.length - 1; i > 0; i--) {
    const j = Math.floor(randomFn() * (i + 1));
    [roles[i], roles[j]] = [roles[j], roles[i]];
  }

  return cleanNames.map((name, idx) => ({
    id: `mp-${idx + 1}`,
    name,
    role: roles[idx],
    alive: true,
  }));
}

export function evaluateMafiaWinner(players: MafiaPlayerState[]): 'town' | 'mafia' | null {
  const aliveMafia = players.filter((p) => p.alive && p.role === 'mafia').length;
  const aliveTown = players.filter((p) => p.alive && p.role !== 'mafia').length;
  if (aliveMafia === 0) return 'town';
  if (aliveMafia >= aliveTown) return 'mafia';
  return null;
}

export const MAFIA_ROLE_DESCRIPTIONS: Record<
  MafiaRole,
  { label: string; team: string; instruction: string }
> = {
  mafia: {
    label: 'Mafia',
    team: 'Mafia Team',
    instruction: 'Eliminate citizens silently during Night phases and blend in during Day votes.',
  },
  detective: {
    label: 'Detective',
    team: 'Town Team',
    instruction: 'Each Night, quietly inspect one player to learn if they are Mafia.',
  },
  doctor: {
    label: 'Doctor',
    team: 'Town Team',
    instruction: 'Each Night, pick one player (including yourself) to protect from elimination.',
  },
  villager: {
    label: 'Citizen',
    team: 'Town Team',
    instruction: 'Watch body language, ask sharp questions, and vote out the Mafia during Day.',
  },
};

// --- CUSTOMISABLE QUESTION PACKS ---

export type CustomPackTargetMode =
  | 'truth_or_dare'
  | 'never_have_i_ever'
  | 'most_likely_to'
  | 'conversation_starters'
  | 'icebreakers';

export interface CustomQuestionPack {
  id: string;
  title: string;
  targetMode: CustomPackTargetMode;
  prompts: string[];
  createdAt: string;
}

export const CUSTOM_PACKS_STORAGE_KEY = 'socialise_custom_question_packs_v1';

export const DEFAULT_CUSTOM_PACKS: CustomQuestionPack[] = [
  {
    id: 'pack-hostel-late-night',
    title: 'Hostel 2 AM Classics',
    targetMode: 'never_have_i_ever',
    prompts: [
      'Never have I ever ordered chai at 1:30 AM before an 8 AM submission.',
      'Never have I ever turned a "quick 15 min break" into a 3-hour corridor hangout.',
      'Never have I ever argued over which dhaba has the crispest paratha.',
    ],
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'pack-freshers-icebreaker',
    title: 'First Meetup Icebreakers',
    targetMode: 'icebreakers',
    prompts: [
      'Share the story behind your lock screen photo in 20 seconds.',
      'What is one food spot within 20 minutes of here everyone must try once?',
      'Name a hobby you picked up recently or want to learn this semester.',
    ],
    createdAt: '2026-01-02T00:00:00.000Z',
  },
];

export function createCustomPackItem(input: {
  title: string;
  targetMode: CustomPackTargetMode;
  rawPrompts: string;
}): CustomQuestionPack {
  const title = input.title.trim();
  if (title.length < 2) {
    throw new Error('Pack name must be at least 2 characters.');
  }
  const prompts = input.rawPrompts
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length >= 4);

  if (prompts.length < 2) {
    throw new Error('Add at least 2 questions or prompts (one per line).');
  }

  return {
    id: `pack-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    targetMode: input.targetMode,
    prompts,
    createdAt: new Date().toISOString(),
  };
}

export function loadCustomPacksFromStorage(): CustomQuestionPack[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return DEFAULT_CUSTOM_PACKS;
  }
  try {
    const raw = window.localStorage.getItem(CUSTOM_PACKS_STORAGE_KEY);
    if (!raw) return DEFAULT_CUSTOM_PACKS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_CUSTOM_PACKS;
    return parsed;
  } catch {
    return DEFAULT_CUSTOM_PACKS;
  }
}

export function saveCustomPacksToStorage(packs: CustomQuestionPack[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(CUSTOM_PACKS_STORAGE_KEY, JSON.stringify(packs));
  } catch {
    // Ignore storage quota errors
  }
}

// --- QUICK DECIDE (FAST HANGOUT PICKER) ---

export type QuickIntent = 'eat' | 'chill' | 'move' | 'surprise';

export interface QuickDecideOption {
  id: string;
  title: string;
  description: string;
  category: string;
  location: string;
  estimatedBudget: number;
  timeLabel: string;
  imageUrl: string | null;
  source: 'live_activity' | 'curated';
  liveActivityId?: number;
}

export function pickQuickDecideOptions(params: {
  intent: QuickIntent;
  liveActivities: ActivitySummary[];
  groupSize?: number;
  offset?: number;
}): QuickDecideOption[] {
  const { intent, liveActivities, groupSize = 4, offset = 0 } = params;

  const intentCategories: Record<QuickIntent, string[]> = {
    eat: ['Food', 'Cafes'],
    chill: ['Cafes', 'Movies', 'Music & Arts', 'Gaming'],
    move: ['Sports', 'Outdoors & Travel'],
    surprise: ['Food', 'Cafes', 'Sports', 'Music & Arts', 'Outdoors & Travel', 'Gaming', 'Nightlife & Social'],
  };

  const intentMoods: Record<QuickIntent, string[]> = {
    eat: ['hungry', 'social'],
    chill: ['chill', 'bored'],
    move: ['sporty', 'adventurous'],
    surprise: ['surprise', 'bored', 'outgoing', 'social'],
  };

  const preferredCats = new Set(intentCategories[intent]);
  const preferredMoods = new Set(intentMoods[intent]);

  const scoredCurated: Array<{ score: number; item: QuickDecideOption }> = CURATED_SUGGESTIONS.map(
    (s: CuratedSuggestion) => {
      let score = 0;
      if (preferredCats.has(s.category)) score += 5;
      for (const m of s.moodTags) {
        if (preferredMoods.has(m)) score += 2;
      }
      if (groupSize >= s.minGroupSize && groupSize <= s.maxGroupSize) score += 2;
      return {
        score,
        item: {
          id: s.id,
          title: s.title,
          description: s.description,
          category: s.category,
          location: s.locationPreference,
          estimatedBudget: s.estimatedBudget,
          timeLabel: s.suggestedTimeLabel,
          imageUrl: s.imageUrl,
          source: 'curated',
        },
      };
    }
  );

  const scoredLive: Array<{ score: number; item: QuickDecideOption }> = liveActivities
    .filter((a) => isActivityUpcoming(a))
    .map((a) => {
      let score = 3;
      if (preferredCats.has(a.category)) score += 5;
      for (const m of a.moodTags || []) {
        if (preferredMoods.has(m)) score += 2;
      }
      if (a.maxParticipants >= groupSize) score += 2;
      return {
        score,
        item: {
          id: `live-${a.id}`,
          title: a.title,
          description: a.description,
          category: a.category,
          location: a.location,
          estimatedBudget: a.budgetPerPerson,
          timeLabel: `${a.date} · ${a.time}`,
          imageUrl: a.imageUrl,
          source: 'live_activity',
          liveActivityId: a.id,
        },
      };
    });

  const combined = [...scoredLive, ...scoredCurated].sort((a, b) => b.score - a.score);
  const topPool = combined.slice(0, Math.min(8, combined.length)).map((x) => x.item);
  if (topPool.length === 0) return [];

  const rotated: QuickDecideOption[] = [];
  for (let i = 0; i < Math.min(3, topPool.length); i++) {
    rotated.push(topPool[(offset + i) % topPool.length]);
  }
  return rotated;
}

// --- QUICK PLAN TEMPLATES (1-CLICK FILL) ---

export interface QuickPlanTemplate {
  id: string;
  label: string;
  title: string;
  category: string;
  activityType: 'hangout' | 'sports' | 'event' | 'game_night';
  description: string;
  location: string;
  budget: number;
  maxParticipants: number;
  time: string;
  moods: string[];
}

export const QUICK_PLAN_TEMPLATES: QuickPlanTemplate[] = [
  {
    id: 'tpl-turf',
    label: 'Turf booking',
    title: '6v6 Ashoka Sports Block Floodlight Turf Booking',
    category: 'Sports',
    activityType: 'sports',
    description: 'Booked 1-hour floodlight turf slot at Ashoka Sports Complex—confirm attendance and dates.',
    location: 'Ashoka Sports Block Football Turf',
    budget: 0,
    maxParticipants: 12,
    time: '19:00',
    moods: ['sporty', 'outgoing'],
  },
  {
    id: 'tpl-workshop',
    label: 'Vistaar / Club Workshop',
    title: 'Saturday Vistaar Acoustic & Songwriting Session',
    category: 'Music & Arts',
    activityType: 'event',
    description: 'Open campus workshop + OAT lawn jam. Bring instruments, lyrics, or just vibe.',
    location: 'Student Activity Room / AC04 Lawns',
    budget: 0,
    maxParticipants: 20,
    time: '16:30',
    moods: ['chill', 'outgoing'],
  },
  {
    id: 'tpl-dinner',
    label: 'NH-44 Murthal Dinner',
    title: 'Saturday Amrik Sukhdev & Highway Paratha Outing',
    category: 'Food',
    activityType: 'hangout',
    description: 'Proper group dinner up NH-44 Murthal—vote on dates and pool cabs from Main Gate.',
    location: 'Amrik Sukhdev, NH-44 Murthal',
    budget: 350,
    maxParticipants: 10,
    time: '20:30',
    moods: ['hungry', 'outgoing'],
  },
  {
    id: 'tpl-daytrip',
    label: 'Shuttle Trip (MKT / Delhi)',
    title: 'Sunday Ashoka Shuttle -> Majnu Ka Tila Food Walk',
    category: 'Outdoors & Travel',
    activityType: 'hangout',
    description: 'Organized Ashoka Shuttle + Yellow Line Metro escape to Ama Cafe, momos & bookshops.',
    location: 'Jahangirpuri Metro -> Majnu Ka Tila',
    budget: 500,
    maxParticipants: 8,
    time: '11:00',
    moods: ['outgoing', 'chill'],
  },
];

// --- WEB AUDIO FEEDBACK (SAFE NO-OP IN HEADLESS / SSR) ---

export function playSynthNote(freq = 523.25, durationSec = 0.14): void {
  if (typeof window === 'undefined') return;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;
  try {
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationSec);
    setTimeout(() => ctx.close().catch(() => {}), Math.ceil(durationSec * 1000) + 120);
  } catch {
    // Audio playback blocked or unavailable
  }
}

export function playMusicSnippet(notesHz: number[], stepMs = 240): () => void {
  if (typeof window === 'undefined') return () => {};
  const timers: number[] = [];
  notesHz.forEach((hz, idx) => {
    const timer = window.setTimeout(() => {
      playSynthNote(hz, Math.max(0.14, (stepMs / 1000) * 0.85));
    }, idx * stepMs);
    timers.push(timer);
  });
  return () => {
    timers.forEach((t) => window.clearTimeout(t));
  };
}

// --- IMPOSTER / UNDERCOVER WORD GAME ---

export interface ImposterWordPair {
  category: string;
  citizenWord: string;
  imposterWord: string;
}

export const IMPOSTER_WORD_PAIRS: ImposterWordPair[] = [
  { category: 'Campus Food', citizenWord: 'Kulhad Chai', imposterWord: 'Filter Coffee' },
  { category: 'Hangout Spots', citizenWord: 'Murthal Dhaba', imposterWord: 'Majnu Ka Tila' },
  { category: 'Sports', citizenWord: 'Badminton Doubles', imposterWord: 'Squash Rally' },
  { category: 'Board Games', citizenWord: 'Settlers of Catan', imposterWord: 'Monopoly Deal' },
  { category: 'Hostel Life', citizenWord: 'All-Nighter', imposterWord: '8:30 AM Lecture' },
  { category: 'Snacks', citizenWord: 'Cheese Maggi', imposterWord: 'Tandoori Momos' },
];

export interface ImposterPlayerAssignment {
  id: string;
  name: string;
  isImposter: boolean;
  word: string;
}

export function assignImposterRoles(
  playerNames: string[],
  pair: ImposterWordPair,
  randomFn: () => number = Math.random
): ImposterPlayerAssignment[] {
  const cleanNames = playerNames.map((n) => n.trim()).filter(Boolean);
  if (cleanNames.length < 3) {
    throw new Error('Imposter needs at least 3 players.');
  }
  const imposterIdx = Math.floor(randomFn() * cleanNames.length);
  return cleanNames.map((name, idx) => ({
    id: `imp-${idx + 1}`,
    name,
    isImposter: idx === imposterIdx,
    word: idx === imposterIdx ? pair.imposterWord : pair.citizenWord,
  }));
}

// --- CHARADES, 20 QUESTIONS, GUESS WHO, WORD ASSOCIATION, RAPID FIRE, PERSONALITY & DILEMMAS ---

export const CHARADES_PROMPTS: Array<{ category: string; word: string; hint: string }> = [
  { category: 'Campus Life', word: 'Running late to an 8:30 AM seminar with iced coffee', hint: 'Morning rush energy' },
  { category: 'Sports', word: 'Scoring a last-minute floodlight turf penalty kick', hint: 'Celebration included' },
  { category: 'Food', word: 'Trying to split an oversized Murthal butter paratha', hint: 'Hot paratha struggle' },
  { category: 'Games', word: 'Negotiating a sketchy Catan sheep-for-ore trade', hint: 'Table diplomacy' },
  { category: 'Music', word: 'Acoustic guitar jam on the OAT sunset steps', hint: 'Strumming & singing' },
  { category: 'Daily Life', word: 'Pretending to understand the professor on zero sleep', hint: 'Nodding intently' },
  { category: 'Movies', word: 'Dramatic Bollywood airport chase scene', hint: 'Slow motion run' },
  { category: 'Hostel', word: 'Cooking cheese Maggi in a secret kettle at 2 AM', hint: 'Stealth mode' },
];

export const TWENTY_QUESTIONS_TARGETS: Array<{ category: string; secret: string; clue: string }> = [
  { category: 'Campus Landmark', secret: 'Chai Shai behind Mess Block', clue: 'Smells like ginger tea and late-night Maggi' },
  { category: 'Object', secret: 'Badminton Shuttlecock', clue: 'Lightweight, feathered, lives in Sports Block' },
  { category: 'Place', secret: 'Amrik Sukhdev on NH-44', clue: '20-minute highway food institution' },
  { category: 'Event', secret: 'Open-Air Acoustic Jam at OAT', clue: 'Golden hour, guitars, zero tickets needed' },
  { category: 'Game', secret: 'Monopoly Deal', clue: 'Ends friendships faster than Monopoly in 15 mins' },
];

export const GUESS_WHO_CHARACTERS: Array<{ name: string; traits: string[] }> = [
  { name: 'The 2 AM Dhaba Navigator', traits: ['Knows every auto driver', 'Never says no to chai', 'Always carries UPI'] },
  { name: 'The Turf Tactician', traits: ['Organizes 5v5 squads', 'Never misses 6 PM floodlights', 'Brings extra cones'] },
  { name: 'The Lounge Board-Game Shark', traits: ['Hordes Uno Draw-4s', 'Quietly wins Catan', 'Always suggests "one more game"'] },
  { name: 'The Low-Key Coffee Connoisseur', traits: ['Prefers 3-person chats', 'Ranks every iced latte', 'Brings film camera on walks'] },
  { name: 'The Spontaneous Connector', traits: ['Knows people across every batch', 'Turns a walk into a dinner', 'Starts the group polls'] },
];

export const WORD_ASSOCIATION_STARTERS: string[] = [
  'Kulhad Chai',
  'Floodlights',
  'Midnight',
  'Badminton',
  'Deadline',
  'Guitar',
  'Murthal',
  'Rainy Lawn',
];

export const RAPID_FIRE_PROMPTS: string[] = [
  'Best 2 AM snack on campus?',
  'First thing you do when a class gets cancelled?',
  'Tea or iced coffee?',
  'Best spot on campus to unwind alone?',
  'Go-to group game when everyone is indecisive?',
  'Song you would play on a highway drive right now?',
  'Ideal weekend group size (number)?',
  'Spontaneous road trip or planned dinner?',
  'One skill or hobby you want to try this month?',
  'Last person in your circle to actually arrive on time?',
];

export const PERSONALITY_GUESS_CARDS: Array<{ scenario: string; clueCategory: string }> = [
  { scenario: 'Prefers a quiet 45-minute iced coffee chat over a loud 15-person mixer.', clueCategory: 'Social Energy' },
  { scenario: 'Turns every casual badminton rally into an unofficial championship match.', clueCategory: 'Competitive Streak' },
  { scenario: 'Packs bags for a highway dhaba run 10 minutes after someone pitches it.', clueCategory: 'Spontaneity' },
  { scenario: 'Knows the exact budget-friendly hack for every outing under ₹150.', clueCategory: 'Smart Planner' },
  { scenario: 'Always pulls a quiet newcomer into the game so nobody feels left out.', clueCategory: 'Social Connector' },
];

export const GROUP_DILEMMA_CARDS: Array<{ title: string; dilemma: string; optionA: string; optionB: string }> = [
  {
    title: 'The Split-Bill Surprise',
    dilemma: 'Half the squad wants an ₹800 dinner off-campus while two friends are strictly on a ₹150 budget this week.',
    optionA: 'Switch the whole group to ₹120 street food / Chai Shai so everyone comes cleanly',
    optionB: 'Split into two chill pre-dinner plans and meet up later at AC04 lawns for free',
  },
  {
    title: 'The 11 PM Impulsive Trip',
    dilemma: 'You have a 9:00 AM seminar tomorrow, but 5 friends just found a cab to Murthal right now.',
    optionA: 'Go for 90 minutes max, set a strict alarm, and ride the adrenaline tomorrow',
    optionB: 'Stay on campus for a quick 30-min Dhaba Maggi & hit the bed on time',
  },
  {
    title: 'Newcomer at the Table',
    dilemma: 'Someone from another batch joined your open badminton session alone and looks a bit shy.',
    optionA: 'Switch to mixed rotating doubles and invite them for post-game Rasananda juice',
    optionB: 'Let them warm up at their own pace with friendly casual rallies first',
  },
];

