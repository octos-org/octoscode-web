import { useState, type FormEvent } from "react";
import type { CronJob, CronPatch } from "@octos-org/octoscode-client/cron";
import { useUiText } from "../preferences/ui-text.tsx";
import {
  describeSchedule,
  draftSchedule,
  initialDraft,
  calendarPreset,
  isFolderSchedule,
  type ScheduleDraft,
} from "./schedule-form.ts";
import { ScheduleChoices } from "./ScheduleChoices.tsx";
import {
  ValidityFields,
  localMinute,
  validityPatch,
} from "./ValidityFields.tsx";
import { errorMessage } from "../../shared/errors.ts";
import styles from "./ScheduledTasksPage.module.css";

function existingSchedule(job: CronJob): ScheduleDraft {
  const base = initialDraft(job.timezone ?? "UTC");
  const s = job.schedule;
  if (isFolderSchedule(s)) return { ...base, repeat: "folder", folder: s.path };
  if (!s || typeof s !== "object") return base;
  if ("expr" in s && typeof s.expr === "string") {
    const p = calendarPreset(s.expr);
    if (!p) return { ...base, cron: s.expr };
    return {
      ...base,
      repeat: p.repeat,
      time: p.time,
      ...(p.repeat === "weekly" ? { weekday: p.day.value } : {}),
      ...(p.repeat === "monthly" ? { monthDay: p.monthDay } : {}),
    };
  }
  if ("every_ms" in s && typeof s.every_ms === "number") {
    const hours = s.every_ms % 3600000 === 0;
    return {
      ...base,
      repeat: "interval",
      unit: hours ? "hours" : "minutes",
      every: String(s.every_ms / (hours ? 3600000 : 60000)),
    };
  }
  if (
    "at_ms" in s &&
    typeof s.at_ms === "number" &&
    Number.isFinite(new Date(s.at_ms).getTime())
  )
    return { ...base, repeat: "once", at: localMinute(s.at_ms) };
  return base;
}

export function ScheduledJobEditor({
  job,
  allowFolder,
  blocked,
  onSave,
  onClose,
}: {
  job: CronJob;
  allowFolder: boolean;
  blocked: boolean;
  onSave: (revision: string, patch: CronPatch) => Promise<void>;
  onClose: () => void;
}) {
  const t = useUiText();
  // Keep the starting revision and dates while the list refreshes in the background.
  const [original] = useState(job);
  const [field, setField] = useState<"schedule" | "message" | "window">(
    "schedule",
  );
  const [initial] = useState(() => existingSchedule(job));
  const [draft, setDraft] = useState(initial);
  const scheduleChanged = Object.keys(draft).some(
    (key) =>
      draft[key as keyof ScheduleDraft] !== initial[key as keyof ScheduleDraft],
  );
  const canSave =
    job.revision === original.revision &&
    (field !== "schedule" || scheduleChanged);
  const [message, setMessage] = useState("");
  const [window, setWindow] = useState(() => ({
    start: localMinute(job.startsAt),
    end: localMinute(job.endsAt),
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!canSave || blocked || saving || !original.revision) return;
    let patch: CronPatch;
    if (field === "schedule") {
      const planned = draftSchedule(draft);
      if (typeof planned === "string") {
        setError(t(planned));
        return;
      }
      patch = {
        schedule: planned.schedule,
        timezone: planned.timezone ?? null,
      };
    } else if (field === "message") {
      if (!message.trim()) {
        setError(t("Write what this task should do."));
        return;
      }
      patch = { message: message.trim() };
    } else {
      const bounds = validityPatch(window, original.startsAt, original.endsAt);
      if (typeof bounds === "string") {
        setError(t(bounds));
        return;
      }
      if (!Object.keys(bounds).length) {
        onClose();
        return;
      }
      patch = bounds;
    }
    setSaving(true);
    setError("");
    try {
      await onSave(original.revision, patch);
      onClose();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setSaving(false);
    }
  }
  return (
    <form className={styles.create} onSubmit={save}>
      <fieldset className={styles.group} disabled={saving || blocked}>
        <legend>{t("Edit task")}</legend>
        <label className={styles.field}>
          {t("Change")}
          <select
            value={field}
            onChange={(e) => {
              setField(e.target.value as typeof field);
              setError("");
            }}
          >
            <option value="schedule">{t("Replace schedule")}</option>
            <option value="message">{t("Replace task prompt")}</option>
            <option value="window">{t("Validity window")}</option>
          </select>
        </label>
        {field === "schedule" ? (
          <>
            <p className={styles.hint}>
              {t("Current schedule: {schedule}", {
                schedule: describeSchedule(
                  original.schedule,
                  t,
                  original.timezone,
                ),
              })}
            </p>
            <ScheduleChoices
              draft={draft}
              disabled={!!draft.cron.trim()}
              onChange={(patch) => setDraft((v) => ({ ...v, ...patch }))}
              allowFolder={allowFolder}
            />
            {draft.repeat !== "folder" ? (
              <label className={styles.field}>
                {t("Cron expression")}
                <input
                  value={draft.cron}
                  onChange={(e) => setDraft({ ...draft, cron: e.target.value })}
                />
              </label>
            ) : null}
            {draft.cron.trim() ||
            ["weekly", "daily", "weekdays", "monthly"].includes(
              draft.repeat,
            ) ? (
              <label className={styles.field}>
                {t("Timezone")}
                <input
                  value={draft.timezone}
                  onChange={(e) =>
                    setDraft({ ...draft, timezone: e.target.value })
                  }
                />
              </label>
            ) : null}
          </>
        ) : field === "message" ? (
          <label className={styles.field}>
            {t("New task prompt")}
            <textarea
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </label>
        ) : (
          <ValidityFields value={window} onChange={setWindow} />
        )}
        {job.revision !== original.revision && (
          <p className={styles.reason}>
            {t(
              "This task changed. Reopen the editor to use its current settings.",
            )}
          </p>
        )}
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.actions}>
          <button type="submit" disabled={!canSave}>
            {t("Save changes")}
          </button>
          <button type="button" onClick={onClose}>
            {t("Cancel")}
          </button>
        </div>
      </fieldset>
    </form>
  );
}
