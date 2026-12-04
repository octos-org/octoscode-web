import { useEffect, useState } from "react";
import {
  APPUI_SKILL_ACTION_METHODS,
  APPUI_SKILL_METHODS,
  SKILLS_REVIEWED_INSTALL_FEATURE,
  SKILL_ACTIONS_UI_FEATURE,
  SKILL_ACTION_JOBS_UI_FEATURE,
  supportsFeature,
  supportsMethod,
  type OctosUiClient,
  type UiProtocolCapabilities,
} from "@octos-org/octoscode-client/protocol";
import type { InstalledSkill } from "@octos-org/octoscode-client/skills";
import {
  parseSkillActionJobUpdated,
  skillActionKey,
  type SkillAction,
  type SkillActionInvocation,
  type SkillActionJob,
} from "@octos-org/octoscode-client/skill-actions";
import { ErrorNotice } from "../error/ErrorNotice.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import {
  actionArguments,
  actionArgumentsComplete,
  actionArgumentFields,
  mergeSkillJobs,
  skillJobsActive,
  skillJobStatus,
} from "./action-fields.ts";
import {
  CORE_RELEASES,
  CoreUpgradeNotice,
  coreUpgrade,
} from "../connection/core-requirements.tsx";
import styles from "./SkillsSettings.module.css";

interface SkillsSettingsContentProps {
  client: OctosUiClient;
  profileId: string;
  sessionId: string;
  sessionRef: string | undefined;
  onOpenBackgroundRuns: () => void;
  capabilities: UiProtocolCapabilities;
  /** Opens the surface where a skill source can be reviewed. */
  onManage: () => void;
  /** The connected Core's version: undefined until known, null when unreported. */
  serverVersion?: string | null | undefined;
}

