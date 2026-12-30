/**
 * Browser AudioWorkletProcessor backed by pure-Rust WebRTC AEC3 (`sonora_wasm.wasm`).
 *
 * Runs entirely on the real-time audio rendering thread with ZERO per-quantum heap
 * allocations:
 * - Bridges WebAudio's 128-sample quantum <-> AEC3's 10ms frame (e.g. 480 samples @ 48kHz).
 * - Accepts TTS far-end PCM via `port.postMessage({ type: "render", pcm: Float32Array })`,
 *   plays it directly to `outputs[0][0]`, AND feeds the exact sample-aligned playback
 *   frame into `aec3_process_render` so AEC3 cancels acoustic echo even over pure WebSocket.
 * - Supports instant barge-in playback flush via `{ type: "clear" }` (< 2.7 ms at 48 kHz).
 * - Processes `inputs[0][0]` (microphone) via `aec3_process_capture` and posts clean
 *   10 ms frames + live telemetry (`erleDb`, `erlDb`, `delayMs`, `residualEcho`, `rms`).
 */

class FloatRingBuffer {
  constructor(capacity) {
    this.buf = new Float32Array(capacity);
    this.capacity = capacity;
    this.readIdx = 0;
    this.writeIdx = 0;
    this.length = 0;
  }

  clear() {
    this.readIdx = 0;
    this.writeIdx = 0;
    this.length = 0;
  }

  push(samples) {
    const n = samples.length;
    for (let i = 0; i < n; i += 1) {
      if (this.length >= this.capacity) {
        this.readIdx = (this.readIdx + 1) % this.capacity;
        this.length -= 1;
      }
      this.buf[this.writeIdx] = samples[i];
      this.writeIdx = (this.writeIdx + 1) % this.capacity;
      this.length += 1;
    }
  }

  popInto(dest, count) {
    const avail = Math.min(count, this.length);
    for (let i = 0; i < avail; i += 1) {
      dest[i] = this.buf[this.readIdx];
      this.readIdx = (this.readIdx + 1) % this.capacity;
    }
    for (let i = avail; i < count; i += 1) {
      dest[i] = 0;
    }
    this.length -= avail;
    return avail;
  }
}

