import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assignImposterRoles,
  assignMafiaRoles,
  createCustomPackItem,
  evaluateMafiaWinner,
  filterGamesByMode,
  GAME_CATALOG,
  IMPOSTER_WORD_PAIRS,
  WORD_SCRAMBLE_PUZZLES,
} from './partyGames.ts';

test('GAME_CATALOG includes distinct solo and multiplayer curated games without bloat', () => {
  const soloGames = filterGamesByMode('solo');
  const multiplayerGames = filterGamesByMode('multiplayer');
  assert.equal(soloGames.length, 3);
  assert.equal(multiplayerGames.length, 4);
  assert.equal(GAME_CATALOG.length, 7);
  assert.ok(soloGames.every((g) => g.mode === 'solo'));
  assert.ok(multiplayerGames.every((g) => g.mode === 'multiplayer'));
  assert.ok(WORD_SCRAMBLE_PUZZLES.every((p) => p.word.length === p.scrambled.length));
});

test('assignImposterRoles assigns exactly one imposter with a different word and validates >=3 players', () => {
  assert.throws(() => assignImposterRoles(['A', 'B'], IMPOSTER_WORD_PAIRS[0]), /at least 3 players/);

  const assigned = assignImposterRoles(
    ['Shaunak', 'Riya', 'Kabir', 'Ananya'],
    IMPOSTER_WORD_PAIRS[0],
    () => 0.5
  );
  assert.equal(assigned.length, 4);
  const imposters = assigned.filter((p) => p.isImposter);
  const citizens = assigned.filter((p) => !p.isImposter);
  assert.equal(imposters.length, 1);
  assert.equal(citizens.length, 3);
  assert.equal(imposters[0].word, IMPOSTER_WORD_PAIRS[0].imposterWord);
  assert.ok(citizens.every((c) => c.word === IMPOSTER_WORD_PAIRS[0].citizenWord));
});

test('assignMafiaRoles and evaluateMafiaWinner enforce valid town vs mafia states', () => {
  const players = assignMafiaRoles(['A', 'B', 'C', 'D', 'E', 'F'], () => 0.25);
  assert.equal(players.length, 6);
  assert.equal(players.filter((p) => p.role === 'mafia').length, 2);
  assert.equal(evaluateMafiaWinner(players), null);

  const townWin = players.map((p) => (p.role === 'mafia' ? { ...p, alive: false } : p));
  assert.equal(evaluateMafiaWinner(townWin), 'town');
});

test('createCustomPackItem validates title and minimum prompts', () => {
  const pack = createCustomPackItem({
    title: 'RH-2 Midnight',
    targetMode: 'icebreakers',
    rawPrompts: 'Best late night Maggi spot?\nWeirdest lecture dream?',
  });
  assert.equal(pack.prompts.length, 2);
  assert.throws(
    () => createCustomPackItem({ title: 'X', targetMode: 'icebreakers', rawPrompts: 'Only one line' }),
    /at least 2/
  );
});