export function SkillsSettingsContent({
  client,
  profileId,
  sessionId,
  sessionRef,
  onOpenBackgroundRuns,
  capabilities,
  onManage,
  serverVersion,
}: SkillsSettingsContentProps) {
  const t = useUiText();
  const reviewedInstallAvailable =
    supportsFeature(capabilities, SKILLS_REVIEWED_INSTALL_FEATURE) &&
    supportsMethod(capabilities, APPUI_SKILL_METHODS.INSTALL_REVIEWED);
  const installUpgrade = coreUpgrade(
    reviewedInstallAvailable,
    CORE_RELEASES.reviewedSkillInstall,
    serverVersion,
  );
  const actionsAvailable =
    supportsFeature(capabilities, SKILL_ACTIONS_UI_FEATURE) &&
    supportsMethod(capabilities, APPUI_SKILL_ACTION_METHODS.LIST) &&
    supportsMethod(capabilities, APPUI_SKILL_ACTION_METHODS.INVOKE);
  const jobsAvailable =
    supportsFeature(capabilities, SKILL_ACTION_JOBS_UI_FEATURE) &&
    supportsMethod(capabilities, APPUI_SKILL_ACTION_METHODS.JOB_LIST) &&
    supportsMethod(capabilities, APPUI_SKILL_ACTION_METHODS.JOB_READ);
  const [installed, setInstalled] = useState<InstalledSkill[] | null>(null);
  const [actions, setActions] = useState<SkillAction[]>([]);
  const [jobs, setJobs] = useState<SkillActionJob[]>([]);
  const [invocation, setInvocation] = useState<SkillActionInvocation | null>(
    null,
  );
  const [argumentValues, setArgumentValues] = useState<
    Record<string, Record<string, string | boolean>>
  >({});
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshToken, setRefreshToken] = useState(0);
  // N90: which step failed, and the server's own words for its details.
  const [error, setError] = useState<{
    title: string;
    reason: unknown;
    retry: boolean;
  } | null>(null);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError(null);
    setInstalled(null);
    setActions([]);
    setJobs([]);
    setInvocation(null);
    void (async () => {
      try {
        const commands = await client.skillCommands(profileId, capabilities);
        const result = await commands.list();
        if (current) setInstalled(result);
      } catch (reason) {
        if (current)
          setError({
            title: t("Installed skills could not be read."),
            reason,
            retry: true,
          });
      }
      if (actionsAvailable) {
        try {
          const commands = await client.skillActionCommands(
            profileId,
            sessionId,
            capabilities,
          );
          const [nextActions, nextJobs] = await Promise.all([
            commands.list(),
            jobsAvailable ? commands.listJobs() : Promise.resolve([]),
          ]);
          if (current) {
            setActions(nextActions);
            setJobs(nextJobs);
          }
        } catch (reason) {
          if (current)
            setError({
              title: t("Skill actions could not be read."),
              reason,
              retry: true,
            });
        }
      }
      if (current) setLoading(false);
    })();
    return () => {
      current = false;
    };
  }, [
    client,
    profileId,
    sessionId,
    capabilities,
    actionsAvailable,
    jobsAvailable,
    refreshToken,
  ]);

  useEffect(() => {
    if (!jobsAvailable) return;
    return client.subscribeNotifications((notification) => {
      const job = parseSkillActionJobUpdated(
        notification,
        profileId,
        sessionId,
      );
      if (job) setJobs((current) => mergeSkillJobs(current, [job]));
    });
  }, [client, profileId, sessionId, jobsAvailable]);

  useEffect(() => {
    if (!jobsAvailable || !skillJobsActive(jobs)) return;
    let current = true;
    const timer = window.setTimeout(() => {
      void client
        .skillActionCommands(profileId, sessionId, capabilities)
        .then((commands) => commands.listJobs())
        .then(
          (latest) => {
            if (current)
              setJobs((existing) => mergeSkillJobs(existing, latest));
          },
          () => {
            // The next live update or explicit Refresh remains available.
          },
        );
    }, 1_500);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [client, profileId, sessionId, capabilities, jobsAvailable, jobs]);

  const invoke = async (action: SkillAction) => {
    if (busyAction) return;
    const fields = actionArgumentFields(action.inputSchema);
    const actionKey = skillActionKey(action);
    const values = argumentValues[actionKey] ?? {};
    if (!action.available || !actionArgumentsComplete(fields, values)) return;
    setBusyAction(actionKey);
    setError(null);
    try {
      const commands = await client.skillActionCommands(
        profileId,
        sessionId,
        capabilities,
        sessionRef,
      );
      const result = await commands.invoke(
        `${action.skillId}/${action.id}`,
        actionArguments(fields, values),
      );
      setInvocation(result);
      if (result.jobs.length) {
        setJobs((current) => mergeSkillJobs(current, result.jobs));
      }
    } catch (reason) {
      setError({
        title: t(
          "The action was not confirmed. Check its result before running it again.",
        ),
        reason,
        retry: false,
      });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className={styles.page}>
      <header className={styles.heading}>
        <div>
          <h2>{t("Skills")}</h2>
          <p>{t("Installed in server Profile {profileId}", { profileId })}</p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={() => setRefreshToken((value) => value + 1)}
        >
          {t("Refresh skills")}
        </button>
      </header>
      {installUpgrade ? (
        <CoreUpgradeNotice upgrade={installUpgrade} className={styles.notice}>
          {t(
            "Installing reviewed skills needs Octos {version} or newer. Skill sources can still be reviewed read-only.",
            { version: installUpgrade.since },
          )}
        </CoreUpgradeNotice>
      ) : null}
      {!reviewedInstallAvailable && !installUpgrade && (
        <p className={styles.notice}>
          {t(
            "Install is only offered when the server can prove it installs exactly the reviewed commit and checksum; everything else is reviewed read-only.",
          )}{" "}
          <a
            href="https://github.com/octos-org/octos/issues/2321"
            target="_blank"
            rel="noreferrer noopener"
          >
            #2321
          </a>
        </p>
      )}
      {supportsMethod(capabilities, APPUI_SKILL_METHODS.INSTALL) ? (
        <button type="button" className={styles.manage} onClick={onManage}>
          {t("Review skill sources")}
        </button>
      ) : null}
      {error ? (
        <ErrorNotice
          title={error.title}
          error={error.reason}
          onRetry={
            error.retry
              ? () => setRefreshToken((value) => value + 1)
              : undefined
          }
        />
      ) : null}
      <section aria-labelledby="installed-skills-heading">
        <h3 id="installed-skills-heading">{t("Installed skills")}</h3>
        {loading && !error ? (
          <p role="status">{t("Waiting for the server…")}</p>
        ) : null}
        {installed?.length === 0 ? (
          <p>
            {t(
              "No skills are installed in this profile. The server may provide tools separately.",
            )}
          </p>
        ) : null}
        <div className={styles.rows}>
          {installed?.map((skill) => (
            <article key={skill.name} className={styles.skill}>
              <div className={styles.skillHeading}>
                <strong>{skill.name}</strong>
                <span>{skill.version ?? t("Version not reported")}</span>
              </div>
              <p>
                {skill.description ??
                  t("Description not reported by the server.")}
              </p>
              <p>
                {skill.sourceRepo ?? t("Source not reported")} ·{" "}
                {skill.toolCount} {t("tools")}
              </p>
              {skill.sourceCommit ? (
                <p>
                  {t("Reviewed commit")} <code>{skill.sourceCommit}</code>
                  {skill.artifactSha256 ? (
                    <>
                      {" · "}
                      <code>{skill.artifactSha256}</code>
                    </>
                  ) : null}
                </p>
              ) : null}
            </article>
          ))}
        </div>
      </section>
      {actionsAvailable ? (
        <section aria-labelledby="skill-actions-heading">
          <h3 id="skill-actions-heading">{t("Actions")}</h3>
          {!actions.length && !loading ? (
            <p>{t("No actions are available.")}</p>
          ) : null}
          <div className={styles.rows}>
            {actions.map((action) => {
              const actionKey = skillActionKey(action);
              return (
                <ActionCard
                  key={actionKey}
                  action={action}
                  values={argumentValues[actionKey] ?? {}}
                  busy={busyAction !== null}
                  invoking={busyAction === actionKey}
                  onValue={(name, value) =>
                    setArgumentValues((current) => ({
                      ...current,
                      [actionKey]: {
                        ...current[actionKey],
                        [name]: value,
                      },
                    }))
                  }
                  onInvoke={() => void invoke(action)}
                />
              );
            })}
          </div>
        </section>
      ) : null}
      {invocation?.run ? (
        <p role="status">
          {t("Background run accepted.")}{" "}
          <button type="button" onClick={onOpenBackgroundRuns}>
            {t("View background runs")}
          </button>
        </p>
      ) : null}
      {invocation?.execution === "sync" ? (
        <section aria-labelledby="invocation-result-heading">
          <h3 id="invocation-result-heading">{t("Action result")}</h3>
          {invocation.results.map((result, index) => (
            <pre key={index} className={styles.output}>
              {result.output}
            </pre>
          ))}
        </section>
      ) : null}
      {jobsAvailable ? (
        <section aria-labelledby="skill-jobs-heading">
          <h3 id="skill-jobs-heading">{t("Action jobs")}</h3>
          {!jobs.length ? <p>{t("No action jobs yet.")}</p> : null}
          <div className={styles.rows}>
            {jobs.map((job) => (
              <article key={job.id} className={styles.job}>
                <div className={styles.skillHeading}>
                  <strong>{job.actionId}</strong>
                  <span data-job-status={job.status}>
                    {skillJobStatus(job.status, t)}
                  </span>
                </div>
                <small>{job.id}</small>
                {job.output ? (
                  <pre className={styles.output}>{job.output}</pre>
                ) : null}
                {job.error ? <p className={styles.error}>{job.error}</p> : null}
                {job.result !== undefined ? (
                  <details>
                    <summary>{t("Result details")}</summary>
                    <pre className={styles.output}>
                      {JSON.stringify(job.result, null, 2)}
                    </pre>
                  </details>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function ActionCard({
  action,
  values,
  busy,
  invoking,
  onValue,
  onInvoke,
}: {
  action: SkillAction;
  values: Record<string, string | boolean>;
  busy: boolean;
  invoking: boolean;
  onValue: (name: string, value: string | boolean) => void;
  onInvoke: () => void;
}) {
  const t = useUiText();
  const fields = actionArgumentFields(action.inputSchema);
  const complete = actionArgumentsComplete(fields, values);
  return (
    <article className={styles.action}>
      <div className={styles.skillHeading}>
        <strong>{action.label}</strong>
        <span>
          {action.execution === "background" ? t("Background") : t("Immediate")}
        </span>
      </div>
      {action.description ? <p>{action.description}</p> : null}
      <small>
        {action.skillId}/{action.id}
      </small>
      {fields.map((field) => {
        const id = `skill-action-${encodeURIComponent(skillActionKey(action))}-${encodeURIComponent(field.name)}`;
        const value = values[field.name];
        if (field.type === "boolean") {
          return (
            <label key={field.name} className={styles.checkbox} htmlFor={id}>
              <input
                id={id}
                type="checkbox"
                checked={value === true}
                disabled={busy}
                onChange={(event) => onValue(field.name, event.target.checked)}
              />
              {field.name}
            </label>
          );
        }
        return (
          <label key={field.name} htmlFor={id}>
            {field.name}
            {field.type === "json" ? (
              <textarea
                id={id}
                name={field.name}
                rows={3}
                value={typeof value === "string" ? value : ""}
                disabled={busy}
                required
                placeholder={field.jsonType === "array" ? "[]" : "{}"}
                onChange={(event) => onValue(field.name, event.target.value)}
              />
            ) : (
              <input
                id={id}
                name={field.name}
                autoComplete="off"
                type={
                  field.type === "number" || field.type === "integer"
                    ? "number"
                    : "text"
                }
                step={field.type === "integer" ? 1 : "any"}
                value={typeof value === "string" ? value : ""}
                disabled={busy}
                required
                onChange={(event) => onValue(field.name, event.target.value)}
              />
            )}
          </label>
        );
      })}
      {!action.available ? (
        <p>{action.unavailableReason ?? t("This action is unavailable.")}</p>
      ) : null}
      <button
        type="button"
        disabled={busy || !action.available || !complete}
        onClick={onInvoke}
      >
        {invoking ? t("Invoking…") : t("Invoke")}
      </button>
    </article>
  );
}
