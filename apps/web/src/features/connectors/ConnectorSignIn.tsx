import { useId, useState } from "react";
import type {
  OctosUiClient,
  UiProtocolCapabilities,
} from "@octos-org/octospace-client/protocol";
import {
  AlertTriangleIcon,
  CheckIcon,
  CopyIcon,
  EyeIcon,
  LockIcon,
} from "../../ui/Icon.tsx";
import { useUiText, type UiText } from "../preferences/ui-text.tsx";
import styles from "../settings-lists/SettingsLists.module.css";
import local from "./ConnectorsSettingsContent.module.css";
import {
  cancelConnectorOAuth,
  completeConnectorOAuthManually,
  OAUTH_CALLBACK_PATH,
  revokeConnectorOAuth,
  startConnectorOAuth,
  type ConnectorOAuthState,
  type OAuthFailure,
  type SignInWindow,
} from "./connector-oauth.ts";

interface ConnectorSignInProps {
  client: OctosUiClient;
  profileId: string;
  sessionId: string;
  capabilities: UiProtocolCapabilities;
  connectorId: string;
  connectorName: string;
  connectorUrl?: string | undefined;
  state: ConnectorOAuthState | undefined;
  needsSignIn: boolean;
  isAuthorized: boolean;
  onUseBearerToken?: (() => void) | undefined;
  serverError?: string | undefined;
  locked: boolean;
}

const CALLBACK_SERVED = import.meta.env.BASE_URL === "/";
const NON_DCR_HOST_RE = /(?:googleapis\.com|githubcopilot\.com|slack\.com)/i;

function failureText(
  reason: OAuthFailure,
  detail: string | undefined,
  t: UiText,
) {
  switch (reason) {
    case "https_required":
      return t("Only connectors with an https address can sign in.");
    case "no_oauth":
      return t("This connector's service doesn't offer sign-in (OAuth).");
    case "client_id_required":
      return t(
        "This provider requires an OAuth Client ID (e.g. Google / GitHub).",
      );
    case "denied":
      return t("Sign-in didn't finish: the service answered “{reason}”.", {
        reason: detail ?? "",
      });
    case "exchange_failed":
      return t(
        "Sign-in didn't finish: the service refused it when Octos exchanged it.",
      );
    case "lost":
      return t(
        "This sign-in is no longer waiting on the server (cancelled, or the server restarted). Sign in again.",
      );
    case "expired":
      return t("This sign-in expired after 10 minutes. Sign in again.");
    case "permission":
      return t(
        "You do not have permission to manage this profile's connectors.",
      );
    default:
      return t("Sign-in didn't finish.");
  }
}

function stateText(state: ConnectorOAuthState | undefined, t: UiText) {
  switch (state?.kind) {
    case "starting":
      return t("Getting the sign-in page…");
    case "completing":
      return t("Finishing sign-in…");
    case "authorized":
      return state.takesEffect === "restart"
        ? t("Signed in. Takes effect after the server restarts.")
        : state.takesEffect === "unknown"
          ? t("Signed in. Not in effect yet.")
          : t("Signed in.");
    case "revoking":
      return t("Revoking sign-in…");
    case "revoked":
      return state.takesEffect === "restart"
        ? t("Sign-in revoked. The server keeps using it until it restarts.")
        : t("Sign-in revoked. Sign in again to use this connector.");
    case "cancelled":
      return t(
        "Sign-in cancelled. Nothing was saved. You can close the sign-in window.",
      );
    default:
      return null;
  }
}

function openSignInWindow(placeholder: string): SignInWindow | null {
  const opened = window.open("", "_blank", "popup,width=520,height=720");
  if (!opened) return null;
  opened.opener = null;
  try {
    opened.document.title = placeholder;
    opened.document.body.textContent = placeholder;
  } catch {
    // Blank window is still usable.
  }
  return opened;
}

