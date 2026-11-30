export class OctosUiProtocolError extends Error {
  readonly code: number;
  readonly data: unknown;
  /** The request it answers, so a report can be matched with Core's log. */
  readonly method: string | undefined;
  readonly requestId: string | undefined;

  constructor(
    code: number,
    message: string,
    data?: unknown,
    request?: { method: string; id: string },
  ) {
    super(message);
    this.name = "OctosUiProtocolError";
    this.code = code;
    this.data = data;
    this.method = request?.method;
    this.requestId = request?.id;
  }
}
