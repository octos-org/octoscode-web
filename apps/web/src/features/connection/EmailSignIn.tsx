import { useEffect, useRef, useState } from "react";
import { useUiText } from "../preferences/ui-text.tsx";
import {
  emailSignInOffered,
  sendSignInCode,
  verifySignInCode,
  type EmailSignInFailure,
} from "./email-sign-in.ts";
import { connectionEndpointError } from "./validation.ts";
import styles from "./ConnectionPanel.module.css";

const PROBLEMS: Record<EmailSignInFailure, string> = {
  unreachable: "Couldn’t reach the server. Check its address, then try again.",
  unavailable: "This server has no email sign-in. Use an access token instead.",
  "no-mail":
    "This server can’t send sign-in emails yet. Ask its administrator to set up its mail server.",
  "wrong-code":
    "That code is wrong or has expired. Check the email, or send a new code.",
};

export type EmailSignIn = ReturnType<typeof useEmailSignIn>;

/**
 * Signing in with a code sent by email, for people an administrator invited
 * (Core's /api/auth/send-code and verify). Offered only when the server says
 * email sign-in is on; the token it returns connects like an access token.
 */
export function useEmailSignIn(endpoint: string, paused: boolean) {
  const [offered, setOffered] = useState(false);
  const [active, setActive] = useState(false);
  const [step, setStep] = useState<"email" | "code">("email");
  const [address, setAddress] = useState("");
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    // A code is for the server it was sent from.
    setStep("email");
    setCode("");
    setProblem(null);
    if (paused || connectionEndpointError(endpoint)) {
      setOffered(false);
      return;
    }
    const request = new AbortController();
    const timer = window.setTimeout(() => {
      void emailSignInOffered(endpoint, { signal: request.signal }).then(
        (yes) => {
          if (!request.signal.aborted) setOffered(yes);
        },
      );
    }, 400);
    return () => {
      request.abort();
      window.clearTimeout(timer);
    };
  }, [endpoint, paused]);
  const send = async () => {
    const to = address.trim();
    if (!to) return setProblem("Enter your email address.");
    setBusy(true);
    setProblem(null);
    const result = await sendSignInCode(endpoint, to);
    if (!alive.current) return;
    setBusy(false);
    if (!result.ok) return setProblem(PROBLEMS[result.kind]);
    setSentTo(to);
    setCode("");
    setStep("code");
  };
  return {
    offered,
    active,
    step,
    address,
    setAddress,
    code,
    setCode,
    sentTo,
    busy,
    problem,
    open: () => setActive(true),
    close: () => {
      setActive(false);
      setProblem(null);
    },
    change: () => {
      setStep("email");
      setProblem(null);
    },
    resend: send,
    /** The form's submit: send the code, or check it and hand on the token. */
    next: async (connect: (token: string) => void) => {
      if (step === "email") return send();
      if (!code.trim()) return setProblem("Enter the code from the email.");
      setBusy(true);
      setProblem(null);
      const result = await verifySignInCode(endpoint, sentTo, code.trim());
      if (!alive.current) return;
      setBusy(false);
      if (result.ok) connect(result.token);
      else setProblem(PROBLEMS[result.kind]);
    },
  };
}

export function EmailSignInFields({
  sign,
  disabled,
  onUseToken,
}: {
  sign: EmailSignIn;
  disabled: boolean;
  onUseToken: () => void;
}) {
  const t = useUiText();
  const emailRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    (sign.step === "code" ? codeRef : emailRef).current?.focus({
      preventScroll: true,
    });
  }, [sign.step]);
  const off = disabled || sign.busy;
  return (
    <div className={styles.tokenField}>
      <label htmlFor="connection-email">{t("Email address")}</label>
      <input
        ref={emailRef}
        id="connection-email"
        type="email"
        autoComplete="email"
        inputMode="email"
        autoCapitalize="none"
        spellCheck={false}
        value={sign.address}
        onChange={(event) => sign.setAddress(event.target.value)}
        disabled={off}
        readOnly={sign.step === "code"}
        aria-describedby="connection-email-help"
      />
      {sign.step === "email" ? (
        <small id="connection-email-help" className={styles.fieldHelp}>
          {t(
            "Invited by this server's administrator? Enter your email and you'll get a sign-in code.",
          )}
        </small>
      ) : (
        <>
          <small
            id="connection-email-help"
            className={styles.fieldHelp}
            role="status"
          >
            {t(
              "If {email} may sign in to this server, a code is on its way. It works for 5 minutes.",
              { email: sign.sentTo },
            )}
          </small>
          <label htmlFor="connection-code">{t("Code from the email")}</label>
          <input
            ref={codeRef}
            id="connection-code"
            autoComplete="one-time-code"
            inputMode="numeric"
            autoCapitalize="none"
            spellCheck={false}
            value={sign.code}
            onChange={(event) => sign.setCode(event.target.value)}
            disabled={off}
          />
          <div className={styles.fieldHeading}>
            <button
              type="button"
              className={styles.usePage}
              disabled={off}
              onClick={() => void sign.resend()}
            >
              {t("Send a new code")}
            </button>
            <button
              type="button"
              className={styles.usePage}
              disabled={off}
              onClick={sign.change}
            >
              {t("Use another email")}
            </button>
          </div>
        </>
      )}
      {sign.problem ? (
        <small className={styles.validation} role="alert">
          {t(sign.problem)}
        </small>
      ) : null}
      <div className={styles.fieldHeading}>
        <button
          type="button"
          className={styles.usePage}
          disabled={disabled}
          onClick={onUseToken}
        >
          {t("Use an access token instead")}
        </button>
      </div>
    </div>
  );
}
