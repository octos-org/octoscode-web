import { useEffect, useState } from "react";
import { errorMessage } from "../../shared/errors.ts";
import { useUiText } from "../preferences/ui-text.tsx";
import { sandboxDocument } from "./sandbox-document.ts";
import {
  prepareInteractiveSandboxHtml,
  sanitizeSandboxHtml,
  sanitizeSandboxMarkup,
} from "./sandbox-markup.ts";
import styles from "./ArtifactPreview.module.css";
import { ErrorNotice } from "../error/ErrorNotice.tsx";

interface PreparedSandbox {
  staticDoc: string;
  interactiveDoc: string | null;
}

export function SandboxPreview({
  blob,
  name,
  svg,
  interactive: controlledInteractive,
  onInteractiveChange,
  fullScreen = false,
}: {
  blob: Blob;
  name: string;
  svg: boolean;
  interactive?: boolean | undefined;
  onInteractiveChange?: ((value: boolean) => void) | undefined;
  fullScreen?: boolean | undefined;
}) {
  const t = useUiText();
  const [prepared, setPrepared] = useState<PreparedSandbox>();
  const [uncontrolledInteractive, setUncontrolledInteractive] = useState(false);
  const interactive = controlledInteractive ?? uncontrolledInteractive;
  const setInteractive = (next: boolean) => {
    if (onInteractiveChange) onInteractiveChange(next);
    else setUncontrolledInteractive(next);
  };
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    setPrepared(undefined);
    if (!onInteractiveChange) setUncontrolledInteractive(false);
    setError(null);
    void blob
      .text()
      .then((source) => {
        if (!current) return;
        if (svg) {
          setPrepared({
            staticDoc: sandboxDocument(sanitizeSandboxMarkup(source, "svg")),
            interactiveDoc: null,
          });
          return;
        }
        const { body, styles: css, hasScripts } = sanitizeSandboxHtml(source);
        setPrepared({
          staticDoc: sandboxDocument(body, css),
          interactiveDoc: hasScripts
            ? prepareInteractiveSandboxHtml(source)
            : null,
        });
      })
      .catch((reason: unknown) => {
        if (current) setError(errorMessage(reason));
      });
    return () => {
      current = false;
    };
  }, [blob, svg]);
  if (error) {
    return (
      <div className={styles.message}>
        <ErrorNotice
          compact
          title={t("This preview could not be shown.")}
          next={t("Download the file to open it elsewhere.")}
          error={error}
        />
      </div>
    );
  }
  if (!prepared) {
    return (
      <div className={styles.message} role="status">
        {t("Loading preview…")}
      </div>
    );
  }
  const activeInteractive = interactive && prepared.interactiveDoc !== null;
  return (
    <div
      className={
        fullScreen
          ? `${styles.sandboxWrap} ${styles.sandboxWrapFullScreen}`
          : styles.sandboxWrap
      }
    >
      {prepared.interactiveDoc ? (
        <div className={styles.sandboxBar}>
          <span>
            {activeInteractive
              ? t("Interactive sandbox (offline)")
              : t("Static preview (scripts disabled)")}
          </span>
          <button
            type="button"
            onClick={() => setInteractive(!interactive)}
          >
            {activeInteractive
              ? t("Switch to static preview")
              : t("Enable interactive mode")}
          </button>
        </div>
      ) : null}
      <iframe
        key={activeInteractive ? "interactive" : "static"}
        className={styles.sandbox}
        title={t("Sandboxed preview of {name}", { name })}
        srcDoc={
          activeInteractive ? prepared.interactiveDoc! : prepared.staticDoc
        }
        sandbox={activeInteractive ? "allow-scripts" : ""}
        referrerPolicy="no-referrer"
      />
    </div>
  );
}
