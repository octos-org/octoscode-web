import { useEffect, useId, useRef, useState } from "react";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import type { ArchiveReply } from "./archive.worker.ts";
import type { ImportedChat } from "./chatgpt.ts";
import {
  filePicker,
  selectedFile,
  type ArchiveHandle,
  type ArchiveSelection,
} from "./file-selection.ts";
import styles from "./ArchiveSearch.module.css";

/** N90: the browser's own reader failed; the file is not to blame. */
const READER_FAILED =
  "This browser could not start reading the file. Reload the page, then choose it again.";
export function ArchiveSearch({
  selection,
  open,
  query,
}: {
  selection: ArchiveSelection;
  open: boolean;
  query: string;
}) {
  const { scope } = selection;
  const t = useUiText();
  const titleId = useId();
  const input = useRef<HTMLInputElement>(null);
  const active = useRef<Worker | null>(null);
  const pending = useRef<Worker | null>(null);
  const mounted = useRef(false);
  const hasSavedSelection = useRef(false);
  const [worker, setWorker] = useState<Worker | null>(null);
  const [permission, setPermission] = useState<ArchiveHandle | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [label, setLabel] = useState("");
  const [tabOnly, setTabOnly] = useState(false);
  const [skipped, setSkipped] = useState(0);
  const [results, setResults] = useState<Extract<
    ArchiveReply,
    { kind: "results" }
  > | null>(null);
  const [limit, setLimit] = useState(20);
  const [chat, setChat] = useState<ImportedChat | null>(null);
  const [visibleMessages, setVisibleMessages] = useState(100);
  const picker = filePicker();

  async function load(file: File, handle?: ArchiveHandle, remember = false) {
    if (!mounted.current) return;
    setBusy(true);
    setError("");
    let next: Worker;
    try {
      next = new Worker(new URL("./archive.worker.ts", import.meta.url), {
        type: "module",
      });
    } catch {
      setError(READER_FAILED);
      setBusy(false);
      return;
    }
    pending.current?.terminate();
    pending.current = next;
    const fail = (reason: string) => {
      if (pending.current !== next) return;
      next.terminate();
      pending.current = null;
      setError(reason);
      setBusy(false);
    };
    next.onerror = () => fail(READER_FAILED);
    next.onmessage = async ({ data }: MessageEvent<ArchiveReply>) => {
      if (data.kind === "error") {
        fail(
          data.cause === "size"
            ? "Choose a conversation JSON file up to 64 MiB."
            : "This file contains no supported ChatGPT conversation data.",
        );
      } else if (data.kind === "loaded") {
        if (pending.current !== next) return;
        let remembered = Boolean(handle);
        if (handle && remember) {
          try {
            await selectedFile(scope, handle);
            hasSavedSelection.current = true;
          } catch {
            if (hasSavedSelection.current) {
              fail(
                "Could not replace the saved selection. Your previous file is still selected.",
              );
              return;
            }
            remembered = false;
          }
        }
        if (!mounted.current || pending.current !== next) return;
        active.current?.terminate();
        active.current = next;
        pending.current = null;
        setWorker(next);
        setResults(null);
        setLimit(20);
        setChat(null);
        setLabel(file.name);
        setSkipped(data.skipped);
        setPermission(null);
        selection.tabFile = remembered ? null : file;
        setTabOnly(!remembered);
        setBusy(false);
      } else if (active.current === next) {
        if (data.kind === "results") setResults(data);
        else {
          setVisibleMessages(100);
          setChat(data.chat);
        }
      }
    };
    next.postMessage({ kind: "load", file });
  }

  useEffect(() => {
    let live = true;
    mounted.current = true;
    void (async () => {
      try {
        if (selection.tabFile) {
          await load(selection.tabFile);
          return;
        }
        const handle = filePicker() && (await selectedFile(scope));
        if (!live) return;
        if (handle) {
          hasSavedSelection.current = true;
          setPermission(handle);
          if ((await handle.queryPermission()) === "granted") {
            const file = await handle.getFile();
            if (live) await load(file, handle);
            return;
          }
        }
      } catch {
        if (live)
          setError(
            "Saved file selection is unavailable. Choose the file again.",
          );
      }
      if (live) setBusy(false);
    })();
    return () => {
      live = false;
      mounted.current = false;
      pending.current?.terminate();
      active.current?.terminate();
      pending.current = active.current = null;
    };
  }, [scope, selection]);

  useEffect(() => {
    if (open) worker?.postMessage({ kind: "search", query, limit });
  }, [open, worker, query, limit]);

  async function choose(reopen?: ArchiveHandle) {
    if (!reopen && !picker) {
      input.current?.click();
      return;
    }
    setBusy(true);
    setError("");
    try {
      const handle =
        reopen ??
        (
          await picker!({
            types: [
              {
                description: "ChatGPT JSON",
                accept: { "application/json": [".json"] },
              },
            ],
          })
        )[0];
      if (
        !handle ||
        (reopen && (await handle.requestPermission()) !== "granted")
      )
        throw new Error("permission");
      await load(await handle.getFile(), handle, !reopen);
    } catch (cause) {
      if (!mounted.current) return;
      if (cause instanceof Error && cause.message === "permission")
        setError(
          "This browser did not allow reading the saved file. Choose it again.",
        );
      else if (!(cause instanceof DOMException && cause.name === "AbortError"))
        setError("Could not read this file. Choose it again.");
      setBusy(false);
    }
  }

  async function forget() {
    setBusy(true);
    try {
      if (hasSavedSelection.current) await selectedFile(scope, null);
      selection.tabFile = null;
      hasSavedSelection.current = false;
      if (!mounted.current) return;
      active.current?.terminate();
      active.current = null;
      setWorker(null);
      setResults(null);
      setPermission(null);
      setChat(null);
      setLabel("");
      setError("");
    } catch {
      setError("Could not forget the saved selection. Try again.");
    } finally {
      if (mounted.current) setBusy(false);
    }
  }

  if (!open) return null;
  const matches = results?.query === query ? results : null;
  return (
    <section className={styles.collection} aria-label={t("Imported history")}>
      <h3>{t("Imported history")}</h3>
      <p>
        {label
          ? t("Read-only · {file}", { file: label })
          : t(
              "Choose an extracted ChatGPT conversations.json file. Its contents stay on this device.",
            )}
      </p>
      {(!picker || (label && tabOnly)) && (
        <p>{t("Choose the file again after reloading this page.")}</p>
      )}
      <input
        hidden
        ref={input}
        type="file"
        accept=".json,application/json"
        aria-label={t("ChatGPT export file")}
        onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          if (file) void load(file);
        }}
      />
      <div className={styles.actions}>
        {permission && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void choose(permission)}
          >
            {t("Reopen saved file")}
          </button>
        )}
        <button type="button" disabled={busy} onClick={() => void choose()}>
          {t(
            label || permission
              ? "Choose another file"
              : "Import ChatGPT history",
          )}
        </button>
        {(label || permission) && (
          <button type="button" disabled={busy} onClick={() => void forget()}>
            {t("Forget file")}
          </button>
        )}
      </div>
      {busy && <p role="status">{t("Reading local file…")}</p>}
      {error && <p role="alert">{t(error)}</p>}
      {label && skipped > 0 && (
        <p>
          {t("Skipped {count} unsupported conversations.", { count: skipped })}
        </p>
      )}
      {matches &&
        (matches.count ? (
          <>
            <ul>
              {matches.rows.map((row) => (
                <li key={row.id}>
                  <button
                    type="button"
                    onClick={() =>
                      worker?.postMessage({ kind: "open", id: row.id })
                    }
                  >
                    {row.title || t("Untitled conversation")}
                  </button>
                </li>
              ))}
            </ul>
            {matches.count > matches.rows.length && (
              <button type="button" onClick={() => setLimit(limit + 20)}>
                {t("Show more")}
              </button>
            )}
          </>
        ) : (
          <p>
            {t(
              query
                ? "No imported conversations match."
                : "No conversations in this file.",
            )}
          </p>
        ))}
      {chat && (
        <ModalSurface
          labelledBy={titleId}
          backdropClassName={styles.backdrop!}
          dialogClassName={styles.reader!}
          onEscape={() => setChat(null)}
          closeOnBackdrop
        >
          <header>
            <h2 id={titleId}>{chat.title || t("Untitled conversation")}</h2>
            <button type="button" onClick={() => setChat(null)}>
              {t("Close")}
            </button>
          </header>
          <p>{t("Imported history · Read only")}</p>
          {chat.messages.slice(0, visibleMessages).map((message, i) => (
            <article key={i}>
              <h3>{t(message.role === "user" ? "User" : "Assistant")}</h3>
              {message.text && <p>{message.text}</p>}
              {message.attachment && <small>{t("Attachment omitted")}</small>}
            </article>
          ))}
          {visibleMessages < chat.messages.length && (
            <button
              type="button"
              onClick={() => setVisibleMessages(visibleMessages + 100)}
            >
              {t("Show more")}
            </button>
          )}
        </ModalSurface>
      )}
    </section>
  );
}
