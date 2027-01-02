import { isPublicTemplateId } from "../templates/public-template-ids.ts";
import { REDUCED_MOTION_QUERY } from "./motion.ts";

export const DISPLAY_PREFERENCES_KEY = "octoscode.web.display.v1";
export const DISPLAY_THEMES = [
  "terminal",
  "codex",
  "claude",
  "slate",
  "solarized",
] as const;
export type DisplayTheme = (typeof DISPLAY_THEMES)[number];
const TEXT_SIZES = ["small", "medium", "large", "extra-large"] as const;
export type TextSize = (typeof TEXT_SIZES)[number];
export type InterfaceDensity = "comfortable" | "compact";
const MOTION_PREFERENCES = ["system", "reduce"] as const;
export type MotionPreference = (typeof MOTION_PREFERENCES)[number];
export type UiLanguage = "en" | "zh";

export interface DisplayPreferences {
  readonly theme: DisplayTheme;
  readonly language: UiLanguage;
  readonly vimMode: boolean;
  readonly textSize: TextSize;
  readonly density: InterfaceDensity;
  readonly motion: MotionPreference;
}

/**
 * Starred and recently used starter templates, as public catalog IDs only:
 * never a prompt, draft, Session, folder or credential.
 */
export interface TemplateShortcuts {
  /** In the order they were starred. */
  readonly favorites: readonly string[];
  /** Most recently chosen first. */
  readonly recent: readonly string[];
}

export interface PreferencesSnapshot extends DisplayPreferences {
  readonly dirty: boolean;
  readonly error: string | null;
  readonly templates: TemplateShortcuts;
  /** Set when the last shortcut change stayed in memory only. */
  readonly templatesError: string | null;
}

export type DisplayStorage = Pick<Storage, "getItem" | "setItem">;
const SAVE_ERROR = "Browser preferences could not be saved.";
const TEMPLATES_SAVE_ERROR =
  "Favorites and recent templates could not be saved in this browser. They will reset when the page reloads.";
export const RECENT_TEMPLATE_LIMIT = 6;
const NO_SHORTCUTS: TemplateShortcuts = Object.freeze({
  favorites: Object.freeze([]),
  recent: Object.freeze([]),
});

export function isDisplayTheme(value: unknown): value is DisplayTheme {
  return DISPLAY_THEMES.some((theme) => theme === value);
}

export function isUiLanguage(value: unknown): value is UiLanguage {
  return value === "en" || value === "zh";
}

export function isTextSize(value: unknown): value is TextSize {
  return TEXT_SIZES.some((size) => size === value);
}

export function isInterfaceDensity(value: unknown): value is InterfaceDensity {
  return value === "comfortable" || value === "compact";
}

export function isMotionPreference(value: unknown): value is MotionPreference {
  return MOTION_PREFERENCES.some((motion) => motion === value);
}

function parseRecord(raw: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value))
      return null;
    return value as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** Reject extra fields, including accidentally supplied connection credentials. */
function parseDisplayPreferences(
  raw: string | null,
): DisplayPreferences | null {
  const row = parseRecord(raw);
  if (
    !row ||
    Object.keys(row).some(
      (key) =>
        ![
          "version",
          "theme",
          "language",
          "vimMode",
          "templates",
          "textSize",
          "density",
          "motion",
        ].includes(key),
    ) ||
    row.version !== 1 ||
    !isDisplayTheme(row.theme) ||
    !isUiLanguage(row.language) ||
    typeof row.vimMode !== "boolean" ||
    (row.textSize !== undefined && !isTextSize(row.textSize)) ||
    (row.density !== undefined && !isInterfaceDensity(row.density)) ||
    (row.motion !== undefined && !isMotionPreference(row.motion))
  )
    return null;
  return Object.freeze({
    theme: row.theme,
    language: row.language,
    vimMode: row.vimMode,
    textSize: row.textSize ?? "medium",
    density: row.density ?? "comfortable",
    motion: row.motion ?? "system",
  });
}

