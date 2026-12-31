import { staticAssetDirectory } from "../artifact-preview/static-assets.ts";

export interface Aec3CaptureFrame {
  pcm: Float32Array;
  wave?: Float32Array;
  rms: number;
  echo: boolean;
  echoTail: boolean;
  spkRms: number;
  spkZcr: number;
  spkActive: boolean;
  erleDb?: number;
  erlDb?: number;
  delayMs?: number;
  residualEcho?: number;
}

export interface Aec3AudioEngine {
  pushRenderPcm: (pcm: Float32Array, ticket: number) => void;
  pushSfxPcm: (pcm: Float32Array) => void;
  clearSfx: () => void;
  clearPlayback: () => void;
  destroy: () => void;
}

/**
 * Downsample mono Float32 PCM (e.g. 48 kHz AudioContext) to 16 kHz Int16 PCM
 * suitable for low-bandwidth OASP WS `qwen3-asr` streaming.
 */
export function downsampleToPcm16(
  input: Float32Array,
  fromRate: number,
  targetRate = 16000,
): Int16Array {
  if (fromRate === targetRate) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i += 1) {
      const s = Math.max(-1, Math.min(1, input[i]!));
      out[i] = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
    }
    return out;
  }
  const ratio = fromRate / targetRate;
  const outLen = Math.max(1, Math.round(input.length / ratio));
  const out = new Int16Array(outLen);
  for (let i = 0; i < outLen; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.min(
      input.length,
      Math.max(start + 1, Math.floor((i + 1) * ratio)),
    );
    let sum = 0;
    for (let j = start; j < end; j += 1) {
      sum += input[j]!;
    }
    const avg = Math.max(-1, Math.min(1, sum / (end - start)));
    out[i] = avg < 0 ? Math.round(avg * 0x8000) : Math.round(avg * 0x7fff);
  }
  return out;
}

export type LipSyncViseme = 0 | 1 | 2 | 3;

export interface LipSyncTracker {
  update: (
    spkRms: number,
    spkZcr: number,
    spkActive: boolean,
    nowMs?: number,
  ) => { viseme: LipSyncViseme; energy: number };
  reset: () => void;
}

/**
 * Calm syllable-cadence lip-sync tracker:
 * - Asymmetric EMA envelope follower smooths micro-dips between phonemes.
 * - Enforces a 170 ms minimum dwell time (~4-5 calm transitions/sec, matching
 *   natural Mandarin/English syllable rhythm instead of jittery frame-by-frame flapping).
 * - Maps smoothed voice energy into 4 subtle, natural lip shapes
 *   (0 = calm smile, 1 = gently parted, 2 = soft vowel, 3 = warm open vowel).
 */
export function createLipSyncTracker(): LipSyncTracker {
  const MIN_HOLD_MS = 190;
  const SILENCE_RELEASE_MS = 220;
  let env = 0;
  let current: LipSyncViseme = 0;
  let lastChangeMs = 0;
  let silenceSinceMs = 0;

  return {
    update(spkRms, spkZcr, spkActive, nowMs = performance.now()) {
      const target = spkActive ? spkRms : 0;
      const alpha = target > env ? 0.24 : 0.12;
      env = env + alpha * (target - env);

      const energy = Math.max(0, Math.min(1, env * 7.5));

      if (!spkActive || env < 0.011) {
        if (silenceSinceMs === 0) silenceSinceMs = nowMs;
        if (current !== 0 && nowMs - silenceSinceMs >= SILENCE_RELEASE_MS) {
          current = 0;
          lastChangeMs = nowMs;
        }
        return { viseme: current, energy };
      }
      silenceSinceMs = 0;

      // Quantize smoothed envelope into 4 relaxed conversational shapes
      let desired: LipSyncViseme = 1;
      if (env > 0.095) {
        desired = 3;
      } else if (env > 0.042 || (env > 0.028 && spkZcr < 0.09)) {
        desired = 2;
      } else if (env > 0.016) {
        desired = 1;
      } else {
        desired = 0;
      }

      if (desired !== current && nowMs - lastChangeMs >= MIN_HOLD_MS) {
        // Step gracefully (avoid jarring 0 -> 3 jumps when possible)
        if (desired - current > 2) {
          current = 2;
        } else {
          current = desired;
        }
        lastChangeMs = nowMs;
      }
      return { viseme: current, energy };
    },
    reset() {
      env = 0;
      current = 0;
      lastChangeMs = 0;
      silenceSinceMs = 0;
    },
  };
}

async function fetchAec3WasmBytes(
  baseDir: string,
  signal: AbortSignal,
): Promise<ArrayBuffer> {
  const gzUrl = new URL("sonora_wasm.wasm.gz", baseDir).href;
  const resp = await fetch(gzUrl, { signal });
  if (!resp.ok) {
    throw new Error(`Failed to fetch AEC3 WASM (${resp.status})`);
  }
  const raw = await resp.arrayBuffer();
  const magic = new Uint8Array(raw, 0, Math.min(4, raw.byteLength));
  // If the HTTP server (e.g. nginx without gzip_static) served raw gzip bytes,
  // decompress via browser-native DecompressionStream. If Vite/CDN already sent
  // `Content-Encoding: gzip`, fetch() transparently decoded it to `\0asm`.
  if (
    magic.length >= 2 &&
    magic[0] === 0x1f &&
    magic[1] === 0x8b &&
    typeof DecompressionStream === "function"
  ) {
    const stream = new Blob([raw])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"));
    return new Response(stream).arrayBuffer();
  }
  return raw;
}

