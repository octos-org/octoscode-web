import { useEffect, useId, useMemo, useRef, useState } from "react";
import type {
  OctosUiClient,
  SnapshotShare,
  UiProtocolCapabilities,
} from "@octos-org/octoscode-client/protocol";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import { randomUUID } from "../../shared/uuid.ts";
import { useUiText } from "../preferences/ui-text.tsx";
import { isWorkspaceUpload } from "../timeline/attachments.ts";
import styles from "./ShareDialog.module.css";

export interface ShareDialogSource {
  client: OctosUiClient;
  capabilities: UiProtocolCapabilities;
  sessionId: string;
  files: readonly string[];
}

export default function ShareDialog({
  source,
  onClose,
}: {
  source: ShareDialogSource;
  onClose: () => void;
}) {
  const t = useUiText(),
    id = useId();
  const { client, capabilities, sessionId, files } = source;
  const commands = useMemo(
    () => client.snapshotShares(sessionId, capabilities),
    [client, sessionId, capabilities],
  );
  const [file, setFile] = useState("");
  const [expiry, setExpiry] = useState("");
  const [rows, setRows] = useState<SnapshotShare[]>([]);
  const [cursor, setCursor] = useState<string>();
  const [busy, setBusy] = useState(true);
  const [listError, setListError] = useState(false);
  const [message, setMessage] = useState("");
  const [created, setCreated] = useState<{
    id: string;
    url?: string | undefined;
  }>();
  // A lost reply must replay exactly the same request, including its expiry.
  const operation = useRef<string | undefined>(undefined);
  const writing = useRef(false);

  useEffect(() => {
    let current = true;
    setBusy(true);
    void commands
      .then((api) => api.list())
      .then((page) => {
        if (current) {
          setRows(page.shares);
          setCursor(page.cursor);
          setListError(false);
        }
      })
      .catch(() => {
        if (current) setListError(true);
      })
      .finally(() => {
        if (current) setBusy(false);
      });
    return () => {
      current = false;
    };
  }, [commands]);

  function resetCreate() {
    operation.current = undefined;
    setCreated(undefined);
    setMessage("");
  }
  async function act(action: () => Promise<void>) {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch {
      setMessage(
        t(
          "The result could not be confirmed. Refresh My shares before trying again.",
        ),
      );
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }
  async function refresh(next?: string) {
    const page = await (await commands).list(next);
    setRows((previous) =>
      next
        ? [
            ...new Map(
              [...previous, ...page.shares].map((share) => [
                share.share_id,
                share,
              ]),
            ).values(),
          ]
        : page.shares,
    );
    setCursor(page.cursor);
    setListError(false);
    if (!next)
      setCreated((link) =>
        link &&
        page.shares.some(
          (row) => row.share_id === link.id && row.state === "active",
        )
          ? link
          : undefined,
      );
  }
  async function create() {
    const operationId = (operation.current ??= randomUUID());
    const result = await (
      await commands
    ).create(
      operationId,
      file ? { kind: "artifact", reference: file } : { kind: "conversation" },
      expiry ? new Date(expiry).toISOString() : undefined,
    );
    setRows((previous) => [
      result.share,
      ...previous.filter((row) => row.share_id !== result.share.share_id),
    ]);
    setCreated({ id: result.share.share_id, url: result.url });
    if (!result.url)
      setMessage(
        t(
          "This share already exists. Revoke it and create a new link if you lost the original.",
        ),
      );
    operation.current = undefined;
  }
  async function copyLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setMessage(t("Link copied."));
    } catch {
      setMessage(t("Select and copy the link."));
    }
  }
  async function revoke(share: SnapshotShare) {
    await (await commands).revoke(share.share_id);
    setRows((previous) =>
      previous.map((row) =>
        row.share_id === share.share_id ? { ...row, state: "revoked" } : row,
      ),
    );
    if (created?.id === share.share_id) setCreated(undefined);
    setMessage(t("Link revoked."));
  }
  return (
    <ModalSurface
      labelledBy={id}
      dialogClassName={styles.dialog!}
      backdropClassName="review-backdrop"
      onEscape={onClose}
      closeOnBackdrop
    >
      <header>
        <h2 id={id}>{t("Read-only sharing")}</h2>
        <button type="button" onClick={onClose}>
          {t("Close")}
        </button>
      </header>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void act(create);
        }}
      >
        <label>
          {t("What to share")}
          <select
            disabled={busy}
            value={file}
            onChange={(e) => {
              setFile(e.target.value);
              resetCreate();
            }}
          >
            <option value="">{t("Conversation snapshot")}</option>
            {files
              .filter((reference) => !isWorkspaceUpload(reference))
              .map((reference) => (
                <option key={reference} value={reference}>
                  {reference}
                </option>
              ))}
          </select>
        </label>
        <p>
          {file
            ? t("Anyone with the link can read this copy of the selected file.")
            : t(
                "Anyone with the link can read the user and assistant messages saved so far. Tool output and attachments are excluded.",
              )}
        </p>
        <label>
          {t("Expiry (server default if empty)")}
          <input
            type="datetime-local"
            value={expiry}
            disabled={busy}
            onChange={(e) => {
              setExpiry(e.target.value);
              resetCreate();
            }}
          />
        </label>
        <button type="submit" disabled={busy || !!created}>
          {t("Create read-only link")}
        </button>
      </form>
      {created?.url && (
        <div className={styles.link}>
          <input
            aria-label={t("Read-only link")}
            value={created.url}
            readOnly
            onFocus={(e) => e.target.select()}
          />
          <button
            type="button"
            onClick={() => {
              if (created.url) void copyLink(created.url);
            }}
          >
            {t("Copy link")}
          </button>
        </div>
      )}
      <section aria-label={t("My shares")}>
        <header>
          <h3>{t("My shares")}</h3>
          <button
            type="button"
            disabled={busy}
            onClick={() => void act(() => refresh())}
          >
            {t("Refresh")}
          </button>
        </header>
        {listError ? (
          <p role="alert">{t("Could not load My shares.")}</p>
        ) : !busy && !rows.length ? (
          <p>{t("No shared snapshots yet.")}</p>
        ) : null}
        <ul>
          {rows.map((share) => (
            <li key={share.share_id}>
              <strong>{share.label}</strong>
              <span>
                {t("Expires {time}", {
                  time: new Date(share.expires_at).toLocaleString(),
                })}
              </span>
              {share.state === "active" ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void act(() => revoke(share))}
                >
                  {t("Revoke link")}
                </button>
              ) : (
                <span>
                  {share.state === "expired"
                    ? t("Link expired")
                    : t("Link revoked.")}
                </span>
              )}
            </li>
          ))}
        </ul>
        {cursor && (
          <button
            disabled={busy}
            type="button"
            onClick={() => void act(() => refresh(cursor))}
          >
            {t("Load more")}
          </button>
        )}
      </section>
      <div role="status">{message}</div>
    </ModalSurface>
  );
}
