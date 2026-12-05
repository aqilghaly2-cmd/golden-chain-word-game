// The rules of Golden Chain, as pure functions: given the round state and the word a player
// typed, decide whether it links, and if it does, exactly what it scores. No DOM in here —
// chain-game.js runs the round, feedback.js shows the verdicts this file computes.
import { ALL_WORDS, isWord } from './dictionary.js';

/** Words shorter than this never link, however good they are. */
export const MIN_WORD_LENGTH = 3;
/** The streak multiplier climbs one step per this many links in a row, to a cap. */
export const STREAKS_PER_MULTIPLIER = 3;
export const MAX_MULTIPLIER = 5;

/** The multiplier a streak is worth right now: ×1 at first, +1 per 3 links, capped at ×5. */
export function streakMultiplier(streak) {
  return Math.min(1 + Math.floor(streak / STREAKS_PER_MULTIPLIER), MAX_MULTIPLIER);
}

/**
 * What a word scores, before it joins the chain: its length times the streak multiplier,
 * doubled when it contains the golden letter. Returns the whole breakdown so the feedback
 * banner can show the player the arithmetic.
 */
export function scoreWord(word, streak, goldenLetter) {
  const multiplier = streakMultiplier(streak);
  const base = word.length * multiplier;
  const golden = word.includes(goldenLetter);
  return { length: word.length, multiplier, base, golden, points: golden ? base * 2 : base };
}

/**
 * The letter the next word must start with. Normally the last letter of the chain's last
 * word — but a rescue (the player's one RELIGHT, or the game's own dead-end rescue) parks
 * a `rescueLetter` on the round, and until the next link lands, that letter rules instead.
 */
export function neededLetter(round) {
  if (round.rescueLetter) return round.rescueLetter;
  return round.chain[round.chain.length - 1].slice(-1);
}

/**
 * Every word that could legally follow the chain right now: starts with the needed letter,
 * dodges the rust letter, and is not already used. The fairness machinery below — stall
 * hints, dead-end detection, kind letter rotation — is all built on this one scan.
 */
export function followWords(round) {
  const need = neededLetter(round);
  return ALL_WORDS.filter(
    (word) => word[0] === need && !word.includes(round.rustLetter) && !round.used.has(word),
  );
}

/** How many words could legally follow right now: zero means the chain is at a dead end. */
export function countFollowWords(round) {
  return followWords(round).length;
}

/**
 * Up to `limit` suggestions for a stuck player, best first: a word holding the golden
 * letter beats a plain one, and among equals the word nearest the eight-letter sweet
 * spot wins — long enough to score, short enough to type in a hurry — so the hint
 * quietly teaches the scoring as it rescues the chain.
 */
export function suggestFollowWords(round, limit = 3) {
  return followWords(round)
    .sort((a, b) => {
      const golden = Number(b.includes(round.goldenLetter)) - Number(a.includes(round.goldenLetter));
      if (golden !== 0) return golden;
      const sweet = Math.abs(a.length - 8) - Math.abs(b.length - 8);
      return sweet !== 0 ? sweet : b.length - a.length;
    })
    .slice(0, limit);
}

/**
 * How many follow words a letter would have if it were the needed letter under a given
 * rust letter: the yardstick the letter rotation and the rescues are measured with.
 */
export function countFollowWordsFor(round, letter, rustLetter) {
  let count = 0;
  for (const word of ALL_WORDS) {
    if (word[0] === letter && !word.includes(rustLetter) && !round.used.has(word)) count += 1;
  }
  return count;
}

/**
 * The kindest letter to rescue a chain with: the one (never the letter already needed)
 * with the most legal follow words under the rust letter now in force.
 */
export function chooseRescueLetter(round) {
  let best = null;
  let bestCount = -1;
  for (const letter of 'abcdefghijklmnopqrstuvwxyz') {
    if (letter === neededLetter(round)) continue;
    const count = countFollowWordsFor(round, letter, round.rustLetter);
    if (count > bestCount) {
      best = letter;
      bestCount = count;
    }
  }
  return best;
}

/**
 * Judge one typed word against the round. `round` carries the chain so far (`chain`, whose
 * last word sets the required first letter), the `used` set, and the `goldenLetter` and
 * `rustLetter` in force. Returns { ok: true, ...scoreWord } for a link, or
 * { ok: false, reason, message } with the plain-language reason the banner shows.
 */
export function validateWord(round, rawWord) {
  const word = rawWord.trim().toLowerCase();
  const need = neededLetter(round);
  if (word.length < MIN_WORD_LENGTH) {
    return { ok: false, reason: 'short', message: `"${word.toUpperCase()}" is too short — words need at least ${MIN_WORD_LENGTH} letters.` };
  }
  if (!/^[a-z]+$/.test(word)) {
    return { ok: false, reason: 'letters', message: 'Words are letters only — no spaces, numbers or symbols.' };
  }
  if (word[0] !== need) {
    return { ok: false, reason: 'start', message: `"${word.toUpperCase()}" starts with ${word[0].toUpperCase()} — your next word must start with ${need.toUpperCase()}.` };
  }
  if (word.includes(round.rustLetter)) {
    return { ok: false, reason: 'rust', message: `RUST! "${word.toUpperCase()}" contains the rust letter ${round.rustLetter.toUpperCase()} — rejected, and your streak is lost.` };
  }
  if (round.used.has(word)) {
    return { ok: false, reason: 'used', message: `"${word.toUpperCase()}" is already in your chain — every word can be used only once.` };
  }
  if (!isWord(word)) {
    return { ok: false, reason: 'unknown', message: `"${word.toUpperCase()}" isn't in the word list — try a common English word.` };
  }
  return { ok: true, word, ...scoreWord(word, round.streak, round.goldenLetter) };
}
