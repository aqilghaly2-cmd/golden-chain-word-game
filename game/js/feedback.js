// How the round looks: feedback.js paints the game's state into the page — the chain trail
// with its linking letters picked out, the score / streak / clock header, the golden and
// rust letter cards, and the verdict banner that explains every accepted or rejected word
// in plain words with the scoring arithmetic shown. chain-game.js owns the state; this
// file only reads it and writes DOM.

/** The last letter of the chain's last word: the letter the next word must start with. */
export function nextLetter(state) {
  return state.chain[state.chain.length - 1].slice(-1).toUpperCase();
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
      const isNext = index === state.chain.length - 1 && letterIndex === upper.length - 1;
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
  els.score.textContent = String(state.score);
  if (!STAGED && state.score > lastScore) {
    els.score.classList.remove('bump');
    void els.score.offsetWidth;
    els.score.classList.add('bump');
  }
  lastScore = state.score;
  els.streak.textContent = `×${state.multiplier}`;
  els.streakCount.textContent = String(state.streak);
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
  els.needWord.textContent = state.chain[state.chain.length - 1].toUpperCase();
  els.wordsCount.textContent = String(state.chain.length - 1);
  els.bestWord.textContent = state.bestWord ? `${state.bestWord.word.toUpperCase()} · ${state.bestWord.points}` : '—';
}

/**
 * The verdict banner. For an accepted word it shows the arithmetic (length × multiplier,
 * doubled when golden); for a rejection it shows the reason word-rules.js computed. The
 * banner's class drives its colour: green for a link, gold for a golden link, red for a
 * rejection — and a fresh animation class each time so the banner visibly reacts.
 */
export function showVerdict(els, verdict) {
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
 * lantern per accepted word, golden ones bigger, a doused one dimmed. `skyHeight` is the
 * sky's CSS height, so lanterns scatter through it even before the element is visible.
 */
export function renderLanterns(container, log, skyHeight) {
  if (!container) return;
  container.querySelectorAll('.lantern').forEach((node) => node.remove());
  const range = Math.max(6, skyHeight - 92);
  const band = Math.max(3, Math.floor(range / 2));
  log.forEach((entry, index) => {
    const hash = wordHash(entry.word + index);
    const lantern = document.createElement('div');
    lantern.className = 'lantern' + (entry.golden ? ' golden' : '') + (entry.dimmed ? ' dimmed' : '');
    lantern.style.left = `${5 + ((index * 57 + (hash % 13)) % 90)}%`;
    lantern.style.top = `${4 + (index % 2) * band + (hash % band)}px`;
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
  renderLanterns(els.sky, state.lanternLog, 92);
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
