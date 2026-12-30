import {
  useId,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import { isDotWindow } from "../connection/dot.ts";
import { flushSync } from "react-dom";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import type { TemplateShortcuts, UiLanguage } from "../preferences/model.ts";
import type { MyTemplate } from "./my-templates.ts";
import {
  ChevronDownIcon,
  EyeIcon,
  PencilIcon,
  SearchIcon,
  StarIcon,
} from "../../ui/Icon.tsx";
import {
  TASK_TEMPLATES,
  TASK_TEMPLATE_CATEGORIES,
  findTaskTemplate,
  type TaskTemplate,
  type TaskTemplateAccess,
  type TaskTemplateCategory,
} from "./task-templates.ts";
import styles from "./TaskTemplateHome.module.css";

interface HomeCopy {
  browseAll: string;
  heading: string;
  sessionLead: string;
  chatLead: string;
  moreOffice: string;
  chooserHeading: string;
  chooserLead: string;
  chatLandingLead: string;
  workspaceLead: string;
  workspacePending: string;
  categories: Record<TaskTemplateCategory, string>;
  access: Record<TaskTemplateAccess, string>;
  preview: string;
  folder: string;
  chooseFolder: string;
  chatFolder: string;
  materials: string;
  webAccess: string;
  network: Record<TaskTemplate["network"], string>;
  example: string;
  use: string;
  resume: string;
  applied: string;
  sampleApplied: string;
  appliedReadOnly: string;
  undo: string;
  pending: string;
  cancel: string;
  needsWrite: string;
  allowWrite: string;
  readSwitching: string;
  restoreSwitching: string;
  favorites: string;
  recent: string;
  mine: string;
  mineEmpty: string;
  rename: string;
  renameTitle: string;
  delete: string;
  confirmDelete: string;
  favorite: string;
  addFavorite: string;
  removeFavorite: string;
  shortcutsUnsaved: string;
  search: string;
  searchPlaceholder: string;
  scene: string;
  all: string;
  showing: string;
  noMatch: string;
  noMatchIn: string;
  clearFilters: string;
}

const COPY: Record<UiLanguage, HomeCopy> = {
  en: {
    heading: "What can {assistant} help with?",
    browseAll: "All templates",
    sessionLead:
      "Working in {workspace}. Start from a template, or describe the task below.",
    chatLead:
      "Start from a template, or ask anything below. Answers and drafts appear here in the chat.",
    moreOffice: "More office templates",
    chooserHeading: "Or start from a template",
    chooserLead:
      "Preview a template, then use it and choose a folder to open its editable draft.",
    chatLandingLead:
      "Preview a template, then use it to start a chat with an editable draft.",
    workspaceLead:
      "Start a conversation in {workspace}. Choose a template, edit the request, then send.",
    workspacePending:
      "“{title}” is selected. Use it again to retry opening the same conversation.",
    categories: { code: "Code", office: "Office", general: "General" },
    access: {
      read: "Reads only",
      write: "Edits files",
      draft: "Draft in chat",
    },
    preview: "Preview",
    folder: "Working folder",
    chooseFolder: "Choose a project folder to start.",
    chatFolder: "No folder selection needed for this chat.",
    materials: "What to prepare",
    webAccess: "Web access for this task",
    network: {
      none: "No external sources needed.",
      ask: "The template asks Octos to get your permission before going online.",
      sources:
        "Public links need web access. You can supply the source documents instead.",
    },
    example: "Example result",
    use: "Use template",
    resume: "Continue where you left off",
    applied:
      "“{title}” is in the message box. Fill in the bracketed parts, then send.",
    sampleApplied: "The draft uses {file}. Review it, then send.",
    appliedReadOnly:
      "“{title}” is in the message box, and this session is now read only. Fill in the bracketed parts, then send.",
    undo: "Undo",
    pending: "“{title}” is ready. Choose a folder to start.",
    cancel: "Cancel",
    needsWrite: "This template edits files, but this session is read-only.",
    allowWrite: "Switch to workspace write",
    readSwitching: "Switching to read-only before this template can send…",
    restoreSwitching: "Restoring the previous permission…",
    favorites: "Favorites",
    recent: "Recently used",
    mine: "My templates",
    mineEmpty:
      "No templates of your own yet. Choose “Save as my template” on a message you sent to add one.",
    rename: "Rename",
    renameTitle: "New name",
    delete: "Delete",
    confirmDelete: "Confirm delete",
    favorite: "Favorite",
    addFavorite: "Add to favorites",
    removeFavorite: "Remove from favorites",
    shortcutsUnsaved:
      "Favorites and recent templates could not be saved in this browser. They will reset when the page reloads.",
    search: "Search templates",
    searchPlaceholder: "Search by name or description",
    scene: "Scene",
    all: "All",
    showing: "Showing {shown} of {total} templates.",
    noMatch: "No template matches “{query}”.",
    noMatchIn: "No {scene} template matches “{query}”.",
    clearFilters: "Show all templates",
  },
  zh: {
    heading: "想让 {assistant} 帮你做什么？",
    browseAll: "全部模板",
    sessionLead:
      "在 {workspace} 里工作。挑一个模板改改，或者直接在下面写需求。",
    chatLead: "挑一个模板，或者直接在下面提问。回答和草稿都写在对话里。",
    moreOffice: "更多办公模板",
    chooserHeading: "也可以先挑一个模板",
    chooserLead: "先预览模板，点「使用模板」后选文件夹，就能编辑草稿。",
    chatLandingLead:
      "先预览模板，点「使用模板」后会新开对话，填入的草稿可以编辑。",
    workspaceLead: "在 {workspace} 中新建会话。挑一个模板，编辑需求后再发送。",
    workspacePending: "已选「{title}」，再次使用会重试打开同一会话。",
    categories: { code: "编程", office: "办公", general: "通用" },
    access: { read: "只读", write: "会改文件", draft: "在对话里起草" },
    preview: "预览",
    folder: "工作文件夹",
    chooseFolder: "开始时选择项目文件夹。",
    chatFolder: "在对话里处理，无需选择文件夹。",
    materials: "需要准备",
    webAccess: "任务联网需求",
    network: {
      none: "无需访问外部来源。",
      ask: "模板要求 Octos 在联网前征得你的同意。",
      sources: "读取公开链接需要联网，也可以直接提供原始文档。",
    },
    example: "示例结果",
    use: "使用模板",
    resume: "继续上次的会话",
    applied: "已把「{title}」填进输入框，改好【】里的内容再发送。",
    sampleApplied: "草稿里已填入 {file}，可以编辑后发送。",
    appliedReadOnly:
      "已把「{title}」填进输入框，这个会话现在是只读。改好【】里的内容再发送。",
    undo: "撤销",
    pending: "已选「{title}」，选好文件夹就开始。",
    cancel: "取消",
    needsWrite: "这个模板会改文件，但当前会话是只读。",
    allowWrite: "切换到工作区写入",
    readSwitching: "正在切换到只读，确认后才会发送…",
    restoreSwitching: "正在恢复模板前的权限…",
    favorites: "收藏",
    recent: "最近使用",
    mine: "我的模板",
    mineEmpty: "还没有我的模板。在你自己发的消息上选「存为我的模板」就会出现。",
    rename: "改名",
    renameTitle: "新名称",
    delete: "删除",
    confirmDelete: "确认删除",
    favorite: "收藏",
    addFavorite: "加入收藏",
    removeFavorite: "取消收藏",
    shortcutsUnsaved: "收藏和最近使用没能存进这个浏览器，刷新页面后会清空。",
    search: "搜索模板",
    searchPlaceholder: "按名称或说明搜索",
    scene: "场景",
    all: "全部",
    showing: "显示 {shown} 个，共 {total} 个模板。",
    noMatch: "没有模板匹配「{query}」。",
    noMatchIn: "{scene}里没有模板匹配「{query}」。",
    clearFilters: "显示全部模板",
  },
};

function fill(text: string, values: Record<string, string>): string {
  return text.replace(
    /\{(\w+)\}/g,
    (token, name: string) => values[name] ?? token,
  );
}

export interface TemplateNotice {
  kind: "applied" | "pending";
  templateId: string;
  sampleFile?: string | undefined;
  /** True once the user explicitly kept or selected a different permission. */
  permissionOverridden?: boolean | undefined;
  /** Applied only, and only while the message box still holds the template. */
  onUndo?: (() => void) | undefined;
  /** Pending only: drop the selection before a folder is chosen. */
  onCancel?: (() => void) | undefined;
}

export interface ResumeTarget {
  workspace: string;
  lastOpenedAt: number;
  onOpen: () => void;
}

const RELATIVE_STEPS: readonly [Intl.RelativeTimeFormatUnit, number][] = [
  ["minute", 60_000],
  ["hour", 3_600_000],
  ["day", 86_400_000],
];

/** "3 hours ago" / "3 小时前"; older than a week reads as a date. */
function formatOpenedAt(
  timestamp: number,
  language: UiLanguage,
  now = Date.now(),
): string {
  const locale = language === "zh" ? "zh-CN" : "en";
  const elapsed = Math.max(0, now - timestamp);
  if (elapsed >= 7 * 86_400_000) {
    return new Intl.DateTimeFormat(locale, {
      month: "short",
      day: "numeric",
    }).format(timestamp);
  }
  const format = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (elapsed < 60_000) return format.format(0, "second");
  const [unit, size] =
    [...RELATIVE_STEPS].reverse().find(([, step]) => elapsed >= step) ??
    RELATIVE_STEPS[0]!;
  return format.format(-Math.floor(elapsed / size), unit);
}

export function ResumeSessionLink({
  language,
  target,
}: {
  language: UiLanguage;
  target: ResumeTarget;
}) {
  const copy = COPY[language];
  return (
    <button type="button" className={styles.resume} onClick={target.onOpen}>
      <span className={styles.resumeLabel}>{copy.resume}</span>
      <span className={styles.resumeDetail}>
        {`${target.workspace} · ${formatOpenedAt(target.lastOpenedAt, language)}`}
      </span>
      <svg
        className={styles.resumeArrow}
        width="14"
        height="14"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M3 8h10M9 4l4 4-4 4" />
      </svg>
    </button>
  );
}

export interface TaskTemplateHomeProps {
  activity?: ReactNode;
  variant: "session" | "chooser" | "workspace";
  language: UiLanguage;
  workspaceName?: string | undefined;
  resume?: ResumeTarget | null | undefined;
  notice?: TemplateNotice | null | undefined;
  /** Offered when the chosen template edits files and the Session is read-only. */
  writeAccess?: { busy: boolean; onAllow: () => void } | null | undefined;
  readAccess?:
    | {
        action: "read" | "restore";
        busy: boolean;
        error: string | null;
      }
    | null
    | undefined;
  templatesDisabled?: boolean | undefined;
  /** Public catalog IDs from the display preferences; unknown IDs are skipped. */
  shortcuts?: TemplateShortcuts | undefined;
  shortcutsUnsaved?: boolean | undefined;
  onToggleFavorite?: ((templateId: string) => void) | undefined;
  /** `pointer` when clicked or tapped: the page must not move under it. */
  onUse: (template: TaskTemplate, by: TemplateUseSource) => void;
  /** The catalog to show; the shipped one unless a test passes another. */
  catalog?: readonly TaskTemplate[] | undefined;
  /** N78: browser-local "My templates" with rename and delete. */
  mine?:
    | {
        templates: readonly MyTemplate[];
        onUse: (my: MyTemplate, by: TemplateUseSource) => void;
        onRename: (id: string, name: string) => void;
        onDelete: (id: string) => void;
      }
    | undefined;
  /**
   * Chat's templates (two-modes): no folder in the lead, no search or scenes.
   * As the chooser on Chat's home, a pick starts a new chat.
   */
  chat?: boolean | undefined;
}

export type SceneFilter = TaskTemplateCategory | "all";

const searchable = (text: string) => text.normalize("NFKC").toLocaleLowerCase();

/**
 * Every word of the query appears in the template's name, description or
 * scene, in either language: the same query finds the same templates
 * whatever language the page is in. Prompts and examples are not searched.
 */
export function templateMatches(
  template: TaskTemplate,
  query: string,
): boolean {
  const words = searchable(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = searchable(
    (["en", "zh"] as const)
      .flatMap((language) => [
        template.copy[language].title,
        template.copy[language].summary,
        COPY[language].categories[template.category],
      ])
      .join("\n"),
  );
  return words.every((word) => text.includes(word));
}

/** A browsing view only: nothing about the templates themselves changes. */
function browseTemplates(
  catalog: readonly TaskTemplate[],
  scene: SceneFilter,
  query: string,
): TaskTemplate[] {
  return catalog.filter(
    (template) =>
      (scene === "all" || template.category === scene) &&
      templateMatches(template, query),
  );
}

export type TemplateUseSource = "pointer" | "keyboard";

/** Recent rows leave out favorites, which already sit right above them. */
const RECENT_TEMPLATES_SHOWN = 3;

function catalogTemplates(
  catalog: readonly TaskTemplate[],
  ids: readonly string[],
): TaskTemplate[] {
  return ids.flatMap(
    (id) => catalog.find((template) => template.id === id) ?? [],
  );
}

function scrollParent(node: HTMLElement): Element | null {
  for (let parent = node.parentElement; parent; parent = parent.parentElement) {
    const { overflowY } = getComputedStyle(parent);
    if (
      (overflowY === "auto" || overflowY === "scroll") &&
      parent.scrollHeight > parent.clientHeight
    )
      return parent;
  }
  return document.scrollingElement;
}

/**
 * A row or notice that appears above the clicked control would push it from
 * under the pointer, and the second click of a double click would land on
 * whatever moved there. Scroll by the shift so the control stays put.
 */
function keepUnderPointer(event: MouseEvent<HTMLElement>, change: () => void) {
  const anchor = event.currentTarget;
  if (event.detail === 0) {
    change();
    return;
  }
  const before = anchor.getBoundingClientRect().top;
  change();
  requestAnimationFrame(() => {
    if (!anchor.isConnected) return;
    const shift = anchor.getBoundingClientRect().top - before;
    if (Math.abs(shift) >= 1) scrollParent(anchor)?.scrollBy(0, shift);
  });
}

export function TaskTemplateHome({
  activity,
  variant,
  language,
  workspaceName,
  resume,
  notice,
  writeAccess,
  readAccess,
  templatesDisabled = false,
  shortcuts,
  shortcutsUnsaved = false,
  onToggleFavorite,
  onUse,
  catalog = TASK_TEMPLATES,
  mine,
  chat = false,
}: TaskTemplateHomeProps) {
  const copy = COPY[language];
  const headingId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const [browsing, setBrowsing] = useState(false);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const preview = catalog.find((template) => template.id === previewId);
  const [scene, setScene] = useState<SceneFilter>("all");
  const [query, setQuery] = useState("");
  const categories = chat
    ? (["general", "office"] as const)
    : TASK_TEMPLATE_CATEGORIES;
  const scenes = categories.filter((category) =>
    catalog.some((template) => template.category === category),
  );
  const shown = browseTemplates(catalog, scene, query);
  const filtering = scene !== "all" || query.trim() !== "";
  const clearFilters = () => {
    setScene("all");
    setQuery("");
    searchRef.current?.focus();
  };
  const homeRef = useRef<HTMLElement>(null);
  // Recent rows keep the order this home opened with: reordering them under
  // a double click would hand its second click to another template. The
  // next home (a new Session or a reload) shows the updated order.
  const [recentAtOpen] = useState(() => shortcuts?.recent ?? []);
  const favorites = catalogTemplates(catalog, shortcuts?.favorites ?? []);
  const favoriteIds = new Set(favorites.map((template) => template.id));
  const recent = catalogTemplates(catalog, recentAtOpen)
    .filter((template) => !favoriteIds.has(template.id))
    .slice(0, RECENT_TEMPLATES_SHOWN);
  const favorite = onToggleFavorite
    ? {
        ids: favoriteIds,
        onToggle: onToggleFavorite,
        // A starred or unstarred shortcut row moves; keep focus on the
        // template's star wherever it now sits first.
        onToggleMoved: (templateId: string) => {
          onToggleFavorite(templateId);
          requestAnimationFrame(() =>
            homeRef.current
              ?.querySelector<HTMLElement>(
                `[data-favorite="${CSS.escape(templateId)}"]`,
              )
              ?.focus(),
          );
        },
      }
    : null;
  const noticeTemplate = notice
    ? findTaskTemplate(notice.templateId)
    : undefined;
  const noticeTitle = noticeTemplate?.copy[language].title ?? "";
  const session = variant === "session";
  const suggestions = scenes.flatMap((category) => {
    const match = catalog.find((template) => template.category === category);
    return match ? [match] : [];
  });
  return (
    <section
      ref={homeRef}
      className={styles.home}
      data-variant={variant}
      data-expanded={browsing || undefined}
      aria-labelledby={headingId}
    >
      <header className={styles.intro}>
        <h2 id={headingId}>
          {session
            ? fill(copy.heading, { assistant: isDotWindow ? "Octo" : "Octos" })
            : copy.chooserHeading}
        </h2>
        <p>
          {chat
            ? session
              ? copy.chatLead
              : copy.chatLandingLead
            : session
              ? fill(copy.sessionLead, { workspace: workspaceName ?? "" })
              : variant === "workspace"
                ? fill(copy.workspaceLead, { workspace: workspaceName ?? "" })
                : copy.chooserLead}
        </p>
      </header>
      {activity}
      {session && resume ? (
        <ResumeSessionLink language={language} target={resume} />
      ) : null}
      <div className={styles.status} role="status">
        {notice && noticeTemplate ? (
          <p>
            <span>
              {fill(
                notice.kind === "pending"
                  ? variant === "workspace"
                    ? copy.workspacePending
                    : copy.pending
                  : notice.sampleFile
                    ? copy.sampleApplied
                    : noticeTemplate.access === "read" &&
                        !notice.permissionOverridden &&
                        !readAccess?.error
                      ? copy.appliedReadOnly
                      : copy.applied,
                { title: noticeTitle, file: notice.sampleFile ?? "" },
              )}
            </span>
            {notice.kind === "applied" && notice.onUndo ? (
              <button type="button" onClick={notice.onUndo}>
                {copy.undo}
              </button>
            ) : null}
            {notice.kind === "pending" && notice.onCancel ? (
              <button type="button" onClick={notice.onCancel}>
                {copy.cancel}
              </button>
            ) : null}
          </p>
        ) : null}
        {writeAccess ? (
          <p data-tone="warn">
            <span>{copy.needsWrite}</span>
            <button
              type="button"
              disabled={writeAccess.busy}
              onClick={writeAccess.onAllow}
            >
              {copy.allowWrite}
            </button>
          </p>
        ) : null}
        {readAccess?.busy ? (
          <p>
            {readAccess.action === "restore"
              ? copy.restoreSwitching
              : copy.readSwitching}
          </p>
        ) : null}
        {readAccess?.error ? <p data-tone="warn">{readAccess.error}</p> : null}
        {shortcutsUnsaved ? (
          <p data-tone="warn">{copy.shortcutsUnsaved}</p>
        ) : null}
      </div>
      {(
        [
          ["favorites", favorites],
          ["recent", recent],
        ] as const
      ).map(([kind, templates]) =>
        templates.length > 0 ? (
          <ShortcutGroup
            key={kind}
            kind={kind}
            templates={templates}
            language={language}
            selectedId={notice?.templateId}
            disabled={templatesDisabled}
            favorite={favorite}
            onPreview={setPreviewId}
          />
        ) : null,
      )}
      {mine && mine.templates.length > 0 ? (
        <section
          className={styles.group}
          aria-label={copy.mine}
          data-my-templates="true"
        >
          <h3>{copy.mine}</h3>
          <ul className={styles.rows}>
            {mine.templates.map((my) => (
              <MyTemplateRow
                key={my.id}
                template={my}
                copy={copy}
                disabled={templatesDisabled}
                onUse={(by) => mine.onUse(my, by)}
                onRename={mine.onRename}
                onDelete={mine.onDelete}
              />
            ))}
          </ul>
        </section>
      ) : null}
      {catalog.length > 0 && (
        <div className={styles.starters}>
          {!browsing &&
            suggestions.map((template) => (
              <button
                key={template.id}
                type="button"
                aria-haspopup="dialog"
                disabled={templatesDisabled}
                onClick={() => setPreviewId(template.id)}
                title={template.copy[language].summary}
              >
                {template.copy[language].title}
              </button>
            ))}
          <button
            type="button"
            aria-expanded={browsing}
            onClick={() => setBrowsing(!browsing)}
          >
            {copy.browseAll} <ChevronDownIcon size={14} />
          </button>
        </div>
      )}
      {browsing && (
        <>
          {catalog.length > 0 && !chat ? (
            <div className={styles.browse}>
              <div className={styles.searchField}>
                <SearchIcon size={14} />
                <input
                  ref={searchRef}
                  type="search"
                  className={styles.search}
                  aria-label={copy.search}
                  placeholder={copy.searchPlaceholder}
                  autoComplete="off"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
              <div
                className={styles.scenes}
                role="radiogroup"
                aria-label={copy.scene}
              >
                {(["all", ...scenes] as const).map((value) => (
                  <label key={value} className={styles.scene}>
                    <input
                      type="radio"
                      name={`${headingId}-scene`}
                      value={value}
                      checked={scene === value}
                      onChange={() => setScene(value)}
                    />
                    <span>
                      {value === "all" ? copy.all : copy.categories[value]}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          ) : null}
          {/* Announced as it changes; the home's one status region keeps its notices. */}
          <p className={styles.count} aria-live="polite" aria-atomic="true">
            {filtering
              ? fill(copy.showing, {
                  shown: String(shown.length),
                  total: String(catalog.length),
                })
              : ""}
          </p>
          {filtering && shown.length === 0 ? (
            <div className={styles.empty}>
              <p>
                {fill(scene === "all" ? copy.noMatch : copy.noMatchIn, {
                  query: query.trim(),
                  scene: scene === "all" ? "" : copy.categories[scene],
                })}
              </p>
              <button type="button" onClick={clearFilters}>
                {copy.clearFilters}
              </button>
            </div>
          ) : null}
          {scenes.map((category) => (
            <TemplateGroup
              key={category}
              category={category}
              expandable={chat && category === "office"}
              templates={shown.filter(
                (template) => template.category === category,
              )}
              language={language}
              selectedId={notice?.templateId}
              disabled={templatesDisabled}
              favorite={favorite}
              onPreview={setPreviewId}
            />
          ))}
        </>
      )}
      {preview && (
        <TemplatePreview
          preview={preview}
          language={language}
          workspaceName={workspaceName}
          templatesDisabled={templatesDisabled}
          onClose={() => setPreviewId(null)}
          onUse={onUse}
        />
      )}
    </section>
  );
}

export function TemplatePreview({
  preview,
  language,
  workspaceName,
  templatesDisabled,
  onClose,
  onUse,
}: Pick<
  TaskTemplateHomeProps,
  "language" | "workspaceName" | "templatesDisabled" | "onUse"
> & {
  preview: TaskTemplate;
  onClose: () => void;
}) {
  const headingId = useId();
  const copy = COPY[language];
  return (
    <ModalSurface
      backdropClassName={styles.previewBackdrop!}
      dialogClassName={styles.previewDialog!}
      labelledBy={headingId + "-preview"}
      closeOnBackdrop
      onEscape={onClose}
    >
      <header>
        <h2 id={headingId + "-preview"}>{preview.copy[language].title}</h2>
        <AccessLabel access={preview.access} language={language} />
      </header>
      <dl>
        <dt>{copy.folder}</dt>
        <dd>
          {preview.access === "draft"
            ? copy.chatFolder
            : workspaceName || copy.chooseFolder}
        </dd>
        <dt>{copy.materials}</dt>
        <dd>{preview.copy[language].materials}</dd>
        <dt>{copy.webAccess}</dt>
        <dd>{copy.network[preview.network]}</dd>
      </dl>
      <figure className={styles.example}>
        <figcaption>{copy.example}</figcaption>
        <p>{preview.copy[language].example}</p>
      </figure>
      <footer>
        <button type="button" onClick={onClose}>
          {copy.cancel}
        </button>
        <button
          type="button"
          disabled={templatesDisabled}
          onClick={(event) => {
            // Release the modal focus trap before the chooser focuses a folder or draft.
            flushSync(onClose);
            onUse(preview, event.detail === 0 ? "keyboard" : "pointer");
          }}
        >
          {copy.use}
        </button>
      </footer>
    </ModalSurface>
  );
}

interface FavoriteControl {
  ids: ReadonlySet<string>;
  onToggle: (templateId: string) => void;
  onToggleMoved: (templateId: string) => void;
}

function namedLabel(language: UiLanguage, label: string, title: string) {
  return `${label}${language === "zh" ? "：" : ": "}${title}`;
}

function FavoriteToggle({
  template,
  language,
  favorite,
  moves,
}: {
  template: TaskTemplate;
  language: UiLanguage;
  favorite: FavoriteControl;
  moves: boolean;
}) {
  const copy = COPY[language];
  const starred = favorite.ids.has(template.id);
  return (
    <button
      type="button"
      className={styles.favorite}
      data-favorite={template.id}
      aria-pressed={starred}
      aria-label={namedLabel(
        language,
        copy.favorite,
        template.copy[language].title,
      )}
      title={starred ? copy.removeFavorite : copy.addFavorite}
      onClick={(event) =>
        moves
          ? favorite.onToggleMoved(template.id)
          : keepUnderPointer(event, () => favorite.onToggle(template.id))
      }
    >
      <StarIcon size={15} />
    </button>
  );
}

function AccessLabel({
  access,
  language,
}: {
  access: TaskTemplateAccess;
  language: UiLanguage;
}) {
  return (
    <span className={styles.access} data-access={access}>
      {access === "write" ? <PencilIcon size={13} /> : <EyeIcon size={13} />}
      {COPY[language].access[access]}
    </span>
  );
}

function ShortcutGroup({
  kind,
  templates,
  language,
  selectedId,
  disabled,
  favorite,
  onPreview,
}: {
  kind: "favorites" | "recent";
  templates: readonly TaskTemplate[];
  language: UiLanguage;
  selectedId: string | undefined;
  disabled: boolean;
  favorite: FavoriteControl | null;
  onPreview: (id: string) => void;
}) {
  const copy = COPY[language];
  const headingId = useId();
  return (
    <section
      className={styles.group}
      data-shortcuts={kind}
      aria-labelledby={headingId}
    >
      <h3 id={headingId}>{copy[kind]}</h3>
      <ol className={styles.shortcuts}>
        {templates.map((template) => {
          const text = template.copy[language];
          return (
            <li
              key={template.id}
              className={styles.shortcut}
              data-shortcut-template={template.id}
              data-selected={template.id === selectedId || undefined}
            >
              <button
                type="button"
                className={styles.shortcutUse}
                aria-label={namedLabel(language, copy.preview, text.title)}
                aria-haspopup="dialog"
                disabled={disabled}
                onClick={() => onPreview(template.id)}
              >
                <span className={styles.shortcutTitle}>{text.title}</span>
                <AccessLabel access={template.access} language={language} />
              </button>
              {favorite ? (
                <FavoriteToggle
                  template={template}
                  language={language}
                  favorite={favorite}
                  moves
                />
              ) : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function TemplateGroup({
  category,
  expandable,
  templates,
  language,
  selectedId,
  disabled,
  favorite,
  onPreview,
}: {
  category: TaskTemplateCategory;
  expandable: boolean;
  templates: readonly TaskTemplate[];
  language: UiLanguage;
  selectedId: string | undefined;
  disabled: boolean;
  favorite: FavoriteControl | null;
  onPreview: (id: string) => void;
}) {
  const copy = COPY[language];
  const headingId = useId();
  if (templates.length === 0) return null;
  const cards = (
    <ul className={styles.grid}>
      {templates.map((template) => {
        const text = template.copy[language];
        return (
          <li
            key={template.id}
            className={styles.card}
            data-template={template.id}
            data-selected={template.id === selectedId || undefined}
          >
            <div className={styles.cardHead}>
              <h4>{text.title}</h4>
              {favorite ? (
                <FavoriteToggle
                  template={template}
                  language={language}
                  favorite={favorite}
                  moves={false}
                />
              ) : null}
            </div>
            <p className={styles.summary}>{text.summary}</p>
            <div className={styles.footer}>
              <AccessLabel access={template.access} language={language} />
              <button
                type="button"
                className={styles.use}
                aria-label={namedLabel(language, copy.preview, text.title)}
                aria-haspopup="dialog"
                disabled={disabled}
                onClick={() => onPreview(template.id)}
              >
                {copy.preview}
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
  if (expandable) {
    return (
      <details className={styles.moreOffice}>
        <summary>{copy.moreOffice}</summary>
        {cards}
      </details>
    );
  }
  return (
    <section className={styles.group} aria-labelledby={headingId}>
      <h3 id={headingId}>{copy.categories[category]}</h3>
      {cards}
    </section>
  );
}

/** N78 row: use, inline rename, and a two-step delete for a saved template. */
function MyTemplateRow({
  template,
  copy,
  disabled,
  onUse,
  onRename,
  onDelete,
}: {
  template: MyTemplate;
  copy: (typeof COPY)["en"];
  disabled: boolean;
  onUse: (by: TemplateUseSource) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
}) {
  const [renaming, setRenaming] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  return (
    <li className={styles.row} data-my-template={template.id}>
      {renaming !== null ? (
        <input
          type="text"
          aria-label={copy.renameTitle}
          value={renaming}
          onChange={(event) => setRenaming(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.nativeEvent.isComposing) {
              if (renaming.trim()) onRename(template.id, renaming.trim());
              setRenaming(null);
            }
            if (event.key === "Escape") setRenaming(null);
          }}
          onBlur={() => {
            if (renaming.trim()) onRename(template.id, renaming.trim());
            setRenaming(null);
          }}
        />
      ) : (
        <span className={styles.rowName}>{template.name}</span>
      )}
      {template.materials ? (
        <span className={styles.rowDetail}>{template.materials}</span>
      ) : null}
      <span className={styles.rowActions}>
        <button
          type="button"
          disabled={disabled}
          onClick={(event) =>
            onUse(event.detail === 0 ? "keyboard" : "pointer")
          }
        >
          {copy.use}
        </button>
        <button
          type="button"
          onClick={() => {
            setRenaming(template.name);
            setConfirming(false);
          }}
        >
          {copy.rename}
        </button>
        <button
          type="button"
          data-confirm={confirming ? "true" : undefined}
          onClick={() => {
            if (confirming) onDelete(template.id);
            else setConfirming(true);
          }}
        >
          {confirming ? copy.confirmDelete : copy.delete}
        </button>
      </span>
    </li>
  );
}
