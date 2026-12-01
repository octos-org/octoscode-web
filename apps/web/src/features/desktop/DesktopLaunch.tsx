import {
  type RefObject,
  lazy,
  Suspense,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { CloseButton } from "../../ui/CloseButton.tsx";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./DesktopPreview.module.css";

const ArtifactPreview = lazy(() =>
  import("../artifact-preview/ArtifactPreview.tsx").then((m) => ({
    default: m.ArtifactPreview,
  })),
);
type Handles = readonly FileSystemFileHandle[];
const launches: Handles[] = [];
const changes = new EventTarget();
function subscribe(listener: () => void) {
  changes.addEventListener("change", listener);
  return () => changes.removeEventListener("change", listener);
}
function finishLaunch(handles: Handles) {
  if (launches[0] === handles) launches.shift();
  changes.dispatchEvent(new Event("change"));
}
const queue = (
  window as Window & {
    launchQueue?: {
      setConsumer(consumer: (launch: { files?: Handles }) => void): void;
    };
  }
).launchQueue;
queue?.setConsumer(({ files }) => {
  const handles = files?.filter(
    (h) => h.kind === "file" && /\.(md|csv|txt)$/i.test(h.name),
  );
  if (handles?.length) {
    launches.push(handles);
    changes.dispatchEvent(new Event("change"));
  }
});

export function DesktopLaunch({
  ready,
  canStart,
  matchesSession,
  onWorkspaceCreated,
  createSession,
  openSearch,
  openSettings,
}: {
  ready: boolean;
  canStart: boolean;
  matchesSession: (id: string) => boolean;
  onWorkspaceCreated: RefObject<((id: string) => void) | null>;
  createSession: () => Promise<string | undefined>;
  openSearch: () => void;
  openSettings: () => void;
}) {
  const t = useUiText();
  const titleId = useId();
  const handles = useSyncExternalStore(subscribe, () => launches[0]);
  const [preview, setPreview] = useState<{
    sessionId: string;
    handles: Handles;
  } | null>(null);
  const [failed, setFailed] = useState(false);
  const [index, setIndex] = useState(0);
  const starting = useRef(false);
  useEffect(() => {
    if (!ready) return;
    const url = new URL(location.href);
    const action = url.searchParams.get("desktop");
    if (action !== "settings" && action !== "search" && action !== "files")
      return;
    url.searchParams.delete("desktop");
    history.replaceState(history.state, "", url);
    if (action === "settings") openSettings();
    if (action === "search") openSearch();
  }, [ready, openSearch, openSettings]);
  useEffect(() => {
    if (
      !handles ||
      !ready ||
      !canStart ||
      preview ||
      failed ||
      starting.current
    )
      return;
    starting.current = true;
    void createSession()
      .then((id) => {
        if (id) {
          setPreview({ sessionId: id, handles });
          setIndex(0);
          finishLaunch(handles);
        } else setFailed(true);
      })
      .catch(() => setFailed(true))
      .finally(() => {
        starting.current = false;
      });
  }, [handles, ready, canStart, preview, failed, createSession]);
  // With no workspace yet, let the user's ordinary folder picker create
  // the first session and use its confirmed identity for this pending file.
  useEffect(() => {
    if (!handles || preview) return;
    onWorkspaceCreated.current = (id) => {
      if (starting.current) return;
      setPreview({ sessionId: id, handles });
      setIndex(0);
      setFailed(false);
      finishLaunch(handles);
    };
    return () => {
      onWorkspaceCreated.current = null;
    };
  }, [onWorkspaceCreated, handles, preview]);
  const selected =
    preview && matchesSession(preview.sessionId)
      ? preview.handles[index]
      : undefined;
  const unavailable =
    ready &&
    ((preview && !selected) ||
      (handles && !preview && !starting.current && (failed || !canStart)));
  if (!selected && !unavailable) return null;
  const close = () => {
    if (!preview && handles) finishLaunch(handles);
    setPreview(null);
    setFailed(false);
  };
  if (unavailable)
    return (
      <aside className={styles.pending} role="status">
        <span>
          {t(
            "Choose a workspace or finish server setup to preview these files in a new session.",
          )}
        </span>
        {canStart && (
          <button
            type="button"
            onClick={() => {
              if (preview) {
                launches.unshift(preview.handles);
                setPreview(null);
                changes.dispatchEvent(new Event("change"));
              }
              setFailed(false);
            }}
          >
            {t("Retry")}
          </button>
        )}
        <button type="button" onClick={close}>
          {t("Dismiss")}
        </button>
      </aside>
    );
  if (!selected || !preview) return null;
  return (
    <ModalSurface
      backdropClassName={styles.backdrop!}
      dialogClassName={styles.preview!}
      labelledBy={titleId}
      onEscape={close}
      closeOnBackdrop
    >
      <header>
        <h2 id={titleId}>{t("File preview")}</h2>
        <CloseButton label={t("Close preview")} onClick={close} />
      </header>
      <>
        {preview.handles.length > 1 && (
          <select
            aria-label={t("File to preview")}
            value={index}
            onChange={(event) => setIndex(Number(event.target.value))}
          >
            {preview.handles.map((handle, i) => (
              <option key={i} value={i}>
                {handle.name}
              </option>
            ))}
          </select>
        )}
        <Suspense fallback={null}>
          <ArtifactPreview
            key={index}
            name={selected.name}
            loadBlob={() => selected.getFile()}
          />
        </Suspense>
      </>
    </ModalSurface>
  );
}
