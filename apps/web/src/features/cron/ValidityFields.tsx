import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./ScheduledTasksPage.module.css";

export interface Validity {
  start: string;
  end: string;
}

export function localMinute(ms?: number) {
  if (ms === undefined) return "";
  const d = new Date(ms);
  return new Date(ms - d.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}
export function validityPatch(value: Validity, start?: number, end?: number) {
  const patch: { starts_at_ms?: number | null; ends_at_ms?: number | null } =
    {};
  const parse = (s: string) => (s ? new Date(s).getTime() : null);
  if (value.start !== localMinute(start))
    patch.starts_at_ms = parse(value.start);
  if (value.end !== localMinute(end)) patch.ends_at_ms = parse(value.end);
  if (
    (patch.starts_at_ms != null &&
      (!Number.isFinite(patch.starts_at_ms) ||
        localMinute(patch.starts_at_ms) !== value.start)) ||
    (patch.ends_at_ms != null &&
      (!Number.isFinite(patch.ends_at_ms) ||
        localMinute(patch.ends_at_ms) !== value.end))
  )
    return "Choose a valid date and time.";
  const from = patch.starts_at_ms === undefined ? start : patch.starts_at_ms;
  const until = patch.ends_at_ms === undefined ? end : patch.ends_at_ms;
  return from != null && until != null && from >= until
    ? "The end must be after the start."
    : patch;
}
export function ValidityFields({
  value,
  onChange,
}: {
  value: Validity;
  onChange: (value: Validity) => void;
}) {
  const t = useUiText();
  return (
    <div className={styles.fields}>
      <label className={styles.field}>
        {t("Starts at (local time)")}
        <input
          type="datetime-local"
          value={value.start}
          onChange={(e) => onChange({ ...value, start: e.target.value })}
        />
      </label>
      <label className={styles.field}>
        {t("Ends before (local time)")}
        <input
          type="datetime-local"
          value={value.end}
          onChange={(e) => onChange({ ...value, end: e.target.value })}
        />
      </label>
    </div>
  );
}
