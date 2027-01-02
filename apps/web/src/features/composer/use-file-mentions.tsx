import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import type { WorkspaceTreePage } from "@octos-org/octospace-client/session-files";
import type { InstalledSkill } from "@octos-org/octospace-client/skills";
import { FileIcon, SparkIcon } from "../../ui/Icon.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import {
  classifySkillFeature,
  SKILL_FEATURES,
} from "../discovery/skill-categories.ts";
import { mentionAtCaret } from "./file-mentions.ts";
import styles from "./ComposerInput.module.css";

export interface MentionTree {
  list(prefix: string, cursor?: string): Promise<WorkspaceTreePage>;
}

const searchNotes = {
  loading: "Searching workspace files…",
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
          for (const entry of result.entries) {
            if (entry.kind === "file") files.add(entry.path);
            else if (!seen.has(entry.path)) {
              seen.add(entry.path);
              folders.push(entry.path);
            }
          }
          cursor = result.nextCursor ?? undefined;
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

type MentionChoice =
  | { kind: "skill"; skill: InstalledSkill; featureLabel: string }
  | { kind: "file"; path: string }
  | { kind: "more" };

export function useFileMentions(
  tree: MentionTree | null,
  skills: readonly InstalledSkill[] | null | undefined,
  value: string,
  replace: (value: string, caret: number) => void,
) {
  const availableSkills = skills ?? [];
  const enabled = Boolean(tree) || availableSkills.length > 0;
  // A native select event can follow a handled key without moving the caret.
  // It must not reset the highlighted row or reopen a dismissed list.
  const lastInput = useRef<{
    tree: MentionTree | null;
    text: string;
    start: number;
    end: number;
  } | null>(null);
  const [edit, setEdit] = useState<{
    owner: MentionTree | null;
    value: string;
    token: NonNullable<ReturnType<typeof mentionAtCaret>>;
  } | null>(null);
  const token =
    enabled && edit?.owner === tree && edit.value === value ? edit.token : null;
  const picker = useMentionOptions(
    tree,
    availableSkills,
    token?.query ?? null,
    (picked) => {
      if (!token) return;
      const tail = value.slice(token.end);
      const ref =
        picked.kind === "skill"
          ? skillReference(picked.skill.name)
          : fileReference(picked.path);
      const insert = ref + (tail && /^\s/.test(tail) ? "" : " ");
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
      if (!enabled) return;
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

function skillReference(name: string) {
  return "@" + name;
}

function HighlightedText({
  text,
  needle,
}: {
  text: string;
  needle: string;
}) {
  if (!needle) return <>{text}</>;
  const lower = text.toLowerCase();
  const idx = lower.indexOf(needle);
  if (idx < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <mark className={styles.matchMark}>
        {text.slice(idx, idx + needle.length)}
      </mark>
      {text.slice(idx + needle.length)}
    </>
  );
}

function useMentionOptions(
  tree: MentionTree | null,
  skills: readonly InstalledSkill[],
  query: string | null,
  onPick: (choice: { kind: "skill"; skill: InstalledSkill } | { kind: "file"; path: string }) => void,
  dismiss: () => void,
) {
  const t = useUiText();
  const listId = useId();
  const page = useFileSearch(query === null ? null : tree);
  const [index, setIndex] = useState(0);
  const selected = useRef<HTMLButtonElement>(null);

  const needle = (query ?? "").trim().toLowerCase();

  // 1. Match installed skills by name, description, or EN/ZH feature label (e.g. `@机器人`, `@feishu`)
  const skillMatches: {
    skill: InstalledSkill;
    featureLabel: string;
    tagMatched: boolean;
  }[] = [];
  if (query !== null && skills.length > 0) {
    for (const skill of skills) {
      const featureId = classifySkillFeature(skill);
      const featureMeta = SKILL_FEATURES.find((f) => f.id === featureId);
      const featureLabel = featureMeta ? t(featureMeta.label) : "";
      const tagHay = `${featureMeta?.label ?? ""} ${featureLabel}`.toLowerCase();
      const hay = [skill.name, skill.description ?? "", tagHay]
        .join(" ")
        .toLowerCase();
      if (!needle || hay.includes(needle)) {
        skillMatches.push({
          skill,
          featureLabel,
          tagMatched: Boolean(needle && tagHay.includes(needle)),
        });
      }
    }
    // Prioritize exact prefix matches on skill name
    if (needle) {
      skillMatches.sort((a, b) => {
        const aPrefix = a.skill.name.toLowerCase().startsWith(needle) ? 0 : 1;
        const bPrefix = b.skill.name.toLowerCase().startsWith(needle) ? 0 : 1;
        if (aPrefix !== bPrefix) return aPrefix - bPrefix;
        return a.skill.name.localeCompare(b.skill.name);
      });
    }
  }
  const visibleSkills = skillMatches.slice(0, 16);

  // 2. Match workspace files
  const fileMatches =
    query !== null && page
      ? page.paths.filter((path) => path.toLowerCase().includes(needle))
      : [];
  const visibleFiles = fileMatches.slice(0, 20);

  const items: MentionChoice[] = [
    ...visibleSkills.map((s) => ({
      kind: "skill" as const,
      skill: s.skill,
      featureLabel: s.featureLabel,
    })),
    ...visibleFiles.map((path) => ({ kind: "file" as const, path })),
    ...(page?.more ? [{ kind: "more" as const }] : []),
  ];

  const count = items.length;
  const current = count > 0 ? Math.min(index, count - 1) : -1;

  useEffect(() => {
    selected.current?.scrollIntoView({ block: "nearest" });
  }, [current, query]);

  function choose(i: number) {
    const item = items[i];
    if (!item) return;
    if (item.kind === "more") {
      page?.more?.();
      return;
    }
    if (item.kind === "skill") {
      onPick({ kind: "skill", skill: item.skill });
    } else {
      onPick({ kind: "file", path: item.path });
    }
  }

  const fileLoading = Boolean(tree && (!page || page.state === "loading"));
  const status =
    count === 0
      ? fileLoading
        ? searchNotes.loading
        : skills.length > 0 && tree
          ? "No matching skills or files."
          : skills.length > 0
            ? "No matching skills."
            : page?.more
              ? "No matching files in the folders searched."
              : "No matching files."
      : "";

  const skillCount = visibleSkills.length;
  const fileStart = skillCount;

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
      else if (event.key !== "Enter" || !fileLoading || skillCount > 0)
        return false;
      event.preventDefault();
      return true;
    },
    menu: query !== null && (
      <div className={"command-palette " + styles.filePicker}>
        {status && <p role="status">{t(status)}</p>}
        <div
          id={listId}
          role="listbox"
          className={`${styles.mentionList} ${
            skillCount + visibleFiles.length > 5 ? styles.mentionListScroll : ""
          }`}
          aria-label={
            skills.length > 0 ? t("Skills and workspace files") : t("Workspace files")
          }
        >
          {skillCount > 0 ? (
            <div className={styles.mentionSectionHead} role="presentation">
              <span>
                {needle
                  ? t("Installed skills · {count} matched", {
                      count: skillMatches.length,
                    })
                  : `${t("Installed skills")} (${skills.length})`}
              </span>
              <span className={styles.mentionHints} aria-hidden="true">
                ↑↓ {t("Navigate")} · ↵ {t("Insert")} · Esc
              </span>
            </div>
          ) : null}
          {visibleSkills.map(({ skill, featureLabel, tagMatched }, i) => (
            <button
              key={"skill:" + skill.name}
              ref={i === current ? selected : undefined}
              id={listId + "-" + i}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={i === current}
              className={`${styles.skillOption} ${
                i === current ? `is-selected ${styles.skillOptionActive}` : ""
              }`}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(i)}
            >
              <span className={styles.skillOptionIcon} aria-hidden="true">
                <SparkIcon size={14} />
              </span>
              <span className={styles.skillOptionBody}>
                <span className={styles.skillOptionTop}>
                  <strong>
                    @<HighlightedText text={skill.name} needle={needle} />
                  </strong>
                  {featureLabel ? (
                    <span
                      className={`${styles.skillOptionTag} ${
                        tagMatched ? styles.skillOptionTagMatched : ""
                      }`}
                    >
                      {featureLabel}
                    </span>
                  ) : null}
                </span>
                {skill.description ? (
                  <span className={styles.skillOptionDesc}>
                    {skill.description}
                  </span>
                ) : null}
              </span>
              {i === current ? (
                <kbd className={styles.enterHint} aria-hidden="true">
                  ↵
                </kbd>
              ) : null}
            </button>
          ))}

          {visibleFiles.length > 0 || page?.more ? (
            <div className={styles.mentionSectionHead} role="presentation">
              <span>{t("Workspace files")}</span>
            </div>
          ) : null}
          {visibleFiles.map((path, offset) => {
            const i = fileStart + offset;
            return (
              <button
                key={"file:" + path}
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
                <FileIcon size={16} />
                <span>{path}</span>
              </button>
            );
          })}
          {page?.more ? (
            <button
              key="more"
              ref={fileStart + visibleFiles.length === current ? selected : undefined}
              id={listId + "-" + (fileStart + visibleFiles.length)}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={fileStart + visibleFiles.length === current}
              className={
                fileStart + visibleFiles.length === current
                  ? "is-selected"
                  : undefined
              }
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => choose(fileStart + visibleFiles.length)}
            >
              {t(page.state === "error" ? "Try again" : "Search more folders")}
            </button>
          ) : null}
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
  const picker = useMentionOptions(
    tree,
    [],
    query,
    (choice) => {
      if (choice.kind === "file") onPick(fileReference(choice.path));
    },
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
