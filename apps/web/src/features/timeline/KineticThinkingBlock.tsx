import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type SyntheticEvent,
} from "react";
import { ChevronDownIcon, SparkIcon } from "../../ui/Icon.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import type { TimelineEntry } from "./entry-model.ts";
import { thinkingSummaryParts } from "./folds.ts";
import {
  extractThoughtMilestones,
  extractThoughtWhisperPair,
  formatCompactThoughtCount,
  formatThinkingDuration,
  type ThoughtWhisperPair,
} from "./thinking-stream.ts";
import styles from "./KineticThinking.module.css";

const WHISPER_THROTTLE_MS = 850;
const FLOW_IDLE_MS = 1500;

export interface KineticThinkingBlockProps {
  entry: TimelineEntry;
  expanded: boolean | undefined;
  onToggleFold: (id: string) => void;
}

/**
 * Delicate 18×18 organic orbital thinking emblem:
 * Twin tilted fluid orbits with gliding light pearls around a soft breathing core.
 * Speeds subtly while live deltas stream in; zero boxy clutter.
 */
function ThinkingOrb({ flowing }: { flowing: boolean }) {
  return (
    <span className={styles.orb} data-flowing={flowing} aria-hidden="true">
      <svg
        width="18"
        height="18"
        viewBox="0 0 18 18"
        fill="none"
        className={styles.orbSvg}
      >
        <g className={styles.orbitA}>
          <ellipse
            cx="9"
            cy="9"
            rx="7"
            ry="3.1"
            transform="rotate(-28 9 9)"
            className={styles.orbitTrack}
          />
          <circle cx="15.2" cy="5.7" r="1.45" className={styles.pearlPrimary} />
        </g>
        <g className={styles.orbitB}>
          <ellipse
            cx="9"
            cy="9"
            rx="7"
            ry="3.1"
            transform="rotate(34 9 9)"
            className={styles.orbitTrackSoft}
          />
          <circle
            cx="3.2"
            cy="5.1"
            r="1.15"
            className={styles.pearlSecondary}
          />
        </g>
        <circle cx="9" cy="9" r="2.1" className={styles.orbCore} />
      </svg>
    </span>
  );
}

/**
 * Editorial Frameless Kinetic Thinking Canvas:
 * - No nested gray rectangles, no stiff equalizer bars.
 * - Open canvas anchored by a 2px vertical flowing aurora rail and an organic
 *   orbital emblem; thoughts float directly on the page with atmospheric
 *   top/bottom fade and a soft breathing live cursor at the tip of the stream.
 * - Settles cleanly to a whisper-quiet one-line disclosure once complete.
 */
