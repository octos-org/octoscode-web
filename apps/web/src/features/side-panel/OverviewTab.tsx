import { lazy, Suspense } from "react";
import type {
  OctosUiClient,
  PlanItem,
  PlanItemStatus,
  PlanUpdated,
} from "@octos-org/octoscode-client/protocol";
import type { OaspAnchorForkSession } from "@octos-org/octoscode-client/oasp-anchors";
import { CheckIcon } from "../../ui/Icon.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./SessionPanelTabs.module.css";

const OaspAnchorsCard = lazy(() =>
  import("../context/OaspAnchorsCard.tsx").then(({ OaspAnchorsCard }) => ({
    default: OaspAnchorsCard,
  })),
);

const CollabPanel = lazy(() =>
  import("../collab/CollabPanel.tsx").then(({ CollabPanel }) => ({
    default: CollabPanel,
  })),
);

export interface OverviewTabProps {
  planAvailable: boolean;
  /** The live plan, while its turn runs. */
  plan: PlanUpdated | null;
  /** The last plan this view saw, after its turn ended. */
  finishedPlan: PlanUpdated | null;
  oaspAvailable?: boolean | undefined;
  oaspClient?: OctosUiClient | null | undefined;
  sessionId?: string | null | undefined;
  canWrite?: boolean | undefined;
  turnRunning?: boolean | undefined;
  onOpenForkedSession?: ((session: OaspAnchorForkSession) => void) | undefined;
  onBranchSwitched?: (() => void | Promise<void>) | undefined;
  onInsertCommand?: ((slashCommand: string) => void) | undefined;
}

export function planProgress(items: readonly PlanItem[]) {
  let completed = 0;
  for (const item of items) if (item.status === "completed") completed += 1;
  return { completed, total: items.length };
}

export function planHeadline(plan: PlanUpdated): string | null {
  return (
    plan.items.find((item) => item.status === "in_progress")?.title ??
    plan.items.find((item) => item.status === "pending")?.title ??
    plan.items.at(-1)?.title ??
    null
  );
}

export function planStatusLabel(status: PlanItemStatus): string {
  return status === "completed"
    ? "Completed"
    : status === "in_progress"
      ? "In progress"
      : status === "failed"
        ? "Failed"
        : "Pending";
}

/** The plan and its progress; updates live. */
export function OverviewTab(props: OverviewTabProps) {
  const t = useUiText();
  const plan = props.plan ?? props.finishedPlan;
  const progress = plan ? planProgress(plan.items) : null;
  return (
    <div className={styles.stack}>
      <section className={styles.section} aria-labelledby="overview-plan">
        <div className={styles.sectionTitle}>
          <h3 id="overview-plan">{t("Plan")}</h3>
          {progress ? (
            <span>
              {!props.plan && progress.completed === 0
                ? t("{count} plan items", { count: progress.total })
                : t("{done} of {total} done", {
                    done: progress.completed,
                    total: progress.total,
                  })}
            </span>
          ) : null}
        </div>
        {!props.planAvailable ? (
          <p className={styles.empty}>
            {t("This server doesn't share plans with the Web app.")}
          </p>
        ) : plan && progress ? (
          <>
            <p className={styles.planHeadline}>
              {planHeadline(plan) ??
                t(props.plan ? "Working on it" : "Last plan")}
            </p>
            {props.plan ? null : (
              <p className={styles.note}>
                {progress.completed < progress.total ? (
                  <>
                    {t("Turn ended")} ·{" "}
                    {t(
                      "Checkmarks show which steps the model marked complete in this plan update.",
                    )}
                  </>
                ) : (
                  t("Its turn has ended. A new plan replaces it.")
                )}
              </p>
            )}
            <div className={styles.meter} aria-hidden="true">
              {plan.items.map((item) => (
                <span key={item.id} data-status={item.status} />
              ))}
            </div>
            <ol className={styles.steps}>
              {plan.items.map((item) => (
                <li key={item.id} data-status={item.status}>
                  <span className={styles.stepMark} aria-hidden="true">
                    {item.status === "completed" ? (
                      <CheckIcon size={12} />
                    ) : null}
                  </span>
                  <span className={styles.stepTitle}>{item.title}</span>
                  <span className="sr-only">
                    {", "}
                    {t(planStatusLabel(item.status))}
                  </span>
                </li>
              ))}
            </ol>
          </>
        ) : (
          <p className={styles.empty}>
            {t(
              "No plan yet. When Octos plans a task, its steps and progress show here.",
            )}
          </p>
        )}
      </section>
      {props.oaspAvailable && props.oaspClient && props.sessionId ? (
        <Suspense fallback={null}>
          <OaspAnchorsCard
            client={props.oaspClient}
            sessionId={props.sessionId}
            canWrite={props.canWrite ?? true}
            turnBusy={Boolean(props.turnRunning)}
            compact
            hideWhenUnavailable
            onOpenForkedSession={props.onOpenForkedSession}
          />
        </Suspense>
      ) : null}
      {props.oaspClient && props.sessionId ? (
        <Suspense fallback={null}>
          <CollabPanel
            client={props.oaspClient}
            sessionId={props.sessionId}
            canWrite={props.canWrite ?? true}
            turnRunning={Boolean(props.turnRunning)}
            onBranchSwitched={props.onBranchSwitched}
            onInsertCommand={props.onInsertCommand}
          />
        </Suspense>
      ) : null}
    </div>
  );
}
