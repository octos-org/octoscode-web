import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { MicrophoneIcon } from "../../ui/Icon.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import {
  phoneSpeechService,
  type DictationService,
  type Recognizer,
} from "./phone-speech.ts";
import styles from "./ComposerInput.module.css";

export function PhoneDictation({
  language,
  onText,
}: {
  language: string;
  onText(text: string): void;
}) {
  const t = useUiText();
  const description = useId();
  const [expanded, setExpanded] = useState(false);
  const [service, setService] = useState<DictationService | null>(null);
  const [phase, setPhase] = useState<
    "idle" | "starting" | "listening" | "finishing"
  >("idle");
  const [message, setMessage] = useState("");
  const active = useRef<Recognizer | null>(null);
  const pointer = useRef<number | null>(null);
  const append = useRef(onText);
  useLayoutEffect(() => {
    append.current = onText;
  }, [onText]);

  useEffect(() => {
    let current = true;
    void phoneSpeechService(language).then(
      (result) => {
        if (current) setService(result);
      },
      () => {
        if (current) setService(null);
      },
    );
    return () => {
      current = false;
    };
  }, [language]);

  function cancel() {
    const recognition = active.current;
    active.current = null;
    pointer.current = null;
    recognition?.abort();
    setPhase("idle");
  }

  useLayoutEffect(() => {
    const hide = () => {
      if (document.hidden) cancel();
    };
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("pagehide", cancel);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("pagehide", cancel);
      const recognition = active.current;
      active.current = null;
      recognition?.abort();
    };
  }, []);

  function start() {
    if (!service || active.current) return;
    setMessage("");
    let recognition: Recognizer;
    try {
      recognition = new service.Recognition();
      active.current = recognition;
      recognition.lang = language;
      recognition.continuous = true;
      if (service.local) recognition.processLocally = true;
      let transcript = "";
      recognition.onstart = () => {
        if (active.current === recognition) setPhase("listening");
      };
      recognition.onresult = (event) => {
        if (active.current !== recognition) return;
        transcript = Array.from(event.results)
          .filter((result) => result.isFinal)
          .map((result) => result[0]?.transcript.trim())
          .filter(Boolean)
          .join(language.startsWith("zh") ? "" : " ");
      };
      recognition.onend = () => {
        if (active.current !== recognition) return;
        active.current = null;
        setPhase("idle");
        if (transcript) append.current(transcript);
        else setMessage("No speech was recognized. Try again.");
      };
      recognition.onerror = ({ error }) => {
        if (active.current !== recognition) return;
        cancel();
        if (error === "no-speech")
          setMessage("No speech was recognized. Try again.");
        else if (error === "network")
          setMessage(
            "Your browser couldn't reach its speech service. You can type or hold to talk again later.",
          );
        else {
          setService(null);
          setMessage(
            error === "not-allowed"
              ? "Microphone access was denied. Check your browser permissions."
              : "Speech recognition is unavailable. You can still type your message.",
          );
        }
      };
      setPhase("starting");
      recognition.start();
    } catch {
      cancel();
      setService(null);
      setMessage(
        "Speech recognition is unavailable. You can still type your message.",
      );
    }
  }

  function finish() {
    const recognition = active.current;
    if (!recognition || phase === "finishing") return;
    // Releasing during a permission prompt must not start a recording later.
    if (phase === "starting") {
      cancel();
      return;
    }
    setPhase("finishing");
    recognition.stop();
  }

  if (!service && !message) return null;
  return (
    <>
      <button
        type="button"
        className={styles.dictationToggle}
        aria-label={t("Voice input")}
        title={t("Voice input")}
        aria-expanded={expanded}
        onClick={() => {
          if (expanded) {
            cancel();
            setMessage("");
          }
          setExpanded(!expanded);
        }}
      >
        <MicrophoneIcon size={18} />
      </button>
      {expanded && (
        <div className={styles.dictation}>
          {service && (
            <button
              type="button"
              aria-describedby={description}
              aria-pressed={phase === "listening" || phase === "starting"}
              onPointerDown={(event) => {
                if (!event.isPrimary || event.button !== 0 || active.current)
                  return;
                pointer.current = event.pointerId;
                event.currentTarget.setPointerCapture(event.pointerId);
                start();
              }}
              onPointerUp={(event) => {
                if (pointer.current !== event.pointerId) return;
                pointer.current = null;
                finish();
              }}
              onLostPointerCapture={(event) => {
                if (pointer.current === event.pointerId) cancel();
              }}
              onPointerCancel={cancel}
              onContextMenu={(event) => event.preventDefault()}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  cancel();
                  return;
                }
                if (event.key !== " " && event.key !== "Enter") return;
                event.preventDefault();
                if (!event.repeat) start();
              }}
              onKeyUp={(event) => {
                if (event.key === " " || event.key === "Enter") {
                  event.preventDefault();
                  finish();
                }
              }}
              onBlur={() => {
                if (active.current && phase !== "finishing") cancel();
              }}
              onClick={(event) => {
                // Assistive technologies can activate a button without a pointer or key event.
                if (event.detail === 0) {
                  if (active.current) finish();
                  else start();
                }
              }}
            >
              {t(
                phase === "starting"
                  ? "Starting microphone…"
                  : phase === "listening"
                    ? "Release to finish"
                    : phase === "finishing"
                      ? "Transcribing…"
                      : "Hold to talk",
              )}
            </button>
          )}
          {service && (
            <span id={description}>
              {service.local
                ? t("Audio stays on this device.")
                : t("Your browser may send audio to its speech service.")}
            </span>
          )}
          {message && <span role="status">{t(message)}</span>}
        </div>
      )}
    </>
  );
}