/** Keeps only IDs the current catalog still has, once each, in order. */
function knownTemplateIds(value: unknown, limit: number): readonly string[] {
  if (!Array.isArray(value)) return [];
  const ids: string[] = [];
  for (const id of value) {
    if (ids.length >= limit) break;
    if (typeof id === "string" && isPublicTemplateId(id) && !ids.includes(id))
      ids.push(id);
  }
  return Object.freeze(ids);
}

/**
 * Removed templates and unknown IDs are dropped, so the home falls back to
 * its default layout. Anything else in the record is not a shortcut.
 */
function parseTemplateShortcuts(raw: string | null): TemplateShortcuts {
  if (!parseDisplayPreferences(raw)) return NO_SHORTCUTS;
  const templates = parseRecord(raw)?.templates;
  if (!templates || typeof templates !== "object" || Array.isArray(templates))
    return NO_SHORTCUTS;
  const row = templates as Record<string, unknown>;
  if (
    Object.keys(row).length !== 2 ||
    !Array.isArray(row.favorites) ||
    !Array.isArray(row.recent)
  )
    return NO_SHORTCUTS;
  return Object.freeze({
    favorites: knownTemplateIds(row.favorites, Number.POSITIVE_INFINITY),
    recent: knownTemplateIds(row.recent, RECENT_TEMPLATE_LIMIT),
  });
}