export function KineticThinkingBlock({
  entry,
  expanded,
  onToggleFold,
}: KineticThinkingBlockProps) {
  const t = useUiText();
  const running = entry.status === "running";
  const [localOpen, setLocalOpen] = useState(Boolean(expanded));
  const isOpen = expanded ?? localOpen;

  // Tick elapsed seconds cleanly at 1Hz while streaming so time flows continuously.
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!running || entry.startedAtMs === undefined) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [running, entry.startedAtMs]);

  // True-stream vitality: reacts to real incoming reasoning bytes, calms on pause.
  const [flowing, setFlowing] = useState(running);
  const lastBodyLenRef = useRef(entry.body.length);
  useEffect(() => {
    if (!running) {
      setFlowing(false);
      lastBodyLenRef.current = entry.body.length;
      return;
    }
    const grew = entry.body.length > lastBodyLenRef.current;
    lastBodyLenRef.current = entry.body.length;
    if (grew || entry.body.length > 0) {
      setFlowing(true);
      const idleTimer = window.setTimeout(
        () => setFlowing(false),
        FLOW_IDLE_MS,
      );
      return () => window.clearTimeout(idleTimer);
    }
    return undefined;
  }, [running, entry.body.length]);

  const rawWhisper = useMemo(
    () =>
      running && !isOpen
        ? extractThoughtWhisperPair(entry.body)
        : { previous: null, current: null },
    [running, isOpen, entry.body],
  );

  const [whisperState, setWhisperState] = useState<{
    pair: ThoughtWhisperPair;
    revision: number;
  }>(() => ({ pair: rawWhisper, revision: 0 }));
  const lastWhisperAtRef = useRef(0);
  useEffect(() => {
    if (!running || isOpen || !rawWhisper.current) {
      if (whisperState.pair.current !== null) {
        setWhisperState((prev) => ({
          pair: { previous: null, current: null },
          revision: prev.revision,
        }));
      }
      return;
    }
    if (
      rawWhisper.current === whisperState.pair.current &&
      rawWhisper.previous === whisperState.pair.previous
    ) {
      return;
    }
    const commit = () => {
      lastWhisperAtRef.current = Date.now();
      setWhisperState((prev) => ({
        pair: rawWhisper,
        revision:
          rawWhisper.current !== prev.pair.current
            ? prev.revision + 1
            : prev.revision,
      }));
    };
    const elapsed = Date.now() - lastWhisperAtRef.current;
    if (elapsed >= WHISPER_THROTTLE_MS || !whisperState.pair.current) {
      commit();
      return;
    }
    const timer = window.setTimeout(commit, WHISPER_THROTTLE_MS - elapsed);
    return () => window.clearTimeout(timer);
  }, [running, isOpen, rawWhisper, whisperState.pair]);

  const milestones = useMemo(
    () => (running && !isOpen ? extractThoughtMilestones(entry.body, 3) : []),
    [running, isOpen, entry.body],
  );

  const { seconds, words, unit } = thinkingSummaryParts({
    body: entry.body,
    startedAtMs: entry.startedAtMs,
    endedAtMs: running ? undefined : entry.endedAtMs,
    ...(running ? { updatedAtMs: nowMs } : {}),
  });

  const durationText =
    seconds !== undefined
      ? (() => {
          const fmt = formatThinkingDuration(seconds);
          return t(fmt.key, fmt.params);
        })()
      : null;
  const countText =
    words > 0
      ? t(`{words} ${unit}`, { words: formatCompactThoughtCount(words) })
      : null;
  const metaText = [durationText, countText].filter(Boolean).join(" · ");

  const handleSummaryClick =
    expanded === undefined
      ? undefined
      : (event: SyntheticEvent) => {
          event.preventDefault();
          onToggleFold(entry.id);
        };

  const showLiveStream =
    running &&
    !isOpen &&
    (Boolean(whisperState.pair.current) || milestones.length >= 2);

  return (
    <section
      className={`${styles.root}${running ? ` ${styles.rootLive}` : ""}`}
      data-live={running}
      data-open={isOpen}
      aria-label={running ? t("Live thought stream") : t("Thought process")}
    >
      <details
        data-timeline-entry={entry.id}
        data-live={running}
        className={styles.details}
        open={expanded}
        onToggle={(event) => setLocalOpen(event.currentTarget.open)}
      >
        <summary className={styles.header} onClick={handleSummaryClick}>
          {running ? (
            <ThinkingOrb flowing={flowing} />
          ) : (
            <SparkIcon size={14} className={styles.settledIcon} />
          )}
          <strong
            className={styles.title}
            role={running ? "status" : undefined}
          >
            {running ? t("Thinking…") : t("Thought process")}
          </strong>
          {metaText ? <span className={styles.meta}>{metaText}</span> : null}
          <ChevronDownIcon className={styles.chevron} />
        </summary>
        <div className={styles.body}>
          {entry.body ? (
            <pre className={styles.bodyText}>{entry.body}</pre>
          ) : (
            <span className="muted">…</span>
          )}
        </div>
      </details>

      {showLiveStream ? (
        <div className={styles.railStage} data-flowing={flowing}>
          <div className={styles.railTrack} aria-hidden="true">
            <span className={styles.railGlow} />
          </div>
          <div className={styles.streamCol}>
            {whisperState.pair.current ? (
              <div className={styles.whisperStream} aria-live="polite">
                {whisperState.pair.previous ? (
                  <p className={styles.whisperPrev}>
                    {whisperState.pair.previous}
                  </p>
                ) : null}
                <p
                  key={whisperState.revision}
                  className={styles.whisperCurrent}
                >
                  <span>{whisperState.pair.current}</span>
                  <span
                    className={styles.quillDot}
                    data-flowing={flowing}
                    aria-hidden="true"
                  />
                </p>
              </div>
            ) : null}

            {milestones.length >= 2 ? (
              <ol
                className={styles.milestones}
                aria-label={t("Thinking milestones")}
              >
                {milestones.map((label, index) => {
                  const isActive = index === milestones.length - 1;
                  return (
                    <li
                      key={`${index}:${label}`}
                      className={styles.milestone}
                      data-active={isActive}
                    >
                      <span
                        className={styles.milestoneNode}
                        aria-hidden="true"
                      />
                      <span className={styles.milestoneLabel}>{label}</span>
                    </li>
                  );
                })}
              </ol>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
