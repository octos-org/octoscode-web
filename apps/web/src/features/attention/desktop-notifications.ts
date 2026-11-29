import { showBrowserNotice } from "./browser-notice.ts";

const PREFERENCE_KEY = "octoscode-web:desktop-notifications";
export const MUTE_PREFIX = "octoscode-web:muted-session:";
const DEFAULT_MESSAGE =
  "While this page is open in the background, notify me when a task finishes, fails, or needs input.";

export interface AttentionSettings {
  enabled: boolean;
  pending: boolean;
  available: boolean;
  message: string;
  error: boolean;
  onToggle: () => void;
  sessionMute?: { muted: boolean; toggle: () => void };
}

export interface DesktopEnvironment {
  permission(): NotificationPermission | null;
  requestPermission(): Promise<NotificationPermission>;
  show(body: string, open: () => void, signal: AbortSignal): Promise<void>;
  readPreference(): boolean;
  savePreference(enabled: boolean): void;
}

/** No permission request occurs until the Settings action is explicitly used. */
export class DesktopNotifications {
  #listeners = new Set<() => void>();
  #notices = new Map<string, AbortController>();
  #request = 0;
  #muteFallback = new Map<string, boolean>();
  #settings: AttentionSettings;

  constructor(private readonly environment: DesktopEnvironment) {
    const permission = environment.permission();
    this.#settings = {
      enabled: environment.readPreference() && permission === "granted",
      pending: false,
      available: permission !== null,
      message:
        permission === null
          ? "Browser notifications are unavailable here. Tab counts still work."
          : DEFAULT_MESSAGE,
      error: false,
      onToggle: () => void this.toggle(),
    };
  }

  getSnapshot = (): AttentionSettings => this.#settings;
  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  isMuted(key: string): boolean {
    const fallback = this.#muteFallback.get(key);
    if (fallback !== undefined) return fallback;
    try {
      return localStorage.getItem(key) === "true";
    } catch {
      return false;
    }
  }

  toggleMute(key: string): void {
    const muted = !this.isMuted(key);
    try {
      if (muted) localStorage.setItem(key, "true");
      else localStorage.removeItem(key);
      this.#muteFallback.delete(key);
    } catch {
      this.#muteFallback.set(key, muted);
    }
    this.#update({});
  }

  syncPreference(key: string | null): void {
    if (!key || key === PREFERENCE_KEY) {
      const enabled =
        this.environment.readPreference() &&
        this.environment.permission() === "granted";
      if (!enabled) this.clear();
      this.#update({ enabled });
    } else if (key.startsWith(MUTE_PREFIX)) this.#update({});
  }

  async toggle(): Promise<void> {
    if (this.#settings.pending || !this.#settings.available) return;
    if (this.#settings.enabled) {
      this.#request++;
      this.clear();
      this.#save(false, DEFAULT_MESSAGE);
      return;
    }
    const request = ++this.#request;
    this.#update({ pending: true, error: false });
    try {
      const permission = await this.environment.requestPermission();
      if (request !== this.#request) return;
      this.#save(
        permission === "granted",
        permission === "granted"
          ? DEFAULT_MESSAGE
          : permission === "denied"
            ? "Notifications are blocked. Allow them in browser site settings to enable them here. Tab counts still work."
            : "Permission was not granted. You can enable notifications later. Tab counts still work.",
        permission !== "granted",
      );
    } catch {
      if (request !== this.#request) return;
      this.#save(
        false,
        "Could not enable browser notifications. Tab counts still work; try again when browser permissions are available.",
        true,
      );
    }
  }

  async show(key: string, body: string, onOpen: () => void): Promise<void> {
    // T-0818: desktop notifications are for a hidden/backgrounded page only.
    // A foreground turn finishing after the user returns must not pop one up.
    if (!this.#settings.enabled) return;
    if (document.visibilityState !== "hidden") return;
    if (this.environment.permission() !== "granted") {
      this.clear();
      this.#save(
        false,
        "Notification permission changed. Tab counts still work.",
        true,
      );
      return;
    }
    this.#notices.get(key)?.abort();
    this.#notices.delete(key);
    if (this.#notices.size >= 128) {
      const oldest = this.#notices.keys().next().value!;
      this.#notices.get(oldest)?.abort();
      this.#notices.delete(oldest);
    }
    const notice = new AbortController();
    this.#notices.set(key, notice);
    try {
      await this.environment.show(
        body,
        () => {
          if (notice.signal.aborted) return;
          this.clear();
          onOpen();
        },
        notice.signal,
      );
    } catch {
      if (notice.signal.aborted) return;
      this.clear();
      this.#save(
        false,
        "This browser could not show the notification. Tab counts still work.",
        true,
      );
    }
  }

  clear(): void {
    for (const notice of this.#notices.values()) notice.abort();
    this.#notices.clear();
  }

  dispose(): void {
    this.#request++;
    this.clear();
  }

  #save(enabled: boolean, message: string, error = false): void {
    this.environment.savePreference(enabled);
    this.#update({ enabled, pending: false, message, error });
  }

  #update(patch: Partial<AttentionSettings>): void {
    this.#settings = { ...this.#settings, ...patch };
    for (const listener of this.#listeners) listener();
  }
}

export function desktopEnvironment(
  browser: Window & typeof globalThis = window,
): DesktopEnvironment {
  return {
    permission: () => {
      try {
        return typeof browser.Notification === "function"
          ? browser.Notification.permission
          : null;
      } catch {
        return null;
      }
    },
    requestPermission: () => browser.Notification.requestPermission(),
    show: (body, open, signal) =>
      showBrowserNotice(browser, body, open, signal),
    readPreference: () => {
      try {
        return browser.localStorage.getItem(PREFERENCE_KEY) === "true";
      } catch {
        return false;
      }
    },
    savePreference: (enabled) => {
      try {
        browser.localStorage.setItem(PREFERENCE_KEY, String(enabled));
      } catch {
        // This preference can stay in memory when browser storage is blocked.
      }
    },
  };
}
