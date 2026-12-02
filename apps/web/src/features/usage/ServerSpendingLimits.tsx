import { useEffect, useRef, useState } from "react";
import type { OctosUiClient } from "@octos-org/octoscode-client/protocol";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "../product-settings/ProductSettings.module.css";

type Receipt = Awaited<ReturnType<OctosUiClient["getProfileSpendLimits"]>>;

function dollars(amount: number | null) {
  if (amount === null) return "";
  const digits = String(amount).padStart(7, "0");
  const fraction = digits.slice(-6).replace(/0+$/, "");
  return digits.slice(0, -6) + (fraction ? "." + fraction : "");
}

function micros(text: string) {
  if (text === "") return null;
  if (!/^(?:\d+(?:\.\d{0,6})?|\.\d{1,6})$/.test(text)) return undefined;
  const [whole, fraction = ""] = text.split(".");
  const amount = Number(whole + fraction.padEnd(6, "0"));
  return Number.isSafeInteger(amount) ? amount : undefined;
}

export function ServerSpendingLimits({
  client,
  writable,
}: {
  client: OctosUiClient;
  writable: boolean;
}) {
  const t = useUiText();
  const [data, setData] = useState<Receipt | null>(null);
  const [daily, setDaily] = useState("");
  const [session, setSession] = useState("");
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState("");
  const [reload, setReload] = useState(0);
  const generation = useRef(0);
  function accept(receipt: Receipt) {
    setData(receipt);
    setDaily(dollars(receipt.limits.daily_microusd));
    setSession(dollars(receipt.limits.per_session_microusd));
  }
  useEffect(() => {
    const current = ++generation.current;
    setBusy(true);
    setData(null);
    setDaily("");
    setSession("");
    setNotice("");
    void client
      .getProfileSpendLimits()
      .then((receipt) => {
        if (current === generation.current) accept(receipt);
      })
      .catch(() => {
        if (current === generation.current)
          setNotice("Could not read server spending limits.");
      })
      .finally(() => {
        if (current === generation.current) setBusy(false);
      });
    return () => {
      generation.current++;
    };
  }, [client, reload]);

  async function save() {
    if (!data || busy || !writable) return;
    const current = generation.current;
    const day = micros(daily);
    const perSession = micros(session);
    if (day === undefined || perSession === undefined) {
      setNotice(
        "Enter a nonnegative USD amount with up to six decimal places.",
      );
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      const receipt = await client.setProfileSpendLimits(data.revision, {
        daily_microusd: day,
        per_session_microusd: perSession,
      });
      if (current !== generation.current) return;
      accept(receipt);
      setNotice("Server spending limits saved.");
    } catch {
      if (current !== generation.current) return;
      setData(null);
      setNotice(
        "Save was not confirmed. Reload the server limits before editing again.",
      );
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }

  return (
    <section
      className={styles.browserPreferencesSection}
      aria-label={t("Server spending limits")}
    >
      <h3>{t("Server spending limits")}</h3>
      <p>
        {t(
          "Limits apply across this profile, including scheduled and IM turns. Leave blank to disable a limit. Zero allows only free calls without approval.",
        )}
      </p>
      <form
        className={styles.spendingLimits}
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <label>
          {t("Daily limit (USD, UTC)")}
          <input
            inputMode="decimal"
            maxLength={24}
            disabled={!data || !writable || busy}
            value={daily}
            onChange={(event) => {
              setDaily(event.target.value);
              setNotice("");
            }}
          />
        </label>
        <label>
          {t("Per-session limit (USD)")}
          <input
            inputMode="decimal"
            maxLength={24}
            disabled={!data || !writable || busy}
            value={session}
            onChange={(event) => {
              setSession(event.target.value);
              setNotice("");
            }}
          />
        </label>
        {writable && (
          <button disabled={busy || !data}>{t("Save server limits")}</button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => setReload((value) => value + 1)}
        >
          {t("Reload server limits")}
        </button>
      </form>
      <p role="status">
        {notice
          ? t(notice)
          : busy
            ? t("Loading…")
            : !writable
              ? t("You can view these limits.")
              : ""}
      </p>
    </section>
  );
}
