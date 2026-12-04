// The rules of Golden Chain, as pure functions: given the round state and the word a player
// typed, decide whether it links, and if it does, exactly what it scores. No DOM in here —
// chain-game.js runs the round, feedback.js shows the verdicts this file computes.
import { isWord } from './dictionary.js';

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
 * Judge one typed word against the round. `round` carries the chain so far (`chain`, whose
 * last word sets the required first letter), the `used` set, and the `goldenLetter` and
 * `rustLetter` in force. Returns { ok: true, ...scoreWord } for a link, or
 * { ok: false, reason, message } with the plain-language reason the banner shows.
 */
export function validateWord(round, rawWord) {
  const word = rawWord.trim().toLowerCase();
  const need = round.chain[round.chain.length - 1].slice(-1);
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
