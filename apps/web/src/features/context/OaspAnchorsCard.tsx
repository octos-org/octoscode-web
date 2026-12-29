import { useCallback, useEffect, useRef, useState } from "react";
import type { OctosUiClient } from "@octos-org/octoscode-client/protocol";
import type {
  OaspAnchorForkSession,
  OaspAnchorItem,
  OaspCheckpointSummary,
  OaspSessionAnchorsResult,
} from "@octos-org/octoscode-client/oasp-anchors";
import { boundedErrorMessage } from "../../shared/errors.ts";
import { formatCompactTokens } from "../timeline/turn-summary.ts";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./OaspAnchorsCard.module.css";

const COLLAPSED_LIMIT = 6;
const EXPANDED_LIMIT = 40;

export interface OaspAnchorsCardProps {
  client: OctosUiClient;
  sessionId: string;
  canWrite?: boolean;
  turnBusy?: boolean;
  compact?: boolean;
  hideWhenUnavailable?: boolean;
  onOpenForkedSession?: ((session: OaspAnchorForkSession) => void) | undefined;
}

function tierBadgeLabel(tier: string | undefined): string {
  const normalized = (tier ?? "").toLowerCase();
  if (normalized === "l1") return "L1 HBM";
  if (normalized === "l1_5" || normalized === "l1.5") return "L1.5 RAM";
  if (normalized === "l2") return "L2 RAM";
  if (normalized === "l3") return "L3 NVMe";
  if (normalized === "none") return "Skip";
  return tier ? tier.toUpperCase() : "KV";
}

function tierTone(tier: string | undefined): "hot" | "warm" | "cold" | "muted" {
  const normalized = (tier ?? "").toLowerCase();
  if (normalized === "l1") return "hot";
  if (normalized === "l1_5" || normalized === "l1.5") return "warm";
  if (normalized === "l2" || normalized === "l3") return "cold";
  return "muted";
}

function kindLabelKey(kind: string | undefined): string | null {
  switch ((kind ?? "").toLowerCase()) {
    case "immutable_prefix":
      return "Immutable prefix";
    case "branch_point":
      return "Branch point";
    case "tool_turn":
      return "Tool turn";
    case "reasoning_cut":
      return "Reasoning cut";
    case "turn_end":
      return "Turn end";
    case "ephemeral":
      return "Ephemeral";
    default:
      return null;
  }
}

function computeCheckpointHitPercent(
  cp: OaspCheckpointSummary | undefined,
): { percent: number | null; restored: number } | null {
  if (!cp) return null;
  const restored = cp.restored_prefix_tokens ?? cp.cache_read_tokens;
  if (restored <= 0) return null;
  const total =
    cp.restored_prefix_tokens !== undefined &&
    cp.re_prefill_tokens !== undefined
      ? cp.restored_prefix_tokens + cp.re_prefill_tokens
      : cp.input_tokens + cp.cache_read_tokens;
  const percent =
    total > 0 ? Math.min(100, Math.round((restored / total) * 100)) : null;
  return { percent, restored };
}

function sortAnchors(anchors: readonly OaspAnchorItem[]): OaspAnchorItem[] {
  return [...anchors].sort((left, right) => right.token_pos - left.token_pos);
}

/**
 * Live OASP v0.3.0 (`oasp.semantic.v1`) semantic KV telemetry and anchor controls
 * (`prefetch`, `fork`, `drop`). Mounted lazily inside ContextDialog and OverviewTab.
 */
