/**
 * Browser AudioWorkletProcessor backed by pure-Rust WebRTC AEC3 (`sonora_wasm.wasm`).
 *
 * Runs on the real-time audio thread. Reuses the frame buffers and transfers
 * the cleaned PCM and waveform to the main thread every 10 ms.
 * - Bridges WebAudio's 128-sample quantum <-> AEC3's 10ms frame (e.g. 480 samples @ 48kHz).
 * - Accepts TTS far-end PCM via `port.postMessage({ type: "render", pcm: Float32Array })`,
 *   plays it directly to `outputs[0][0]`, AND feeds the exact sample-aligned playback
 *   frame into `aec3_process_render` so AEC3 cancels acoustic echo even over pure WebSocket.
 * - Supports instant barge-in playback flush via `{ type: "clear" }` (< 2.7 ms at 48 kHz).
 * - Processes `inputs[0][0]` (microphone) via `aec3_process_capture` and posts clean
 *   10 ms frames + live telemetry (`erleDb`, `erlDb`, `delayMs`, `residualEcho`, `rms`).
 */

class SonoraAec3Processor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ready = false;
    this.destroyed = false;
    this.wasm = null;
    this.memory = null;
    this.handle = 0;
    // The caller keeps at most two decoded chunks in flight. Their boundaries
    // tell the main thread exactly how much made it to the speaker.
    this.playQueue = [];
    this.playOffset = 0;
    this.sfxQueue = [];
    this.sfxOffset = 0;
    this.fill = 0;
    this.statsCounter = 0;
    this.echoTail = 0;
    this.wasPlaying = false;
    this.wasSfxPlaying = false;

    this.port.onmessage = (event) => {
      const msg = event.data;
      if (!msg || typeof msg !== "object") return;
      if (msg.type === "init" && msg.wasmBytes) {
        void this.initWasm(msg.wasmBytes, msg);
      } else if (msg.type === "render" && msg.pcm instanceof Float32Array) {
        this.playQueue.push(msg);
      } else if (msg.type === "sfx" && msg.pcm instanceof Float32Array) {
        this.sfxQueue.push(msg.pcm);
      } else if (msg.type === "clear_sfx") {
        this.sfxQueue.length = 0;
        this.sfxOffset = 0;
      } else if (msg.type === "clear") {
        // Barge-in: flush remaining TTS audio within one 128-sample quantum.
        this.playQueue.length = 0;
        this.playOffset = 0;
      } else if (msg.type === "destroy") {
        this.destroy();
      }
    };
  }

  async initWasm(wasmBytes, cfg) {
    try {
      const { instance } = await WebAssembly.instantiate(wasmBytes, {});
      if (this.destroyed) return;
      const exp = instance.exports;
      this.wasm = exp;
      this.memory = exp.memory;
      this.handle = exp.aec3_new(
        sampleRate >>> 0,
        (cfg.nsLevel ?? 2) >>> 0,
        cfg.enableAgc ? 1 : 0,
        cfg.enableHpf ? 1 : 0,
      );
      this.frameSamples = exp.aec3_frame_samples(this.handle);
      this.history = new Float32Array(this.frameSamples * 35);
      // Correlation over 30 ms distinguishes echo from unrelated voiced
      // sounds that happen to share a pitch over one frame.
      this.micWindow = new Float32Array(this.frameSamples * 3);
      this.renderPtr = exp.aec3_render_ptr(this.handle);
      this.captureInPtr = exp.aec3_capture_in_ptr(this.handle);
      this.captureOutPtr = exp.aec3_capture_out_ptr(this.handle);
      if (cfg.streamDelayMs > 0) {
        exp.aec3_set_stream_delay_ms(this.handle, cfg.streamDelayMs | 0);
      }
      this.renderAcc = new Float32Array(this.frameSamples);
      this.ttsAcc = new Float32Array(this.frameSamples);
      this.captureAcc = new Float32Array(this.frameSamples);
      this.ready = true;
      this.port.postMessage({
        type: "ready",
        sampleRate,
        frameSamples: this.frameSamples,
      });
    } catch (err) {
      this.port.postMessage({
        type: "error",
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  destroy() {
    this.destroyed = true;
    this.ready = false;
    this.playQueue.length = 0;
    this.sfxQueue.length = 0;
    if (this.wasm && this.handle) {
      this.wasm.aec3_free(this.handle);
      this.handle = 0;
    }
  }

  matchesSpeaker(delayMs, erleDb) {
    // Check the raw mic against the render reference near AEC3's estimated
    // delay (and across the acoustic window before delay convergence). If the
    // reference explains a large share of input power, residual echo should
    // not self-interrupt the call.
    const frame = this.micWindow;
    const n = frame.length;
    let power = 0;
    for (let i = 0; i < n; i += 8) power += frame[i] * frame[i];
    if (power < 1e-8) return false;
    const end = this.history.length - n;
    const search = (from, to, step, threshold) => {
      const lo = Math.max(0, from);
      const hi = Math.min(end, to);
      for (let start = lo; start <= hi; start += step) {
        let cross = 0;
        let energy = 0;
        for (let i = 0; i < n; i += 8) {
          const ref = this.history[start + i];
          cross += frame[i] * ref;
          energy += ref * ref;
        }
        if (energy > 1e-8 && cross * cross > energy * power * threshold) {
          return true;
        }
      }
      return false;
    };
    if (delayMs > 0) {
      const center = end - Math.round((delayMs * this.frameSamples) / 10);
      if (
        search(
          center - this.frameSamples * 2,
          center + this.frameSamples * 2,
          4,
          0.38,
        )
      ) {
        return true;
      }
    }
    if (delayMs <= 0 || erleDb < 4) {
      return search(end - this.frameSamples * 25, end, 12, 0.4);
    }
    return false;
  }

  process(inputs, outputs) {
    if (this.destroyed) return false;
    if (!this.ready) return true;
    const mic = inputs[0]?.[0];
    const speaker = outputs[0][0];

    // WebAudio zeroes the mono output at the start of every quantum. Play
    // TTS directly into it, preserving ticket boundaries even within a quantum.
    let popped = 0;
    while (popped < speaker.length && this.playQueue.length) {
      const { pcm, ticket } = this.playQueue[0];
      if (this.playOffset === 0) {
        this.port.postMessage({ type: "playing", ticket });
      }
      const count = Math.min(
        speaker.length - popped,
        pcm.length - this.playOffset,
      );
      for (let i = 0; i < count; i++) {
        speaker[popped++] = pcm[this.playOffset++];
      }
      if (this.playOffset === pcm.length) {
        this.playQueue.shift();
        this.playOffset = 0;
        this.port.postMessage({ type: "played", ticket });
      }
    }

    // Mix UI chimes/SFX into the same speaker output and AEC3 render reference
    // so chimes never trigger false mic barge-in, while keeping TTS lip-sync
    // driven solely by spoken audio.
    let sfxPopped = 0;
    const ttsSnapshot = new Float32Array(speaker.length);
    for (let i = 0; i < popped; i++) ttsSnapshot[i] = speaker[i];
    while (sfxPopped < speaker.length && this.sfxQueue.length) {
      const pcm = this.sfxQueue[0];
      const count = Math.min(
        speaker.length - sfxPopped,
        pcm.length - this.sfxOffset,
      );
      for (let i = 0; i < count; i++) {
        const mixed = speaker[sfxPopped] + pcm[this.sfxOffset++];
        speaker[sfxPopped++] = mixed > 1 ? 1 : mixed < -1 ? -1 : mixed;
      }
      if (this.sfxOffset === pcm.length) {
        this.sfxQueue.shift();
        this.sfxOffset = 0;
      }
    }

    // One sample clock for the render reference and microphone. A missing
    // input channel contributes silence so the next capture stays aligned.
    for (let i = 0; i < speaker.length; i++) {
      this.renderAcc[this.fill] = speaker[i];
      this.ttsAcc[this.fill] = ttsSnapshot[i];
      this.captureAcc[this.fill] = mic?.[i] ?? 0;
      if (i < popped) this.wasPlaying = true;
      if (i < sfxPopped) this.wasSfxPlaying = true;
      if (++this.fill === this.frameSamples) {
        this.processFrame();
        this.fill = 0;
        this.wasPlaying = false;
        this.wasSfxPlaying = false;
      }
    }
    return true;
  }

  processFrame() {
    const {
      frameSamples: n,
      renderAcc: render,
      ttsAcc: tts,
      wasm,
      handle,
      memory,
    } = this;
    this.history.copyWithin(0, n);
    this.history.set(render, this.history.length - n);
    new Float32Array(memory.buffer, this.renderPtr, n).set(render);
    wasm.aec3_process_render(handle);
    new Float32Array(memory.buffer, this.captureInPtr, n).set(this.captureAcc);
    wasm.aec3_process_capture(handle);
    const clean = new Float32Array(
      memory.buffer,
      this.captureOutPtr,
      n,
    ).slice();
    const delayMs = wasm.aec3_last_delay_ms(handle);
    const erleDb = wasm.aec3_last_erle_db(handle);

    // The last syllable or chime can reach the microphone after playback drains.
    if (this.wasPlaying || this.wasSfxPlaying) {
      this.echoTail = this.history.length / n;
    } else if (this.echoTail > 0) {
      this.echoTail--;
    }
    this.micWindow.copyWithin(0, n);
    this.micWindow.set(this.captureAcc, this.micWindow.length - n);
    const echo = this.echoTail > 0 && this.matchesSpeaker(delayMs, erleDb);

    // Use the same 10 ms of sound for voice detection, lip sync and the
    // 28-bin waveform. Only one of the two signals is displayed at a time.
    let micPower = 0;
    let speakerPower = 0;
    let crossings = 0;
    const wave = new Float32Array(28);
    const source = this.wasPlaying ? tts : clean;
    for (let b = 0; b < wave.length; b++) {
      const start = Math.floor((b * n) / wave.length);
      const end = Math.floor(((b + 1) * n) / wave.length);
      let power = 0;
      for (let i = start; i < end; i++) {
        micPower += clean[i] * clean[i];
        speakerPower += tts[i] * tts[i];
        if (i > 0 && tts[i] < 0 !== tts[i - 1] < 0) crossings++;
        power += source[i] * source[i];
      }
      wave[b] = Math.sqrt(power / (end - start));
    }
    const payload = {
      type: "capture",
      pcm: clean,
      wave,
      rms: Math.sqrt(micPower / n),
      echo,
      echoTail: this.echoTail > 0,
      spkRms: Math.sqrt(speakerPower / n),
      spkZcr: crossings / (n - 1),
      spkActive: this.wasPlaying,
    };
    if (++this.statsCounter % 10 === 0) {
      payload.erleDb = erleDb;
      payload.erlDb = wasm.aec3_last_erl_db(handle);
      payload.delayMs = delayMs;
      payload.residualEcho = wasm.aec3_last_residual_echo(handle);
    }
    this.port.postMessage(payload, [clean.buffer, wave.buffer]);
  }
}

registerProcessor("sonora-aec3-processor", SonoraAec3Processor);
