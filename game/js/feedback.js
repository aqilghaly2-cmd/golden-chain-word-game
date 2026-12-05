// How the round looks: feedback.js paints the game's state into the page — the chain trail
// with its linking letters picked out, the score / streak / clock header, the golden and
// rust letter cards, the hint bar and rescue button that keep a stuck player moving, and
// the verdict banner that explains every accepted or rejected word in plain words with
// the scoring arithmetic shown. chain-game.js owns the state; this file only reads it
// and writes DOM.
import { MAX_MULTIPLIER, STREAKS_PER_MULTIPLIER, countFollowWords, neededLetter, suggestFollowWords } from './word-rules.js';

/** The letter the next word must start with, rescue swap included, shown upper-case. */
export function nextLetter(state) {
  return neededLetter(state).toUpperCase();
}

/**
 * Paint the chain as linked chips: WORD → WORD → WORD. In each word after the first, its
 * first letter (the link it makes with the word before) is picked out in gold; the final
 * letter of the last word pulses as the letter to play next.
 */
export function renderChain(els, state) {
  els.chain.innerHTML = '';
  state.chain.forEach((word, index) => {
    if (index > 0) {
      const arrow = document.createElement('span');
      arrow.className = 'chain-arrow';
      arrow.textContent = '➜';
      els.chain.appendChild(arrow);
    }
    const chip = document.createElement('span');
    chip.className = 'chain-word' + (index === 0 ? ' starter' : '');
    const upper = word.toUpperCase();
    [...upper].forEach((letter, letterIndex) => {
      const span = document.createElement('span');
      const isLink = index > 0 && letterIndex === 0;
      // While a rescue letter rules, the last word's final letter is not the one to play,
      // so it does not wear the pulsing "play me next" gold.
      const isNext = !state.rescueLetter && index === state.chain.length - 1 && letterIndex === upper.length - 1;
      if (isLink) span.className = 'link-letter';
      if (isNext) span.className = 'next-letter';
      span.textContent = letter;
      chip.appendChild(span);
    });
    els.chain.appendChild(chip);
  });
  els.chain.scrollLeft = els.chain.scrollWidth;
}

/** True in a staged screenshot scene: the juice below stays off so shots are still. */
const STAGED = new URLSearchParams(window.location.search).has('shot');
let lastScore = 0;

/** Paint the header: seconds left (and the shrinking time bar), score and streak. */
export function renderHud(els, state) {
  els.time.textContent = String(Math.max(0, Math.ceil(state.timeLeft)));
  els.timeBar.style.width = `${Math.max(0, (state.timeLeft / state.duration) * 100)}%`;
  els.timeBar.classList.toggle('low', state.timeLeft <= 10);
  // The last ten seconds get a body-wide alarm state: the clock pulses and the scene
  // edges glow rust-red, so the tension is felt before it is read.
  document.body.classList.toggle('final-seconds', state.playing && state.timeLeft <= 10 && state.timeLeft > 0);
  els.score.textContent = String(state.score);
  if (!STAGED && state.score > lastScore) {
    els.score.classList.remove('bump');
    void els.score.offsetWidth;
    els.score.classList.add('bump');
  }
  lastScore = state.score;
  els.streak.textContent = `×${state.multiplier}`;
  els.streakCount.textContent = String(state.streak);
  // Pips toward the next multiplier: three dots that fill as the streak climbs its tier.
  if (els.pips) {
    const filled = state.multiplier >= MAX_MULTIPLIER ? STREAKS_PER_MULTIPLIER : state.streak % STREAKS_PER_MULTIPLIER;
    els.pips.textContent = '●'.repeat(filled) + '○'.repeat(STREAKS_PER_MULTIPLIER - filled);
  }
}

/** Burst a handful of gold sparkles across the verdict banner (live play only). */
function burstSparkles(banner) {
  for (let i = 0; i < 10; i += 1) {
    const spark = document.createElement('span');
    spark.className = 'spark';
    spark.style.left = `${8 + ((i * 37) % 84)}%`;
    spark.style.top = '55%';
    spark.style.setProperty('--dx', `${((i * 53) % 90) - 45}px`);
    spark.style.setProperty('--dy', `${-26 - ((i * 29) % 34)}px`);
    banner.appendChild(spark);
    window.setTimeout(() => spark.remove(), 750);
  }
}

