/**
 * Procedural WebAudio micro-SFX & pentatonic "ding-dong" thinking chimes
 * for full-duplex voice calls (zero external audio asset bytes).
 */

const PENTATONIC_HZ = [523.25, 659.25, 783.99, 880.0, 1046.5, 783.99] as const;

export interface ThinkingChimeController {
  setEnabled: (enabled: boolean) => void;
  playConnect: () => void;
  playBargeIn: () => void;
  playDisconnect: () => void;
  startThinking: () => void;
  stopThinking: () => void;
  dispose: () => void;
}

export function createThinkingChimes(
  getContext: () => AudioContext | null,
  initialEnabled = true,
): ThinkingChimeController {
  let enabled = initialEnabled;
  let thinkingTimer: number | null = null;
  let stepIndex = 0;

  function playBellNote(
    ctx: AudioContext,
    freqHz: number,
    startOffsetSec: number,
    durationSec: number,
    peakGain: number,
  ) {
    const now = ctx.currentTime + startOffsetSec;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(peakGain, now + 0.014);
    master.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    master.connect(ctx.destination);

    // Warm glass-marimba fundamental
    const osc1 = ctx.createOscillator();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(freqHz, now);
    osc1.connect(master);
    osc1.start(now);
    osc1.stop(now + durationSec + 0.02);

    // Gentle crystal overtone (2x harmonic, faster decay)
    const harmGain = ctx.createGain();
    harmGain.gain.setValueAtTime(0.0001, now);
    harmGain.gain.exponentialRampToValueAtTime(peakGain * 0.28, now + 0.01);
    harmGain.gain.exponentialRampToValueAtTime(
      0.0001,
      now + durationSec * 0.55,
    );
    harmGain.connect(ctx.destination);

    const osc2 = ctx.createOscillator();
    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(freqHz * 2, now);
    osc2.connect(harmGain);
    osc2.start(now);
    osc2.stop(now + durationSec * 0.6 + 0.02);
  }

  function playThinkingMotif() {
    if (!enabled) return;
    const ctx = getContext();
    if (!ctx || ctx.state !== "running") return;
    const a = PENTATONIC_HZ[stepIndex % PENTATONIC_HZ.length]!;
    const b = PENTATONIC_HZ[(stepIndex + 2) % PENTATONIC_HZ.length]!;
    stepIndex += 1;
    // Soft "ding-dong" pair
    playBellNote(ctx, a, 0, 0.42, 0.045);
    playBellNote(ctx, b, 0.19, 0.48, 0.038);
  }

  function stopThinking() {
    if (thinkingTimer !== null) {
      window.clearInterval(thinkingTimer);
      thinkingTimer = null;
    }
  }

  return {
    setEnabled(next) {
      enabled = next;
      if (!enabled) stopThinking();
    },

    playConnect() {
      if (!enabled) return;
      const ctx = getContext();
      if (!ctx || ctx.state !== "running") return;
      playBellNote(ctx, 523.25, 0, 0.28, 0.06);
      playBellNote(ctx, 783.99, 0.11, 0.36, 0.055);
    },

    playBargeIn() {
      if (!enabled) return;
      const ctx = getContext();
      if (!ctx || ctx.state !== "running") return;
      playBellNote(ctx, 440, 0, 0.14, 0.045);
      playBellNote(ctx, 587.33, 0.05, 0.18, 0.04);
    },

    playDisconnect() {
      stopThinking();
      if (!enabled) return;
      const ctx = getContext();
      if (!ctx || ctx.state !== "running") return;
      playBellNote(ctx, 659.25, 0, 0.24, 0.05);
      playBellNote(ctx, 440, 0.12, 0.34, 0.045);
    },

    startThinking() {
      if (!enabled) return;
      if (thinkingTimer !== null) return;
      stepIndex = 0;
      playThinkingMotif();
      thinkingTimer = window.setInterval(playThinkingMotif, 1350);
    },

    stopThinking,

    dispose() {
      stopThinking();
    },
  };
}