function sameIds(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

function samePreferences(a: DisplayPreferences, b: DisplayPreferences) {
  return (
    a.theme === b.theme &&
    a.language === b.language &&
    a.vimMode === b.vimMode &&
    a.textSize === b.textSize &&
    a.density === b.density &&
    a.motion === b.motion
  );
}

/** No Core, Session, draft or authentication data enters this store. */
export class DisplayPreferencesStore {
  readonly #storage: DisplayStorage | null;
  readonly #listeners = new Set<() => void>();
  #saved: DisplayPreferences;
  #snapshot: PreferencesSnapshot;

  constructor(storage: DisplayStorage | null = null, defaultLanguage = "zh") {
    this.#storage = storage;
    let saved: DisplayPreferences | null = null;
    let templates = NO_SHORTCUTS;
    try {
      const raw = storage?.getItem(DISPLAY_PREFERENCES_KEY) ?? null;
      saved = parseDisplayPreferences(raw);
      templates = parseTemplateShortcuts(raw);
    } catch {
      // Denied/private browser storage must not prevent using the application.
    }
    this.#saved = saved ?? {
      theme: "terminal",
      language: isUiLanguage(defaultLanguage) ? defaultLanguage : "zh",
      vimMode: false,
      textSize: "medium",
      density: "comfortable",
      motion: "system",
    };
    this.#snapshot = Object.freeze({
      ...this.#saved,
      dirty: false,
      error: null,
      templates,
      templatesError: null,
    });
  }

  getSnapshot = (): PreferencesSnapshot => this.#snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  #publish(
    preferences: DisplayPreferences,
    error: string | null = null,
    templates: TemplateShortcuts = this.#snapshot.templates,
    templatesError: string | null = this.#snapshot.templatesError,
  ) {
    const dirty = !samePreferences(preferences, this.#saved);
    if (
      samePreferences(preferences, this.#snapshot) &&
      this.#snapshot.dirty === dirty &&
      this.#snapshot.error === error &&
      this.#snapshot.templates === templates &&
      this.#snapshot.templatesError === templatesError
    )
      return;
    this.#snapshot = Object.freeze({
      theme: preferences.theme,
      language: preferences.language,
      vimMode: preferences.vimMode,
      textSize: preferences.textSize,
      density: preferences.density,
      motion: preferences.motion,
      dirty,
      error,
      templates,
      templatesError,
    });
    this.#listeners.forEach((listener) => listener());
  }

  /** Saved display choices plus the shortcuts; nothing else is written. */
  #write(display: DisplayPreferences, templates: TemplateShortcuts) {
    if (!this.#storage) throw new Error(SAVE_ERROR);
    const { theme, language, vimMode, textSize, density, motion } = display;
    this.#storage.setItem(
      DISPLAY_PREFERENCES_KEY,
      JSON.stringify({
        version: 1,
        theme,
        language,
        vimMode,
        ...(textSize === "medium" ? {} : { textSize }),
        ...(density === "comfortable" ? {} : { density }),
        ...(motion === "system" ? {} : { motion }),
        ...(templates.favorites.length || templates.recent.length
          ? { templates }
          : {}),
      }),
    );
  }

  setTheme = (theme: DisplayTheme): void => {
    if (isDisplayTheme(theme)) this.#publish({ ...this.#snapshot, theme });
  };

  setLanguage = (language: UiLanguage): void => {
    if (isUiLanguage(language)) this.#publish({ ...this.#snapshot, language });
  };

  /** One-tap language switch: apply and remember in this browser at once. */
  toggleLanguage = (): void => {
    this.setLanguage(this.#snapshot.language === "zh" ? "en" : "zh");
    this.save();
  };

  setVimMode = (vimMode: boolean): void => {
    if (typeof vimMode === "boolean")
      this.#publish({ ...this.#snapshot, vimMode });
  };

  setTextSize = (textSize: TextSize): void => {
    this.#publish({ ...this.#snapshot, textSize });
  };

  setDensity = (density: InterfaceDensity): void => {
    this.#publish({ ...this.#snapshot, density });
  };

  setMotion = (motion: MotionPreference): void => {
    if (isMotionPreference(motion))
      this.#publish({ ...this.#snapshot, motion });
  };

  save = (): boolean => {
    const { theme, language, vimMode, textSize, density, motion } =
      this.#snapshot;
    const display = { theme, language, vimMode, textSize, density, motion };
    try {
      this.#write(display, this.#snapshot.templates);
      this.#saved = display;
      this.#publish(this.#saved, null, this.#snapshot.templates, null);
      return true;
    } catch {
      this.#publish(this.#snapshot, SAVE_ERROR);
      return false;
    }
  };

  /** Saved (persisted) display choices for N94 export and import diffing. */
  getSavedDisplay = (): DisplayPreferences => ({ ...this.#saved });

  /**
   * N94: Apply validated imported (or rolled-back) preferences atomically so
   * theme, language, density, motion, Vim mode, and starter shortcuts take
   * immediate live effect without reloading.
   */
  applyImported = (
    display: DisplayPreferences,
    templates: TemplateShortcuts,
  ): boolean => {
    const cleanDisplay: DisplayPreferences = {
      theme: display.theme,
      language: display.language,
      vimMode: display.vimMode,
      textSize: display.textSize,
      density: display.density,
      motion: display.motion,
    };
    const cleanTemplates: TemplateShortcuts = Object.freeze({
      favorites: Object.freeze([...templates.favorites]),
      recent: Object.freeze(
        [...templates.recent].slice(0, RECENT_TEMPLATE_LIMIT),
      ),
    });
    try {
      this.#write(cleanDisplay, cleanTemplates);
      this.#saved = cleanDisplay;
      this.#publish(this.#saved, null, cleanTemplates, null);
      return true;
    } catch {
      return false;
    }
  };

  /**
   * Shortcuts save at once, beside the last saved display choices; unsaved
   * dialog changes stay unsaved. Unknown IDs and repeats change nothing.
   */
  #setTemplates(next: TemplateShortcuts) {
    const current = this.#snapshot.templates;
    if (
      sameIds(next.favorites, current.favorites) &&
      sameIds(next.recent, current.recent)
    )
      return;
    const templates = Object.freeze({
      favorites: Object.freeze([...next.favorites]),
      recent: Object.freeze([...next.recent]),
    });
    let templatesError: string | null = null;
    try {
      this.#write(this.#saved, templates);
    } catch {
      templatesError = TEMPLATES_SAVE_ERROR;
    }
    this.#publish(
      this.#snapshot,
      this.#snapshot.error,
      templates,
      templatesError,
    );
  }

  toggleFavoriteTemplate = (id: string): void => {
    if (typeof id !== "string" || !isPublicTemplateId(id)) return;
    const { favorites, recent } = this.#snapshot.templates;
    this.#setTemplates({
      favorites: favorites.includes(id)
        ? favorites.filter((favorite) => favorite !== id)
        : [...favorites, id],
      recent,
    });
  };

  /** Call only when the person chooses a template, never on render or restore. */
  recordTemplateUse = (id: string): void => {
    if (typeof id !== "string" || !isPublicTemplateId(id)) return;
    const { favorites, recent } = this.#snapshot.templates;
    this.#setTemplates({
      favorites,
      recent: [id, ...recent.filter((used) => used !== id)].slice(
        0,
        RECENT_TEMPLATE_LIMIT,
      ),
    });
  };
}

