import { useCallback, useEffect, useState } from "react";
import { AdminRequestError } from "@octos-org/octoscode-client/admin";
import type { UiText } from "../preferences/ui-text.tsx";

export type Read<T> =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly value: T }
  | { readonly status: "failed"; readonly error: unknown };

/** One server read, again on reload or when `key` changes. */
export function useAdminRead<T>(
  load: (signal: AbortSignal) => Promise<T>,
  key = "",
): [Read<T>, () => void] {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<Read<T>>({ status: "loading" });
  useEffect(() => {
    const request = new AbortController();
    load(request.signal).then(
      (value) => {
        if (!request.signal.aborted) setState({ status: "ready", value });
      },
      (error: unknown) => {
        if (!request.signal.aborted) setState({ status: "failed", error });
      },
    );
    return () => request.abort();
    // `load` is rebuilt every render; the revision and key say when to read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revision, key]);
  return [state, useCallback(() => setRevision((value) => value + 1), [])];
}

/** What to do after an admin request failed: N90's "whose problem, what next". */
export function adminNext(error: unknown, t: UiText): string {
  if (!(error instanceof AdminRequestError))
    return t("Check the connection, then try again.");
  switch (error.code) {
    case "weak_token":
      return t(
        "The token needs at least 8 characters, with no spaces at the start or end.",
      );
    case "already_rotated":
      return t(
        "The admin token was already replaced. To choose another one, run “octos admin reset-token” on the server first.",
      );
    case "allowed_email_exists":
      return t("That email address is already invited.");
  }
  switch (error.kind) {
    case "signed-out":
      return t(
        "The server no longer accepts this connection as an administrator. Connect again with an administrator account.",
      );
    case "forbidden":
      return t(
        "Only the server's admin token may do this. Connect with the admin token and try again.",
      );
    case "unsupported":
      return t(
        "This server does not offer it. Update Octos on the server to use it here.",
      );
    case "conflict":
    case "rejected":
      return (
        error.serverMessage ??
        t("The server refused this change. Check the values and try again.")
      );
    default:
      return t("Check the connection, then try again.");
  }
}
