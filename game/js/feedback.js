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

/** Paint the header: seconds left (and the shrinking time bar), score and streak. */
export function renderHud(els, state) {
  els.time.textContent = String(Math.max(0, Math.ceil(state.timeLeft)));
  els.timeBar.style.width = `${Math.max(0, (state.timeLeft / state.duration) * 100)}%`;
  els.timeBar.classList.toggle('low', state.timeLeft <= 10);
  els.score.textContent = String(state.score);
  els.streak.textContent = `×${state.multiplier}`;
  els.streakCount.textContent = String(state.streak);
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
  } else if (verdict.ok) {
    banner.classList.add('good');
    banner.innerHTML = `<span>✓ <b>LINKED!</b> “${verdict.word.toUpperCase()}” — ${verdict.length} letters × streak ×${verdict.multiplier} = <b>+${verdict.points}</b></span>`;
  } else {
    banner.classList.add('bad');
    banner.textContent = `✗ ${verdict.message}`;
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
