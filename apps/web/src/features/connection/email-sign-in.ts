import {
  serverApiUrl,
  serverFetch,
} from "@octos-org/octoscode-client/server-url";
import { isRecord } from "../../shared/guards.ts";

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
  return typeof answer === "object" && answer.email_login_enabled === true;
}

export async function sendSignInCode(
  endpoint: string,
  email: string,
  options: Options = {},
): Promise<EmailSignInResult<object>> {
  const answer = await call(endpoint, "auth/send-code", { email }, options);
  if (typeof answer === "string") return { ok: false, kind: answer };
  // Core says ok: false only when it has no mail server to send with.
  return answer.ok ? { ok: true } : { ok: false, kind: "no-mail" };
}

export async function verifySignInCode(
  endpoint: string,
  email: string,
  code: string,
  options: Options = {},
): Promise<EmailSignInResult<{ readonly token: string }>> {
  const answer = await call(endpoint, "auth/verify", { email, code }, options);
  if (typeof answer === "string") return { ok: false, kind: answer };
  const token = answer.token;
  if (!answer.ok) return { ok: false, kind: "wrong-code" };
  return typeof token === "string" && token && token.length <= 4_096
    ? { ok: true, token }
    : { ok: false, kind: "unreachable" };
}

/**
 * Claim a local `--solo` session token when the server advertises local solo
 * mode on `GET /api/auth/status`. Returns null when solo is unavailable.
 */
export async function signInSolo(
  endpoint: string,
  options: Options = {},
): Promise<{ readonly token: string } | null> {
  const status = await call(endpoint, "auth/status", undefined, options);
  if (
    typeof status !== "object" ||
    (status.local_solo_enabled !== true && status.local_solo !== true)
  ) {
    return null;
  }
  try {
    const url = serverApiUrl(endpoint.trim(), "auth/solo");
    const response = await serverFetch({ fetch: options.fetchImpl }, url, {
      method: "POST",
      headers: { accept: "application/json" },
      mode: "cors",
      ...(options.signal && { signal: options.signal }),
    });
    if (!response.ok) return null;
    const answer: unknown = await response.json();
    if (isRecord(answer) && typeof answer.token === "string" && answer.token) {
      return { token: answer.token };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Sign in with a one-time link: `login` is a login link an administrator or
 * team owner made, `invite` a team invitation (it creates the invited
 * account). The failure carries Core's own explanation when it gave one.
 */
export async function signInWithLink(
  endpoint: string,
  kind: "login" | "invite",
  token: string,
  options: Options = {},
): Promise<{ readonly token: string } | { readonly problem: string }> {
  const route = kind === "login" ? "auth/link" : "auth/invite";
  const answer = await call(endpoint, route, { token }, options);
  if (typeof answer === "string") return { problem: PROBLEM_TEXT[answer] };
  if (answer.ok && typeof answer.token === "string" && answer.token)
    return { token: answer.token };
  return {
    problem:
      typeof answer.message === "string" && answer.message
        ? answer.message
        : "This link did not work. Ask for a new one.",
  };
}

const PROBLEM_TEXT: Record<EmailSignInFailure, string> = {
  unreachable: "Couldn’t reach the server. Check its address, then try again.",
  unavailable: "This server does not support sign-in links.",
  "no-mail": "This link did not work. Ask for a new one.",
  "wrong-code": "This link did not work. Ask for a new one.",
};

/** Core's JSON object (with a boolean `ok` when sent a body), or why there is none. */
async function call(
  endpoint: string,
  route: string,
  body: unknown,
  options: Options,
): Promise<Record<string, unknown> | EmailSignInFailure> {
  const post = body !== undefined;
  try {
    const url = serverApiUrl(endpoint.trim(), route);
    const response = await serverFetch({ fetch: options.fetchImpl }, url, {
      method: post ? "POST" : "GET",
      headers: post
        ? { accept: "application/json", "content-type": "application/json" }
        : { accept: "application/json" },
      ...(post && { body: JSON.stringify(body) }),
      mode: "cors",
      ...(options.signal && { signal: options.signal }),
    });
    if ([404, 405, 503].includes(response.status)) return "unavailable";
    const answer: unknown = response.ok && (await response.json());
    return isRecord(answer) &&
      (body === undefined || typeof answer.ok === "boolean")
      ? answer
      : "unreachable";
  } catch {
    return "unreachable";
  }
}
