import { useEffect, useRef, useState } from "react";
import type { WorkMode } from "@octos-org/octoscode-client/protocol";
import { useUiText } from "../preferences/ui-text.tsx";
import { errorMessage } from "../../shared/errors.ts";
import styles from "./SampleWorkspaceButton.module.css";

export function SampleWorkspaceButton({
  mode,
  disabled,
  onOpen,
}: {
  mode: WorkMode;
  disabled: boolean;
  onOpen: (stillOnHome: () => boolean) => Promise<void>;
}) {
  const t = useUiText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return (
    <section className={styles.sample} aria-label={t("Sample workspace")}>
      <div>
        <strong>{t("Sample workspace")}</strong>
        <p>
          {mode === "chat"
            ? t(
                "Try meeting notes, an invoice and an expense sheet in a separate folder.",
              )
            : t("Explore a small Python ledger in a separate folder.")}{" "}
          {t("Delete the sample session to remove its files.")}
        </p>
      </div>
      <button
        type="button"
        disabled={disabled || busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await onOpen(() => mounted.current);
          } catch (cause) {
            if (mounted.current) setError(errorMessage(cause));
          } finally {
            if (mounted.current) setBusy(false);
          }
        }}
      >
        {busy
          ? t("Opening…")
          : mode === "chat"
            ? t("Try the meeting notes")
            : t("Explore the sample code")}
      </button>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
