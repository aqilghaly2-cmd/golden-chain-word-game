// Boot: gather the page elements, build the game, wire the buttons, the form and the
// keyboard, and keep the input focused while a round runs. With ?shot=cover|play|rust|end
// (and &seed=N) it instead stages one deterministic scene through the game's own rules —
// the same scenes the entry's screenshots were taken from — and sets window.__shotReady.
import { createChainGame } from './chain-game.js';
import { createSoundEngine } from './sound.js';

const els = {
  title: document.getElementById('screen-title'),
  play: document.getElementById('screen-play'),
  end: document.getElementById('screen-end'),
  time: document.getElementById('hud-time'),
  timeBar: document.getElementById('time-bar'),
  score: document.getElementById('hud-score'),
  streak: document.getElementById('hud-streak'),
  streakCount: document.getElementById('hud-streak-count'),
  pips: document.getElementById('hud-pips'),
  chain: document.getElementById('chain'),
  goldenLetter: document.getElementById('golden-letter'),
  rustLetter: document.getElementById('rust-letter'),
  needLetter: document.getElementById('need-letter'),
  needWord: document.getElementById('need-word'),
  wordsCount: document.getElementById('stat-words'),
  bestWord: document.getElementById('stat-best'),
  feedback: document.getElementById('feedback'),
  hint: document.getElementById('hint'),
  rescueBtn: document.getElementById('btn-rescue'),
  input: document.getElementById('entry-input'),
  sky: document.getElementById('sky'),
  endSky: document.getElementById('end-sky'),
  endScore: document.getElementById('end-score'),
  endRank: document.getElementById('end-rank'),
  endBest: document.getElementById('end-best'),
  endWords: document.getElementById('end-words'),
  endLongest: document.getElementById('end-longest'),
  endBestWord: document.getElementById('end-best-word'),
  endStreak: document.getElementById('end-streak'),
  endChain: document.getElementById('end-chain'),
};
const status = document.getElementById('status');
const sound = createSoundEngine();

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const game = createChainGame(els, sound, seed);
// A handle for the entry's own end-to-end test, which drives whole rounds through the
// same public moves a player's keyboard makes.
window.__game = game;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem('golden-chain-best') ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

/** Play one staged scene word by word through the real rules, then freeze the clock. */
function stagePlayScene() {
  game.stageRound('planet');
  game.setLetters('a', 's');
  for (const word of ['tiger', 'rabbit', 'turtle', 'elephant', 'tulip']) game.submitWord(word);
  // The player stalls here, so the hint bar is open with real words that fit — the same
  // lifeline a stuck player gets in live play, on show for the screenshot.
  game.stageHint();
  game.state.playing = false;
  game.setTimeLeft(38);
}

/** A rust rejection, staged: a good chain, then one word that steps on the rust letter. */
function stageRustScene() {
  game.stageRound('garden');
  game.setLetters('e', 'r');
  for (const word of ['nose', 'eagle', 'egg', 'goat']) game.submitWord(word);
  els.input.value = 'tiger';
  game.submitWord('tiger');
  game.state.playing = false;
  game.setTimeLeft(31);
}

/** A finished round: thirteen links played for real, then the results screen. */
function stageEndScene() {
  game.stageRound('rocket');
  game.setLetters('a', 's');
  const words = ['tulip', 'panda', 'apple', 'eagle', 'egg', 'giraffe', 'elephant', 'tiger', 'rabbit', 'turtle', 'engine', 'elder', 'rainbow'];
  for (const word of words) game.submitWord(word);
  game.finishRound();
}

function runShot(name) {
  if (name === 'play') stagePlayScene();
  else if (name === 'rust') stageRustScene();
  else if (name === 'end') stageEndScene();
  else game.showScreen('title');
  let painted = 0;
  function paint() {
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  document.getElementById('title-best').textContent = String(readBest());
  const start = () => {
    sound.click();
    game.startRound();
    status.textContent = 'Round started. Type a word and press Enter.';
  };
  document.getElementById('btn-start').addEventListener('click', start);
  document.getElementById('btn-again').addEventListener('click', start);
  document.getElementById('entry-form').addEventListener('submit', (event) => {
    event.preventDefault();
    game.submitWord();
  });
  document.getElementById('btn-rescue').addEventListener('click', () => {
    if (game.useRescue()) status.textContent = 'RELIGHT spent: the keeper swapped your letter.';
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && game.state.screen !== 'play') start();
    if (game.state.screen === 'play' && document.activeElement !== els.input) els.input.focus();
  });
  document.addEventListener('click', () => {
    if (game.state.screen === 'play') els.input.focus();
  });
  game.showScreen('title');
  status.textContent = 'Golden Chain. Press Start to play.';
}

if (shot) {
  document.body.classList.add('staged');
  runShot(shot);
} else runGame();