/** Paint the two letter cards and the "next word" prompt for the letters now in force. */
export function renderLetters(els, state) {
  els.goldenLetter.textContent = state.goldenLetter.toUpperCase();
  els.rustLetter.textContent = state.rustLetter.toUpperCase();
  els.needLetter.textContent = nextLetter(state);
  els.needLetter.classList.toggle('rescued', Boolean(state.rescueLetter));
  els.needWord.textContent = state.chain[state.chain.length - 1].toUpperCase();
  els.wordsCount.textContent = String(state.chain.length - 1);
  els.bestWord.textContent = state.bestWord ? `${state.bestWord.word.toUpperCase()} · ${state.bestWord.points}` : '—';
  // The RELIGHT button tells its own state: ready, already swapped, or spent.
  if (els.rescueBtn) {
    els.rescueBtn.disabled = !state.playing || state.rescuesLeft <= 0 || Boolean(state.rescueLetter);
    els.rescueBtn.textContent = state.rescueLetter
      ? `🪔 LETTER SWAPPED — PLAY ${nextLetter(state)}`
      : state.rescuesLeft > 0
        ? '🪔 RELIGHT — SWAP MY LETTER (1 LEFT)'
        : '🪔 RELIGHT — SPENT';
  }
}

/**
 * The hint bar: while a player is stuck (a rejection just landed, or the stall clock ran
 * out) it names how many words could still follow and offers the best few, golden first —
 * help that also teaches where the points live. Hidden whenever the player is moving.
 */
export function renderHint(els, state) {
  if (!els.hint) return;
  if (!state.playing || !state.hintVisible) {
    els.hint.classList.add('hidden');
    return;
  }
  const options = suggestFollowWords(state, 3);
  if (options.length === 0) {
    els.hint.classList.add('hidden');
    return;
  }
  const total = countFollowWords(state);
  const tries = options.map((word) => word.toUpperCase()).join(' · ');
  els.hint.innerHTML = `<span>💡 <b>Stuck?</b> ${total} word${total === 1 ? '' : 's'} can start with ` +
    `<b>${nextLetter(state)}</b> and dodge the rust — try <b>${tries}</b>` +
    `${state.rescuesLeft > 0 && !state.rescueLetter ? ' — or spend your 🪔 RELIGHT to swap the letter.' : '.'}</span>`;
  els.hint.classList.remove('hidden');
}

/** The banner shown when the player spends their RELIGHT to swap the needed letter. */
export function showRescueNotice(els, fromLetter, toLetter) {
  const banner = els.feedback;
  banner.classList.remove('good', 'gold', 'bad', 'pop');
  banner.classList.add('good');
  banner.innerHTML = `<span>🪔 <b>RELIGHT!</b> The lantern keeper swaps your letter: ` +
    `<b>${fromLetter} → ${toLetter}</b>. Any word starting with ${toLetter} links now.</span>`;
  void banner.offsetWidth; // restart the pop animation
  banner.classList.add('pop');
}

/** Float the points a link just earned up off the verdict banner (live play only). */
function floatPoints(banner, points) {
  const floater = document.createElement('span');
  floater.className = 'score-float';
  floater.textContent = `+${points}`;
  banner.appendChild(floater);
  window.setTimeout(() => floater.remove(), 1150);
}

/**
 * The verdict banner. For an accepted word it shows the arithmetic (length × multiplier,
 * doubled when golden); for a rejection it shows the reason word-rules.js computed. When
 * the linked word ends in a letter nothing can follow, chain-game.js hands over a
 * `rescue` — the banner then also carries the dead-end swap, so the player hears about
 * the new letter from the same place they read every other verdict. The banner's class
 * drives its colour: green for a link, gold for a golden link, red for a rejection — and
 * a fresh animation class each time so the banner visibly reacts.
 */
