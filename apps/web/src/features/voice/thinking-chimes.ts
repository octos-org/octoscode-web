/**
 * Procedural micro-SFX & pentatonic "ding-dong" thinking chimes for full-duplex
 * voice calls. Synthesizes PCM directly into the AEC3 AudioWorklet render path
 * so chimes are sample-aligned with the echo canceller and never trigger false
 * microphone barge-in on laptop speakers.
 */

export interface ThinkingChimeController {
  setEnabled: (enabled: boolean) => void;
  playConnect: () => void;
  playBargeIn: () => void;
  playDisconnect: () => void;
  startThinking: () => void;
  stopThinking: () => void;
  dispose: () => void;
}

export interface ChimeOutputSink {
  sampleRate: number;
  pushSfxPcm: (pcm: Float32Array) => void;
  clearSfx: () => void;
  playAfterTeardown?: (pcm: Float32Array) => void;
}

interface BellNote {
  freqHz: number;
  startSec: number;
  durationSec: number;
  peakGain: number;
}

function synthesizeChime(sampleRate: number, notes: BellNote[]): Float32Array {
  const totalSec = notes.reduce(
    (max, n) => Math.max(max, n.startSec + n.durationSec),
    0,
  );
  const totalSamples = Math.max(1, Math.ceil(totalSec * sampleRate));
  const out = new Float32Array(totalSamples);
  const twoPi = Math.PI * 2;

  for (const note of notes) {
    const startIdx = Math.floor(note.startSec * sampleRate);
    const len = Math.floor(note.durationSec * sampleRate);
    const attack = Math.max(1, Math.floor(0.014 * sampleRate));
    const harmLen = Math.floor(note.durationSec * 0.55 * sampleRate);
    for (let i = 0; i < len && startIdx + i < totalSamples; i++) {
      const t = i / sampleRate;
      const env =
        i < attack
          ? i / attack
          : Math.pow(0.001, (i - attack) / Math.max(1, len - attack));
      const fund = Math.sin(twoPi * note.freqHz * t) * note.peakGain * env;
      let harm = 0;
      if (i < harmLen) {
        const hEnv =
          i < attack
            ? i / attack
            : Math.pow(0.001, (i - attack) / Math.max(1, harmLen - attack));
        // Soft 2x triangle overtone
        const phase = (note.freqHz * 2 * t) % 1;
        const tri = 4 * Math.abs(phase - 0.5) - 1;
        harm = tri * note.peakGain * 0.24 * hEnv;
      }
      out[startIdx + i] = Math.max(
        -1,
        Math.min(1, out[startIdx + i]! + fund + harm),
      );
    }
  }
  return out;
}

export function createThinkingChimes(
  getSink: () => ChimeOutputSink | null,
  initialEnabled = true,
): ThinkingChimeController {
  let enabled = initialEnabled;
  let thinking = false;

  function emit(notes: BellNote[], teardown = false) {
    const sink = getSink();
    if (!sink || sink.sampleRate <= 0) return;
    const pcm = synthesizeChime(sink.sampleRate, notes);
    if (teardown && sink.playAfterTeardown) {
      sink.playAfterTeardown(pcm);
    } else {
      sink.pushSfxPcm(pcm);
    }
  }

  function stopThinking() {
    if (!thinking) return;
    thinking = false;
    getSink()?.clearSfx();
  }

  return {
    setEnabled(next) {
      enabled = next;
      if (!enabled) stopThinking();
    },

    playConnect() {
      emit([
        { freqHz: 523.25, startSec: 0, durationSec: 0.26, peakGain: 0.045 },
        { freqHz: 783.99, startSec: 0.11, durationSec: 0.32, peakGain: 0.04 },
      ]);
    },

    playBargeIn() {
      emit([
        { freqHz: 440, startSec: 0, durationSec: 0.12, peakGain: 0.032 },
        { freqHz: 587.33, startSec: 0.05, durationSec: 0.16, peakGain: 0.028 },
      ]);
    },

    playDisconnect() {
      stopThinking();
      emit(
        [
          { freqHz: 659.25, startSec: 0, durationSec: 0.22, peakGain: 0.045 },
          { freqHz: 440, startSec: 0.11, durationSec: 0.3, peakGain: 0.04 },
        ],
        true,
      );
    },

    startThinking() {
      if (!enabled || thinking) return;
      thinking = true;
      emit([
        { freqHz: 523.25, startSec: 0, durationSec: 0.36, peakGain: 0.032 },
        { freqHz: 783.99, startSec: 0.17, durationSec: 0.4, peakGain: 0.028 },
      ]);
    },

    stopThinking,

    dispose() {
      stopThinking();
    },
  };
}
