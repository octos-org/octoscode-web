import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  bindPreferencesDocument,
  DisplayPreferencesStore,
  isUiLanguage,
  type UiLanguage,
} from "./model.ts";
import { UiTextProvider } from "./ui-text.tsx";

const PreferencesContext = createContext<DisplayPreferencesStore | null>(null);
const fallbackStore = new DisplayPreferencesStore();
const ignoreChange = () => {};
const cannotSave = () => false;

function defaultUiLanguage(): UiLanguage {
  const configured = import.meta.env.VITE_OCTOS_DEFAULT_LANGUAGE?.trim();
  return isUiLanguage(configured) ? configured : "zh";
}

function createBrowserStore() {
  let storage: Storage | null = null;
  try {
    storage = typeof window === "undefined" ? null : window.localStorage;
  } catch {
    // Storage access may be disabled independently of the rest of the browser.
  }
  return new DisplayPreferencesStore(storage, defaultUiLanguage());
}

/** Mount once above App. Display changes never key or replace the Session tree. */
export function PreferencesProvider({
  children,
  store,
}: {
  children: ReactNode;
  store?: DisplayPreferencesStore;
}) {
  const [ownedStore] = useState(() => store ?? createBrowserStore());
  const snapshot = useSyncExternalStore(
    ownedStore.subscribe,
    ownedStore.getSnapshot,
    ownedStore.getSnapshot,
  );
  useLayoutEffect(() => {
    if (typeof document !== "undefined")
      return bindPreferencesDocument(ownedStore, document.documentElement);
  }, [ownedStore]);
  return (
    <PreferencesContext.Provider value={ownedStore}>
      <UiTextProvider language={snapshot.language}>{children}</UiTextProvider>
    </PreferencesContext.Provider>
  );
}

export function usePreferences() {
  const providedStore = useContext(PreferencesContext);
  const store = providedStore ?? fallbackStore;
  const snapshot = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );
  return useMemo(
    () => ({
      ...snapshot,
      setTheme: providedStore?.setTheme ?? ignoreChange,
      setLanguage: providedStore?.setLanguage ?? ignoreChange,
      toggleLanguage: providedStore?.toggleLanguage ?? ignoreChange,
      setVimMode: providedStore?.setVimMode ?? ignoreChange,
      setTextSize: providedStore?.setTextSize ?? ignoreChange,
      setDensity: providedStore?.setDensity ?? ignoreChange,
      setMotion: providedStore?.setMotion ?? ignoreChange,
      save: providedStore?.save ?? cannotSave,
      getSavedDisplay:
        providedStore?.getSavedDisplay ?? fallbackStore.getSavedDisplay,
      applyImported: providedStore?.applyImported ?? cannotSave,
      toggleFavoriteTemplate:
        providedStore?.toggleFavoriteTemplate ?? ignoreChange,
      recordTemplateUse: providedStore?.recordTemplateUse ?? ignoreChange,
    }),
    [providedStore, snapshot],
  );
}
