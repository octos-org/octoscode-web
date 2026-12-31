import type { OctosUiClient } from "@octos-org/octospace-client/protocol";
import type {
  VoiceDuplexHandlers,
  VoiceDuplexSession,
} from "@octos-org/octospace-client/media-proxy";
import {
  createAec3AudioEngine,
  createLipSyncTracker,
  downsampleToPcm16,
  type Aec3AudioEngine,
  type Aec3CaptureFrame,
  type LipSyncViseme,
} from "./aec3-audio.ts";
import {
  createThinkingChimes,
  type ThinkingChimeController,
} from "./thinking-chimes.ts";
import type { VoiceAvatarState } from "./VoiceAvatar.tsx";
import { VoiceInput } from "./voice-input.ts";
import { VoicePlayback } from "./voice-playback.ts";

export interface CallSettings {
  voice: string;
  language: "zh" | "en" | "auto";
  webSearch: boolean;
  muted: boolean;
  autoBargeIn: boolean;
  chimes: boolean;
}

interface CallEvents {
  phase(value: VoiceAvatarState): void;
  ready(sessionId: string, workspace?: string): void;
  user(text: string): void;
  caption(text: string): void;
  reply(text: string, tools: string[], interrupted: boolean): void;
  tool(name: string | null): void;
  archived(messages: number): void;
  archiveError(message: string): void;
  error(message: string | null): void;
  ended(error?: string): void;
  meter(
    viseme: LipSyncViseme,
    level: 0 | 1 | 2 | 3 | 4,
    wave: number[],
    frame: Aec3CaptureFrame,
  ): void;
}

/** A call owns its microphone, transport and audio graph from the first click
 * through teardown. Settings and React renders never replace that owner. */