export function showVerdict(els, verdict, rescue = null) {
  const banner = els.feedback;
  banner.classList.remove('good', 'gold', 'bad', 'pop');
  // The whole message goes in one span: the banner is a flex box, and loose text nodes
  // beside a <b> would become separate flex items and scramble the sentence's order.
  if (verdict.ok && verdict.golden) {
    banner.classList.add('gold');
    banner.innerHTML = `<span>★ <b>GOLDEN LINK!</b> “${verdict.word.toUpperCase()}” contains the golden letter — ` +
      `${verdict.length} letters × streak ×${verdict.multiplier} = ${verdict.base}, <b>DOUBLED → +${verdict.points}!</b></span>`;
    if (!STAGED) burstSparkles(banner);
  } else if (verdict.ok) {
    banner.classList.add('good');
    banner.innerHTML = `<span>✓ <b>LINKED!</b> “${verdict.word.toUpperCase()}” — ${verdict.length} letters × streak ×${verdict.multiplier} = <b>+${verdict.points}</b></span>`;
  } else {
    banner.classList.add('bad');
    banner.textContent = `✗ ${verdict.message}`;
    if (verdict.reason === 'rust') rainOnNewestLantern(els);
    if (!STAGED && els.input) {
      els.input.classList.remove('shake');
      void els.input.offsetWidth;
      els.input.classList.add('shake');
    }
  }
  if (verdict.ok && rescue) {
    banner.querySelector('span').innerHTML += ` ⚠ <b>Dead end ahead</b> — no word starts with ${rescue.from}, ` +
      `so a festival breeze swaps your letter to <b>${rescue.to}</b>.`;
  }
  if (verdict.ok && !STAGED) floatPoints(banner, verdict.points);
  void banner.offsetWidth; // restart the pop animation
  banner.classList.add('pop');
}

/** The neutral banner shown at the start of a round, before any word is played. */
export function showStartHint(els, state) {
  const banner = els.feedback;
  banner.className = 'feedback';
  banner.innerHTML = `<span>Type a word that starts with <b>${nextLetter(state)}</b> and press <b>ENTER</b> — ` +
    `longer words score more, and every 3 links in a row raises your streak multiplier.</span>`;
}

/** A tiny stable hash of a word, used to scatter its lantern across the sky. */
function wordHash(word) {
  let hash = 0;
  for (const ch of word) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return hash;
}

/**
 * Build the lanterns in a sky element from the round's lantern log: one glowing paper
 * lantern per accepted word, golden ones bigger, a doused one dimmed. Lanterns are dealt
 * into even slots across the sky — one slot per lantern, a whisper of hash jitter inside
 * it — so neighbours can never land on top of each other and hide each other's words,
 * however the hashes fall. A tall sky (the results screen) deals them into two rows.
 * `skyHeight` is the sky's CSS height, so lanterns place correctly even before the
 * element is visible.
 */
export function renderLanterns(container, log, skyHeight) {
  if (!container) return;
  container.querySelectorAll('.lantern').forEach((node) => node.remove());
  const twoRows = skyHeight >= 120;
  const perRow = Math.max(6, Math.ceil(log.length / (twoRows ? 2 : 1)));
  log.forEach((entry, index) => {
    const hash = wordHash(entry.word + index);
    const row = twoRows ? index % 2 : 0;
    const col = twoRows ? Math.floor(index / 2) : index;
    const jitter = ((hash % 9) - 4) * 0.5;
    const lantern = document.createElement('div');
    lantern.className = 'lantern' + (entry.golden ? ' golden' : '') + (entry.dimmed ? ' dimmed' : '');
    lantern.style.left = `${Math.min(96, Math.max(4, ((col + 0.5) / perRow) * 100 + jitter))}%`;
    lantern.style.top = twoRows ? `${row === 0 ? 2 : 76 + (hash % 5)}px` : `${2 + (hash % 3)}px`;
    const label = document.createElement('span');
    label.className = 'lantern-word';
    label.textContent = entry.word.toUpperCase();
    lantern.appendChild(label);
    container.appendChild(lantern);
  });
}

let skySignature = null;

/** Repaint the play sky, but only when the lantern log actually changed. */
export function renderSky(els, state) {
  const signature = state.lanternLog.map((e) => `${e.word}${e.golden ? '!' : ''}${e.dimmed ? '~' : ''}`).join('|');
  if (signature === skySignature && state.lanternLog.length > 0) return;
  skySignature = signature;
  renderLanterns(els.sky, state.lanternLog, 86);
}

/** Gather a rain cloud over the newest lantern in the play sky (the rust letter's work). */
export function rainOnNewestLantern(els) {
  if (!els.sky) return;
  const lanterns = els.sky.querySelectorAll('.lantern');
  const last = lanterns[lanterns.length - 1];
  const cloud = document.createElement('div');
  cloud.className = 'rain-cloud';
  cloud.style.left = last ? last.style.left : '50%';
  cloud.style.top = '2px';
  els.sky.appendChild(cloud);
  if (!STAGED) window.setTimeout(() => cloud.remove(), 1500);
}
