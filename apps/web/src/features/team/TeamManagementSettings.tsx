import { useEffect, useMemo, useRef, useState, type Ref } from "react";
import {
  notTeamOwner,
  type TeamManagementCommands,
  type TeamMutation,
  type TeamRoster,
} from "@octos-org/octoscode-client/team-management";
import type { TeamSeat } from "@octos-org/octoscode-client/team";
import type { TeamSpendCommands } from "@octos-org/octoscode-client/team-spend";
import { useUiText } from "../preferences/ui-text.tsx";
import { TeamAuditSection } from "./TeamAuditSection.tsx";
import { TeamOwnershipTransferCard } from "./TeamOwnershipSection.tsx";
import { TeamSpendSection } from "./TeamSpendSection.tsx";
import styles from "./TeamManagementSettings.module.css";

type SeatDraft = Extract<TeamMutation, { kind: "setSeat" }>;
type Issued = Extract<
  Awaited<ReturnType<TeamManagementCommands["mutate"]>>,
  { status: "applied" }
>["issued"];

const appliedNotice = {
  invite: "",
  resend: "The previous invitation can no longer be used.",
  revoke: "Invitation revoked.",
  setSeat: "Seat updated.",
  remove: "Member removed.",
} as const;

// The roster is owner-only; anyone else reaches this page while they have no
// team workspace yet (see probeTeamManagement).
const rosterFailure = (error: unknown) =>
  notTeamOwner(error)
    ? "Only the team owner can manage the team. A deployment administrator chooses the owner."
    : "Could not load the team roster.";

const invitationStates = {
  pending: "Invitation pending",
  expired: "Expired",
  revoked: "Revoked",
} as const;

