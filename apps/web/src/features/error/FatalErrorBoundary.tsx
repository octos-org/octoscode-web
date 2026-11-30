import { buildSafeDiagnostic, CopyDiagnostics } from "./diagnostics.tsx";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { OctopusLogo } from "../../ui/OctopusLogo.tsx";
import { useUiText } from "../preferences/ui-text.tsx";

interface FatalErrorBoundaryProps {
  children: ReactNode;
}

interface FatalErrorBoundaryState {
  report: string | null;
}

export class FatalErrorBoundary extends Component<
  FatalErrorBoundaryProps,
  FatalErrorBoundaryState
> {
  override state: FatalErrorBoundaryState = { report: null };

  static getDerivedStateFromError(error: unknown): FatalErrorBoundaryState {
    return { report: buildSafeDiagnostic(error) };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo) {
    this.setState({
      report: buildSafeDiagnostic(error, info.componentStack ?? ""),
    });
  }

  override render() {
    return this.state.report ? (
      <FatalCrashScreen report={this.state.report} />
    ) : (
      this.props.children
    );
  }
}

export function FatalCrashScreen({ report }: { report: string }) {
  const t = useUiText();
  return (
    <main className="fatal-shell" role="alert">
      <section className="fatal-card">
        <OctopusLogo className="fatal-brand-logo" size={32} />
        <span className="eyebrow">{t("Octoscode Web stopped rendering")}</span>
        <h1>{t("Client view unavailable")}</h1>
        <p>
          {t(
            "The client could not recover this view. Closing its connection may have stopped running work. Octos keeps persisted history; unsent drafts and queued messages may be lost when you reload.",
          )}
        </p>
        <pre aria-label={t("Redacted crash diagnostics")}>{report}</pre>
        <div className="fatal-actions">
          <button
            className="button button-primary"
            type="button"
            onClick={() => window.location.reload()}
          >
            {t("Reload app")}
          </button>
          <CopyDiagnostics
            report={report}
            className="button button-secondary"
          />
        </div>
        <a href="https://github.com/octos-org/octoscode-web/issues/new">
          {t("Report this crash ↗")}
        </a>
      </section>
    </main>
  );
}
