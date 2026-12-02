import { useEffect, useRef, useState } from "react";
import { supportsMethod } from "@octos-org/octoscode-client/protocol";
import type {
  NotificationSource,
  NotificationSettings,
} from "@octos-org/octoscode-client/notification-subscriptions";
import { useUiText } from "../preferences/ui-text.tsx";
import {
  errorKind,
  eventsFor,
  linkFor,
  presetFor,
  eventNames,
  statusNames,
  type Access,
  type Preset,
} from "./notification-view.ts";
import styles from "./notifications.module.css";

interface Props extends Access {
  profileId: string;
  workspaceRoot?: string | undefined;
  source: NotificationSource;
}
export function NotificationDestination(props: Props) {
  const t = useUiText();
  const [open, setOpen] = useState(false);
  return (
    <details
      className={styles.panel}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>
        {t(
          props.source.kind === "session"
            ? "Conversation IM notifications"
            : "Scheduled task IM notifications",
        )}
      </summary>
      {open &&
        (supportsMethod(props.capabilities, "notification/get") ? (
          <Settings {...props} />
        ) : (
          <p>{t("This server does not provide IM notification settings.")}</p>
        ))}
    </details>
  );
}

function Settings({
  client,
  capabilities,
  profileId,
  source,
  workspaceRoot,
}: Props) {
  const t = useUiText();
  const [data, setData] = useState<NotificationSettings | null>(null);
  const [mode, setMode] = useState<Preset>("off");
  const [destination, setDestination] = useState("");
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState("");
  const [version, refresh] = useState(0);
  const generation = useRef(0);
  const savedSource = useRef<NotificationSource | null>(null);
  const { id, kind } = source;
  const canWrite = supportsMethod(capabilities, "notification/set");
  function accept(result: NotificationSettings) {
    setData(result);
    setMode(presetFor(kind, result.subscription));
    setDestination(result.subscription?.destination_id ?? "");
  }
  useEffect(() => {
    const mine = ++generation.current;
    const controller = new AbortController();
    savedSource.current = null;
    setBusy(true);
    setData(null);
    void client
      .notificationCommands(capabilities)
      .then(async (commands) => {
        const scoped =
          kind === "cron"
            ? ({ kind, id } as const)
            : await commands.sessionSource(
                profileId,
                id,
                workspaceRoot,
                controller.signal,
              );
        if (controller.signal.aborted) return;
        if (!scoped) {
          setNotice(
            "The server has no unique notification reference for this conversation in this workspace.",
          );
          return;
        }
        const result = await commands.get(profileId, scoped);
        if (generation.current === mine) {
          savedSource.current = scoped;
          accept(result);
        }
      })
      .catch(() => {
        if (generation.current === mine)
          setNotice("Could not load notification settings.");
      })
      .finally(() => {
        if (generation.current === mine) setBusy(false);
      });
    return () => {
      controller.abort();
      generation.current++;
    };
  }, [client, capabilities, profileId, id, kind, workspaceRoot, version]);

  async function save() {
    if (!data || !savedSource.current || busy || mode === "custom") return;
    const scoped = savedSource.current;
    const mine = generation.current;
    setBusy(true);
    setNotice("");
    try {
      const commands = await client.notificationCommands(capabilities);
      const result = await commands.set(
        profileId,
        scoped,
        data.revision,
        mode === "off"
          ? null
          : {
              destination_id: destination,
              events: eventsFor(kind, mode === "all"),
            },
      );
      if (generation.current === mine) {
        accept(result);
        setNotice("Notification settings saved.");
      }
    } catch (error) {
      if (generation.current !== mine) return;
      if (
        [
          "notification_conflict",
          "notification_destination_unavailable",
        ].includes(errorKind(error) ?? "")
      ) {
        setNotice(
          "Settings or destinations changed. Review the latest selection before saving.",
        );
        refresh((v) => v + 1);
      } else
        setNotice("Save could not be confirmed. Refresh to check the server.");
    } finally {
      if (generation.current === mine) setBusy(false);
    }
  }
  const hasDestination = data?.destinations.some((d) => d.id === destination);
  const original = data && presetFor(kind, data.subscription);
  const customSelection = original === "custom";
  const notifyEnabled = mode !== "off";
  const unchanged =
    mode === original &&
    (mode === "off" || destination === data?.subscription?.destination_id);
  return (
    <div className={styles.body}>
      {data && (
        <>
          <label>
            {t("Notify me")}
            <select
              value={mode}
              disabled={!canWrite || busy}
              onChange={(e) => setMode(e.target.value as Preset)}
            >
              <option value="off">{t("Do not notify")}</option>
              <option value="attention">{t("Only when I’m needed")}</option>
              <option value="all">{t("Every completion")}</option>
              {customSelection && (
                <option value="custom">{t("Custom events")}</option>
              )}
            </select>
          </label>
          {notifyEnabled && (
            <>
              <p>
                {t(
                  mode === "all"
                    ? "Includes approvals, failures and successful completions."
                    : mode === "attention"
                      ? "Includes approvals and failures."
                      : "The server has a custom event selection.",
                )}
              </p>
              <label>
                {t("IM destination")}
                <select
                  value={hasDestination ? destination : ""}
                  disabled={!canWrite || busy || mode === "custom"}
                  onChange={(e) => setDestination(e.target.value)}
                >
                  <option value="">
                    {t(
                      destination && !hasDestination
                        ? "Previously selected destination unavailable"
                        : "Select a bound destination",
                    )}
                  </option>
                  {data.destinations.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </label>
              {destination &&
              !hasDestination &&
              supportsMethod(capabilities, "im/status/get") ? (
                <p>
                  {t(
                    "Check Messaging connections in Settings for help with this destination.",
                  )}
                </p>
              ) : !data.destinations.length ? (
                <p>
                  {t("No private IM destination is bound to this profile.")}
                </p>
              ) : null}
            </>
          )}
          {!canWrite && (
            <p>{t("This server provides read-only notification settings.")}</p>
          )}
        </>
      )}
      <div className={styles.actions}>
        {data && canWrite && (
          <button
            type="button"
            disabled={
              busy ||
              unchanged ||
              mode === "custom" ||
              (mode !== "off" && !hasDestination)
            }
            onClick={() => void save()}
          >
            {t("Save")}
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setNotice("");
            refresh((v) => v + 1);
          }}
        >
          {t("Refresh")}
        </button>
      </div>
      <span role="status">
        {busy ? t("Waiting for the server…") : notice && t(notice)}
      </span>
      {data && (
        <Receipts
          data={data}
          canOpen={supportsMethod(capabilities, "notification/resolve")}
        />
      )}
    </div>
  );
}
function Receipts({
  data,
  canOpen,
}: {
  data: NotificationSettings;
  canOpen: boolean;
}) {
  const t = useUiText();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const next = Math.min(
      ...data.deliveries
        .map((row) => (row.expires_at ? Date.parse(row.expires_at) : Infinity))
        .filter((value) => value > now),
    );
    if (!Number.isFinite(next)) return;
    const timer = window.setTimeout(
      () => setNow(Date.now()),
      Math.min(2147483647, Math.max(1, next - Date.now())),
    );
    return () => window.clearTimeout(timer);
  }, [data, now]);
  return (
    <section>
      <h3>{t("Recent IM deliveries")}</h3>
      {!data.deliveries.length && <p>{t("No deliveries recorded.")}</p>}
      <ul className={styles.receipts}>
        {data.deliveries.map((row) => {
          const url = canOpen && row.status !== "revoked" && linkFor(row);
          const expired =
            row.status === "expired" ||
            (row.expires_at && Date.parse(row.expires_at) <= now);
          return (
            <li key={row.event_id}>
              <strong>
                {t(
                  Object.hasOwn(eventNames, row.kind)
                    ? eventNames[row.kind]!
                    : "Notification",
                )}
              </strong>
              <span>
                {row.destination_label} ·{" "}
                {t(
                  Object.hasOwn(statusNames, row.status)
                    ? statusNames[row.status]!
                    : "Unknown delivery status",
                )}
              </span>
              <time dateTime={row.occurred_at}>
                {new Date(row.occurred_at).toLocaleString(
                  document.documentElement.lang || undefined,
                )}
              </time>
              {row.updated_at !== row.occurred_at && (
                <time dateTime={row.updated_at}>
                  {t("Delivery status updated {time}", {
                    time: new Date(row.updated_at).toLocaleString(
                      document.documentElement.lang || undefined,
                    ),
                  })}
                </time>
              )}
              {expired ? (
                <span>{t("This notification link has expired.")}</span>
              ) : (
                <>
                  {row.expires_at && (
                    <span>
                      {t("Link expires {time}", {
                        time: new Date(row.expires_at).toLocaleString(
                          document.documentElement.lang || undefined,
                        ),
                      })}
                    </span>
                  )}
                  {url && (
                    <a href={url} target="_blank" rel="noopener noreferrer">
                      {t(
                        row.kind === "approval_requested"
                          ? "Open approval notification"
                          : "Open notification",
                      )}
                    </a>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