export async function createAec3AudioEngine(
  audioContext: AudioContext,
  micStream: MediaStream,
  options: {
    nsLevel?: number;
    enableAgc?: boolean;
    enableHpf?: boolean;
    onCapture: (frame: Aec3CaptureFrame) => void;
    signal: AbortSignal;
    onPlaying: (ticket: number) => void;
    onPlayed: (ticket: number) => void;
    onError?: (err: Error) => void;
  },
): Promise<Aec3AudioEngine> {
  const aec3Dir = staticAssetDirectory("aec3");
  const workletUrl = new URL("aec3-worklet.js", aec3Dir).href;

  const [wasmBytes] = await Promise.all([
    fetchAec3WasmBytes(aec3Dir, options.signal),
    audioContext.audioWorklet.addModule(workletUrl),
  ]);

  options.signal.throwIfAborted();
  const node = new AudioWorkletNode(audioContext, "sonora-aec3-processor", {
    numberOfInputs: 1,
    numberOfOutputs: 1,
    outputChannelCount: [1],
    channelCount: 1,
    channelCountMode: "explicit",
  });

  const hwDelayMs = Math.round(
    ((audioContext.baseLatency || 0) + (audioContext.outputLatency || 0)) *
      1000,
  );

  let abort: () => void;
  await new Promise<void>((resolve, reject) => {
    abort = () => reject(options.signal.reason);
    options.signal.addEventListener("abort", abort, { once: true });
    node.onprocessorerror = () => {
      const err = new Error("Audio processing stopped");
      reject(err);
      options.onError?.(err);
    };
    node.port.onmessage = (event) => {
      const msg = event.data as Record<string, unknown> | null;
      if (!msg || typeof msg !== "object") return;
      if (msg.type === "ready") {
        resolve();
      } else if (msg.type === "error") {
        const err = new Error(
          typeof msg.error === "string"
            ? msg.error
            : "WASM AEC3 worklet initialization failed",
        );
        options.onError?.(err);
        reject(err);
      } else if (msg.type === "playing" && typeof msg.ticket === "number") {
        options.onPlaying(msg.ticket);
      } else if (msg.type === "played" && typeof msg.ticket === "number") {
        options.onPlayed(msg.ticket);
      } else if (msg.type === "capture" && msg.pcm instanceof Float32Array) {
        options.onCapture({
          pcm: msg.pcm,
          ...(msg.wave instanceof Float32Array ? { wave: msg.wave } : {}),
          rms: typeof msg.rms === "number" ? msg.rms : 0,
          echo: msg.echo === true,
          echoTail: msg.echoTail === true,
          spkRms: typeof msg.spkRms === "number" ? msg.spkRms : 0,
          spkZcr: typeof msg.spkZcr === "number" ? msg.spkZcr : 0,
          spkActive: Boolean(msg.spkActive),
          ...(typeof msg.erleDb === "number" ? { erleDb: msg.erleDb } : {}),
          ...(typeof msg.erlDb === "number" ? { erlDb: msg.erlDb } : {}),
          ...(typeof msg.delayMs === "number" ? { delayMs: msg.delayMs } : {}),
          ...(typeof msg.residualEcho === "number"
            ? { residualEcho: msg.residualEcho }
            : {}),
        });
      }
    };
    node.port.postMessage(
      {
        type: "init",
        wasmBytes,
        nsLevel: options.nsLevel ?? 2,
        enableAgc: options.enableAgc ?? true,
        enableHpf: options.enableHpf ?? true,
        streamDelayMs: hwDelayMs,
      },
      [wasmBytes],
    );
  }).finally(() => options.signal.removeEventListener("abort", abort));
  options.signal.throwIfAborted();

  const micSource = audioContext.createMediaStreamSource(micStream);
  micSource.connect(node);
  node.connect(audioContext.destination);

  return {
    pushRenderPcm(pcm, ticket) {
      const copy = new Float32Array(pcm);
      node.port.postMessage({ type: "render", ticket, pcm: copy }, [
        copy.buffer,
      ]);
    },
    pushSfxPcm(pcm) {
      const copy = new Float32Array(pcm);
      node.port.postMessage({ type: "sfx", pcm: copy }, [copy.buffer]);
    },
    clearSfx() {
      node.port.postMessage({ type: "clear_sfx" });
    },
    clearPlayback() {
      node.port.postMessage({ type: "clear" });
    },
    destroy() {
      node.port.onmessage = null;
      node.onprocessorerror = null;
      node.port.postMessage({ type: "destroy" });
      try {
        micSource.disconnect();
        node.disconnect();
      } catch {
        // ignore disconnect failure
      }
    },
  };
}
