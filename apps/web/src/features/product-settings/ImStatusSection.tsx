import { useEffect, useState } from "react";
import {
  OctosUiProtocolError,
  type OctosUiClient,
} from "@octos-org/octoscode-client/protocol";
import { useUiText, useUiLanguage } from "../preferences/ui-text.tsx";
import styles from "./ImStatusSection.module.css";

const states: Record<string, string> = {
  connecting: "Connecting",
  ok: "Connected",
  error: "Connection error",
  unreachable: "Disconnected",
};
const errors: Record<string, string> = {
  auth_failed: "Authentication failed",
  poll_unreachable: "Polling service unreachable",
  rate_limited: "Rate limit reached",
  callback_stopped: "Callback listener stopped",
  delivery_unconfirmed: "Delivery unconfirmed",
  internal: "Internal server error",
};

export function ImStatusSection({
  client,
  supported,
}: {
  client: OctosUiClient | null;
  supported: boolean | undefined;
}) {
  const t = useUiText();
  const lang = useUiLanguage();
  const [snapshot, setSnapshot] =
    useState<Awaited<ReturnType<OctosUiClient["readImStatus"]>>>();
  const [error, setError] = useState("");
  useEffect(() => {
    if (!client || !supported) return;
    let current = true;
    void client.readImStatus().then(
      (data) => {
        if (current) setSnapshot(data);
      },
      (reason) => {
        if (current)
          setError(
            reason instanceof OctosUiProtocolError && reason.code === -32120
              ? "You do not have permission to view messaging status."
              : "Could not read messaging status.",
          );
      },
    );
    return () => {
      current = false;
    };
  }, [client, supported]);
  const time = (value: string | null) =>
    value ? (
      <time dateTime={value}>{new Date(value).toLocaleString(lang)}</time>
    ) : (
      t("Not reported")
    );
  const message = !client
    ? "Connect to the server to see messaging status."
    : supported === false
      ? "This server version cannot report messaging status."
      : error || (!snapshot ? "Reading messaging status…" : "");
  return (
    <section
      className={styles.section}
      data-setting="im-status"
      aria-label={t("Messaging connections")}
    >
      <h3>{t("Messaging connections")}</h3>
      <p>
        {t("Read-only. Change bindings in the server configuration file.")}{" "}
        {snapshot?.config_display_path && (
          <code>{snapshot.config_display_path}</code>
        )}
      </p>
      {message ? (
        <p role="status">{t(message)}</p>
      ) : (
        snapshot && (
          <>
            <p>
              {t("Observed at")} {time(snapshot.observed_at)}
            </p>
            {snapshot.bots.length === 0 && (
              <p>
                {t("No messaging accounts are configured for this access.")}
              </p>
            )}
            {snapshot.bots.map((bot, i) => (
              <article key={i}>
                <h4>{bot.account_label}</h4>
                <p>
                  {bot.platform === "telegram"
                    ? t("Telegram")
                    : bot.platform === "feishu"
                      ? t("Feishu")
                      : t("Messaging service")}{" "}
                  ·{" "}
                  {t(
                    bot.platform === "feishu" && bot.state === "ok"
                      ? "Callback listener active"
                      : Object.hasOwn(states, bot.state)
                        ? states[bot.state]!
                        : "Unknown status",
                  )}
                </p>
                {bot.platform === "feishu" && bot.bindings.length > 0 ? (
                  <p>
                    {t(
                      "After the server restarts, send the Feishu bot a direct message from your linked Feishu account to resume notifications.",
                    )}
                  </p>
                ) : null}
                <dl>
                  <dt>{t("Bound conversations")}</dt>
                  <dd>
                    {bot.bindings.map((b) => b.target_label).join(", ") ||
                      t("Not reported")}
                  </dd>
                  <dt>{t("Last received")}</dt>
                  <dd>{time(bot.last_received_at)}</dd>
                  <dt>{t("Last confirmed send")}</dt>
                  <dd>{time(bot.last_sent_at)}</dd>
                  <dt>{t("Unconfirmed since restart")}</dt>
                  <dd>
                    {bot.unconfirmed_outbound_count || t("None reported")}
                  </dd>
                  <dt>{t("Last error")}</dt>
                  <dd>
                    {bot.last_error ? (
                      <>
                        {t(
                          Object.hasOwn(errors, bot.last_error.code)
                            ? errors[bot.last_error.code]!
                            : "Unrecognized server error",
                        )}{" "}
                        · {time(bot.last_error.at)}
                      </>
                    ) : (
                      t("None reported")
                    )}
                  </dd>
                </dl>
              </article>
            ))}
          </>
        )
      )}
    </section>
  );
}