export class VoiceCall {
  readonly #lifetime = new AbortController();
  readonly #events: CallEvents;
  #settings: CallSettings;
  #phase: VoiceAvatarState = "connecting";
  #ws?: VoiceDuplexSession;
  #ctx?: AudioContext;
  #engine?: Aec3AudioEngine;
  #stream?: MediaStream;
  #chimes?: ThinkingChimeController;
  #playback?: VoicePlayback;
  #reply = "";
  #tools: string[] = [];
  #lip = createLipSyncTracker();
  #wave = new Float32Array(28);
  #frames = 0;
  #vadCooldownFrames = 0;
  #interruptTimer: number | null = null;
  #input = new VoiceInput({
    begin: () => {
      if (this.#busy()) this.#bargeIn();
      this.#ws?.resetAudio();
    },
    send: (pcm) => this.#ws?.sendAudioPcm16(pcm),
    commit: () => this.#commit(),
  });

  constructor(settings: CallSettings, events: CallEvents) {
    this.#settings = settings;
    this.#events = events;
  }

  async start(
    client: OctosUiClient,
    workspace?: string,
    sessionId?: string | null,
  ) {
    const { signal } = this.#lifetime;
    try {
      // Create and unlock AudioContext synchronously inside the user click gesture
      // BEFORE awaiting getUserMedia(), otherwise Chrome/Safari autoplay policy can
      // leave ctx.resume() permanently suspended once the gesture expires.
      const ctx = new AudioContext({ latencyHint: "interactive" });
      this.#ctx = ctx;
      const resumePromise = ctx.resume();

      // AEC3 handles echo cancellation and gain in the worklet.
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      if (signal.aborted) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }
      this.#stream = stream;
      for (const track of stream.getAudioTracks()) {
        track.enabled = !this.#settings.muted;
        track.addEventListener(
          "ended",
          () => this.#fail("Microphone disconnected"),
          { signal },
        );
      }
      // Wait for AudioContext to enter "running". If macOS CoreAudio switched
      // audio route while acquiring the microphone, kick resume() once more.
      const ensureRunning = async () => {
        if (ctx.state === "running") return;
        await Promise.race([
          resumePromise.then(() =>
            ctx.state === "running" ? undefined : ctx.resume(),
          ),
          new Promise<never>((_, reject) =>
            window.setTimeout(
              () =>
                reject(
                  new Error(
                    "Audio output remained suspended — click the call button again",
                  ),
                ),
              4000,
            ),
          ),
        ]);
      };
      await ensureRunning();
      signal.throwIfAborted();
      const engine = await createAec3AudioEngine(ctx, stream, {
        signal,
        onCapture: (frame) => this.#capture(frame, ctx.sampleRate),
        onPlaying: (id) => this.#playback?.playing(id),
        onPlayed: (id) => this.#playback?.played(id),
        onError: (err) => this.#fail(err),
      });
      if (signal.aborted) {
        engine.destroy();
        return;
      }
      this.#engine = engine;
      this.#chimes = createThinkingChimes(
        () => ({
          sampleRate: ctx.sampleRate,
          pushSfxPcm: (pcm) => engine.pushSfxPcm(pcm),
          clearSfx: () => engine.clearSfx(),
          playAfterTeardown: (pcm) => {
            if (ctx.state !== "running") return;
            const buf = ctx.createBuffer(1, pcm.length, ctx.sampleRate);
            buf.getChannelData(0).set(pcm);
            const src = ctx.createBufferSource();
            src.buffer = buf;
            src.connect(ctx.destination);
            src.start();
          },
        }),
        this.#settings.chimes,
      );
      this.#playback = new VoicePlayback({
        decode: async (bytes) => {
          if (ctx.state === "suspended") void ctx.resume();
          return (await ctx.decodeAudioData(bytes)).getChannelData(0);
        },
        render: (pcm, ticket) => engine.pushRenderPcm(pcm, ticket),
        clear: () => engine.clearPlayback(),
        speaking: () => this.#setPhase("speaking"),
        drained: () => {
          this.#finishReply(false);
          this.#setPhase("listening");
        },
        failed: (err) => {
          this.interrupt();
          this.#events.error(String(err));
        },
      });
      const api = await client.mediaProxyCommands();
      this.#ws = await api.openVoiceSession(this.#handlers(), signal);
      signal.throwIfAborted();
      this.#ws.sendConfig({
        ...(workspace ? { workspace_root: workspace } : {}),
        ...(sessionId ? { session_id: sessionId } : {}),
        sample_rate: 16000,
        ...this.#config(),
      });
    } catch (err) {
      this.#fail(err);
    }
  }

  #config() {
    const { voice, language, webSearch } = this.#settings;
    return { voice, language, web_search: webSearch };
  }

  update(next: CallSettings) {
    const prev = this.#settings;
    this.#settings = next;
    if (next.muted !== prev.muted) {
      for (const track of this.#stream?.getAudioTracks() ?? [])
        track.enabled = !next.muted;
      this.#input.reset();
      this.#ws?.resetAudio();
    }
    this.#chimes?.setEnabled(next.chimes);
    if (
      next.voice !== prev.voice ||
      next.language !== prev.language ||
      next.webSearch !== prev.webSearch
    ) {
      this.#ws?.sendConfig(this.#config());
    }
  }

  #setPhase(phase: VoiceAvatarState) {
    if (this.#phase === phase) return;
    if (this.#interruptTimer !== null) {
      window.clearTimeout(this.#interruptTimer);
      this.#interruptTimer = null;
    }
    this.#phase = phase;
    if (phase === "thinking" || phase === "transcribing")
      this.#chimes?.startThinking();
    else this.#chimes?.stopThinking();
    this.#events.phase(phase);
  }

  #busy() {
    return (
      this.#phase === "thinking" ||
      this.#phase === "transcribing" ||
      this.#phase === "speaking"
    );
  }

  #commit(text?: string) {
    this.#events.error(null);
    this.#playback?.reset();
    this.#input.reset();
    this.#setPhase(text ? "thinking" : "transcribing");
    this.#ws?.commit(text);
  }

  submit(text: string): boolean {
    if (
      !this.#ws ||
      this.#phase === "connecting" ||
      this.#lifetime.signal.aborted
    )
      return false;
    if (this.#busy()) this.#bargeIn();
    this.#ws.resetAudio();
    this.#commit(text);
    return true;
  }

  #bargeIn() {
    this.#ws?.bargeIn(this.#playback?.reset() ?? 0);
    this.#setPhase("interrupted");
    this.#chimes?.playBargeIn();
    this.#finishReply(true);
    // If voice.barge_in races with a turn that already finished on the server,
    // no voice.interrupted ack will arrive — recover cleanly to listening.
    this.#interruptTimer = window.setTimeout(() => {
      this.#interruptTimer = null;
      if (this.#phase === "interrupted") this.#setPhase("listening");
    }, 450);
  }

  interrupt() {
    if (!this.#busy()) return;
    this.#bargeIn();
    this.#input.reset();
    this.#ws?.resetAudio();
  }

  #finishReply(interrupted: boolean) {
    this.#events.tool(null);
    if (this.#reply.trim())
      this.#events.reply(this.#reply.trim(), this.#tools, interrupted);
    this.#reply = "";
    this.#tools = [];
  }

  #handlers(): VoiceDuplexHandlers {
    return {
      onReady: (info) => {
        this.#events.ready(info.session_id, info.workspace_root);
        if (this.#phase === "connecting") {
          this.#vadCooldownFrames = 35;
          this.#setPhase("listening");
          this.#chimes?.playConnect();
        }
      },
      onState: (state) => {
        if (
          state === "thinking" ||
          state === "transcribing" ||
          state === "listening"
        )
          this.#setPhase(state);
      },
      onTranscript: ({ text }) => {
        this.#events.user(text);
        this.#events.caption("");
      },
      onAssistantDelta: ({ delta }) => {
        this.#reply += delta;
        this.#events.caption(this.#reply);
      },
      onDraftReset: (text) => {
        this.#playback?.reset();
        this.#reply = text;
        this.#events.caption(text);
        this.#setPhase("thinking");
      },
      onTool: ({ name, status }) => {
        if (status === "running" && !this.#tools.includes(name))
          this.#tools.push(name);
        this.#events.tool(status === "running" ? name : null);
      },
      onAudio: ({ wavBytes }) => this.#playback?.enqueue(wavBytes),
      onTurnDone: ({ text }) => {
        this.#reply = text.trim() || this.#reply;
        this.#events.caption(this.#reply);
        this.#playback?.finish();
      },
      onInterrupted: () => {
        if (this.#busy()) {
          this.#playback?.reset();
          this.#finishReply(true);
        }
        this.#setPhase("listening");
      },
      onArchived: (count) => this.#events.archived(count),
      onArchiveError: (message) => this.#events.archiveError(message),
      onError: (message, fatal) => {
        if (fatal) return this.#fail(message);
        this.#playback?.reset();
        this.#finishReply(true);
        this.#setPhase("listening");
        this.#events.error(message);
      },
      onClose: () => this.#fail("Voice connection closed"),
    };
  }

  #capture(frame: Aec3CaptureFrame, rate: number) {
    if (this.#phase === "connecting" || this.#lifetime.signal.aborted) return;
    const { muted, autoBargeIn } = this.#settings;
    const lip = this.#lip.update(frame.spkRms, frame.spkZcr, frame.spkActive);
    if (frame.wave) {
      const gain = frame.spkActive ? 5.2 : 6.4;
      for (let i = 0; i < Math.min(this.#wave.length, frame.wave.length); i++) {
        const target =
          muted && !frame.spkActive
            ? 0
            : Math.min(1, Math.pow(frame.wave[i]! * gain, 0.72));
        const prev = this.#wave[i]!;
        this.#wave[i] =
          target > prev
            ? prev * 0.3 + target * 0.7
            : prev * 0.72 + target * 0.28;
      }
    }
    if (++this.#frames % 3 === 0) {
      const level =
        muted || frame.rms < 0.014
          ? 0
          : frame.rms < 0.032
            ? 1
            : frame.rms < 0.065
              ? 2
              : frame.rms < 0.11
                ? 3
                : 4;
      this.#events.meter(lip.viseme, level, Array.from(this.#wave), frame);
    }
    if (this.#vadCooldownFrames > 0) {
      this.#vadCooldownFrames -= 1;
      return;
    }
    // Never auto-barge-in while ASR is transcribing the utterance that just ended.
    if (
      muted ||
      this.#phase === "transcribing" ||
      (this.#busy() && !autoBargeIn)
    )
      return;
    this.#input.capture(
      downsampleToPcm16(frame.pcm, rate),
      frame.echo ? 0 : frame.rms,
      frame.spkActive || frame.echoTail || this.#busy(),
    );
  }

  #fail(error: unknown) {
    if (this.#lifetime.signal.aborted) return;
    this.stop();
    this.#events.ended(error instanceof Error ? error.message : String(error));
  }

  stop(hangup = false) {
    if (this.#lifetime.signal.aborted) return;
    this.#lifetime.abort();
    if (this.#interruptTimer !== null) {
      window.clearTimeout(this.#interruptTimer);
      this.#interruptTimer = null;
    }
    for (const track of this.#stream?.getTracks() ?? []) track.stop();
    this.#input.reset();
    this.#playback?.reset();
    this.#engine?.destroy();
    const ctx = this.#ctx;
    if (!ctx) {
      this.#chimes?.dispose();
      return;
    }
    if (
      hangup &&
      this.#chimes &&
      ctx.state === "running" &&
      this.#phase !== "connecting"
    ) {
      this.#chimes.playDisconnect();
      this.#chimes.dispose();
      // The mic and worklet have been detached. Only the hangup tone remains.
      window.setTimeout(() => void ctx.close(), 500);
    } else {
      this.#chimes?.dispose();
      void ctx.close();
    }
  }
}