export function ConnectorSignIn({
  client,
  profileId,
  sessionId,
  capabilities,
  connectorId,
  connectorName,
  connectorUrl,
  state,
  needsSignIn,
  isAuthorized,
  onUseBearerToken,
  serverError,
  locked,
}: ConnectorSignInProps) {
  const t = useUiText();
  const addressId = useId();
  const knownNonDcr = Boolean(connectorUrl && NON_DCR_HOST_RE.test(connectorUrl));
  const [address, setAddress] = useState("");
  const [addressError, setAddressError] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [showCustomClient, setShowCustomClient] = useState(knownNonDcr);
  const [copiedCallback, setCopiedCallback] = useState(false);
  const [revealSecret, setRevealSecret] = useState(false);

  const busy =
    state?.kind === "starting" ||
    state?.kind === "completing" ||
    state?.kind === "revoking";
  const waiting = state?.kind === "waiting" ? state : null;
  const callbackUrl = `${window.location.origin}${OAUTH_CALLBACK_PATH}`;
  const needsClientIdPrompt =
    state?.kind === "failed" && state.reason === "client_id_required";
  const authorized = isAuthorized || state?.kind === "authorized";

  const commands = () =>
    client.inventoryCommands(sessionId, profileId, capabilities);

  function signIn() {
    setConfirmRevoke(false);
    setAddress("");
    setAddressError(false);
    void startConnectorOAuth({
      connection: client,
      profileId,
      connectorId,
      commands,
      origin: window.location.origin,
      callbackServed: CALLBACK_SERVED,
      ...(clientId.trim() ? { clientId: clientId.trim() } : {}),
      ...(clientSecret.trim() ? { clientSecret: clientSecret.trim() } : {}),
      window: openSignInWindow(t("Opening the sign-in page…")),
      serverNow: async () => {
        try {
          const response = await fetch(window.location.origin, {
            method: "HEAD",
            cache: "no-store",
          });
          const parsed = Date.parse(response.headers.get("date") ?? "");
          return Number.isFinite(parsed) ? parsed : null;
        } catch {
          return null;
        }
      },
    });
  }

  function revoke() {
    setConfirmRevoke(false);
    void revokeConnectorOAuth(client, profileId, connectorId, commands);
  }

  const message =
    state?.kind === "failed"
      ? failureText(state.reason, state.detail, t)
      : waiting
        ? waiting.manual
          ? t(
              "After allowing access, copy the full callback address from the popup and paste it below.",
            )
          : waiting.windowBlocked
            ? t(
                "The browser blocked the sign-in window. Open it with the link below.",
              )
            : t(
                "Finish signing in in the window that opened. This page updates automatically.",
              )
        : (stateText(state, t) ??
          (authorized
            ? t("Authorized via OAuth")
            : knownNonDcr
              ? t(
                  "Copy the callback URL to your provider console, enter Client ID, then authorize.",
                )
              : needsSignIn
                ? t("Sign in to authorize tool calls for this connector.")
                : null));

  const triedBefore =
    state?.kind === "authorized" ||
    state?.kind === "failed" ||
    state?.kind === "revoked";

  const rawDetail =
    state?.kind === "failed" &&
    state.reason !== "denied" &&
    state.reason !== "expired" &&
    state.reason !== "client_id_required"
      ? state.detail
      : undefined;

  const showClientFields =
    !waiting && !authorized && (showCustomClient || needsClientIdPrompt);
  const isGoogle = Boolean(connectorUrl && /googleapis\.com/i.test(connectorUrl));

  return (
    <div className={local.signIn} data-sign-in={state?.kind ?? "idle"}>
      {/* 1. Top status header + subtle escape hatch (NO premature blue CTA above inputs!) */}
      <div className={local.signInHead}>
        <span
          className={`${local.signInLabel} ${
            state?.kind === "failed"
              ? local.signInLabelError
              : authorized
                ? local.signInLabelOk
                : ""
          }`}
          role="status"
        >
          {state?.kind === "failed" ? (
            <AlertTriangleIcon size={14} />
          ) : authorized ? (
            <CheckIcon size={14} />
          ) : (
            <LockIcon size={14} />
          )}
          <span>{message}</span>
        </span>
      </div>

      {rawDetail ||
      (serverError && state?.kind === "failed" && !needsClientIdPrompt) ? (
        <p className={local.diagDetail}>
          {rawDetail ?? serverError?.slice(0, 400)}
        </p>
      ) : null}

      {/* 2. Full-width OAuth credentials (above the Sign in button that consumes them!) */}
      {showClientFields ? (
        <div className={local.oauthClientBox}>
          <div className={local.callbackRow}>
            <span>{t("Callback URL")}</span>
            <code title={callbackUrl}>{callbackUrl}</code>
            <button
              type="button"
              className={`${local.btn} ${local.btnSm} ${local.btnSecondary}`}
              onClick={() => {
                void navigator.clipboard?.writeText(callbackUrl).then(() => {
                  setCopiedCallback(true);
                  setTimeout(() => setCopiedCallback(false), 1800);
                });
              }}
            >
              <CopyIcon size={12} />
              {copiedCallback ? t("Copied") : t("Copy")}
            </button>
          </div>
          <label className={local.field}>
            <span>
              {knownNonDcr
                ? t("OAuth Client ID (required)")
                : t("OAuth Client ID")}
            </span>
            <input
              type="text"
              value={clientId}
              disabled={locked || busy}
              placeholder={
                isGoogle
                  ? t("e.g. {example}", {
                      example: "123456789-abcdef.apps.googleusercontent.com",
                    })
                  : t("Paste OAuth Client ID")
              }
              autoComplete="off"
              onChange={(event) => setClientId(event.target.value)}
            />
          </label>
          <label className={local.field}>
            <span>
              {isGoogle
                ? t("OAuth Client Secret (required for Web app)")
                : t("OAuth Client Secret (optional)")}
            </span>
            <div className={local.secretInputWrap}>
              <input
                type={revealSecret ? "text" : "password"}
                value={clientSecret}
                disabled={locked || busy}
                placeholder={
                  isGoogle
                    ? t("e.g. {example}", { example: "GOCSPX-…" })
                    : t("Paste OAuth Client Secret (if required)")
                }
                autoComplete="new-password"
                onChange={(event) => setClientSecret(event.target.value)}
              />
              <button
                type="button"
                className={local.secretRevealBtn}
                aria-label={revealSecret ? t("Hide secret") : t("Show secret")}
                onClick={() => setRevealSecret((v) => !v)}
              >
                <EyeIcon size={14} />
              </button>
            </div>
          </label>
        </div>
      ) : null}

      {waiting?.manual ? (
        <form
          className={local.signInPaste}
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            const ok = completeConnectorOAuthManually(
              client,
              profileId,
              connectorId,
              address,
            );
            setAddressError(!ok);
            if (ok) setAddress("");
          }}
        >
          <label className={local.field} htmlFor={addressId}>
            <span>{t("Address after signing in")}</span>
          </label>
          <input
            id={addressId}
            type="url"
            value={address}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={addressError}
            onChange={(event) => {
              setAddress(event.target.value);
              setAddressError(false);
            }}
          />
          {addressError ? (
            <p className={styles.error} role="alert">
              {t(
                "That isn't a web address. Copy the full address from the sign-in window.",
              )}
            </p>
          ) : null}
          <div className={local.signInFooter}>
            <div className={local.signInFooterRight}>
              <button
                type="submit"
                className={`${local.btn} ${local.btnSm} ${local.btnPrimary}`}
                disabled={!address.trim()}
              >
                {t("Finish signing in")}
              </button>
            </div>
          </div>
        </form>
      ) : null}

      {/* 3. Bottom CTA row — anchored cleanly BELOW the inputs */}
      <div className={local.signInFooter}>
        <div className={local.signInActions}>
          {!authorized && !waiting && !showClientFields ? (
            <button
              type="button"
              className={`${local.btn} ${local.btnSm} ${local.btnGhost}`}
              disabled={locked || busy}
              onClick={() => setShowCustomClient(true)}
            >
              {t("Custom OAuth Client ID")}
            </button>
          ) : null}
          {!authorized && !waiting && onUseBearerToken ? (
            <button
              type="button"
              className={`${local.btn} ${local.btnSm} ${local.btnGhost}`}
              disabled={locked || busy}
              onClick={onUseBearerToken}
            >
              {t("Use Bearer token")} →
            </button>
          ) : null}
        </div>

        <div className={local.signInFooterRight}>
          {waiting ? (
            <>
              <a
                className={local.linkBtn}
                href={waiting.authorizationUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {waiting.windowBlocked && !waiting.manual
                  ? t("Open the sign-in page")
                  : t("Open the sign-in page again")}
              </a>
              <button
                type="button"
                className={`${local.btn} ${local.btnSm} ${local.btnSecondary}`}
                onClick={() =>
                  void cancelConnectorOAuth(client, profileId, connectorId)
                }
              >
                {t("Cancel sign-in")}
              </button>
            </>
          ) : (
            <>
              {authorized ? (
                <button
                  type="button"
                  className={`${local.btn} ${local.btnSm} ${local.btnDanger}`}
                  disabled={locked || busy}
                  onClick={() => setConfirmRevoke(true)}
                >
                  {state?.kind === "revoking"
                    ? t("Revoking sign-in…")
                    : t("Revoke sign-in")}
                </button>
              ) : null}
              <button
                type="button"
                className={`${local.btn} ${local.btnSm} ${
                  needsSignIn && !authorized ? local.btnPrimary : local.btnSecondary
                }`}
                disabled={
                  locked ||
                  busy ||
                  (!authorized &&
                    (knownNonDcr || needsClientIdPrompt) &&
                    !clientId.trim())
                }
                title={
                  !authorized &&
                  (knownNonDcr || needsClientIdPrompt) &&
                  !clientId.trim()
                    ? t("Enter an OAuth Client ID first")
                    : undefined
                }
                onClick={signIn}
              >
                {state?.kind === "starting"
                  ? t("Getting the sign-in page…")
                  : triedBefore
                    ? t("Sign in again")
                    : clientId.trim()
                      ? t("Save & sign in")
                      : t("Sign in")}
              </button>
            </>
          )}
        </div>
      </div>

      {confirmRevoke ? (
        <div className={local.confirm} role="alert">
          <span>
            {t(
              "Revoke the sign-in for {name}? It stops working until you sign in again.",
              { name: connectorName },
            )}
          </span>
          <div className={local.signInActions}>
            <button
              type="button"
              className={`${local.btn} ${local.btnSm} ${local.btnDangerSolid}`}
              disabled={locked || busy}
              onClick={revoke}
            >
              {t("Confirm revoke")}
            </button>
            <button
              type="button"
              className={`${local.btn} ${local.btnSm} ${local.btnSecondary}`}
              onClick={() => setConfirmRevoke(false)}
            >
              {t("Cancel")}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
