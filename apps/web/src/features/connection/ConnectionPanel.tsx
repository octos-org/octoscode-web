import { isDotWindow } from "./dot.ts";
import type { ConnectionStatus } from "@octos-org/octospace-client/protocol";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { OctopusLogo } from "../../ui/OctopusLogo.tsx";
import {
  resolveEffectiveTheme,
  type ThemePreference,
} from "../../app/use-theme.ts";
import { usePreferences } from "../preferences/preferences.tsx";
import { connectionEndpointError } from "./validation.ts";
import { EmailSignInFields, useEmailSignIn } from "./EmailSignIn.tsx";
import { signInSolo, signInWithLink } from "./email-sign-in.ts";
import { clearLoginLink, consumeLoginLink } from "./login-link.ts";
import { consumeInviteLink } from "../team/invite-link.ts";
import styles from "./ConnectionPanel.module.css";
import { useUiText } from "../preferences/ui-text.tsx";

const MISSING_ACCESS_TOKEN = "Access token is required.";

export interface ConnectionDraft {
  endpoint: string;
  token: string;
  sessionId: string;
  profileId: string;
  cwd: string;
}

interface ConnectionPanelProps {
  value: ConnectionDraft;
  status: ConnectionStatus;
  error: string | null;
  storageWarning?: string;
  /** §5.1 rejected token: focus the token field, keep the typed value. */
  focusTokenField?: boolean;
  /** The classifier's named next actions, rendered under the error. */
  failureActions?: readonly string[];
  /**
   * The raw failure was the handshake error, which the browser CANNOT tell
   * apart from a rejected token. §5.1's classified message names the address;
   * this flag keeps the honest second half — "if it requires authentication,
   * enter its access token above" — so an empty-token connect is never diagnosed as
   * an address problem alone.
   */
  handshakeAmbiguous?: boolean;
  /**
   * WEB-PAIRING-CONTRACT-5100 §Client: a pairing link is being exchanged for a
   * token. There is nothing to type, so the form is not shown at all.
   */
  pairing?: boolean;
  /** §Client step 4: bounded copy for a link this client would not use. */
  pairingError?: string | null;
  /** §Discovery: the last origin this browser saw answered /pair/info. */
  discoveredOrigin?: string | null;
  onUseDiscovered?: () => void;
  onChange: (next: ConnectionDraft) => void;
  onConnect: (next?: ConnectionDraft) => void;
  onDisconnect: () => void;
  onForget: () => void;
  onPreferences?: () => void;
  theme?: ThemePreference;
  onThemeChange?: (next: ThemePreference) => void;
}

