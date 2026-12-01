import { serverApiUrl } from "@octos-org/octoscode-client/server-url";

/**
 * Core's email-code sign-in (`/api/auth/status`, `send-code`, `verify`): how
 * someone invited by an administrator, who has no access token, gets one
 * (T-0909, RFC octos#3456). Core answers `send-code` the same way whether or
 * not the address may sign in, so this never tells the two apart either.
 */
export type EmailSignInFailure =
  /** The server did not answer, or not in a way this client can read. */
  | "unreachable"
  /** This server has no email sign-in (no user store, or an older Core). */
  | "unavailable"
  /** Core has no mail server to send the code with. */
  | "no-mail"
  | "wrong-code";

export type EmailSignInResult<T> =
  | ({ readonly ok: true } & T)
  | { readonly ok: false; readonly kind: EmailSignInFailure };

interface Options {
  readonly fetchImpl?: typeof fetch;
  readonly signal?: AbortSignal;
}

/** Whether to offer email sign-in for this server; any doubt says no. */
export async function emailSignInOffered(
  endpoint: string,
  options: Options = {},
): Promise<boolean> {
  const answer = await call(endpoint, "auth/status", undefined, options);
  return isRecord(answer.body) && answer.body.email_login_enabled === true;
}

export async function sendSignInCode(
  endpoint: string,
  email: string,
  options: Options = {},
): Promise<EmailSignInResult<object>> {
  const answer = await call(endpoint, "auth/send-code", { email }, options);
  if (answer.failure) return { ok: false, kind: answer.failure };
  if (!isRecord(answer.body) || typeof answer.body.ok !== "boolean")
    return { ok: false, kind: "unreachable" };
  // Core says ok: false only when it has no mail server to send with.
  return answer.body.ok ? { ok: true } : { ok: false, kind: "no-mail" };
}

export async function verifySignInCode(
  endpoint: string,
  email: string,
  code: string,
  options: Options = {},
): Promise<EmailSignInResult<{ readonly token: string }>> {
  const answer = await call(endpoint, "auth/verify", { email, code }, options);
  if (answer.failure) return { ok: false, kind: answer.failure };
  if (!isRecord(answer.body) || typeof answer.body.ok !== "boolean")
    return { ok: false, kind: "unreachable" };
  const token = answer.body.token;
  if (!answer.body.ok) return { ok: false, kind: "wrong-code" };
  return typeof token === "string" && token && token.length <= 4_096
    ? { ok: true, token }
    : { ok: false, kind: "unreachable" };
}

async function call(
  endpoint: string,
  route: string,
  body: unknown,
  options: Options,
): Promise<{ failure: EmailSignInFailure | null; body: unknown }> {
  const send = options.fetchImpl ?? globalThis.fetch;
  try {
    const response = await send(serverApiUrl(endpoint.trim(), route), {
      method: body === undefined ? "GET" : "POST",
      headers: {
        accept: "application/json",
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      cache: "no-store",
      credentials: "omit",
      mode: "cors",
      redirect: "error",
      referrerPolicy: "no-referrer",
      ...(options.signal ? { signal: options.signal } : {}),
    });
    if ([404, 405, 503].includes(response.status))
      return { failure: "unavailable", body: null };
    if (!response.ok) return { failure: "unreachable", body: null };
    return { failure: null, body: await response.json() };
  } catch {
    return { failure: "unreachable", body: null };
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