export function TeamManagementSettings({
  client,
  transferEnabled = false,
  loginLinkEnabled = false,
  auditEnabled = false,
  spendCommands = null,
  onRosterChanged,
}: {
  client: { teamManagementCommands(): TeamManagementCommands };
  transferEnabled?: boolean;
  loginLinkEnabled?: boolean;
  auditEnabled?: boolean;
  spendCommands?: TeamSpendCommands | null;
  onRosterChanged?: () => void;
}) {
  const t = useUiText();
  const commands = useMemo(() => client.teamManagementCommands(), [client]);
  const [roster, setRoster] = useState<TeamRoster>();
  const [busy, setBusy] = useState(true);
  const [notice, setNotice] = useState("");
  const [alert, setAlert] = useState("");
  const [label, setLabel] = useState("");
  const [email, setEmail] = useState("");
  const [workspaceId, setWorkspaceId] = useState("");
  const [seat, setSeat] = useState<TeamSeat>("reviewer");
  const [draft, setDraft] = useState<SeatDraft>();
  const [issued, setIssued] = useState<Issued>(null);
  const [auditRefreshKey, setAuditRefreshKey] = useState(0);
  const linkInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let current = true;
    void commands.roster().then(
      (snapshot) => {
        if (current) {
          setRoster(snapshot);
          setBusy(false);
        }
      },
      (error: unknown) => {
        if (current) {
          setAlert(rosterFailure(error));
          setBusy(false);
        }
      },
    );
    return () => {
      current = false;
    };
  }, [commands]);

  useEffect(() => {
    if (issued) linkInput.current?.focus();
  }, [issued]);

  const workspace = (id: string) =>
    roster?.workspaces.find((item) => item.id === id)?.label ?? "";
  const selectedWorkspace = workspace(workspaceId) ? workspaceId : "";
  const scopedGrant = (label: string, value: TeamSeat) =>
    [label, seatLabel(value)].join(" · ");
  const seatLabel = (value: TeamSeat) =>
    value === "editor" ? t("Editor seat") : t("Reviewer seat");
  const expiry = (date: string) =>
    t("This invitation expires {when}.", {
      when: new Date(date).toLocaleString(
        document.documentElement.lang || undefined,
        {
          dateStyle: "medium",
          timeStyle: "short",
        },
      ),
    });

  const link = issued ? new URL(window.location.origin) : null;
  if (link && issued) {
    link.pathname = window.location.pathname;
    link.searchParams.set("invite", issued.token);
  }

  function beginRequest() {
    setBusy(true);
    setAlert("");
    setNotice("");
    setIssued(null);
  }

  async function reload() {
    beginRequest();
    try {
      setRoster(await commands.roster());
    } catch (error) {
      setRoster(undefined);
      setAlert(rosterFailure(error));
    } finally {
      setBusy(false);
    }
  }

  async function mutate(action: TeamMutation) {
    if (!roster || busy) return;
    beginRequest();
    try {
      const receipt = await commands.mutate(action);
      setRoster(receipt.roster);
      if (receipt.status === "conflict") {
        // Keep the operator's input; only the revisions are refreshed.
        if (action.kind === "setSeat") {
          const member = receipt.roster.members.find(
            (m) => m.membership_id === action.membership_id,
          );
          const grant = member?.grants.find(
            (g) => g.workspace_id === action.workspace_id,
          );
          setDraft(
            member && grant
              ? {
                  ...action,
                  member_revision: member.revision,
                  grant_revision: grant.revision,
                }
              : undefined,
          );
        }
        setAlert(
          "The team changed. Review the updated roster before trying again.",
        );
        return;
      }
      setIssued(receipt.issued);
      if (action.kind === "invite") setEmail("");
      if (action.kind === "setSeat") setDraft(undefined);
      setNotice(appliedNotice[action.kind]);
      setAuditRefreshKey((n) => n + 1);
      onRosterChanged?.();
    } catch {
      setRoster(undefined);
      setAlert(
        "The server did not confirm the change. Refresh the roster before trying again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function createWorkspace() {
    if (!roster || busy) return;
    beginRequest();
    try {
      const created = await commands.createWorkspace(label.trim());
      setRoster(created.roster);
      setWorkspaceId(created.workspaceId);
      setLabel("");
      setNotice("Workspace created. Invite people to it.");
      setAuditRefreshKey((n) => n + 1);
    } catch {
      setRoster(undefined);
      setAlert(
        "The server did not confirm the change. Refresh the roster before trying again.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.href);
      setNotice("Invitation link copied.");
      setAlert("");
    } catch {
      linkInput.current?.focus();
      linkInput.current?.select();
      setAlert("Could not copy automatically. Copy the selected link.");
    }
  }

  async function copyLoginLink(membershipId: string) {
    setAlert("");
    setNotice("");
    try {
      const login = new URL(window.location.origin);
      login.pathname = window.location.pathname;
      login.searchParams.set(
        "login",
        await commands.memberLoginLink(membershipId),
      );
      await copyText(login.href, t("Copy this one-time login link"));
      setNotice("Login link copied. It works once, within 24 hours.");
    } catch {
      setAlert("Could not create a login link.");
    }
  }

  function button(label: string, run: () => void, disabled = false) {
    return (
      <button
        type="button"
        className="button"
        disabled={busy || disabled}
        onClick={run}
      >
        {t(label)}
      </button>
    );
  }

  function seatPicker(
    value: TeamSeat,
    onChange: (seat: TeamSeat) => void,
    ref?: Ref<HTMLSelectElement>,
  ) {
    return (
      <label>
        {t("Workspace seat")}
        <select
          ref={ref}
          disabled={busy}
          value={value}
          onChange={(event) =>
            onChange(
              event.currentTarget.value === "editor" ? "editor" : "reviewer",
            )
          }
        >
          {(["reviewer", "editor"] as const).map((seat) => (
            <option key={seat} value={seat}>
              {seatLabel(seat)}
            </option>
          ))}
        </select>
      </label>
    );
  }

  const newWorkspace = roster && (
    <form
      className={styles.card}
      onSubmit={(event) => {
        event.preventDefault();
        void createWorkspace();
      }}
    >
      <h3>{t("New team workspace")}</h3>
      {roster.workspaces.length === 0 && (
        <p>
          {t(
            "Start with a workspace. It holds the files your team shares, and everyone you invite gets a seat in it.",
          )}
        </p>
      )}
      <fieldset disabled={busy} className={styles.fields}>
        <label>
          {t("Workspace name")}
          <input
            required
            maxLength={120}
            autoComplete="off"
            value={label}
            onChange={(event) => setLabel(event.currentTarget.value)}
          />
        </label>
        <button
          className={
            roster.workspaces.length ? "button" : "button button-primary"
          }
          type="submit"
          disabled={!label.trim()}
        >
          {t("Create workspace")}
        </button>
      </fieldset>
    </form>
  );

  return (
    <section className={styles.team} data-settings-group="">
      <header className={styles.row}>
        <h2>{t("Team management")}</h2>
        {button("Refresh roster", () => void reload())}
      </header>
      {(busy || notice || alert) && (
        <div className={styles.feedback}>
          {busy && (
            <p role="status">
              {t(roster ? "Updating team roster…" : "Reading team roster…")}
            </p>
          )}
          {notice && <p role="status">{t(notice)}</p>}
          {alert && <p role="alert">{t(alert)}</p>}
        </div>
      )}
      {roster && (
        <>
          {!roster.workspaces.length && newWorkspace}
          {roster.workspaces.length > 0 && (
            <form
              className={styles.card}
              onSubmit={(event) => {
                event.preventDefault();
                if (selectedWorkspace) {
                  void mutate({
                    kind: "invite",
                    email: email.trim(),
                    workspace_id: selectedWorkspace,
                    seat,
                  });
                }
              }}
            >
              <h3>{t("Invite to a workspace")}</h3>
              <fieldset disabled={busy} className={styles.fields}>
                <label>
                  {t("Email")}
                  <input
                    type="email"
                    autoComplete="off"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.currentTarget.value)}
                  />
                </label>
                <label>
                  {t("Workspace")}
                  <select
                    required
                    value={selectedWorkspace}
                    onChange={(event) =>
                      setWorkspaceId(event.currentTarget.value)
                    }
                  >
                    <option value="" disabled>
                      {t("Choose a workspace")}
                    </option>
                    {roster.workspaces.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>
                {seatPicker(seat, setSeat)}
                <button className="button button-primary" type="submit">
                  {t("Create invitation")}
                </button>
              </fieldset>
            </form>
          )}

          {issued && link && (
            <div className={styles.card}>
              <h3>{t("Invitation ready to share")}</h3>
              <p>
                {issued.invitation.email} ·{" "}
                {scopedGrant(
                  issued.invitation.workspace_label,
                  issued.invitation.seat,
                )}
              </p>
              <p>{expiry(issued.invitation.expires_at)}</p>
              <label>
                {t("One-time invitation link")}
                <input
                  ref={linkInput}
                  readOnly
                  spellCheck={false}
                  value={link.href}
                />
              </label>
              <div className={styles.actions}>
                {button("Copy invitation link", () => void copyLink())}
                {button("Hide invitation link", () => setIssued(null))}
              </div>
            </div>
          )}

          {roster.workspaces.length > 0 && newWorkspace}

          <section className={styles.list}>
            <h3>{t("Invitations")}</h3>
            {roster.invitations.length === 0 ? (
              <p>{t("No invitations yet.")}</p>
            ) : (
              <ul>
                {roster.invitations.map((invitation) => (
                  <li key={invitation.invitation_id}>
                    <div className={styles.row}>
                      <strong>{invitation.email}</strong>
                      <span>{t(invitationStates[invitation.state])}</span>
                    </div>
                    <p>
                      {scopedGrant(invitation.workspace_label, invitation.seat)}
                    </p>
                    {invitation.state !== "revoked" && (
                      <p>{expiry(invitation.expires_at)}</p>
                    )}
                    <div className={styles.actions}>
                      {invitation.state === "pending" &&
                        button(
                          "Revoke invitation",
                          () =>
                            void mutate({
                              kind: "revoke",
                              invitation_id: invitation.invitation_id,
                            }),
                        )}
                      {button(
                        "Resend invitation",
                        () =>
                          void mutate({
                            kind: "resend",
                            invitation_id: invitation.invitation_id,
                          }),
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className={styles.list}>
            <h3>{t("Active members")}</h3>
            {roster.members.length === 0 ? (
              <p>{t("No members with workspace seats yet.")}</p>
            ) : (
              <ul>
                {roster.members.map((member) => (
                  <li key={member.membership_id}>
                    <strong>{member.email}</strong>
                    {member.is_owner && <span>{t("Owner")}</span>}
                    {member.grants.map((grant) => {
                      const editing =
                        draft?.membership_id === member.membership_id &&
                        draft.workspace_id === grant.workspace_id;
                      return (
                        <div className={styles.grant} key={grant.workspace_id}>
                          <p>
                            {scopedGrant(grant.workspace_label, grant.seat)}
                          </p>
                          {editing ? (
                            <div className={styles.actions}>
                              {seatPicker(
                                draft.seat,
                                (seat) => setDraft({ ...draft, seat }),
                                focus,
                              )}
                              {button(
                                "Save seat",
                                () => void mutate(draft),
                                draft.seat === grant.seat,
                              )}
                              {button("Cancel", () => setDraft(undefined))}
                            </div>
                          ) : member.is_owner ? null : (
                            button("Change seat", () =>
                              setDraft({
                                kind: "setSeat",
                                membership_id: member.membership_id,
                                workspace_id: grant.workspace_id,
                                seat: grant.seat,
                                member_revision: member.revision,
                                grant_revision: grant.revision,
                              }),
                            )
                          )}
                        </div>
                      );
                    })}
                    {loginLinkEnabled &&
                      !member.is_owner &&
                      button(
                        "Copy login link",
                        () => void copyLoginLink(member.membership_id),
                      )}
                    {!member.is_owner &&
                      button("Remove member", () => {
                        if (
                          window.confirm(
                            t("Remove {member} from all team workspaces?", {
                              member: member.email,
                            }),
                          )
                        ) {
                          void mutate({
                            kind: "remove",
                            membership_id: member.membership_id,
                            member_revision: member.revision,
                          });
                        }
                      })}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {transferEnabled && (
            <TeamOwnershipTransferCard
              commands={commands}
              roster={roster}
              onChanged={() => setAuditRefreshKey((n) => n + 1)}
            />
          )}

          {spendCommands && (
            <TeamSpendSection
              commands={spendCommands}
              onChanged={() => setAuditRefreshKey((n) => n + 1)}
              refreshKey={auditRefreshKey}
            />
          )}

          {auditEnabled && (
            <TeamAuditSection
              commands={commands}
              workspaces={roster.workspaces}
              refreshKey={auditRefreshKey}
            />
          )}
        </>
      )}
    </section>
  );
}

/** Copy, or show the text to copy by hand when the clipboard is denied. */
export async function copyText(text: string, prompt: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    window.prompt(prompt, text);
  }
}

function focus(control: HTMLElement | null) {
  control?.focus();
}
