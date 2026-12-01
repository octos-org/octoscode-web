import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useUiText } from "../preferences/ui-text.tsx";
import { DispatchWindowBlocked } from "./dispatch-window.ts";
import { randomUUID } from "../../shared/uuid.ts";
import { isRecord } from "../../shared/guards.ts";
import {
  swarmApi,
  SwarmHttpError,
  type DispatchDetail,
  type DispatchCosts,
} from "./api.ts";
import { useSwarm, failure } from "./use-swarm.ts";
import { swarmLocation, writeSwarmLocation } from "./route.ts";
import styles from "./SwarmPage.module.css";

function Evidence({ detail }: { detail: DispatchDetail }) {
  const t = useUiText();
  return (
    <>
      <h3>{detail.contract}</h3>
      <p>
        {label(detail.topology, t)} · {label(detail.outcome, t)} ·{" "}
        {t("{done}/{total} subtasks", {
          done: detail.completed,
          total: detail.total,
        })}
      </p>
      <ul>
        {detail.subtasks.map((sub) => (
          <li key={sub.id}>
            <strong>{sub.label}</strong> · {label(sub.status, t)} ·{" "}
            {sub.attempts === 1
              ? t("1 attempt")
              : t("{count} attempts", { count: sub.attempts })}
            {sub.output && <pre>{sub.output}</pre>}
            {sub.error && <pre>{sub.error}</pre>}
          </li>
        ))}
      </ul>
      {detail.validators.length > 0 && (
        <>
          <h3>{t("Validation results")}</h3>
          <ul>
            {detail.validators.map((v, i) => (
              <li key={i}>
                {v.name} · {v.passed ? t("Passed") : t("Failed")} {v.message}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function CostAttribution({ costs }: { costs: DispatchCosts }) {
  const t = useUiText();
  return (
    <>
      <h3>{t("Cost attribution")}</h3>
      {costs.rows.length ? (
        <>
          <p>
            {t("Total (USD)")} {costs.total}
          </p>
          <ul>
            {costs.rows.map((a) => (
              <li key={a.id}>
                {a.contract} · {a.model} · {t("USD {cost}", { cost: a.cost })}
                <br />
                {t("{input} input · {output} output tokens", {
                  input: a.input,
                  output: a.output,
                })}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p>{t("No cost entries recorded.")}</p>
      )}
    </>
  );
}

const labels: Readonly<Record<string, string>> = {
  parallel: "Parallel",
  sequential: "Sequential",
  pipeline: "Pipeline",
  fanout: "Fan-out",
  success: "Successful",
  partial: "Partially completed",
  failed: "Failed",
  aborted: "Aborted",
  completed: "Completed",
  retryable_failed: "Retryable failure",
  terminal_failed: "Terminal failure",
};
function label(value: string, t: ReturnType<typeof useUiText>) {
  return Object.hasOwn(labels, value) ? t(labels[value]!) : value;
}
const initialContract = JSON.stringify(
  {
    contract_id: "outline",
    topology: { kind: "sequential" },
    contracts: [
      {
        contract_id: "draft",
        tool_name: "claude_code/run_task",
        task: { prompt: "Draft a short outline." },
      },
    ],
  },
  null,
  2,
);

export function SwarmPage({
  endpoint,
  token,
  readOnly,
}: {
  endpoint: string;
  token: string;
  readOnly: boolean;
}) {
  const t = useUiText();
  const api = useMemo(() => swarmApi(endpoint, token, t), [endpoint, token, t]);
  const [id, setId] = useState(
    () => swarmLocation(new URL(window.location.href)) ?? "",
  );
  const { data, live, refresh } = useSwarm(api, id);
  const [compose, setCompose] = useState(false);
  const [draft, setDraft] = useState(initialContract);
  const [reviewer, setReviewer] = useState("");
  const [notes, setNotes] = useState("");
  const [revise, setRevise] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const action = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      action.current?.abort();
    },
    [api],
  );
  function select(next: string) {
    writeSwarmLocation(next);
    setId(next);
    setError("");
    setRevise(false);
    setReviewer("");
    setNotes("");
    setCompose(false);
  }
  async function run(operation: (signal: AbortSignal) => Promise<void>) {
    if (action.current || readOnly || !data.list) return;
    const attempt = new AbortController();
    action.current = attempt;
    setBusy(true);
    setError("");
    try {
      await operation(attempt.signal);
    } catch (err) {
      if (!attempt.signal.aborted)
        setError(
          err instanceof DispatchWindowBlocked
            ? "Allow a dispatch window for this large contract, then start it again."
            : failure(err),
        );
    } finally {
      if (!attempt.signal.aborted) {
        action.current = null;
        setBusy(false);
        refresh();
      }
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    let contract: unknown;
    try {
      contract = JSON.parse(draft);
    } catch {
      setError("Enter a valid JSON contract.");
      return;
    }
    if (
      !isRecord(contract) ||
      typeof contract.contract_id !== "string" ||
      !contract.contract_id.trim() ||
      !Array.isArray(contract.contracts) ||
      !isRecord(contract.topology)
    ) {
      setError("Provide a contract ID, topology and list of subtasks.");
      return;
    }
    if (
      isRecord(contract.budget) &&
      Object.keys(contract.budget).some(
        (key) => key !== "max_contracts" && key !== "max_retry_rounds",
      )
    ) {
      setError(
        "Supported budget fields are max_contracts and max_retry_rounds.",
      );
      return;
    }
    const spec = contract;
    void run(async (signal) => {
      const next = randomUUID();
      select(next);
      try {
        await api.start(next, spec, signal);
      } catch (err) {
        if (
          !signal.aborted &&
          (err instanceof DispatchWindowBlocked ||
            (err instanceof SwarmHttpError &&
              [400, 401, 403, 404, 413, 422, 503].includes(err.status)))
        ) {
          select(id);
          setCompose(true);
        }
        throw err;
      }
    });
  }
  const detail = data.detail;
  return (
    <section className={styles.scroll} aria-label={t("Swarm orchestration")}>
      <div className={styles.page}>
        <header>
          <h2>{t("Swarm orchestration")}</h2>
          <div className={styles.actions}>
            <button type="button" onClick={refresh}>
              {t("Refresh")}
            </button>
            {data.list && !readOnly && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setCompose(!compose);
                  setError("");
                }}
              >
                {compose ? t("Cancel") : t("New dispatch")}
              </button>
            )}
          </div>
        </header>
        {data.list && (
          <small role="status">
            {live
              ? t("Live updates connected")
              : t("Connecting to live updates…")}
          </small>
        )}
        {error && <p role="alert">{t(error)}</p>}
        {data.listError && <p role="alert">{t(data.listError)}</p>}
        {!data.list && !data.listError && (
          <p role="status">{t("Loading dispatches…")}</p>
        )}
        {compose && data.list && !readOnly && (
          <form onSubmit={submit}>
            <label>
              {t("Dispatch contract (JSON)")}
              <textarea
                value={draft}
                rows={12}
                spellCheck={false}
                onChange={(e) => setDraft(e.target.value)}
              />
            </label>
            <p>
              {t(
                "Choose parallel, sequential, pipeline or fanout topology and enter the tool and task for each contract.",
              )}
            </p>
            {new Blob([draft]).size >= 65536 && (
              <p>
                {t("Contracts over 64 KiB open in a separate dispatch window.")}
              </p>
            )}
            <button type="submit" disabled={busy}>
              {t("Start dispatch")}
            </button>
          </form>
        )}
        {data.list && (
          <section>
            <h3>{t("Dispatches")}</h3>
            {data.list.length === 0 ? (
              <p>{t("No dispatches recorded.")}</p>
            ) : (
              <ul>
                {data.list.map((row) => (
                  <li key={row.id}>
                    <button
                      type="button"
                      aria-pressed={row.id === id}
                      disabled={busy}
                      onClick={() => select(row.id)}
                    >
                      {row.contract} · {row.id}
                    </button>{" "}
                    {label(row.outcome, t)} · {row.completed}/{row.total}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        {id && (
          <section aria-label={t("Dispatch details")}>
            <h3>{t("Dispatch details")}</h3>
            <code>{id}</code>
            {data.missing && (
              <p role="status">
                {t("No snapshot yet. Checking this dispatch ID for a result…")}
              </p>
            )}
            {data.detailError && <p role="alert">{t(data.detailError)}</p>}
            {detail && <Evidence detail={detail} />}
            {data.costs && (detail || data.costs.rows.length > 0) && (
              <CostAttribution costs={data.costs} />
            )}
            {data.costsError && (
              <p role="alert">
                {t("Cost attribution")} · {t(data.costsError)}
              </p>
            )}
            {detail?.accepted != null && (
              <p>
                {detail.accepted ? t("Accepted") : t("Rejected")} ·{" "}
                {detail.reviewer}
                {detail.notes && <> · {detail.notes}</>}
                {!readOnly && !revise && (
                  <>
                    {" "}
                    ·{" "}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setReviewer(detail.reviewer);
                        setNotes(detail.notes);
                        setRevise(true);
                      }}
                    >
                      {t("Revise review")}
                    </button>
                  </>
                )}
              </p>
            )}
            {detail?.finalized &&
              (detail.accepted === null || revise) &&
              !readOnly && (
                <fieldset disabled={busy}>
                  <legend>{t("Review dispatch")}</legend>
                  <label>
                    {t("Reviewer")}
                    <input
                      value={reviewer}
                      onChange={(e) => setReviewer(e.target.value)}
                    />
                  </label>
                  <label>
                    {t("Review notes")}
                    <textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                    />
                  </label>
                  <div className={styles.actions}>
                    {[true, false].map((accepted) => (
                      <button
                        key={String(accepted)}
                        type="button"
                        disabled={!reviewer.trim()}
                        onClick={() =>
                          void run(async (signal) => {
                            await api.review(
                              id,
                              accepted,
                              reviewer.trim(),
                              notes.trim(),
                              signal,
                            );
                            if (!signal.aborted) setRevise(false);
                          })
                        }
                      >
                        {accepted ? t("Accept dispatch") : t("Reject dispatch")}
                      </button>
                    ))}
                  </div>
                </fieldset>
              )}
          </section>
        )}
      </div>
    </section>
  );
}
