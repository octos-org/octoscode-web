import { useEffect, useMemo, useRef, useState } from "react";
import {
  TEAM_GROUP_SEATS_FEATURE,
  groupBindingMethods,
  type GroupBindingList,
  type GroupBindingTarget,
  type GroupMember,
} from "@octos-org/octoscode-client/im-group-bindings";
import {
  supportsFeature,
  supportsMethod,
} from "@octos-org/octoscode-client/protocol";
import type { SharedWorkspace } from "@octos-org/octoscode-client/team";
import {
  notTeamOwner,
  type TeamManagementCommands,
  type TeamRoster,
} from "@octos-org/octoscode-client/team-management";
import { randomUUID } from "../../shared/uuid.ts";
import { useUiText, type UiText } from "../preferences/ui-text.tsx";
import type { Access } from "./notification-view.ts";
import styles from "./notifications.module.css";

interface Props extends Access {
  profileId: string;
  sessionId: string;
  workspaceRoot: string;
  teamWorkspace?: SharedWorkspace | undefined;
  teamManagementClient?:
    { teamManagementCommands(): TeamManagementCommands } | null | undefined;
  teamRevision?: number | undefined;
  onOpenTeamSettings?: (() => void) | undefined;
}

type MemberRow = GroupMember & { key: string };
type TeamRosterMember = TeamRoster["members"][number];

const memberRows = (members: GroupMember[]) =>
  members.map((member) => ({ ...member, key: randomUUID() }));

function memberSeatForWorkspace(
  member: TeamRosterMember,
  workspaceId: string,
): "owner" | "editor" | "reviewer" | null {
  if (member.is_owner) return "owner";
  return (
    member.grants.find((grant) => grant.workspace_id === workspaceId)?.seat ??
    null
  );
}

function formatSeatTag(
  seat: "owner" | "editor" | "reviewer" | null,
  t: UiText,
): string {
  if (seat === "owner") return t("Owner");
  if (seat === "editor") return t("Editor seat");
  if (seat === "reviewer") return t("Reviewer seat");
  return t("No workspace seat");
}

