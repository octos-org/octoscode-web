import { useCallback, useEffect, useState, type FormEvent } from "react";
import type { Goal, GoalCommands } from "@octos-org/octoscode-client/goals";
import { errorMessage } from "../../shared/errors.ts";
import { useUiText, type UiText } from "../preferences/ui-text.tsx";
import styles from "./GoalsPage.module.css";

const REFRESH_MS = 5_000;

type Schedule = "until-done" | "interval" | "cron";

function statusLabel(goal: Goal, t: UiText) {
  switch (goal.status) {
    case "active":
      return t("Active");
    case "paused":
      return t("Paused");
    case "completed":
      return t("Done");
    case "failed":
      return t("Failed");
    case "cancelled":
      return t("Cancelled");
  }
}

function scheduleLabel(goal: Goal, t: UiText) {
  if (goal.cronExpr)
    return t("Cron {expression}", { expression: goal.cronExpr });
  if (goal.intervalSecs)
    return goal.intervalSecs % 60 === 0
      ? t("Every {minutes} min", { minutes: goal.intervalSecs / 60 })
      : t("Every {seconds} s", { seconds: goal.intervalSecs });
  return t("Back to back until done");
}

/**
 * Octos 3.0 goals: create one for this workspace, follow its turns, pause,
 * resume, run a turn now, open its session, or delete it.
 */
