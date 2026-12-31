// AEC3 delivers noise-suppressed, echo-cancelled 10 ms frames. Count voiced
// frames within a syllable instead of requiring every frame to be loud.
const PRE_ROLL_FRAMES = 80;
const ONSET_WINDOW = 20;
const END_SILENCE_FRAMES = 70;
const SPEECH_RMS = 0.024;

export interface VoiceInputSink {
  begin(): void;
  send(frame: Int16Array): void;
  commit(): void;
}

export class VoiceInput {
  readonly #preRoll: Int16Array[] = [];
  readonly #voiced: boolean[] = [];
  #speaking = false;
  #silence = 0;
  readonly #sink: VoiceInputSink;

  constructor(sink: VoiceInputSink) {
    this.#sink = sink;
  }

  reset() {
    this.#preRoll.length = 0;
    this.#voiced.length = 0;
    this.#silence = 0;
    this.#speaking = false;
  }

  capture(pcm: Int16Array, rms: number, speakerActive: boolean) {
    if (this.#speaking) {
      this.#sink.send(pcm);
      this.#silence = rms > SPEECH_RMS * 0.72 ? 0 : this.#silence + 1;
      if (this.#silence >= END_SILENCE_FRAMES) {
        this.reset();
        this.#sink.commit();
      }
      return;
    }

    this.#preRoll.push(pcm);
    if (this.#preRoll.length > PRE_ROLL_FRAMES) this.#preRoll.shift();
    // During playback use a slightly higher onset to reject residual echo.
    this.#voiced.push(rms > (speakerActive ? 0.035 : SPEECH_RMS));
    if (this.#voiced.length > ONSET_WINDOW) this.#voiced.shift();
    if (this.#voiced.filter(Boolean).length < (speakerActive ? 12 : 10)) return;

    this.#speaking = true;
    this.#sink.begin();
    for (const frame of this.#preRoll) this.#sink.send(frame);
    this.#preRoll.length = 0;
    this.#voiced.length = 0;
  }
}
