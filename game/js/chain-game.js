// The Golden Chain round itself: chain-game.js owns the state of a round (the chain, the
// score, the streak, the clock, and which of the three screens is showing) and the moves
// that change it — starting a round, submitting a word, the letters rotating every 15
// seconds, and time running out. The judging of a word lives in word-rules.js and the
// painting in feedback.js; this file wires them together with the sound engine.
import { STARTER_WORDS } from './dictionary.js';
import { streakMultiplier, validateWord } from './word-rules.js';
import { nextLetter, renderChain, renderHud, renderLanterns, renderLetters, renderSky, showStartHint, showVerdict } from './feedback.js';

/** A round lasts this long, in seconds. */
export const ROUND_SECONDS = 90;
/** The golden and rust letters change every this many seconds of play. */
export const ROTATE_EVERY_SECONDS = 15;
/** Letters the golden bonus likes to land on: common enough that words can chase it. */
const GOLDEN_POOL = 'etaoinshrdl';
/** Letters rust likes to land on: common consonants, so dodging it takes thought. */
const RUST_POOL = 'bcdfgklmnprstz';
const BEST_KEY = 'golden-chain-best';

/** A small seeded random (mulberry32), so staged screenshot scenes are reproducible. */
export function createRandom(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Create the game around a set of page elements and a sound engine. */
export function createChainGame(els, sound, seed = Math.floor(Math.random() * 4294967296)) {
  const random = createRandom(seed);
  const state = {
    screen: 'title',
    chain: [],
    used: new Set(),
    score: 0,
    streak: 0,
    bestStreak: 0,
    goldenLetter: 'a',
    rustLetter: 's',
    timeLeft: ROUND_SECONDS,
    duration: ROUND_SECONDS,
    elapsed: 0,
    nextRotateAt: ROTATE_EVERY_SECONDS,
    bestWord: null,
    longestWord: '',
    lanternLog: [],
    playing: false,
  };
  Object.defineProperty(state, 'multiplier', { get: () => streakMultiplier(state.streak) });

  let timer = null;
  let lastTickSecond = ROUND_SECONDS;

  function pickFrom(pool, avoid) {
    let letter = pool[Math.floor(random() * pool.length)];
    while (avoid.includes(letter)) letter = pool[Math.floor(random() * pool.length)];
    return letter;
  }

  /** Choose a fresh golden/rust pair: never equal, and rust never blocks the needed letter. */
  function chooseLetters() {
    state.goldenLetter = pickFrom(GOLDEN_POOL, '');
    state.rustLetter = pickFrom(RUST_POOL, [state.goldenLetter, nextLetter(state).toLowerCase()]);
  }

  /** Show one of the three screens and hide the other two. */
  function showScreen(name) {
    state.screen = name;
    els.title.classList.toggle('hidden', name !== 'title');
    els.play.classList.toggle('hidden', name !== 'play');
    els.end.classList.toggle('hidden', name !== 'end');
  }

  function render() {
    renderChain(els, state);
    renderHud(els, state);
    renderLetters(els, state);
    renderSky(els, state);
  }

  /** Begin a fresh round: a random starter word, fresh letters, a full clock. */
  function startRound() {
    const starter = STARTER_WORDS[Math.floor(random() * STARTER_WORDS.length)];
    state.chain = [starter];
    state.used = new Set([starter]);
    state.score = 0;
    state.streak = 0;
    state.bestStreak = 0;
    state.bestWord = null;
    state.longestWord = '';
    state.lanternLog = [];
    state.timeLeft = ROUND_SECONDS;
    state.elapsed = 0;
    state.nextRotateAt = ROTATE_EVERY_SECONDS;
    lastTickSecond = ROUND_SECONDS;
    chooseLetters();
    state.playing = true;
    showScreen('play');
    showStartHint(els, state);
    render();
    window.clearInterval(timer);
    timer = window.setInterval(tick, 100);
    els.input.value = '';
    els.input.focus();
  }

  /** One tenth of a second of play: run the clock down, rotate letters, end at zero. */
  function tick() {
    if (!state.playing) return;
    state.timeLeft = Math.max(0, state.timeLeft - 0.1);
    state.elapsed += 0.1;
    const whole = Math.ceil(state.timeLeft);
    if (whole !== lastTickSecond) {
      lastTickSecond = whole;
      if (whole <= 10 && whole > 0) sound.tick();
    }
    if (state.elapsed >= state.nextRotateAt) {
      state.nextRotateAt += ROTATE_EVERY_SECONDS;
      chooseLetters();
      sound.rotate();
      render();
    }
    renderHud(els, state);
    if (state.timeLeft <= 0) finishRound();
  }

  /**
   * Submit the word in the input box (or a word handed in directly, as the screenshot
   * staging does). Returns the verdict from word-rules.js, and paints and sounds it.
   */
  function submitWord(rawWord) {
    if (!state.playing) return null;
    const verdict = validateWord(state, rawWord ?? els.input.value);
    if (verdict.ok) {
      state.chain.push(verdict.word);
      state.used.add(verdict.word);
      state.lanternLog.push({ word: verdict.word, golden: verdict.golden, dimmed: false });
      state.score += verdict.points;
      state.streak += 1;
      state.bestStreak = Math.max(state.bestStreak, state.streak);
      if (!state.bestWord || verdict.points > state.bestWord.points) {
        state.bestWord = { word: verdict.word, points: verdict.points };
      }
      if (verdict.word.length > state.longestWord.length) state.longestWord = verdict.word;
      if (verdict.golden) sound.golden();
      else sound.accept();
      els.input.value = '';
    } else {
      state.streak = 0;
      // A rust word calls the rain: the newest lantern in the sky is doused and dims.
      if (verdict.reason === 'rust' && state.lanternLog.length > 0) {
        state.lanternLog[state.lanternLog.length - 1].dimmed = true;
      }
      sound.reject();
      els.input.select();
    }
    showVerdict(els, verdict);
    render();
    return verdict;
  }

  /** Time is up: stop the clock and fill in the results screen. */
  function finishRound() {
    state.playing = false;
    window.clearInterval(timer);
    sound.finish();
    let best = 0;
    try {
      best = Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
      if (state.score > best) {
        best = state.score;
        window.localStorage.setItem(BEST_KEY, String(best));
      }
    } catch {
      best = Math.max(best, state.score);
    }
    els.endScore.textContent = String(state.score);
    els.endBest.textContent = String(best);
    els.endWords.textContent = String(state.chain.length - 1);
    els.endLongest.textContent = state.longestWord ? `${state.longestWord.toUpperCase()} (${state.longestWord.length})` : '—';
    els.endBestWord.textContent = state.bestWord ? `${state.bestWord.word.toUpperCase()} · ${state.bestWord.points} pts` : '—';
    els.endStreak.textContent = `×${streakMultiplier(state.bestStreak)} (best streak ${state.bestStreak})`;
    renderChain({ chain: els.endChain }, state);
    showScreen('end');
    renderLanterns(els.endSky, state.lanternLog, 148);
  }

  return {
    state,
    showScreen,
    startRound,
    submitWord,
    finishRound,
    render,
    /** Staging hooks for the screenshot scenes: set the letters and clock directly. */
    setLetters(golden, rust) {
      state.goldenLetter = golden;
      state.rustLetter = rust;
      render();
    },
    setTimeLeft(seconds) {
      state.timeLeft = seconds;
      renderHud(els, state);
    },
    /** Set up a round without starting the clock, for a staged screenshot scene. */
    stageRound(starter) {
      state.chain = [starter];
      state.used = new Set([starter]);
      state.lanternLog = [];
      state.playing = true;
      showScreen('play');
      render();
    },
  };
}
