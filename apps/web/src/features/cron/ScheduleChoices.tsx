import { useId } from "react";
import {
  WEEKDAYS,
  type IntervalUnit,
  type Weekday,
  type ScheduleDraft,
  type RepeatKind,
} from "./schedule-form.ts";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./ScheduledTasksPage.module.css";
const REPEATS: readonly { value: RepeatKind; label: string }[] = [
  { value: "daily", label: "Every day" },
  { value: "weekdays", label: "Weekdays" },
  { value: "weekly", label: "Every week" },
  { value: "monthly", label: "Every month" },
  { value: "interval", label: "At an interval" },
  { value: "once", label: "Once" },
  { value: "folder", label: "When new files arrive" },
];

export function ScheduleChoices({
  draft,
  disabled,
  onChange,
  allowFolder,
}: {
  draft: ScheduleDraft;
  disabled: boolean;
  onChange: (patch: Partial<ScheduleDraft>) => void;
  allowFolder: boolean;
}) {
  const t = useUiText();
  const name = useId();
  return (
    <>
      <div className={styles.choices}>
        {REPEATS.filter(
          (repeat) => repeat.value !== "folder" || allowFolder,
        ).map((repeat) => (
          <label key={repeat.value} className={styles.choice}>
            <input
              type="radio"
              name={name}
              checked={draft.repeat === repeat.value}
              disabled={disabled}
              onChange={() => onChange({ repeat: repeat.value })}
            />
            <span>{t(repeat.label)}</span>
          </label>
        ))}
      </div>
      {(draft.repeat !== "folder" || allowFolder) && (
        <RepeatFields draft={draft} disabled={disabled} onChange={onChange} />
      )}
    </>
  );
}
function RepeatFields({
  draft,
  disabled,
  onChange,
}: {
  draft: ScheduleDraft;
  disabled: boolean;
  onChange: (patch: Partial<ScheduleDraft>) => void;
}) {
  const t = useUiText();
  if (draft.repeat === "folder") {
    return (
      <>
        <label className={styles.field}>
          {t("Workspace subfolder")}
          <input
            value={draft.folder}
            placeholder={t("e.g. inbox")}
            onChange={(event) => onChange({ folder: event.target.value })}
          />
        </label>
        <p className={styles.hint}>
          {t(
            "Only new files directly in this folder run the task, up to 10 at a time. Save results outside this folder.",
          )}
        </p>
      </>
    );
  }
  if (draft.repeat === "once") {
    return (
      <div className={styles.inline}>
        <label className={styles.field}>
          {t("Run at")}
          <input
            type="datetime-local"
            value={draft.at}
            disabled={disabled}
            onChange={(event) => onChange({ at: event.target.value })}
          />
        </label>
      </div>
    );
  }
  if (draft.repeat === "interval") {
    return (
      <div className={styles.inline}>
        <label className={styles.field}>
          {t("Every")}
          <input
            type="text"
            inputMode="numeric"
            value={draft.every}
            disabled={disabled}
            onChange={(event) => onChange({ every: event.target.value })}
          />
        </label>
        <label className={styles.field}>
          {t("Unit")}
          <select
            value={draft.unit}
            disabled={disabled}
            onChange={(event) =>
              onChange({ unit: event.target.value as IntervalUnit })
            }
          >
            <option value="hours">{t("hours")}</option>
            <option value="minutes">{t("minutes")}</option>
          </select>
        </label>
      </div>
    );
  }
  return (
    <div className={styles.inline}>
      {draft.repeat === "weekly" ? (
        <label className={styles.field}>
          {t("Day")}
          <select
            value={draft.weekday}
            disabled={disabled}
            onChange={(event) =>
              onChange({ weekday: event.target.value as Weekday })
            }
          >
            {WEEKDAYS.map((day) => (
              <option key={day.value} value={day.value}>
                {t(day.label)}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      {draft.repeat === "monthly" ? (
        <label className={styles.field}>
          {t("Day of month")}
          <input
            type="number"
            min={1}
            max={31}
            required
            disabled={disabled}
            value={draft.monthDay}
            onChange={(event) => onChange({ monthDay: event.target.value })}
          />
          {Number(draft.monthDay) > 28 && (
            <small>{t("Months without this day are skipped.")}</small>
          )}
        </label>
      ) : null}
      <label className={styles.field}>
        {t("Time")}
        <input
          type="time"
          value={draft.time}
          disabled={disabled}
          onChange={(event) => onChange({ time: event.target.value })}
        />
      </label>
    </div>
  );
}
