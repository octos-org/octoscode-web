import { useState } from "react";
import { useUiText } from "../preferences/ui-text.tsx";
import type { SpendingLimits } from "./spending-limits.ts";
import styles from "../product-settings/ProductSettings.module.css";

export function SpendingLimitSettings({
  limits,
  save,
}: {
  limits: SpendingLimits;
  save: (limits: SpendingLimits) => boolean;
}) {
  const t = useUiText();
  const [saved, setSaved] = useState<boolean | null>(null);
  return (
    <section
      className={styles.browserPreferencesSection}
      aria-label={t("Spending limits")}
    >
      <h3>{t("Spending limits")}</h3>
      <p>
        {t(
          "This browser warns at 80% and asks before sending at the limit. Estimates include priced runs only. Leave a field blank to turn it off.",
        )}
      </p>
      <form
        className={styles.spendingLimits}
        onChange={() => setSaved(null)}
        onSubmit={(event) => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          const value = (name: string) =>
            fields.get(name) === "" ? null : Number(fields.get(name));
          setSaved(save({ daily: value("daily"), session: value("session") }));
        }}
      >
        {(["daily", "session"] as const).map((period) => (
          <label key={period}>
            {period === "daily"
              ? t("Daily limit (USD, UTC)")
              : t("Per-session limit (USD)")}
            <input
              key={limits[period] ?? "off"}
              data-setting={period === "daily" ? "daily" : "session-limit"}
              name={period}
              type="number"
              min="0"
              step="any"
              placeholder={t("Off")}
              defaultValue={limits[period] ?? ""}
            />
          </label>
        ))}
        <button type="submit">{t("Save spending limits")}</button>
      </form>
      <p role="status">
        {saved === null
          ? ""
          : saved
            ? t("Spending limits saved.")
            : t("Couldn’t save spending limits in this browser.")}
      </p>
    </section>
  );
}
