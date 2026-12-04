import { useEffect, useRef, useState } from "react";
import {
  groupBindingMethods,
  type GroupBindingList,
  type GroupBindingTarget,
  type GroupMember,
} from "@octos-org/octoscode-client/im-group-bindings";
import { supportsMethod } from "@octos-org/octoscode-client/protocol";
import { randomUUID } from "../../shared/uuid.ts";
import { useUiText } from "../preferences/ui-text.tsx";
import type { Access } from "./notification-view.ts";
import styles from "./notifications.module.css";

interface Props extends Access {
  profileId: string;
  sessionId: string;
  workspaceRoot: string;
}

type MemberRow = GroupMember & { key: string };
const memberRows = (members: GroupMember[]) =>
  members.map((member) => ({ ...member, key: randomUUID() }));

export function WorkspaceGroupBindings(props: Props) {
  const t = useUiText();
  const [open, setOpen] = useState(false);
  return (
    <details
      className={styles.panel}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>{t("Workspace group bindings")}</summary>
      {open && <GroupSettings {...props} />}
    </details>
  );
}

function GroupSettings({
  client,
  capabilities,
  profileId,
  sessionId,
  workspaceRoot,
}: Props) {
  const t = useUiText();
  const [snapshot, setSnapshot] = useState<GroupBindingList>();
  const [sessionRef, setSessionRef] = useState<string>();
  const [destination, setDestination] = useState("");
  const [selected, setSelected] = useState<GroupBindingTarget>();
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState("");
  const [conflict, setConflict] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const pending = useRef<{ request: string; key: string } | undefined>(
    undefined,
  );
  const canPair = supportsMethod(capabilities, groupBindingMethods.pair);
  const canSet = supportsMethod(capabilities, groupBindingMethods.set);
  const canRevoke = supportsMethod(capabilities, groupBindingMethods.revoke);

  useEffect(() => {
    const controller = new AbortController();
    void client
      .groupBindingCommands(capabilities)
      .then(async (commands) => {
        const scope = await commands.sessionSource(
          profileId,
          sessionId,
          workspaceRoot,
          controller.signal,
        );
        if (controller.signal.aborted) return;
        if (!scope) throw new Error("Workspace reference unavailable");
        const data = await commands.list(scope.id);
        if (!controller.signal.aborted) {
          setSessionRef(scope.id);
          setSnapshot(data);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setNotice("Could not load workspace group bindings.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [client, capabilities, profileId, sessionId, workspaceRoot]);

  const binding = snapshot?.bindings.find(
    (item) =>
      selected &&
      "binding_id" in selected &&
      item.binding_id === selected.binding_id,
  );
  const pairing = snapshot?.pairings.find(
    (item) =>
      selected &&
      "pairing_id" in selected &&
      item.pairing_id === selected.pairing_id,
  );
  const group = binding?.group ?? pairing?.group;
  const approvalDestination =
    binding?.destination_label ??
    snapshot?.destinations.find(
      (item) =>
        item.id === (binding?.destination_id ?? pairing?.destination_id),
    )?.label;
  const roster = members.map(({ sender_id, role }) => ({
    sender_id: sender_id.trim(),
    role,
  }));
  const rosterValid =
    roster.every((member) => member.sender_id) &&
    new Set(roster.map((member) => member.sender_id)).size === roster.length;

  function select(target: GroupBindingTarget, current: GroupMember[]) {
    setSelected(target);
    setMembers(memberRows(current));
    setConflict(false);
    setConfirmRevoke(false);
  }

  function changeMember(row: MemberRow, update: Partial<GroupMember>) {
    setMembers((old) =>
      old.map((member) =>
        member.key === row.key ? { ...member, ...update } : member,
      ),
    );
  }

  async function act(action: "refresh" | "pair" | "set" | "revoke") {
    if (busy || !sessionRef || !snapshot) return;
    setBusy(true);
    setNotice("");
    function mutationKey(input: unknown) {
      const request = JSON.stringify(input);
      if (pending.current?.request !== request)
        pending.current = { request, key: randomUUID() };
      return pending.current.key;
    }
    try {
      const commands = await client.groupBindingCommands(capabilities);
      if (action === "pair" && canPair && destination) {
        const result = await commands.pair(
          sessionRef,
          destination,
          mutationKey([action, destination]),
        );
        select({ pairing_id: result.pairing_id }, []);
      } else if (
        action === "set" &&
        canSet &&
        group &&
        selected &&
        rosterValid
      ) {
        const result = await commands.set(
          sessionRef,
          selected,
          snapshot.revision,
          roster,
          mutationKey([action, selected, snapshot.revision, roster]),
        );
        select({ binding_id: result.binding_id }, result.members);
        setNotice("Group binding saved.");
      } else if (action === "revoke" && canRevoke && binding && confirmRevoke) {
        await commands.revoke(
          sessionRef,
          binding.binding_id,
          snapshot.revision,
          mutationKey([action, binding.binding_id, snapshot.revision]),
        );
        setSelected(undefined);
        setConfirmRevoke(false);
        setNotice("Group binding revoked.");
      }
      if (action !== "refresh") pending.current = undefined;
      const updated = await commands.list(sessionRef);
      if (
        action === "refresh" &&
        binding &&
        updated.revision !== snapshot.revision
      ) {
        setConflict(true);
        setConfirmRevoke(false);
      }
      setSnapshot(updated);
    } catch (error) {
      const data =
        error instanceof Error && "data" in error ? error.data : undefined;
      const kind =
        data && typeof data === "object"
          ? Reflect.get(data, "kind")
          : undefined;
      if (kind === "binding_conflict") {
        setConfirmRevoke(false);
        try {
          const commands = await client.groupBindingCommands(capabilities);
          setSnapshot(await commands.list(sessionRef));
          setConflict(true);
          setNotice(
            "Group bindings changed. Review the server roster before saving again.",
          );
        } catch {
          setNotice("Could not reload group bindings.");
        }
      } else if (kind === "destination_unavailable") {
        setNotice("The private approval destination is unavailable.");
      } else if (kind === "pairing_expired") {
        setNotice("Group pairing expired. Start a new pairing.");
      } else {
        setNotice(
          "Could not confirm the group binding change. Refresh or retry.",
        );
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.body} aria-busy={busy}>
      {snapshot && (
        <>
          <p>
            {t(
              "Everyone in the group can read its replies. Approvals go to the owner's private chat.",
            )}
          </p>
          {snapshot.bindings.length === 0 && (
            <p>{t("No groups are bound to this workspace.")}</p>
          )}
          <div className={styles.actions}>
            {snapshot.bindings.map((item) => (
              <button
                key={item.binding_id}
                type="button"
                disabled={busy}
                aria-pressed={binding?.binding_id === item.binding_id}
                onClick={() =>
                  select({ binding_id: item.binding_id }, item.members)
                }
              >
                {item.group.label}
              </button>
            ))}
            {snapshot.pairings.map((item) => (
              <button
                key={item.pairing_id}
                type="button"
                disabled={busy}
                aria-pressed={pairing?.pairing_id === item.pairing_id}
                onClick={() => select({ pairing_id: item.pairing_id }, [])}
              >
                {item.group?.label ?? t("Pending group pairing")}
              </button>
            ))}
          </div>
          {canPair && (
            <>
              <label>
                {t("Private approval destination")}
                <select
                  value={destination}
                  disabled={busy}
                  onChange={(event) => setDestination(event.target.value)}
                >
                  <option value="">{t("Select a bound destination")}</option>
                  {snapshot.destinations.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </label>
              {!snapshot.destinations.length && (
                <p>
                  {t(
                    "A verified private Telegram or Feishu destination is required to pair a group.",
                  )}
                </p>
              )}
            </>
          )}
          <div className={styles.actions}>
            {canPair && (
              <button
                type="button"
                disabled={busy || !destination}
                onClick={() => void act("pair")}
              >
                {t("Pair a group")}
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => void act("refresh")}
            >
              {t("Refresh group bindings")}
            </button>
          </div>
          {pairing && !pairing.group && (
            <>
              <p>
                {t(
                  "In the group, mention the selected bot and include this command. Then refresh group bindings.",
                )}
              </p>
              <code>/octos-pair {pairing.challenge}</code>
              <time dateTime={pairing.expires_at}>
                {t("Pairing expires at {time}").replace(
                  "{time}",
                  new Date(pairing.expires_at).toLocaleTimeString(),
                )}
              </time>
            </>
          )}
          {group && (
            <>
              <h3>{group.label}</h3>
              <p>
                {group.platform === "telegram" ? t("Telegram") : t("Feishu")}{" "}
                {group.group_id}
              </p>
              <p>
                {t("Private approval destination")} ·{" "}
                {approvalDestination ?? t("Unavailable")}
              </p>
              {conflict && binding && (
                <div>
                  <h3>{t("Current server roster")}</h3>
                  {binding.members.length ? (
                    <ul>
                      {binding.members.map((member) => (
                        <li key={member.sender_id}>
                          {member.sender_id} ·{" "}
                          {member.role === "dispatch"
                            ? t("Dispatch")
                            : t("View only")}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>{t("No members yet.")}</p>
                  )}
                </div>
              )}
              {members.map((row) => (
                <div className={styles.groupMember} key={row.key}>
                  <label>
                    {t("Member ID")}
                    <input
                      value={row.sender_id}
                      maxLength={256}
                      disabled={!canSet || busy}
                      onChange={(event) =>
                        changeMember(row, { sender_id: event.target.value })
                      }
                    />
                  </label>
                  <label>
                    {t("Role")}
                    <select
                      value={row.role}
                      disabled={!canSet || busy}
                      onChange={(event) =>
                        changeMember(row, {
                          role:
                            event.target.value === "dispatch"
                              ? "dispatch"
                              : "view",
                        })
                      }
                    >
                      <option value="dispatch">{t("Dispatch")}</option>
                      <option value="view">{t("View only")}</option>
                    </select>
                  </label>
                  {canSet && (
                    <div className={styles.actions}>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          setMembers((old) =>
                            old.filter((member) => member.key !== row.key),
                          )
                        }
                      >
                        {t("Remove member")}
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {canSet && (
                <div className={styles.actions}>
                  <button
                    type="button"
                    disabled={busy || members.length >= 64}
                    onClick={() =>
                      setMembers((old) => [
                        ...old,
                        ...memberRows([{ sender_id: "", role: "view" }]),
                      ])
                    }
                  >
                    {t("Add member")}
                  </button>
                  <button
                    type="button"
                    disabled={busy || !rosterValid}
                    onClick={() => void act("set")}
                  >
                    {t("Save group binding")}
                  </button>
                </div>
              )}
              {binding && canRevoke && (
                <div className={styles.actions}>
                  {confirmRevoke ? (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void act("revoke")}
                      >
                        {t("Confirm group removal")}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmRevoke(false)}
                      >
                        {t("Cancel")}
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmRevoke(true)}
                    >
                      {t("Remove group binding")}
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </>
      )}
      {notice && <p role="status">{t(notice)}</p>}
    </div>
  );
}
