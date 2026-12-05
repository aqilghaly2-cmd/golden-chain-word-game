# Golden Chain

An original word-chain game for desktop Chrome, built for make.fun's
[Build a Word Game People Want to Play](https://make.fun/bounty/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01) bounty.

![make.fun bounty](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01.svg)
![Golden Chain rank](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/aqilghaly2-cmd/golden-chain-word-game/rank.svg)
![Golden Chain reward](https://make.fun/badge/u-janzen-madsen-2-build-a-word-game-people-want-to-1f4a2f01/aqilghaly2-cmd/golden-chain-word-game/reward.svg)

## The game

A lantern-festival word game: ninety seconds to fill the dusk sky with light, one word at a time.
Every word you link lights a paper lantern that floats up and stays glowing in the sky above the
board; a golden-letter word lights a bigger golden lantern, and a rust-letter word calls a rain
cloud that douses your newest lantern.

- **CHAIN.** Each word you play must start with the last letter of the word before it:
  PLANET ➜ **T**IGER ➜ **R**ABBIT ➜ **T**URTLE…
- **SCORE.** A word scores its length × your streak multiplier. Every 3 links in a row
  raises the multiplier (×1 → ×2 → ×3… up to ×5). Any rejected word resets the streak.
- **★ GOLDEN LETTER.** A word containing the golden letter scores **double**. It changes
  every 15 seconds.
- **✕ RUST LETTER.** A word containing the rust letter is rejected and breaks your
  streak. It changes every 15 seconds too — and it is picked kindly, so it can never
  quietly strangle the letter you need.
- **NEVER STRANDED.** Stall for five seconds (or trip once) and a hint bar offers real
  words that fit. Once a round, a **🪔 RELIGHT** swaps the letter you must start with;
  and if a word ends in a letter nothing can follow, a festival breeze swaps it free.
- Real English words of 3+ letters, each usable once, checked against a built-in list of
  2,700+ common words, mapped letter by letter so every letter has playable answers.
  Type a word and press ENTER — the keyboard is the controller.

## Play it

The game is plain static files under `game/` — no build step, no network. Serve the folder
with any static server and open it in a desktop browser:

```
node serve.ts          # then open http://localhost:8080
```

## Hand it in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to `/output`
and writes `/output/dossier.json` with the vendored `vendor/makefun-game.ts` library:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — the three screens: title + how-to-play, the round, the results.
- `game/css/style.css` — the whole look; every visual is CSS, no image files.
- `game/js/dictionary.js` — the word list and the starter words.
- `game/js/word-rules.js` — the pure rules: whether a word links, and what it scores.
- `game/js/chain-game.js` — the round: state, clock, rotating letters, screens.
- `game/js/feedback.js` — painting: the chain trail, the header, the verdict banner.
- `game/js/sound.js` — every sound synthesized with WebAudio; no audio files.
- `game/js/main.js` — boot, input wiring, and the staged screenshot scenes.
- `screenshots/` — real renders of the running game, listed in `shots.json`.

## License

MIT — see `LICENSE`.