export function ConnectionPanel({
  value,
  status,
  error,
  storageWarning,
  focusTokenField = false,
  failureActions,
  handshakeAmbiguous = false,
  pairing = false,
  pairingError = null,
  discoveredOrigin = null,
  onUseDiscovered,
  onChange,
  onConnect,
  onDisconnect,
  onForget,
  onPreferences,
  theme = "system",
  onThemeChange,
}: ConnectionPanelProps) {
  const t = useUiText();
  const preferences = usePreferences();
  const effectiveTheme = resolveEffectiveTheme(theme);
  const connected = status === "connected";
  const connecting = status === "connecting";
  const endpointRef = useRef<HTMLInputElement>(null);
  const soloRequest = useRef<AbortController | null>(null);
  useEffect(() => () => soloRequest.current?.abort(), []);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [showToken, setShowToken] = useState(false);
  const email = useEmailSignIn(value.endpoint, pairing || connected);
  const [linkSignIn, setLinkSignIn] = useState<"working" | string | null>(null);
  // A login link (or an invitation, for someone with no access token yet)
  // signs in by itself: no email, no token to paste.
  const linkStarted = useRef(false);
  useEffect(() => {
    if (linkStarted.current || connected || pairing) return;
    linkStarted.current = true;
    const login = value.token.trim() ? null : consumeLoginLink();
    const invite = login || value.token.trim() ? null : consumeInviteLink();
    const link = login
      ? ({ kind: "login", token: login } as const)
      : invite
        ? ({ kind: "invite", token: invite } as const)
        : null;
    if (link) {
      if (connectionEndpointError(value.endpoint)) return;
      if (link.kind === "login") clearLoginLink();
      setLinkSignIn("working");
      void signInWithLink(value.endpoint, link.kind, link.token).then(
        (result) => {
          if ("problem" in result) {
            setLinkSignIn(result.problem);
            return;
          }
          setLinkSignIn(null);
          const next = { ...value, token: result.token };
          onChange(next);
          onConnect(next);
        },
      );
      return;
    }
    // Local `--solo` server: obtain a session token automatically on loopback.
    if (!value.token.trim() && !connectionEndpointError(value.endpoint)) {
      soloRequest.current?.abort();
      const request = new AbortController();
      soloRequest.current = request;
      void signInSolo(value.endpoint, { signal: request.signal }).then(
        (solo) => {
          if (request.signal.aborted) return;
          soloRequest.current = null;
          if (!solo) return;
          const next = { ...value, token: solo.token };
          onChange(next);
          onConnect(next);
        },
      );
    }
  }, [connected, pairing, value, onChange, onConnect]);
  const pageOrigin =
    typeof window === "undefined" ? null : window.location.origin;
  const tokenInputRef = useRef<HTMLInputElement>(null);
  // The address is usually filled in already; the token is what is left to
  // type, so it takes focus unless the person is already in another field.
  useEffect(() => {
    if (connecting) return;
    if (isDotWindow && !value.endpoint && !focusTokenField) {
      endpointRef.current?.focus({ preventScroll: true });
      return;
    }
    if (focusTokenField || document.activeElement === document.body)
      tokenInputRef.current?.focus({ preventScroll: true });
  }, [focusTokenField, connecting, Boolean(value.endpoint)]);

  const field = (key: keyof ConnectionDraft, next: string) => {
    soloRequest.current?.abort();
    setValidationError(null);
    onChange({
      ...value,
      ...(key === "endpoint" && isDotWindow ? { token: "" } : {}),
      [key]: next,
    });
  };
  const tokenInvalid = validationError === MISSING_ACCESS_TOKEN;
  const originInvalid = Boolean(validationError) && !tokenInvalid;
  const errorText = (message: string) =>
    message.startsWith("Can't reach ")
      ? t("Can't reach {value0}", {
          value0: message.slice("Can't reach ".length),
        })
      : t(message);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (connecting || email.busy) return;
    const invalid = connectionEndpointError(value.endpoint);
    setValidationError(invalid);
    if (invalid) {
      endpointRef.current?.focus({ preventScroll: true });
      return;
    }
    if (email.active) {
      void email.next((token) => {
        const next = { ...value, token };
        onChange(next);
        onConnect(next);
      });
      return;
    }
    if (!value.token.trim()) {
      void signInSolo(value.endpoint).then((solo) => {
        if (solo) {
          const next = { ...value, token: solo.token };
          onChange(next);
          onConnect(next);
          return;
        }
        setValidationError(MISSING_ACCESS_TOKEN);
        tokenInputRef.current?.focus({ preventScroll: true });
      });
      return;
    }
    onConnect();
  };

  if (connected) return null;

  // §Client: while the link is being exchanged there is no token to paste, so
  // the operator is never shown a box asking for one.
  if (pairing || linkSignIn === "working") {
    return (
      <main className={styles.gate}>
        <div className={styles.card} aria-labelledby="connection-title">
          <div className={styles.brand}>
            <span className={styles.mark} aria-hidden="true">
              <OctopusLogo size={30} />
            </span>
            <span>
              <strong>{isDotWindow ? "Octo" : "OctoSpace"}</strong>
              <small>{isDotWindow ? t("Cloud assistant") : "Octos"}</small>
            </span>
          </div>
          <div className={styles.heading}>
            <h1 id="connection-title">
              {isDotWindow ? t("Connect to Octo") : t("Connect to Octos")}
            </h1>
          </div>
          <div className={styles.connecting}>
            <span role="status">
              <span className={styles.spinner} aria-hidden="true" />{" "}
              {pairing ? t("Opening your pairing link…") : t("Signing you in…")}
            </span>
            <button
              className={styles.cancel}
              onClick={onDisconnect}
              type="button"
            >
              {t("Cancel")}
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className={styles.gate}>
      <form
        className={styles.card}
        aria-labelledby="connection-title"
        onSubmit={submit}
        onKeyDown={(event) => {
          if (
            event.key === "Enter" &&
            (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229)
          )
            event.preventDefault();
        }}
        noValidate
      >
        <div className={styles.brandRow}>
          <div className={styles.brand}>
            <span className={styles.mark} aria-hidden="true">
              <OctopusLogo size={30} />
            </span>
            <span>
              <strong>{isDotWindow ? "Octo" : "OctoSpace"}</strong>
              <small>{isDotWindow ? t("Cloud assistant") : "Octos"}</small>
            </span>
          </div>
          <div className={styles.quickSwitches}>
            <button
              type="button"
              className={styles.quickSwitchBtn}
              aria-label={
                preferences.language === "zh"
                  ? t("Switch to English")
                  : t("Switch to Chinese")
              }
              title={
                preferences.language === "zh"
                  ? t("Switch to English")
                  : t("Switch to Chinese")
              }
              onClick={() =>
                preferences.setLanguage(
                  preferences.language === "zh" ? "en" : "zh",
                )
              }
            >
              {preferences.language === "zh" ? "EN" : "中文"}
            </button>
            {onThemeChange ? (
              <button
                type="button"
                className={styles.quickSwitchBtn}
                aria-label={
                  effectiveTheme === "dark"
                    ? t("Switch to light mode")
                    : t("Switch to dark mode")
                }
                title={
                  effectiveTheme === "dark"
                    ? t("Switch to light mode")
                    : t("Switch to dark mode")
                }
                onClick={() =>
                  onThemeChange(effectiveTheme === "dark" ? "light" : "dark")
                }
              >
                {effectiveTheme === "dark" ? (
                  <svg
                    width={15}
                    height={15}
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="8" cy="8" r="3" />
                    <path d="M8 1.75v1.5M8 12.75v1.5M1.75 8h1.5M12.75 8h1.5M3.6 3.6l1.05 1.05M11.35 11.35l1.05 1.05M12.4 3.6l-1.05 1.05M4.65 11.35 3.6 12.4" />
                  </svg>
                ) : (
                  <svg
                    width={15}
                    height={15}
                    viewBox="0 0 16 16"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M13.25 9.85A5.5 5.5 0 0 1 6.15 2.75a5.75 5.75 0 1 0 7.1 7.1Z" />
                  </svg>
                )}
              </button>
            ) : null}
          </div>
        </div>
        <div className={styles.heading}>
          <h1 id="connection-title">
            {isDotWindow ? t("Connect to Octo") : t("Connect to Octos")}
          </h1>
          <p>
            {isDotWindow
              ? t(
                  "Sign in to your cloud Octos server. This tab has its own conversations and files.",
                )
              : t("Connect your server, then open a project to start coding.")}
          </p>
        </div>
        {pairingError ? (
          <div className={styles.error} role="alert">
            <strong>{t("That pairing link did not work")}</strong>
            <span>{t(pairingError)}</span>
          </div>
        ) : null}
        {linkSignIn ? (
          <div className={styles.error} role="alert">
            <strong>{t("That link did not sign you in")}</strong>
            <span>{t(linkSignIn)}</span>
          </div>
        ) : null}
        {discoveredOrigin && onUseDiscovered ? (
          <div className={styles.discovered} role="status">
            <span>
              {t("Found Octos on {value0}.", {
                value0: discoveredLabel(discoveredOrigin),
              })}
            </span>
            <button
              type="button"
              disabled={connecting}
              onClick={onUseDiscovered}
            >
              {t("Connect to {value0}", {
                value0: discoveredLabel(discoveredOrigin),
              })}
            </button>
          </div>
        ) : null}
        <div className={styles.fields}>
          <div className={styles.tokenField}>
            <div className={styles.fieldHeading}>
              <label htmlFor="connection-origin">
                {isDotWindow ? t("Cloud server address") : t("Server origin")}
              </label>
              {!isDotWindow &&
              pageOrigin &&
              value.endpoint.trim() !== pageOrigin ? (
                <button
                  type="button"
                  className={styles.usePage}
                  disabled={connecting}
                  onClick={() => {
                    field("endpoint", pageOrigin);
                    endpointRef.current?.focus();
                  }}
                >
                  {t("Use this page")}
                </button>
              ) : null}
            </div>
            <input
              ref={endpointRef}
              id="connection-origin"
              name="endpoint"
              value={value.endpoint}
              onChange={(event) => field("endpoint", event.target.value)}
              placeholder="https://octos.example.com"
              disabled={connecting}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              inputMode="url"
              autoComplete="url"
              aria-invalid={originInvalid || undefined}
              aria-describedby={`connection-origin-help${originInvalid ? " connection-origin-error" : ""}`}
            />
            <small id="connection-origin-help" className={styles.fieldHelp}>
              {isDotWindow
                ? t("Enter the HTTPS or WSS address of your Octos service.")
                : t(
                    "Usually the address of this page. Change it to use another server.",
                  )}
            </small>
            {validationError && originInvalid ? (
              <small
                id="connection-origin-error"
                className={styles.validation}
                role="alert"
              >
                {t(validationError)}
              </small>
            ) : null}
          </div>
          {email.active ? (
            <EmailSignInFields
              sign={email}
              disabled={connecting}
              onUseToken={() => {
                email.close();
                tokenInputRef.current?.focus({ preventScroll: true });
              }}
            />
          ) : (
            <div className={styles.tokenField}>
              <label htmlFor="connection-token">{t("Access token")}</label>
              <div className={styles.tokenInput}>
                <input
                  ref={tokenInputRef}
                  id="connection-token"
                  name="token"
                  value={value.token}
                  onChange={(event) => field("token", event.target.value)}
                  placeholder={t("Paste your access token")}
                  type={showToken ? "text" : "password"}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  disabled={connecting}
                  aria-invalid={tokenInvalid ? "true" : undefined}
                  aria-describedby={`connection-token-help${tokenInvalid ? " connection-token-error" : ""}`}
                />
                <button
                  className={styles.showToken}
                  type="button"
                  onClick={() => setShowToken((shown) => !shown)}
                  disabled={connecting}
                  aria-label={
                    showToken ? t("Hide access token") : t("Show access token")
                  }
                >
                  {showToken ? t("Hide") : t("Show")}
                </button>
              </div>
              <small id="connection-token-help" className={styles.fieldHelp}>
                {t("Required only if your server uses authentication.")}
              </small>
              {validationError && tokenInvalid ? (
                <small
                  id="connection-token-error"
                  className={styles.validation}
                  role="alert"
                >
                  {t(validationError)}
                </small>
              ) : null}
              {email.offered ? (
                <div className={styles.fieldHeading}>
                  <button
                    type="button"
                    className={styles.usePage}
                    disabled={connecting}
                    onClick={email.open}
                  >
                    {t("Sign in with a code sent to your email instead")}
                  </button>
                </div>
              ) : (
                <small className={styles.fieldHelp}>
                  {t(
                    "No access token? Ask your administrator or team owner for a login link.",
                  )}
                </small>
              )}
            </div>
          )}
        </div>
        {error ? (
          <div className={styles.error} role="alert">
            <strong>{t("Could not connect")}</strong>
            {isHandshakeError(error) || handshakeAmbiguous ? (
              <>
                {isHandshakeError(error) ? null : (
                  <span>{errorText(error)}</span>
                )}
                <span>
                  {value.token.trim()
                    ? t(
                        "Check that your server is running and your access token is current.",
                      )
                    : t(
                        "Check that your server is running. If it requires authentication, enter its access token above.",
                      )}
                </span>
                <details className={styles.troubleshooting}>
                  <summary>{t("Connection details")}</summary>
                  <p>
                    {t(
                      "{value0}. The browser cannot distinguish an unavailable server from a rejected access token. If these are correct, check allowed Web origins and WebSocket proxy forwarding.",
                      { value0: errorText(error) },
                    )}
                  </p>
                </details>
              </>
            ) : (
              <span>{errorText(error)}</span>
            )}
            {failureActions && failureActions.length > 0 ? (
              <small>
                {failureActions.map((action) => t(action)).join(" · ")}
              </small>
            ) : null}
          </div>
        ) : null}
        {storageWarning ? (
          <div className={styles.error} role="alert">
            {storageWarning}
          </div>
        ) : null}
        {connecting ? (
          <div className={styles.connecting}>
            <span role="status">
              <span className={styles.spinner} aria-hidden="true" />{" "}
              {t("Connecting to your server…")}
            </span>
            <button
              className={styles.cancel}
              onClick={onDisconnect}
              type="button"
            >
              {t("Cancel")}
            </button>
          </div>
        ) : (
          <button
            className={styles.connect}
            type="submit"
            disabled={email.busy}
          >
            {email.active
              ? email.step === "email"
                ? t("Email me a code")
                : t("Sign in with the code")
              : t("Connect")}
          </button>
        )}
        <p className={styles.note}>
          {t(
            "Your access token stays in this browser tab. Your server address is remembered.",
          )}
        </p>
        <div className={styles.footer}>
          {onPreferences ? (
            <button
              className={styles.forget}
              onClick={onPreferences}
              type="button"
            >
              {t("Browser preferences")}
            </button>
          ) : null}
          <button
            className={styles.forget}
            onClick={onForget}
            type="button"
            disabled={connecting}
          >
            {t("Forget saved connection")}
          </button>
        </div>
      </form>
    </main>
  );
}

/** host:port is what the server printed; the scheme adds nothing here. */
function discoveredLabel(origin: string): string {
  try {
    return new URL(origin).host;
  } catch {
    return origin;
  }
}

function isHandshakeError(error: string | null): boolean {
  return error === "Could not open the Octos UI Protocol connection";
}
