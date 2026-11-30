import {
  Component,
  Suspense,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import styles from "./SurfaceBoundary.module.css";
import settingsShell from "../../ui/SettingsSurface.module.css";
import { useUiText } from "../preferences/ui-text.tsx";
import { buildSafeDiagnostic, CopyDiagnostics } from "./diagnostics.tsx";
import { servedBuildChanged } from "./served-build.ts";

interface SurfaceBoundaryProps {
  children: ReactNode;
  /** Omit to preserve an ancestor's Suspense fallback. */
  fallback?: ReactNode;
  /** Keep the failed surface within its original layout slot. */
  inlineErrorClassName?: string | undefined;
  name?: string;
  loadingSize?: "settings";
  onDismiss?: (() => void) | undefined;
  actions?: ReactNode;
}

/** A failed view must not unmount the session owner above this boundary. */
export class SurfaceBoundary extends Component<
  SurfaceBoundaryProps,
  { report: string | null }
> {
  override state = { report: null as string | null };

  static getDerivedStateFromError(error: unknown) {
    return { report: buildSafeDiagnostic(error) };
  }

  override render() {
    if (this.state.report !== null) {
      return (
        <UnavailableSurface
          {...this.props}
          report={this.state.report}
          onRetry={() => this.setState({ report: null })}
        />
      );
    }
    if (this.props.fallback === undefined) return this.props.children;
    return (
      <Suspense
        fallback={
          this.props.onDismiss ? (
            <UnavailableSurface {...this.props} loading />
          ) : (
            this.props.fallback
          )
        }
      >
        {this.props.children}
      </Suspense>
    );
  }
}

function UnavailableSurface({
  name = "View",
  onDismiss,
  actions,
  fallback,
  loading = false,
  loadingSize,
  inlineErrorClassName,
  report,
  onRetry,
}: SurfaceBoundaryProps & {
  loading?: boolean;
  report?: string;
  onRetry?: () => void;
}) {
  const t = useUiText();
  const settingsLoading = loading && loadingSize === "settings";
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  // After a deployment this window's chunks are gone; say so, not "failed".
  const [updated, setUpdated] = useState(false);
  useEffect(() => {
    if (loading) return;
    let current = true;
    void servedBuildChanged().then(
      (changed) => current && setUpdated(changed),
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [loading]);
  const content = (
    <>
      <h2 id={titleId}>
        {loading
          ? t("Loading {name}…", { name: t(name).toLowerCase() })
          : t("{name} unavailable", { name: t(name) })}
      </h2>
      {loading ? (
        fallback
      ) : (
        <div role="alert">
          <p>
            {updated
              ? t(
                  "Octoscode was updated on the server, so this window can no longer load this view. Reload to use the new version.",
                )
              : t(
                  "Something went wrong in this view. Try opening it again here.",
                )}
          </p>
          <details>
            <summary>{t("Redacted crash diagnostics")}</summary>
            <pre className={styles.report} tabIndex={0}>
              {report}
            </pre>
          </details>
          <p>
            {t(
              "Reloading keeps the drafts and waiting messages this browser saved; queued messages are lost.",
            )}
          </p>
        </div>
      )}
      <div className={styles.actions}>
        {onDismiss ? (
          <button ref={closeRef} type="button" onClick={onDismiss}>
            {loading ? t("Cancel") : t("Close")}
          </button>
        ) : null}
        {!loading ? (
          <>
            <button type="button" onClick={onRetry}>
              {t("Retry")}
            </button>
            {report !== undefined && <CopyDiagnostics report={report} />}
            {actions}
            <button type="button" onClick={() => window.location.reload()}>
              {t("Reload app")}
            </button>
          </>
        ) : null}
      </div>
    </>
  );
  const inline = (
    <section className={styles.panel} aria-labelledby={titleId}>
      {content}
    </section>
  );
  if (!loading && inlineErrorClassName)
    return <div className={inlineErrorClassName}>{inline}</div>;
  return onDismiss ? (
    <ModalSurface
      backdropClassName={
        settingsLoading ? settingsShell.overlay! : styles.backdrop!
      }
      dialogClassName={
        settingsLoading
          ? `${settingsShell.frame} ${styles.settingsPanel}`
          : styles.panel!
      }
      labelledBy={titleId}
      initialFocusRef={closeRef}
      onEscape={onDismiss}
      closeOnBackdrop
    >
      {content}
    </ModalSurface>
  ) : (
    inline
  );
}
