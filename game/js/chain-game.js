// The Golden Chain round itself: chain-game.js owns the state of a round (the chain, the
// score, the streak, the clock, and which of the three screens is showing) and the moves
// that change it — starting a round, submitting a word, the letters rotating every 15
// seconds, and time running out. The judging of a word lives in word-rules.js and the
// painting in feedback.js; this file wires them together with the sound engine.
import { STARTER_WORDS } from './dictionary.js';
import { chooseRescueLetter, countFollowWords, countFollowWordsFor, neededLetter, streakMultiplier, validateWord } from './word-rules.js';
import { renderChain, renderHint, renderHud, renderLanterns, renderLetters, renderSky, showRescueNotice, showStartHint, showVerdict } from './feedback.js';

/** A round lasts this long, in seconds. */
export const ROUND_SECONDS = 90;
/** The golden and rust letters change every this many seconds of play. */
export const ROTATE_EVERY_SECONDS = 15;
/** Seconds without a link before the hint bar offers the stuck player some words. */
export const HINT_AFTER_SECONDS = 5;
/** A fresh rust letter must leave at least this many legal answers to the needed letter. */
const KIND_RUST_MINIMUM = 6;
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
    rescueLetter: null,
    rescuesLeft: 1,
    hintVisible: false,
    lastLinkElapsed: 0,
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

  /**
   * Choose a fresh golden/rust pair: never equal, rust never is the needed letter — and
   * rust is picked kindly: a candidate that would leave the player fewer than
   * KIND_RUST_MINIMUM legal answers to the letter they need is passed over for a fairer
   * one, so a rotation can tighten the round but never quietly strangle it.
   */
  function chooseLetters() {
    state.goldenLetter = pickFrom(GOLDEN_POOL, '');
    const need = neededLetter(state);
    let bestRust = null;
    let bestCount = -1;
    for (let tries = 0; tries < 10; tries += 1) {
      const candidate = pickFrom(RUST_POOL, [state.goldenLetter, need]);
      const count = countFollowWordsFor(state, need, candidate);
      if (count > bestCount) {
        bestRust = candidate;
        bestCount = count;
      }
      if (count >= KIND_RUST_MINIMUM) break;
    }
    state.rustLetter = bestRust;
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
    renderHint(els, state);
  }

  /** Clear the fairness state back to a fresh round: no rescue parked, one RELIGHT held. */
  function resetFairness() {
    state.rescueLetter = null;
    state.rescuesLeft = 1;
    state.hintVisible = false;
    state.lastLinkElapsed = 0;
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
    resetFairness();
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
    // A player who has not linked for a while is stuck, not slow: offer the hint bar.
    if (!state.hintVisible && state.elapsed - state.lastLinkElapsed >= HINT_AFTER_SECONDS) {
      state.hintVisible = true;
      renderHint(els, state);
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
    let rescue = null;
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
      // The link landed: any parked rescue letter is spent, and the stall clock restarts.
      state.rescueLetter = null;
      state.hintVisible = false;
      state.lastLinkElapsed = state.elapsed;
      // A word can end in a letter no word starts with (X is the famous one). The chain
      // must never die on the spot through no fault of the player: the festival breeze
      // swaps the needed letter for the kindest one going, free of charge.
      if (countFollowWords(state) === 0) {
        const from = neededLetter(state);
        state.rescueLetter = chooseRescueLetter(state);
        rescue = { from: from.toUpperCase(), to: state.rescueLetter.toUpperCase() };
        sound.rotate();
      }
    } else {
      state.streak = 0;
      // A rejected word means the player is stuck: the hint bar opens with suggestions.
      state.hintVisible = true;
      // A rust word calls the rain: the newest lantern in the sky is doused and dims.
      if (verdict.reason === 'rust' && state.lanternLog.length > 0) {
        state.lanternLog[state.lanternLog.length - 1].dimmed = true;
      }
      sound.reject();
      els.input.select();
    }
    showVerdict(els, verdict, rescue);
    render();
    return verdict;
  }

  /**
   * The player's one RELIGHT: spend it to swap the letter the next word must start with
   * for the kindest letter going. The chain itself does not move — only the demand does —
   * and the swapped letter rules until the next link lands.
   */
  function useRescue() {
    if (!state.playing || state.rescuesLeft <= 0 || state.rescueLetter) return false;
    const from = neededLetter(state);
    state.rescueLetter = chooseRescueLetter(state);
    state.rescuesLeft -= 1;
    state.hintVisible = false;
    state.lastLinkElapsed = state.elapsed;
    sound.rescue();
    showRescueNotice(els, from.toUpperCase(), state.rescueLetter.toUpperCase());
    render();
    els.input.focus();
    return true;
  }

  /** Time is up: stop the clock and fill in the results screen. */
  function finishRound() {
    state.playing = false;
    window.clearInterval(timer);
    document.body.classList.remove('final-seconds');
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
    if (els.endRank) {
      const links = state.chain.length - 1;
      const rank = links >= 13 ? 'GRAND MASTER OF LANTERNS'
        : links >= 10 ? 'SKY ILLUMINATOR'
        : links >= 7 ? 'LANTERN KEEPER'
        : links >= 4 ? 'LANTERN LIGHTER' : 'SPARK BEARER';
      els.endRank.textContent = `🏮 Festival rank: ${rank}`;
    }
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
    useRescue,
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
      resetFairness();
      state.playing = true;
      showScreen('play');
      render();
    },
    /** Open the hint bar in a staged scene, exactly as a stall would in live play. */
    stageHint() {
      state.hintVisible = true;
      renderHint(els, state);
    },
  };
}