function describeMemberAccess(
  row: GroupMember,
  teamRoster: TeamRoster | undefined,
  workspaceId: string,
  t: UiText,
): { tone: "active" | "muted" | "warn"; text: string } {
  if (row.role === "view") {
    return {
      tone: "muted",
      text: t("View only — cannot drive turns or approve."),
    };
  }
  const userId = row.member_user_id?.trim() ?? "";
  if (!userId) {
    return {
      tone: "warn",
      text: t("Unmapped — cannot drive turns in a team workspace."),
    };
  }
  if (!teamRoster) {
    return {
      tone: "muted",
      text: t(
        "Mapped team user ID — server verifies live seat, approval routing, and spend.",
      ),
    };
  }
  const matched = teamRoster.members.find(
    (member) => member.user_id === userId,
  );
  if (!matched) {
    return {
      tone: "warn",
      text: t("Removed from team — driving and approval access revoked."),
    };
  }
  const seat = memberSeatForWorkspace(matched, workspaceId);
  if (seat === "owner" || seat === "editor") {
    return {
      tone: "active",
      text: t(
        "Can drive turns · receives approvals · spend billed to this member.",
      ),
    };
  }
  if (seat === "reviewer") {
    return {
      tone: "warn",
      text: t(
        "Reviewer seat (read-only) — group messages and approvals denied.",
      ),
    };
  }
  return {
    tone: "warn",
    text: t("No seat on this workspace — cannot drive turns."),
  };
}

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
  teamWorkspace,
  teamManagementClient,
  teamRevision = 0,
  onOpenTeamSettings,
}: Props) {
  const t = useUiText();
  const teamManagement = useMemo(
    () => teamManagementClient?.teamManagementCommands() ?? null,
    [teamManagementClient],
  );
  const [snapshot, setSnapshot] = useState<GroupBindingList>();
  const [teamRoster, setTeamRoster] = useState<TeamRoster>();
  const [rosterUnavailableForNonOwner, setRosterUnavailableForNonOwner] =
    useState(false);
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
  const teamSeatsEnabled =
    Boolean(teamWorkspace) &&
    supportsFeature(capabilities, TEAM_GROUP_SEATS_FEATURE);
  const isTeamReviewer = teamWorkspace?.seat === "reviewer";
  const canPair =
    supportsMethod(capabilities, groupBindingMethods.pair) && !isTeamReviewer;
  const canSet =
    supportsMethod(capabilities, groupBindingMethods.set) && !isTeamReviewer;
  const canRevoke =
    supportsMethod(capabilities, groupBindingMethods.revoke) && !isTeamReviewer;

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

  useEffect(() => {
    if (!teamSeatsEnabled || !teamManagement) {
      setTeamRoster(undefined);
      setRosterUnavailableForNonOwner(false);
      return;
    }
    let active = true;
    void teamManagement.roster().then(
      (roster) => {
        if (active) {
          setTeamRoster(roster);
          setRosterUnavailableForNonOwner(false);
        }
      },
      (error: unknown) => {
        if (active) {
          setTeamRoster(undefined);
          setRosterUnavailableForNonOwner(notTeamOwner(error));
        }
      },
    );
    return () => {
      active = false;
    };
  }, [teamSeatsEnabled, teamManagement, teamRevision]);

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
  const roster: GroupMember[] = members.map(
    ({ sender_id, role, member_user_id }) => {
      const trimmedUserId = member_user_id?.trim() ?? "";
      return trimmedUserId
        ? { sender_id: sender_id.trim(), role, member_user_id: trimmedUserId }
        : { sender_id: sender_id.trim(), role };
    },
  );
  const rosterValid =
    roster.every(
      (member) =>
        member.sender_id &&
        (!member.member_user_id || member.member_user_id.length <= 256),
    ) &&
    new Set(roster.map((member) => member.sender_id)).size === roster.length;
  const teamSelectableMembers = (teamRoster?.members ?? []).filter(
    (member): member is TeamRosterMember & { user_id: string } =>
      typeof member.user_id === "string" && member.user_id.length > 0,
  );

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

  function memberLabel(userId: string | undefined): string | null {
    if (!userId) return null;
    const matched = teamSelectableMembers.find(
      (member) => member.user_id === userId,
    );
    if (!matched || !teamWorkspace) return userId;
    const seat = memberSeatForWorkspace(matched, teamWorkspace.id);
    return `${matched.email} · ${formatSeatTag(seat, t)}`;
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
      if (teamSeatsEnabled && teamManagement) {
        try {
          setTeamRoster(await teamManagement.roster());
          setRosterUnavailableForNonOwner(false);
        } catch (error) {
          setTeamRoster(undefined);
          setRosterUnavailableForNonOwner(notTeamOwner(error));
        }
      }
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
      } else if (kind === "team_seat_read_only") {
        setNotice(
          "Your seat on this team workspace is read-only. Only owners and editors can change group bindings.",
        );
      } else if (kind === "team_access_revoked") {
        setNotice("Your access to this team workspace was revoked.");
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
            {teamSeatsEnabled
              ? t(
                  "Everyone in the group can read its replies. In a team workspace, each mapped member drives turns under their live team seat, approvals route to active owners and editors, and spend is billed to the member who drove the turn.",
                )
              : t(
                  "Everyone in the group can read its replies. Approvals go to the owner's private chat.",
                )}
          </p>
          {teamSeatsEnabled && isTeamReviewer && (
            <p className={styles.teamNote}>
              {t(
                "Your seat on this team workspace is Reviewer (read-only). Only owners and editors can change group bindings.",
              )}
            </p>
          )}
          {teamSeatsEnabled &&
            !isTeamReviewer &&
            !teamRoster &&
            (rosterUnavailableForNonOwner || !teamManagement) && (
              <p className={styles.teamNote}>
                {t(
                  "Only the team owner can load the team member list. Enter a team user ID directly or ask the team owner to map seats.",
                )}
              </p>
            )}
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
            {teamSeatsEnabled && onOpenTeamSettings && (
              <button
                type="button"
                disabled={busy}
                onClick={onOpenTeamSettings}
              >
                {t("Manage team seats & spend")}
              </button>
            )}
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
                      {binding.members.map((member) => {
                        const mapped = memberLabel(member.member_user_id);
                        return (
                          <li key={member.sender_id}>
                            {member.sender_id} ·{" "}
                            {member.role === "dispatch"
                              ? t("Dispatch")
                              : t("View only")}
                            {mapped ? ` · ${mapped}` : ""}
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p>{t("No members yet.")}</p>
                  )}
                </div>
              )}
              {members.map((row) => {
                const trimmedUserId = row.member_user_id?.trim() ?? "";
                const matchedInRoster = teamSelectableMembers.some(
                  (member) => member.user_id === trimmedUserId,
                );
                const status =
                  teamSeatsEnabled && teamWorkspace
                    ? describeMemberAccess(row, teamRoster, teamWorkspace.id, t)
                    : null;
                return (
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
                    {teamSeatsEnabled && teamWorkspace && (
                      <label className={styles.teamAccountField}>
                        {teamRoster ? t("Team seat") : t("Team user ID")}
                        {teamRoster ? (
                          <select
                            value={trimmedUserId}
                            disabled={!canSet || busy}
                            onChange={(event) =>
                              changeMember(
                                row,
                                event.target.value
                                  ? { member_user_id: event.target.value }
                                  : { member_user_id: "" },
                              )
                            }
                          >
                            <option value="">
                              {t("Unmapped (cannot drive)")}
                            </option>
                            {teamSelectableMembers.map((member) => {
                              const seat = memberSeatForWorkspace(
                                member,
                                teamWorkspace.id,
                              );
                              return (
                                <option
                                  key={member.user_id}
                                  value={member.user_id}
                                >
                                  {member.email} · {formatSeatTag(seat, t)}
                                </option>
                              );
                            })}
                            {trimmedUserId && !matchedInRoster && (
                              <option value={trimmedUserId}>
                                {t("Removed member ({id})", {
                                  id: trimmedUserId,
                                })}
                              </option>
                            )}
                          </select>
                        ) : (
                          <input
                            value={row.member_user_id ?? ""}
                            maxLength={256}
                            disabled={!canSet || busy}
                            placeholder={t("Optional team user ID")}
                            onChange={(event) =>
                              changeMember(row, {
                                member_user_id: event.target.value,
                              })
                            }
                          />
                        )}
                      </label>
                    )}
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
                    {status && (
                      <p className={styles.seatStatus} data-tone={status.tone}>
                        {status.text}
                      </p>
                    )}
                  </div>
                );
              })}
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
