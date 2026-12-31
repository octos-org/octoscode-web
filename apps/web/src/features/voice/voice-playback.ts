interface PlaybackOutput {
  decode(bytes: ArrayBuffer): Promise<Float32Array>;
  render(pcm: Float32Array, ticket: number): void;
  clear(): void;
  speaking(): void;
  drained(): void;
  failed(error: unknown): void;
}

/** Generation and playback finish independently. Tickets never repeat across
 * interrupts, even when an old decode or worklet callback arrives late. */
export class VoicePlayback {
  #queued: ArrayBuffer[] = [];
  #inFlight: number[] = [];
  #ticket = 0;
  #decoding: number | null = null;
  #generationDone = false;
  #played = 0;
  readonly #output: PlaybackOutput;

  constructor(output: PlaybackOutput) {
    this.#output = output;
  }

  enqueue(bytes: ArrayBuffer) {
    this.#queued.push(bytes);
    this.#pump();
  }

  finish() {
    this.#generationDone = true;
    this.#pump();
  }

  playing(ticket: number) {
    if (this.#inFlight[0] === ticket) this.#output.speaking();
  }

  played(ticket: number) {
    if (this.#inFlight[0] !== ticket) return;
    this.#inFlight.shift();
    this.#played += 1;
    this.#pump();
  }

  reset(): number {
    const played = this.#played;
    this.#played = 0;
    this.#generationDone = false;
    this.#decoding = null;
    this.#queued.length = 0;
    this.#inFlight.length = 0;
    this.#output.clear();
    return played;
  }

  #pump() {
    // Decode in order. Keep one chunk ahead of playback, leaving the rest
    // encoded until the audio thread actually has room.
    if (this.#decoding !== null || this.#inFlight.length >= 2) return;
    const bytes = this.#queued.shift();
    if (!bytes) {
      if (this.#generationDone && this.#inFlight.length === 0) {
        this.#generationDone = false;
        this.#output.drained();
      }
      return;
    }
    const ticket = ++this.#ticket;
    this.#decoding = ticket;
    void this.#decode(bytes, ticket);
  }

  async #decode(bytes: ArrayBuffer, ticket: number) {
    try {
      const pcm = await this.#output.decode(bytes);
      if (this.#decoding !== ticket) return;
      this.#output.render(pcm, ticket);
      this.#inFlight.push(ticket);
      this.#decoding = null;
      this.#pump();
    } catch (error) {
      if (this.#decoding !== ticket) return;
      this.#decoding = null;
      this.#output.failed(error);
    }
  }
}
