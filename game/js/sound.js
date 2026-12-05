// Every sound in Golden Chain is synthesized with WebAudio — no audio files. Short bright
// blips for a link, a rising arpeggio when the golden letter pays out, a low buzz for a
// rejection, a tick in the last seconds and a little jingle at the end. The context is
// created lazily on the first user gesture, as browsers require, and every call is guarded
// so a machine without audio simply plays in silence.

/** Create the sound engine: a set of named effects the game calls as events happen. */
export function createSoundEngine() {
  let context = null;

  function ensureContext() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return context;
    }
    try {
      context = new (window.AudioContext || window.webkitAudioContext)();
    } catch {
      context = null;
    }
    return context;
  }

  /** One oscillator note: frequency, start offset in seconds, length, type and volume. */
  function note(frequency, offset, duration, type = 'sine', volume = 0.12) {
    const ctx = ensureContext();
    if (!ctx) return;
    const start = ctx.currentTime + offset;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.05);
  }

  return {
    /** Any button press: unlocks audio and gives a soft click. */
    click() {
      note(660, 0, 0.07, 'triangle', 0.06);
    },
    /** A word links: two quick rising notes. */
    accept() {
      note(523.25, 0, 0.09, 'triangle', 0.11);
      note(783.99, 0.07, 0.13, 'triangle', 0.11);
    },
    /** A golden word pays double: a three-note sparkle on top of the accept sound. */
    golden() {
      note(659.25, 0, 0.09, 'triangle', 0.11);
      note(987.77, 0.06, 0.1, 'triangle', 0.11);
      note(1318.51, 0.12, 0.18, 'triangle', 0.12);
    },
    /** A word is rejected: one low square buzz. */
    reject() {
      note(146.83, 0, 0.2, 'square', 0.07);
    },
    /** The golden and rust letters rotate mid-round: a soft two-note shuffle. */
    rotate() {
      note(440, 0, 0.07, 'sine', 0.07);
      note(587.33, 0.06, 0.09, 'sine', 0.07);
    },
    /** The RELIGHT rescue is spent: a warm bell, the sound of a lantern being re-lit. */
    rescue() {
      note(880, 0, 0.16, 'sine', 0.1);
      note(1318.51, 0.02, 0.22, 'sine', 0.05);
      note(1760, 0.05, 0.18, 'sine', 0.04);
    },
    /** One second left on the clock, in the final ten. */
    tick() {
      note(1046.5, 0, 0.05, 'sine', 0.06);
    },
    /** The round ends: a short closing jingle. */
    finish() {
      note(523.25, 0, 0.12, 'triangle', 0.11);
      note(659.25, 0.1, 0.12, 'triangle', 0.11);
      note(783.99, 0.2, 0.12, 'triangle', 0.11);
      note(1046.5, 0.3, 0.26, 'triangle', 0.12);
    },
  };
}
