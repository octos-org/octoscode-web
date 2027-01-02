import { Suspense, lazy, useId } from "react";
import { CloseButton } from "../../ui/CloseButton.tsx";
import { BookOpenIcon } from "../../ui/Icon.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import type { AttachmentAccess } from "../timeline/attachment-access.ts";
import type { NotebookController } from "./use-notebook.ts";
import styles from "./NotebookSourcesRail.module.css";

const SourcesTab = lazy(() =>
  import("./SourcesTab.tsx").then(({ SourcesTab }) => ({
    default: SourcesTab,
  })),
);

interface NotebookSourcesRailProps {
  notebook: NotebookController;
  access: AttachmentAccess | null;
  onOpenWorkspaceFile?: ((path: string) => void) | undefined;
  onCollapse: () => void;
  className?: string | undefined;
}

/**
 * Dedicated left-hand Sources rail in 3-pane desktop Notebook Workspace
 * (`Sources` left | `Grounded Chat + Notebook Guide` center | `Studio & Notes` right).
 */
export function NotebookSourcesRail({
  notebook,
  access,
  onOpenWorkspaceFile,
  onCollapse,
  className,
}: NotebookSourcesRailProps) {
  const t = useUiText();
  const headingId = useId();
  return (
    <aside
      className={`${styles.rail} ${className ?? ""}`}
      aria-labelledby={headingId}
    >
      <header className={styles.header}>
        <div className={styles.titleGroup}>
          <BookOpenIcon size={15} className={styles.icon} />
          <h2 id={headingId} className={styles.title}>
            {t("Sources")}
          </h2>
          <span className={styles.count}>
            {notebook.selectedSourceIds.length}/{notebook.sources.length}
          </span>
        </div>
        <CloseButton label={t("Collapse sources rail")} onClick={onCollapse} />
      </header>
      <div className={styles.body} tabIndex={0}>
        <Suspense fallback={null}>
          <SourcesTab
            notebook={notebook}
            access={access}
            onOpenWorkspaceFile={onOpenWorkspaceFile}
          />
        </Suspense>
      </div>
    </aside>
  );
}