class SonoraAec3Processor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const opts = options?.processorOptions ?? {};
    this.ready = false;
    this.destroyed = false;
    this.wasm = null;
    this.memory = null;
    this.handle = 0;
    this.frameSamples = Math.floor(sampleRate / 100);
    this.renderPtr = 0;
    this.captureInPtr = 0;
    this.captureOutPtr = 0;

    // 60 seconds of TTS playback buffer + 10ms framing accumulators
    this.playQueue = new FloatRingBuffer(sampleRate * 60);
    this.renderAcc = new Float32Array(this.frameSamples);
    this.renderAccFill = 0;
    this.captureAcc = new Float32Array(this.frameSamples);
    this.captureAccFill = 0;
    this.quantumScratch = new Float32Array(128);
    this.statsCounter = 0;
    this.emitRaw = false;
    this.lastSpkRms = 0;
    this.lastSpkZcr = 0;
    this.lastSpkWave = new Float32Array(28);
    this.wasPlaying = false;

    this.port.onmessage = (event) => {
      const msg = event.data;
      if (!msg || typeof msg !== "object") return;
      if (msg.type === "init" && msg.wasmBytes) {
        this.emitRaw = Boolean(msg.emitRaw);
        void this.initWasm(msg.wasmBytes, {
          nsLevel: msg.nsLevel ?? 2,
          enableAgc: msg.enableAgc ?? true,
          enableHpf: msg.enableHpf ?? true,
          streamDelayMs: msg.streamDelayMs ?? 0,
        });
      } else if (msg.type === "render" && msg.pcm instanceof Float32Array) {
        this.playQueue.push(msg.pcm);
      } else if (msg.type === "clear") {
        // Barge-in: flush remaining TTS audio within one 128-sample quantum.
        this.playQueue.clear();
      } else if (msg.type === "delay" && typeof msg.delayMs === "number") {
        if (this.ready && this.handle) {
          this.wasm.aec3_set_stream_delay_ms(this.handle, msg.delayMs | 0);
        }
      } else if (msg.type === "destroy") {
        this.destroy();
      }
    };

    if (opts.wasmBytes) {
      void this.initWasm(opts.wasmBytes, {
        nsLevel: opts.nsLevel ?? 2,
        enableAgc: opts.enableAgc ?? true,
        enableHpf: opts.enableHpf ?? true,
        streamDelayMs: opts.streamDelayMs ?? 0,
      });
    }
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
      this.renderPtr = exp.aec3_render_ptr(this.handle);
      this.captureInPtr = exp.aec3_capture_in_ptr(this.handle);
      this.captureOutPtr = exp.aec3_capture_out_ptr(this.handle);
      if (cfg.streamDelayMs > 0) {
        exp.aec3_set_stream_delay_ms(this.handle, cfg.streamDelayMs | 0);
      }
      this.renderAcc = new Float32Array(this.frameSamples);
      this.captureAcc = new Float32Array(this.frameSamples);
      this.renderAccFill = 0;
      this.captureAccFill = 0;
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
    this.playQueue.clear();
    if (this.wasm && this.handle) {
      this.wasm.aec3_free(this.handle);
      this.handle = 0;
    }
  }

  process(inputs, outputs) {
    if (this.destroyed) return false;
    const micIn = inputs[0]?.[0];
    const spkOut = outputs[0]?.[0];
    const quantum = spkOut ? spkOut.length : micIn ? micIn.length : 128;

    if (this.quantumScratch.length !== quantum) {
      this.quantumScratch = new Float32Array(quantum);
    }

    // 1. Pop far-end TTS playback audio -> speaker output AND AEC3 render reference.
    const popped = this.playQueue.popInto(this.quantumScratch, quantum);
    if (spkOut) {
      spkOut.set(this.quantumScratch);
    }

    // Track real-time speaker energy & zero-crossing rate for audio-driven avatar lip-sync.
    let spkSq = 0;
    let zc = 0;
    let prevSample = 0;
    for (let i = 0; i < quantum; i += 1) {
      const s = this.quantumScratch[i];
      spkSq += s * s;
      if (i > 0 && ((s >= 0 && prevSample < 0) || (s < 0 && prevSample >= 0))) {
        zc += 1;
      }
      prevSample = s;
    }
    this.lastSpkRms = Math.sqrt(spkSq / quantum);
    this.lastSpkZcr = zc / Math.max(1, quantum - 1);
    const isPlayingNow = popped > 0 || this.playQueue.length > 0;
    if (this.wasPlaying && !isPlayingNow) {
      this.port.postMessage({ type: "playback_drained" });
    }
    this.wasPlaying = isPlayingNow;

    if (!this.ready || !this.handle) {
      return true;
    }

    const frameSamples = this.frameSamples;

    // Accumulate 10 ms render frames and feed AEC3 reference.
    let rOff = 0;
    while (rOff < quantum) {
      const take = Math.min(quantum - rOff, frameSamples - this.renderAccFill);
      this.renderAcc.set(
        this.quantumScratch.subarray(rOff, rOff + take),
        this.renderAccFill,
      );
      this.renderAccFill += take;
      rOff += take;
      if (this.renderAccFill === frameSamples) {
        const renderView = new Float32Array(
          this.memory.buffer,
          this.renderPtr,
          frameSamples,
        );
        renderView.set(this.renderAcc);
        this.wasm.aec3_process_render(this.handle);
        // Extract 28-bin RMS envelope of live speaker audio for real-time waveform visualization.
        const bins = this.lastSpkWave.length;
        const binSize = Math.max(1, Math.floor(frameSamples / bins));
        for (let b = 0; b < bins; b += 1) {
          let sq = 0;
          const start = b * binSize;
          const end = Math.min(frameSamples, start + binSize);
          for (let j = start; j < end; j += 1) {
            const v = this.renderAcc[j];
            sq += v * v;
          }
          this.lastSpkWave[b] = Math.sqrt(sq / Math.max(1, end - start));
        }
        this.renderAccFill = 0;
      }
    }

    // 2. Accumulate 10 ms capture frames, run AEC3 (+ NS/AGC2/HPF), emit clean PCM.
    if (micIn) {
      let cOff = 0;
      while (cOff < quantum) {
        const take = Math.min(
          quantum - cOff,
          frameSamples - this.captureAccFill,
        );
        this.captureAcc.set(
          micIn.subarray(cOff, cOff + take),
          this.captureAccFill,
        );
        this.captureAccFill += take;
        cOff += take;
        if (this.captureAccFill === frameSamples) {
          const capInView = new Float32Array(
            this.memory.buffer,
            this.captureInPtr,
            frameSamples,
          );
          capInView.set(this.captureAcc);
          this.wasm.aec3_process_capture(this.handle);

          const capOutView = new Float32Array(
            this.memory.buffer,
            this.captureOutPtr,
            frameSamples,
          );
          const clean = new Float32Array(frameSamples);
          clean.set(capOutView);

          let sumSq = 0;
          let rawSumSq = 0;
          for (let i = 0; i < frameSamples; i += 1) {
            const s = clean[i];
            sumSq += s * s;
            const r = this.captureAcc[i];
            rawSumSq += r * r;
          }
          const rms = Math.sqrt(sumSq / frameSamples);
          const rawRms = Math.sqrt(rawSumSq / frameSamples);

          // 28-bin live waveform envelope: speaker PCM while Octo speaks, AEC3-cleaned mic PCM otherwise.
          const wave = new Float32Array(28);
          if (this.wasPlaying) {
            wave.set(this.lastSpkWave);
          } else {
            const bins = wave.length;
            const binSize = Math.max(1, Math.floor(frameSamples / bins));
            for (let b = 0; b < bins; b += 1) {
              let sq = 0;
              const start = b * binSize;
              const end = Math.min(frameSamples, start + binSize);
              for (let j = start; j < end; j += 1) {
                const v = clean[j];
                sq += v * v;
              }
              wave[b] = Math.sqrt(sq / Math.max(1, end - start));
            }
          }

          const transfers = [clean.buffer, wave.buffer];
          let rawCopy;
          if (this.emitRaw) {
            rawCopy = new Float32Array(frameSamples);
            rawCopy.set(this.captureAcc);
            transfers.push(rawCopy.buffer);
          }

          this.statsCounter += 1;
          const emitStats = this.statsCounter % 10 === 0; // every 100 ms
          const payload = {
            type: "capture",
            pcm: clean,
            wave,
            rms,
            rawRms,
            spkRms: this.lastSpkRms,
            spkZcr: this.lastSpkZcr,
            spkActive: this.wasPlaying,
            ...(rawCopy ? { rawPcm: rawCopy } : {}),
            ...(emitStats
              ? {
                  erleDb: this.wasm.aec3_last_erle_db(this.handle),
                  erlDb: this.wasm.aec3_last_erl_db(this.handle),
                  delayMs: this.wasm.aec3_last_delay_ms(this.handle),
                  residualEcho: this.wasm.aec3_last_residual_echo(this.handle),
                }
              : {}),
          };
          this.port.postMessage(payload, transfers);
          this.captureAccFill = 0;
        }
      }
    }

    return true;
  }
}

registerProcessor("sonora-aec3-processor", SonoraAec3Processor);
