import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import type { WorkspaceTreeListResult } from "@octos-org/octoscode-client/session-files";
import { FileIcon } from "../../ui/Icon.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { mentionAtCaret } from "./file-mentions.ts";
import styles from "./ComposerInput.module.css";

export interface MentionTree {
  list(prefix: string, cursor?: string): Promise<WorkspaceTreeListResult>;
}

const searchNotes = {
  loading: "Searching workspace files…",
  unavailable: "Workspace file search is unavailable.",
  error: "Couldn’t list workspace files.",
  ready: "",
};

interface SearchPage {
  owner: MentionTree;
  paths: string[];
  state: keyof typeof searchNotes;
  more?: () => void;
}

// Walk only directories and page cursors the opened Session returned. Bound
// each batch so typing @ in a large repository cannot crawl it unattended.
function useFileSearch(tree: MentionTree | null) {
  const [page, setPage] = useState<SearchPage | null>(null);
  useEffect(() => {
    if (!tree) {
      setPage(null);
      return;
    }
    const owner = tree;
    let active = true;
    const folders = [""];
    const seen = new Set(folders);
    const files = new Set<string>();
    let folderIndex = 0;
    let cursor: string | undefined;
    async function load() {
      setPage({ owner, paths: [...files], state: "loading" });
      try {
        for (let n = 0; n < 8 && folderIndex < folders.length; n++) {
          const result = await owner.list(folders[folderIndex]!, cursor);
          if (!active) return;
          if (!result.supported) {
            setPage({
              owner,
              paths: [],
              state: "unavailable",
            });
            return;
          }
          for (const entry of result.page.entries) {
            if (entry.kind === "file") files.add(entry.path);
            else if (!seen.has(entry.path)) {
              seen.add(entry.path);
              folders.push(entry.path);
            }
          }
          cursor = result.page.nextCursor ?? undefined;
          if (!cursor) folderIndex++;
          if (n === 0 && files.size)
            setPage({
              owner,
              paths: [...files],
              state: "loading",
            });
        }
        setPage({
          owner,
          paths: [...files],
          state: "ready",
          ...(folderIndex < folders.length ? { more: load } : {}),
        });
      } catch {
        if (active)
          setPage({
            owner,
            paths: [...files],
            state: "error",
            more: load,
          });
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [tree]);
  return tree && page?.owner === tree ? page : null;
}

export function useFileMentions(
  tree: MentionTree | null,
  value: string,
  replace: (value: string, caret: number) => void,
) {
  // A native select event can follow a handled key without moving the caret.
  // It must not reset the highlighted row or reopen a dismissed list.
  const lastInput = useRef<{
    tree: MentionTree;
    text: string;
    start: number;
    end: number;
  } | null>(null);
  const [edit, setEdit] = useState<{
    owner: MentionTree;
    value: string;
    token: NonNullable<ReturnType<typeof mentionAtCaret>>;
  } | null>(null);
  const token =
    edit?.owner === tree && edit.value === value ? edit.token : null;
  const picker = useFileOptions(
    tree,
    token?.query ?? null,
    (path) => {
      if (!token) return;
      const tail = value.slice(token.end);
      const insert = fileReference(path) + (tail ? "" : " ");
      const next = value.slice(0, token.start) + insert + tail;
      setEdit(null);
      replace(next, token.start + insert.length);
    },
    () => setEdit(null),
  );
  return {
    ...picker,
    active: Boolean(token),
    update(input: HTMLTextAreaElement) {
      if (!tree) return;
      const { value: text, selectionStart: start, selectionEnd: end } = input;
      const last = lastInput.current;
      if (
        last?.tree === tree &&
        last.text === text &&
        last.start === start &&
        last.end === end
      )
        return;
      lastInput.current = { tree, text, start, end };
      const found = mentionAtCaret(text, start, end);
      setEdit(found ? { owner: tree, value: text, token: found } : null);
      picker.resetIndex();
    },
    dismiss() {
      lastInput.current = null;
      setEdit(null);
    },
  };
}

function fileReference(path: string) {
  return "@" + JSON.stringify(path);
}

function useFileOptions(
  tree: MentionTree | null,
  query: string | null,
  onPick: (path: string) => void,
  dismiss: () => void,
) {
  const t = useUiText();
  const listId = useId();
  const page = useFileSearch(query === null ? null : tree);
  const [index, setIndex] = useState(0);
  const selected = useRef<HTMLButtonElement>(null);
  const matches =
    query !== null && page
      ? page.paths.filter((path) =>
          path.toLowerCase().includes(query.toLowerCase()),
        )
      : [];
  const paths = matches.slice(0, 30);
  const count = paths.length + (page?.more ? 1 : 0);
  const current = Math.min(index, count - 1);
  useEffect(() => {
    selected.current?.scrollIntoView({ block: "nearest" });
  }, [current, query]);
  function choose(i: number) {
    const path = paths[i];
    if (path === undefined) {
      page?.more?.();
      return;
    }
    onPick(path);
  }
  const status =
    searchNotes[page?.state ?? "loading"] ||
    (matches.length > paths.length
      ? "Showing the first 30 matches. Type more to narrow the list."
      : !paths.length
        ? page?.more
          ? "No matching files in the folders searched."
          : "No matching files."
        : "");
  return {
    resetIndex: () => setIndex(0),
    listId,
    selectedId:
      query !== null && current >= 0 ? listId + "-" + current : undefined,
    keyDown(event: KeyboardEvent<HTMLElement>) {
      if (
        query === null ||
        event.altKey ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey
      )
        return false;
      if (event.key === "Escape") dismiss();
      else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        if (count)
          setIndex(
            (current + (event.key === "ArrowDown" ? 1 : -1) + count) % count,
          );
      } else if ((event.key === "Enter" || event.key === "Tab") && current >= 0)
        choose(current);
      // Wait for the first result instead of sending an unfinished path.
      else if (event.key !== "Enter" || (page && page.state !== "loading"))
        return false;
      event.preventDefault();
      return true;
    },
    menu: query !== null && (
      <div className={"command-palette " + styles.filePicker}>
        {status && <p role="status">{t(status)}</p>}
        <div id={listId} role="listbox" aria-label={t("Workspace files")}>
          {Array.from({ length: count }, (_, i) => (
            <button
              key={paths[i] === undefined ? "more" : "file:" + paths[i]}
              ref={i === current ? selected : undefined}
              id={listId + "-" + i}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={i === current}
              className={i === current ? "is-selected" : undefined}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(i)}
            >
              {paths[i] !== undefined ? (
                <>
                  <FileIcon size={16} />
                  <span>{paths[i]}</span>
                </>
              ) : (
                t(page?.state === "error" ? "Try again" : "Search more folders")
              )}
            </button>
          ))}
        </div>
      </div>
    ),
  };
}

export function WorkspaceReferencePicker({
  tree,
  fileName,
  onPick,
  onCancel,
}: {
  tree: MentionTree;
  fileName: string;
  onPick: (reference: string) => void;
  onCancel: () => void;
}) {
  const t = useUiText();
  const [query, setQuery] = useState<string | null>(null);
  function close() {
    setQuery(null);
    onCancel();
  }
  const picker = useFileOptions(
    tree,
    query,
    (path) => onPick(fileReference(path)),
    close,
  );
  if (query === null)
    return (
      <button
        type="button"
        className={`button button-sm ${styles.chooseWorkspace}`}
        onClick={() => setQuery(fileName)}
      >
        {t("Choose from current workspace")}
      </button>
    );
  return (
    <div className={styles.workspaceSearch}>
      <input
        autoFocus
        type="text"
        role="combobox"
        aria-expanded="true"
        aria-label={t("Search workspace files")}
        aria-controls={picker.listId}
        aria-autocomplete="list"
        aria-activedescendant={picker.selectedId}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          picker.resetIndex();
        }}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing || event.keyCode === 229) return;
          if (event.key !== "Tab") picker.keyDown(event);
          if (event.key === "Enter") event.preventDefault();
        }}
      />
      <button type="button" className="button button-sm" onClick={close}>
        {t("Cancel")}
      </button>
      {picker.menu}
    </div>
  );
}
