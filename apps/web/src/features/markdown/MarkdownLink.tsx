import {
  lazy,
  Suspense,
  useContext,
  useId,
  useState,
  type ReactNode,
} from "react";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { AttachmentAccessContext } from "../timeline/attachment-access.ts";

const FilePreview = lazy(() =>
  import("../side-panel/SentFilePreview.tsx").then((module) => ({
    default: module.SentFilePreview,
  })),
);

function linkTarget(href: string) {
  if (!href || href.startsWith("#") || href.startsWith("?")) return null;
  try {
    let path = href.split(/[?#]/, 1)[0]!;
    const drivePath = /^[a-z]:[\\/]/i.test(path);
    if (
      !drivePath &&
      (/^[a-z][\w+.-]*:/i.test(href) || href.startsWith("//"))
    ) {
      const url = new URL(href.startsWith("//") ? "https:" + href : href);
      if (url.protocol === "http:" || url.protocol === "https:") {
        return { href: url.href, destination: url.host };
      }
      if (url.protocol === "mailto:") {
        return {
          href: url.href,
          destination: decodeURIComponent(url.pathname),
        };
      }
      if (url.protocol !== "file:" || url.hostname) return null;
      path = url.pathname.replace(/^\/([a-z]:\/)/i, "$1");
    }
    path = decodeURIComponent(path).replace(/^(\.\/)+/, "");
    if (
      !path ||
      path.endsWith("/") ||
      /\p{Cc}/u.test(path) ||
      /^[\\/]{2}/.test(path)
    )
      return null;
    return { path };
  } catch {
    return null;
  }
}

export function MarkdownLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  const target = linkTarget(href);
  const id = useId();
  if (target?.href) {
    return (
      <>
        <a
          href={target.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-describedby={id}
        >
          {children}
        </a>{" "}
        <bdi id={id} dir="ltr" className="md-link-destination">
          ({target.destination})
        </bdi>
      </>
    );
  }
  return target?.path ? (
    <WorkspaceLink path={target.path}>{children}</WorkspaceLink>
  ) : (
    <>{children}</>
  );
}

function WorkspaceLink({
  path,
  children,
}: {
  path: string;
  children: ReactNode;
}) {
  const access = useContext(AttachmentAccessContext);
  const [open, setOpen] = useState(false);
  const title = useId();
  const t = useUiText();
  if (!access?.previewAvailable || !access.workspacePathAvailable?.(path))
    return <>{children}</>;
  return (
    <>
      <button
        type="button"
        className="md-workspace-link"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {children}
      </button>
      {open && (
        <ModalSurface
          backdropClassName="review-backdrop"
          dialogClassName="md-file-dialog"
          labelledBy={title}
          onEscape={() => setOpen(false)}
          closeOnBackdrop
        >
          <header className="review-header">
            <h2 id={title}>{path}</h2>
            <button type="button" onClick={() => setOpen(false)}>
              {t("Close")}
            </button>
          </header>
          <Suspense fallback={<p role="status">{t("Loading…")}</p>}>
            <FilePreview reference={path} access={access} workspaceFile />
          </Suspense>
        </ModalSurface>
      )}
    </>
  );
}
