// Team invitation acceptance (N175): the invited account reviews the
// workspace, seat and expiry, then accepts. Forwarded, expired, revoked and
// already-accepted invitations show their honest state instead.
import { useEffect, useRef, useState } from "react";
import {
  canUseTeam,
  type InvitationPreview,
  type InvitationAcceptance,
  type TeamCommands,
} from "@octos-org/octoscode-client/team";

import type { UiProtocolCapabilities } from "@octos-org/octoscode-client/protocol";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import { useUiText } from "../preferences/ui-text.tsx";

export function TeamInviteDialog({
  token,
  commands,
  caps,
  onAccepted,
  onDismiss,
}: {
  token: string;
  commands: TeamCommands;
  caps: UiProtocolCapabilities;
  onAccepted: (acceptance: InvitationAcceptance) => void;
  onDismiss: () => void;
}) {
  const t = useUiText();
  const [preview, setPreview] = useState<InvitationPreview | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const acceptRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let live = true;
    commands
      .previewInvitation(token)
      .then((result) => {
        if (!live) return;
        if (result) setPreview(result);
        else setError("The server returned an unrecognized invitation.");
      })
      .catch(() => live && setError("Could not load this invitation."));
    return () => {
      live = false;
    };
  }, [commands, token]);
  if (!canUseTeam(caps)) {
    return (
      <ModalSurface
        backdropClassName={"team-invite-wrap"}
        dialogClassName={"team-invite-dialog"}
        labelledBy="team-invite-title"
        onEscape={onDismiss}
      >
        <h2 id="team-invite-title">{t("Team invitation")}</h2>
        <p role="alert">{t("This server does not support team workspaces.")}</p>
        <button type="button" onClick={onDismiss}>
          {t("Close")}
        </button>
      </ModalSurface>
    );
  }
  const stateText: Record<string, string> = {
    accepted: t("You already belong to this team workspace."),
    expired: t("This invitation has expired. Ask the owner to send a new one."),
    revoked: t("This invitation was revoked by the owner."),
    wrong_account: t(
      "This invitation was sent to a different account. Sign in with the invited address.",
    ),
  };
  const blocked = preview && preview.state !== "open";
  return (
    <ModalSurface
      backdropClassName={"team-invite-wrap"}
      dialogClassName={"team-invite-dialog"}
      labelledBy="team-invite-title"
      busy={busy}
      initialFocusRef={acceptRef}
      onEscape={onDismiss}
    >
      <h2 id="team-invite-title">{t("Team invitation")}</h2>
      {error ? <p role="alert">{t(error)}</p> : null}
      {!preview && !error ? (
        <p role="status">{t("Loading invitation…")}</p>
      ) : null}
      {preview?.state === "open" ? (
        <>
          <p>
            {t("Join {workspace} as {seat}?", {
              workspace: preview.workspace_label ?? t("this workspace"),
              seat:
                preview.seat === "reviewer"
                  ? t("read-only reviewer")
                  : t("editor"),
            })}
          </p>
          {preview.expires_at ? (
            <p>
              {t("This invitation expires {when}.", {
                when: new Date(preview.expires_at).toLocaleString(),
              })}
            </p>
          ) : null}
          <div className={"team-invite-actions"}>
            <button type="button" className="button" onClick={onDismiss}>
              {t("Decline")}
            </button>
            <button
              type="button"
              className="button button-primary"
              ref={acceptRef}
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  const acceptance = await commands.acceptInvitation(token);
                  if (!acceptance) {
                    setError("The server returned an unrecognized acceptance.");
                    return;
                  }
                  onAccepted(acceptance);
                } catch {
                  setError("The invitation could not be accepted.");
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy ? t("Joining…") : t("Accept invitation")}
            </button>
          </div>
        </>
      ) : null}
      {blocked ? (
        <>
          <p role="alert">{stateText[preview.state]}</p>
          <button type="button" className="button" onClick={onDismiss}>
            {t("Close")}
          </button>
        </>
      ) : null}
    </ModalSurface>
  );
}
