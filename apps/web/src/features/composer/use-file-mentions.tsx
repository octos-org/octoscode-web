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
  const t = useUiText();
  const listId = useId();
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
  const page = useFileSearch(token ? tree : null);
  const [index, setIndex] = useState(0);
  const selected = useRef<HTMLButtonElement>(null);
  const matches =
    token && page
      ? page.paths.filter((path) =>
          path.toLowerCase().includes(token.query.toLowerCase()),
        )
      : [];
  const paths = matches.slice(0, 30);
  const count = paths.length + (page?.more ? 1 : 0);
  const current = Math.min(index, count - 1);
  useEffect(() => {
    selected.current?.scrollIntoView({ block: "nearest" });
  }, [current, token?.query]);
  function choose(i: number) {
    if (!token) return;
    const path = paths[i];
    if (path === undefined) {
      page?.more?.();
      return;
    }
    const tail = value.slice(token.end);
    const insert = "@" + JSON.stringify(path) + (tail ? "" : " ");
    const next = value.slice(0, token.start) + insert + tail;
    setEdit(null);
    replace(next, token.start + insert.length);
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
    active: Boolean(token),
    listId,
    selectedId: token && current >= 0 ? listId + "-" + current : undefined,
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
      setIndex(0);
    },
    dismiss() {
      lastInput.current = null;
      setEdit(null);
    },
    keyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
      if (
        !token ||
        event.altKey ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey
      )
        return false;
      if (event.key === "Escape") setEdit(null);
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
    menu: token && (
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