export function OaspAnchorsCard({
  client,
  sessionId,
  canWrite = true,
  turnBusy = false,
  compact = false,
  hideWhenUnavailable = false,
  onOpenForkedSession,
}: OaspAnchorsCardProps) {
  const t = useUiText();
  const [data, setData] = useState<OaspSessionAnchorsResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [activeAction, setActiveAction] = useState<{
    boundaryId: string;
    op: "prefetch" | "fork" | "drop";
  } | null>(null);
  const [showAll, setShowAll] = useState(false);
  const mounted = useRef(true);

  const loadAnchors = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const commands = await client.oaspAnchorCommands();
        if (!mounted.current || signal?.aborted) return;
        const next = await commands.list(sessionId, signal);
        if (!mounted.current || signal?.aborted) return;
        setData(next);
      } catch (cause) {
        if (!mounted.current || signal?.aborted) return;
        setError(boundedErrorMessage(cause, t("OASP anchor request failed")));
      } finally {
        if (mounted.current && !signal?.aborted) setLoading(false);
      }
    },
    [client, sessionId, t],
  );

  useEffect(() => {
    mounted.current = true;
    const controller = new AbortController();
    setData(null);
    setShowAll(false);
    setStatusNote(null);
    void loadAnchors(controller.signal);
    return () => {
      mounted.current = false;
      controller.abort();
    };
  }, [loadAnchors]);

  // Refresh after a live turn completes so newly materialized anchors appear right away.
  const prevBusy = useRef(turnBusy);
  useEffect(() => {
    const wasBusy = prevBusy.current;
    prevBusy.current = turnBusy;
    if (wasBusy && !turnBusy) {
      void loadAnchors();
    }
  }, [turnBusy, loadAnchors]);

  const handlePrefetch = async (anchor: OaspAnchorItem) => {
    if (activeAction || turnBusy) return;
    setActiveAction({ boundaryId: anchor.boundary_id, op: "prefetch" });
    setError(null);
    setStatusNote(null);
    try {
      const commands = await client.oaspAnchorCommands();
      const result = await commands.prefetch(sessionId, {
        boundary_id: anchor.boundary_id,
        ...(anchor.ctx_id ? { ctx_id: anchor.ctx_id } : {}),
      });
      if (!mounted.current) return;
      setStatusNote(
        result.already_resident
          ? t("{id} is already resident in L1 HBM.", { id: anchor.boundary_id })
          : result.hydrated_tokens && result.elapsed_ms !== undefined
            ? t("Promoted {id} to L1 HBM ({tokens} tokens · {seconds}s).", {
                id: anchor.boundary_id,
                tokens: formatCompactTokens(result.hydrated_tokens),
                seconds: (result.elapsed_ms / 1000).toFixed(1),
              })
            : t("Promoted {id} to L1 HBM.", { id: anchor.boundary_id }),
      );
      await loadAnchors();
    } catch (cause) {
      if (mounted.current)
        setError(boundedErrorMessage(cause, t("OASP anchor request failed")));
    } finally {
      if (mounted.current) setActiveAction(null);
    }
  };

  const handleFork = async (anchor: OaspAnchorItem) => {
    if (activeAction || turnBusy) return;
    setActiveAction({ boundaryId: anchor.boundary_id, op: "fork" });
    setError(null);
    setStatusNote(null);
    try {
      const commands = await client.oaspAnchorCommands();
      const result = await commands.fork(sessionId, {
        boundary_id: anchor.boundary_id,
      });
      if (!mounted.current) return;
      setStatusNote(t("Forked session from {id}.", { id: anchor.boundary_id }));
      onOpenForkedSession?.(result.session);
    } catch (cause) {
      if (mounted.current)
        setError(boundedErrorMessage(cause, t("OASP anchor request failed")));
    } finally {
      if (mounted.current) setActiveAction(null);
    }
  };

  const handleDrop = async (anchor: OaspAnchorItem) => {
    if (activeAction || turnBusy) return;
    setActiveAction({ boundaryId: anchor.boundary_id, op: "drop" });
    setError(null);
    setStatusNote(null);
    try {
      const commands = await client.oaspAnchorCommands();
      await commands.drop(sessionId, anchor.boundary_id, true);
      if (!mounted.current) return;
      setStatusNote(t("Dropped anchor {id}.", { id: anchor.boundary_id }));
      await loadAnchors();
    } catch (cause) {
      if (mounted.current)
        setError(boundedErrorMessage(cause, t("OASP anchor request failed")));
    } finally {
      if (mounted.current) setActiveAction(null);
    }
  };

  if (!loading && data && !data.available) {
    if (hideWhenUnavailable) return null;
    return (
      <section
        className={`${styles.card}${compact ? ` ${styles.compact}` : ""}`}
        aria-label={t("OASP context cache")}
      >
        <div className={styles.header}>
          <h3>{t("OASP context cache")}</h3>
        </div>
        <p className={styles.muted}>
          {t("Cache details are unavailable for this session.")}
        </p>
      </section>
    );
  }

  const checkpoint = data?.latest_checkpoint;
  const hit = computeCheckpointHitPercent(checkpoint);
  const sortedAnchors = sortAnchors(data?.anchors ?? []);
  const visibleAnchors = showAll
    ? sortedAnchors.slice(0, EXPANDED_LIMIT)
    : sortedAnchors.slice(0, COLLAPSED_LIMIT);
  const totalAnchors = sortedAnchors.length || checkpoint?.anchor_count || 0;

  return (
    <section
      className={`${styles.card}${compact ? ` ${styles.compact}` : ""}`}
      aria-label={t("OASP context cache")}
    >
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <h3>{t("OASP context cache")}</h3>
          {data?.semantic_v1 && !error ? (
            <span className={styles.protoBadge} title="oasp.semantic.v1">
              {t("Connected")}
            </span>
          ) : null}
        </div>
        <button
          type="button"
          className={styles.refreshButton}
          disabled={loading || Boolean(activeAction)}
          onClick={() => void loadAnchors()}
        >
          {loading ? t("Refreshing…") : t("Refresh")}
        </button>
      </div>

      {loading && !data ? (
        <p className={styles.muted}>{t("Loading cache details…")}</p>
      ) : null}

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      {data?.available ? (
        <>
          {data.model ? (
            <div className={styles.model}>
              <span>{data.model}</span>
              {data.route_label && data.route_label !== data.model ? (
                <span className={styles.route}>{data.route_label}</span>
              ) : null}
            </div>
          ) : null}
          {data.context_window !== undefined ? (
            <dl className={styles.limits}>
              <div>
                <dt className={styles.metricLabel}>{t("Context window")}</dt>
                <dd className={styles.metricValue}>
                  {t("{count} tokens", {
                    count: data.context_window.toLocaleString(),
                  })}
                </dd>
              </div>
              {data.last_max_output_tokens !== undefined ? (
                <div>
                  <dt className={styles.metricLabel}>
                    {t("Last output limit")}
                  </dt>
                  <dd className={styles.metricValue}>
                    {t("{count} tokens", {
                      count: data.last_max_output_tokens.toLocaleString(),
                    })}
                  </dd>
                </div>
              ) : null}
            </dl>
          ) : null}
          <p className={styles.muted}>
            {t(
              "OASP reuses earlier context so the model can process less text on the next turn.",
            )}
          </p>
          {hit || checkpoint?.tok_per_s !== undefined || totalAnchors > 0 ? (
            <div className={styles.metrics}>
              {hit ? (
                <div className={styles.metricCell}>
                  <span className={styles.metricLabel}>
                    {checkpoint?.re_prefill_tokens !== undefined
                      ? t("Last request reuse")
                      : t("Last turn reuse")}
                  </span>
                  <strong className={styles.metricValue}>
                    {hit.percent !== null
                      ? `${hit.percent}%`
                      : formatCompactTokens(hit.restored)}
                  </strong>
                  <span className={styles.metricSub}>
                    {t("{count} tokens reused", {
                      count: formatCompactTokens(hit.restored),
                    })}
                  </span>
                </div>
              ) : null}
              <div className={styles.metricCell}>
                <span className={styles.metricLabel}>
                  {data.anchor_scope === "server"
                    ? t("Server checkpoints")
                    : t("Cache checkpoints")}
                </span>
                <strong className={styles.metricValue}>{totalAnchors}</strong>
                {checkpoint?.tok_per_s !== undefined ? (
                  <span className={styles.metricSub}>
                    {checkpoint.tok_per_s.toFixed(1)} tok/s
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}

          {statusNote ? (
            <p className={styles.status} role="status">
              {statusNote}
            </p>
          ) : null}
          <details key={sessionId} className={styles.details}>
            <summary>{t("Cache details and actions")}</summary>
            {data.anchor_scope === "server" ? (
              <p className={styles.muted}>
                {t(
                  "This list includes checkpoints from other sessions on this server.",
                )}
              </p>
            ) : null}
            {turnBusy && canWrite ? (
              <p className={styles.muted}>
                {t("Cache actions are available after this turn finishes.")}
              </p>
            ) : null}
            {checkpoint?.restored_boundary_id ? (
              <div className={styles.latestRow}>
                <span className={styles.metricLabel}>{t("Latest anchor")}</span>
                <code
                  className={styles.anchorId}
                  title={checkpoint.restored_boundary_id}
                >
                  {checkpoint.restored_boundary_id}
                </code>
              </div>
            ) : null}

            {sortedAnchors.length > 0 ? (
              <>
                <ul className={styles.anchorList}>
                  {visibleAnchors.map((anchor, index) => {
                    const tone = tierTone(anchor.tier);
                    const kindKey = kindLabelKey(anchor.kind);
                    const isBusyHere =
                      activeAction?.boundaryId === anchor.boundary_id;
                    const actionsDisabled = turnBusy || Boolean(activeAction);
                    return (
                      <li
                        key={`${anchor.ctx_id ?? ""}:${anchor.boundary_id}:${anchor.token_pos}:${index}`}
                        className={styles.anchorRow}
                      >
                        <div className={styles.anchorHead}>
                          <code
                            className={styles.anchorId}
                            title={anchor.boundary_id}
                          >
                            {anchor.boundary_id}
                          </code>
                          <span className={styles.tierBadge} data-tone={tone}>
                            {tierBadgeLabel(anchor.tier)}
                          </span>
                        </div>
                        <div className={styles.anchorMeta}>
                          <span>
                            {formatCompactTokens(anchor.token_pos)} tok
                          </span>
                          {kindKey ? (
                            <span>{t(kindKey)}</span>
                          ) : anchor.kind ? (
                            <span>{anchor.kind}</span>
                          ) : null}
                          {anchor.auto_detected ? (
                            <span className={styles.autoTag}>
                              {t("Auto-detected")}
                            </span>
                          ) : null}
                        </div>
                        {canWrite ? (
                          <div className={styles.anchorActions}>
                            <button
                              type="button"
                              className={styles.actionButton}
                              disabled={actionsDisabled}
                              onClick={() => void handlePrefetch(anchor)}
                            >
                              {isBusyHere && activeAction?.op === "prefetch"
                                ? t("Prefetching…")
                                : t("Prefetch L1")}
                            </button>
                            <button
                              type="button"
                              className={styles.actionButton}
                              disabled={actionsDisabled}
                              onClick={() => void handleFork(anchor)}
                            >
                              {isBusyHere && activeAction?.op === "fork"
                                ? t("Forking…")
                                : t("Fork branch")}
                            </button>
                            <button
                              type="button"
                              className={`${styles.actionButton} ${styles.dangerButton}`}
                              disabled={actionsDisabled}
                              onClick={() => void handleDrop(anchor)}
                            >
                              {isBusyHere && activeAction?.op === "drop"
                                ? t("Dropping…")
                                : t("Drop anchor")}
                            </button>
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
                {sortedAnchors.length > COLLAPSED_LIMIT ? (
                  <button
                    type="button"
                    className={styles.toggleMore}
                    onClick={() => setShowAll((current) => !current)}
                  >
                    {showAll
                      ? t("Show fewer anchors")
                      : sortedAnchors.length > EXPANDED_LIMIT
                        ? t("Show top {shown} of {total} anchors", {
                            shown: EXPANDED_LIMIT,
                            total: sortedAnchors.length,
                          })
                        : t("Show all {count} anchors", {
                            count: sortedAnchors.length,
                          })}
                  </button>
                ) : null}
              </>
            ) : (
              <p className={styles.muted}>{t("No cache checkpoints yet.")}</p>
            )}
          </details>
        </>
      ) : null}
    </section>
  );
}
