import { useEffect, useState } from "react";
import { isRecord } from "@octos-org/octoscode-client/protocol";
import { serverApiUrl } from "@octos-org/octoscode-client/server-url";
import { isUiLanguage } from "./model.ts";
import { usePreferences } from "./preferences.tsx";
import { useUiText } from "./ui-text.tsx";
import styles from "../product-settings/ProductSettings.module.css";

interface Connection {
  endpoint: string;
  token: string;
}

type ProfileHome =
  | { status: "loaded"; profile: string; home: unknown }
  | { status: "unavailable" | "denied" | "failed" };

async function readHome(
  { endpoint, token }: Connection,
  signal: AbortSignal,
): Promise<ProfileHome> {
  const response = await fetch(serverApiUrl(endpoint, "my/profile"), {
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${token.trim()}`,
    },
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    signal,
  });
  if (response.status === 401 || response.status === 403)
    return { status: "denied" };
  if (response.status === 404) return { status: "unavailable" };
  if (!response.ok) return { status: "failed" };
  const data: unknown = await response.json();
  if (
    !isRecord(data) ||
    typeof data.id !== "string" ||
    !data.id ||
    !isRecord(data.config)
  ) {
    return { status: "failed" };
  }
  return { status: "loaded", profile: data.id, home: data.config.home };
}

function ProfileHomeContents({ endpoint, token }: Connection) {
  const t = useUiText();
  const preferences = usePreferences();
  const [result, setResult] = useState<ProfileHome | null>(null);
  const [showAll, setShowAll] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    void readHome({ endpoint, token }, controller.signal)
      .catch((): ProfileHome => ({ status: "failed" }))
      .then((value) => {
        if (!controller.signal.aborted) setResult(value);
      });
    return () => controller.abort();
  }, [endpoint, token]);
  if (!result) return <p role="status">{t("Loading…")}</p>;
  if (result.status !== "loaded") {
    const messages = {
      denied:
        "This connection does not have access to the account’s previous home settings.",
      unavailable: "This server does not offer previous home settings.",
      failed:
        "Could not load previous home settings. Close and reopen this section to retry.",
    } as const;
    return <p role="status">{t(messages[result.status])}</p>;
  }
  const { home, profile } = result;
  if (home == null || (isRecord(home) && !Object.keys(home).length)) {
    return <p>{t("No previous home settings for {profile}.", { profile })}</p>;
  }
  const settings =
    isRecord(home) && isRecord(home.settings) ? home.settings : {};
  const city = typeof settings.city === "string" ? settings.city : null;
  const clock =
    typeof settings.clock_format === "string" ? settings.clock_format : null;
  const lang = settings.lang;
  return (
    <>
      <p>{t("Saved on the server for {profile}.", { profile })}</p>
      <dl>
        {city && (
          <>
            <dt>{t("City")}</dt>
            <dd>{city}</dd>
          </>
        )}
        {clock && (
          <>
            <dt>{t("Clock format")}</dt>
            <dd>{clock}</dd>
          </>
        )}
        {isUiLanguage(lang) && (
          <>
            <dt>{t("Language")}</dt>
            <dd>{lang === "zh" ? "简体中文" : "English"}</dd>
          </>
        )}
      </dl>
      {isUiLanguage(lang) && lang !== preferences.language && (
        <button
          type="button"
          className={styles.secondaryButton}
          onClick={() => preferences.setLanguage(lang)}
        >
          {t("Use this language in browser preferences")}
        </button>
      )}
      <p>
        {t(
          "Save browser preferences to keep a language change on this browser. The original settings stay on the server.",
        )}
      </p>
      <details onToggle={(event) => setShowAll(event.currentTarget.open)}>
        <summary>{t("All original home settings")}</summary>
        {showAll && (
          <pre className={styles.homeValues}>
            {JSON.stringify(home, null, 2)}
          </pre>
        )}
      </details>
    </>
  );
}

export function PreviousHomeSettings(props: Connection) {
  const t = useUiText();
  const [open, setOpen] = useState(false);
  return (
    <details
      className={styles.previousHome}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary data-setting="previous-home">
        {t("Previous home settings")}
      </summary>
      {open && <ProfileHomeContents {...props} />}
    </details>
  );
}
