import { useEffect, useState } from "react";
import type {
  TeamManagementCommands,
  TeamOwnershipTransfer,
  TeamRoster,
} from "@octos-org/octoscode-client/team-management";
import { useUiText } from "../preferences/ui-text.tsx";
import styles from "./TeamManagementSettings.module.css";

function formatExpiry(iso: string): string {
  return new Date(iso).toLocaleString(
    document.documentElement.lang || undefined,
    { dateStyle: "medium", timeStyle: "short" },
  );
}

export function TeamOwnershipTransferCard({
  commands,
  roster,
  onChanged,
}: {
  commands: TeamManagementCommands;
  roster: TeamRoster;
  onChanged?: () => void;
}) {
  const t = useUiText();
  const [transfer, setTransfer] = useState<TeamOwnershipTransfer | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [targetId, setTargetId] = useState("");
  const [notice, setNotice] = useState("");
  const [alert, setAlert] = useState("");

  const owner = roster.members.find((m) => m.is_owner);
  const candidates = roster.members.filter((m) => !m.is_owner);
  const selectedId = candidates.some((m) => m.membership_id === targetId)
    ? targetId
    : "";

  useEffect(() => {
    let active = true;
    void commands.pendingTransfer().then(
      (pending) => {
        if (active) {
          setTransfer(pending);
          setLoading(false);
        }
      },
      () => {
        if (active) setLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, [commands, roster]);

  async function initiate() {
    if (!selectedId) {
      setAlert("Select an active member to receive ownership.");
      return;
    }
    const target = candidates.find((m) => m.membership_id === selectedId);
    if (
      !window.confirm(
        t(
          "Start ownership transfer to {member}? You stay the owner until they accept.",
          { member: target?.email ?? selectedId },
        ),
      )
    ) {
      return;
    }
    setBusy(true);
    setAlert("");
    setNotice("");
    try {
      const created = await commands.createOwnershipTransfer(
        selectedId,
        owner?.revision,
      );
      setTransfer(created);
      setTargetId("");
      setNotice("Ownership transfer initiated.");
      onChanged?.();
    } catch {
      setAlert("Could not start ownership transfer. Reload and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (!transfer) return;
    setBusy(true);
    setAlert("");
    setNotice("");
    try {
      await commands.cancelOwnershipTransfer(transfer.transfer_id);
      setTransfer(null);
      setNotice("Ownership transfer cancelled.");
      onChanged?.();
    } catch {
      setAlert("Could not cancel ownership transfer.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={styles.card} aria-label={t("Ownership transfer")}>
      <h3>{t("Ownership transfer")}</h3>
      <p>
        {t(
          "Transfer team ownership to an active member. Ownership changes only after the successor accepts.",
        )}
      </p>
      {alert && <p role="alert">{t(alert)}</p>}
      {notice && <p role="status">{t(notice)}</p>}
      {loading ? (
        <p role="status">{t("Loading…")}</p>
      ) : transfer && transfer.role === "sender" ? (
        <div className={styles.fields}>
          <p>
            {t("Pending transfer to {member}", { member: transfer.to_email })}
          </p>
          <p>
            {t("Expires {when}.", { when: formatExpiry(transfer.expires_at) })}
          </p>
          <div className={styles.actions}>
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() => void cancel()}
            >
              {t("Cancel transfer")}
            </button>
          </div>
        </div>
      ) : candidates.length === 0 ? (
        <p>
          {t(
            "Invite and wait for an active member to join before transferring ownership.",
          )}
        </p>
      ) : (
        <div className={styles.fields}>
          <label>
            {t("Successor member")}
            <select
              value={selectedId}
              disabled={busy}
              onChange={(e) => setTargetId(e.target.value)}
            >
              <option value="">{t("Choose an active member")}</option>
              {candidates.map((m) => (
                <option key={m.membership_id} value={m.membership_id}>
                  {m.email}
                </option>
              ))}
            </select>
          </label>
          <div className={styles.actions}>
            <button
              type="button"
              className="button"
              disabled={busy || !selectedId}
              onClick={() => void initiate()}
            >
              {t("Transfer ownership")}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

export function IncomingOwnershipTransferCard({
  commands,
  transfer,
  onResolved,
}: {
  commands: TeamManagementCommands;
  transfer: TeamOwnershipTransfer;
  onResolved: () => void;
}) {
  const t = useUiText();
  const [busy, setBusy] = useState(false);
  const [alert, setAlert] = useState("");

  async function accept() {
    setBusy(true);
    setAlert("");
    try {
      await commands.acceptOwnershipTransfer(transfer.transfer_id);
      onResolved();
    } catch {
      setAlert("Could not accept ownership transfer.");
      setBusy(false);
    }
  }

  async function decline() {
    setBusy(true);
    setAlert("");
    try {
      await commands.cancelOwnershipTransfer(transfer.transfer_id);
      onResolved();
    } catch {
      setAlert("Could not decline ownership transfer.");
      setBusy(false);
    }
  }

  return (
    <section
      className={styles.card}
      aria-label={t("Incoming ownership transfer")}
    >
      <h3>{t("Ownership transfer pending")}</h3>
      <p>
        {t(
          "{owner} invited you to become the team owner. Accepting gives you full team management and audit access.",
          { owner: transfer.from_email },
        )}
      </p>
      <p>{t("Expires {when}.", { when: formatExpiry(transfer.expires_at) })}</p>
      {alert && <p role="alert">{t(alert)}</p>}
      <div className={styles.actions}>
        <button
          type="button"
          className="button button-primary"
          disabled={busy}
          onClick={() => void accept()}
        >
          {t("Accept ownership")}
        </button>
        <button
          type="button"
          className="button"
          disabled={busy}
          onClick={() => void decline()}
        >
          {t("Decline transfer")}
        </button>
      </div>
    </section>
  );
}