type ReducedMotionMediaQuery = {
  readonly matches: boolean;
  addEventListener?: (type: "change", listener: () => void) => void;
  removeEventListener?: (type: "change", listener: () => void) => void;
  addListener?: (listener: () => void) => void;
  removeListener?: (listener: () => void) => void;
};

export type MediaQueryProvider = {
  matchMedia?: (query: string) => ReducedMotionMediaQuery;
};

/** One subscription updates document presentation without replacing its children. */
export function bindPreferencesDocument(
  store: DisplayPreferencesStore,
  root: Pick<HTMLElement, "getAttribute" | "setAttribute" | "removeAttribute">,
  mediaTarget: MediaQueryProvider | null = typeof window === "undefined"
    ? null
    : window,
): () => void {
  const previousLanguage = root.getAttribute("lang");
  const previousTheme = root.getAttribute("data-display-theme");
  const previousSize = root.getAttribute("data-text-size");
  const previousDensity = root.getAttribute("data-density");
  const previousMotion = root.getAttribute("data-motion");
  const previousReducedMotion = root.getAttribute("data-reduced-motion");
  let media: ReducedMotionMediaQuery | null = null;
  try {
    media = mediaTarget?.matchMedia?.(REDUCED_MOTION_QUERY) ?? null;
  } catch {
    media = null;
  }
  const effectiveReduced = (motion: MotionPreference) =>
    motion === "reduce" || Boolean(media?.matches);
  const apply = () => {
    const { language, theme, textSize, density, motion } = store.getSnapshot();
    root.setAttribute("lang", language);
    root.setAttribute("data-display-theme", theme);
    root.setAttribute("data-text-size", textSize);
    root.setAttribute("data-density", density);
    root.setAttribute("data-motion", motion);
    if (effectiveReduced(motion))
      root.setAttribute("data-reduced-motion", "true");
    else root.removeAttribute("data-reduced-motion");
  };
  apply();
  const unsubscribe = store.subscribe(apply);
  if (media?.addEventListener) media.addEventListener("change", apply);
  else media?.addListener?.(apply);
  return () => {
    unsubscribe();
    if (media?.removeEventListener) media.removeEventListener("change", apply);
    else media?.removeListener?.(apply);
    const { language, theme, textSize, density, motion } = store.getSnapshot();
    const currentReduced = effectiveReduced(motion) ? "true" : null;
    for (const [name, current, previous] of [
      ["lang", language, previousLanguage],
      ["data-display-theme", theme, previousTheme],
      ["data-text-size", textSize, previousSize],
      ["data-density", density, previousDensity],
      ["data-motion", motion, previousMotion],
      ["data-reduced-motion", currentReduced, previousReducedMotion],
    ] as const) {
      if (root.getAttribute(name) !== current) continue;
      if (previous === null) root.removeAttribute(name);
      else root.setAttribute(name, previous);
    }
  };
}