export function GoalsPage({
  commands,
  workspaceRoot,
  workspaceName,
  onOpenSession,
  onCreated,
}: {
  commands: Promise<GoalCommands>;
  workspaceRoot: string | null;
  /** A team workspace shows its name; its folder on the server stays hidden. */
  workspaceName: string;
  onOpenSession: (goal: Goal) => void;
  /** The server made a session for the goal; the sidebar lists it. */
  onCreated: () => void;
}) {
  const t = useUiText();
  const [goals, setGoals] = useState<Goal[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [prompt, setPrompt] = useState("");
  const [schedule, setSchedule] = useState<Schedule>("until-done");
  const [minutes, setMinutes] = useState("60");
  const [cron, setCron] = useState("0 9 * * 1-5");
  const [maxTurns, setMaxTurns] = useState("");

  const refresh = useCallback(async () => {
    try {
      setGoals(await (await commands).list());
      setError(null);
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }, [commands]);

  useEffect(() => {
    void refresh();
  }, [refresh]);
  const running = goals?.some((goal) => goal.status === "active") ?? false;
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [refresh, running]);

  async function act(
    key: string,
    work: (goals: GoalCommands) => Promise<unknown>,
  ) {
    setBusy(key);
    setError(null);
    try {
      await work(await commands);
      await refresh();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(null);
    }
  }

  function create(event: FormEvent) {
    event.preventDefault();
    const turns = Number.parseInt(maxTurns, 10);
    const everyMinutes = Number.parseInt(minutes, 10);
    void act("create", async (goals) => {
      await goals.create({
        title: title.trim(),
        prompt: prompt.trim(),
        workspaceRoot: workspaceRoot ?? undefined,
        maxTurns: turns > 0 ? turns : undefined,
        intervalSecs:
          schedule === "interval" && everyMinutes > 0
            ? everyMinutes * 60
            : undefined,
        cronExpr: schedule === "cron" ? cron.trim() : undefined,
      });
      setTitle("");
      setPrompt("");
      onCreated();
    });
  }

  return (
    <div className={styles.scroll}>
      <section className={styles.page} aria-label={t("Goals")}>
        <header className={styles.heading}>
          <div>
            <h2>{t("Goals")}</h2>
            <p>
              {t(
                "Octos works on a goal in its own session, one turn at a time: back to back, every few minutes, or on a cron schedule, until it reports the goal done or reaches the turn limit.",
              )}
            </p>
          </div>
          <button
            type="button"
            disabled={Boolean(busy)}
            onClick={() => void refresh()}
          >
            {t("Refresh")}
          </button>
        </header>

        <form className={styles.form} onSubmit={create}>
          <label>
            <span>{t("Goal")}</span>
            <input
              required
              value={title}
              placeholder={t("Keep the main branch green")}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          <label>
            <span>{t("Instructions for each turn")}</span>
            <textarea
              required
              rows={3}
              value={prompt}
              placeholder={t(
                "Run the tests, fix the first failure you find, and say GOAL_COMPLETE when everything passes.",
              )}
              onChange={(event) => setPrompt(event.target.value)}
            />
          </label>
          <div className={styles.row}>
            <label>
              <span>{t("When")}</span>
              <select
                value={schedule}
                onChange={(event) =>
                  setSchedule(event.target.value as Schedule)
                }
              >
                <option value="until-done">
                  {t("Back to back until done")}
                </option>
                <option value="interval">{t("Every few minutes")}</option>
                <option value="cron">{t("On a cron schedule")}</option>
              </select>
            </label>
            {schedule === "interval" ? (
              <label>
                <span>{t("Minutes between turns")}</span>
                <input
                  type="number"
                  min={1}
                  required
                  value={minutes}
                  onChange={(event) => setMinutes(event.target.value)}
                />
              </label>
            ) : null}
            {schedule === "cron" ? (
              <label>
                <span>{t("Cron expression")}</span>
                <input
                  required
                  value={cron}
                  spellCheck={false}
                  onChange={(event) => setCron(event.target.value)}
                />
              </label>
            ) : null}
            <label>
              <span>{t("Turn limit")}</span>
              <input
                type="number"
                min={1}
                value={maxTurns}
                placeholder={t("Server default")}
                onChange={(event) => setMaxTurns(event.target.value)}
              />
            </label>
          </div>
          <div className={styles.formFooter}>
            <span>
              {workspaceRoot
                ? t("Runs in {workspace}", { workspace: workspaceName })
                : t("Runs in the server's default workspace")}
            </span>
            <button
              type="submit"
              className={styles.primary}
              disabled={Boolean(busy) || !title.trim() || !prompt.trim()}
            >
              {busy === "create" ? t("Creating…") : t("Create goal")}
            </button>
          </div>
        </form>

        {error ? (
          <p className={styles.error} role="alert">
            {error}
          </p>
        ) : null}

        {goals === null ? (
          <p className={styles.empty}>{t("Loading goals…")}</p>
        ) : goals.length === 0 ? (
          <p className={styles.empty}>{t("No goals yet.")}</p>
        ) : (
          <ul className={styles.list} aria-label={t("Goals")}>
            {goals.map((goal) => (
              <li key={goal.id} className={styles.goal}>
                <div className={styles.goalHead}>
                  <h3>{goal.title}</h3>
                  <span className={styles.status} data-status={goal.status}>
                    {statusLabel(goal, t)}
                  </span>
                </div>
                <p className={styles.meta}>
                  {`${scheduleLabel(goal, t)} · ${t("{done} of {limit} turns", {
                    done: goal.turnsRun,
                    limit: goal.maxTurns,
                  })}`}
                </p>
                {goal.lastError ? (
                  <p className={styles.lastError}>{goal.lastError}</p>
                ) : goal.lastSummary ? (
                  <p className={styles.summary}>{goal.lastSummary}</p>
                ) : null}
                <div className={styles.actions}>
                  {goal.status === "active" || goal.status === "paused" ? (
                    <button
                      type="button"
                      disabled={Boolean(busy)}
                      onClick={() =>
                        void act(goal.id, (goals) =>
                          goals.setStatus(
                            goal.id,
                            goal.status === "active" ? "paused" : "active",
                          ),
                        )
                      }
                    >
                      {goal.status === "active" ? t("Pause") : t("Resume")}
                    </button>
                  ) : null}
                  {goal.status === "active" ? (
                    <button
                      type="button"
                      disabled={Boolean(busy)}
                      onClick={() =>
                        void act(`run:${goal.id}`, (goals) =>
                          goals.runNow(goal.id),
                        )
                      }
                    >
                      {busy === `run:${goal.id}`
                        ? t("Running…")
                        : t("Run a turn now")}
                    </button>
                  ) : null}
                  <button type="button" onClick={() => onOpenSession(goal)}>
                    {t("Open session")}
                  </button>
                  <button
                    type="button"
                    className={
                      confirmDelete === goal.id ? styles.danger : undefined
                    }
                    disabled={Boolean(busy)}
                    onClick={() => {
                      if (confirmDelete !== goal.id) {
                        setConfirmDelete(goal.id);
                        return;
                      }
                      setConfirmDelete(null);
                      void act(goal.id, (goals) => goals.remove(goal.id));
                    }}
                  >
                    {confirmDelete === goal.id
                      ? t("Confirm delete")
                      : t("Delete")}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
