import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type {
  SharedFile,
  SharedWorkspace,
  TeamCommands,
} from "@octos-org/octoscode-client/team";
import type {
  TeamManagementCommands,
  TeamOwnershipTransfer,
} from "@octos-org/octoscode-client/team-management";
import type { TeamSpendCommands } from "@octos-org/octoscode-client/team-spend";
import { ModalSurface } from "../../ui/ModalSurface.tsx";
import { ArtifactPreview } from "../artifact-preview/ArtifactPreview.tsx";
import { useUiText } from "../preferences/ui-text.tsx";
import { IncomingOwnershipTransferCard } from "./TeamOwnershipSection.tsx";
import { TeamMemberSpendCard } from "./TeamSpendSection.tsx";
import styles from "./SharedWorkspaces.module.css";

import type {
  SharedWorkspaceSelection,
  WorkspaceList,
} from "./shared-workspaces.ts";

export function SharedWorkspaces({
  list,
  selection,
  commands,
  endpoint,
  revision = 0,
  incomingTransfer = null,
  managementCommands = null,
  spendCommands = null,
  onOwnershipChanged,
  onPick,
  onClose,
  onEdit,
}: {
  list: WorkspaceList;
  selection: SharedWorkspaceSelection;
  commands: TeamCommands | null;
  endpoint: string;
  revision?: number;
  incomingTransfer?: TeamOwnershipTransfer | null;
  managementCommands?: TeamManagementCommands | null;
  spendCommands?: TeamSpendCommands | null;
  onOwnershipChanged?: () => void;
  onPick: (selection: SharedWorkspaceSelection) => void;
  onClose: () => void;
  onEdit?: (workspace: SharedWorkspace) => Promise<boolean>;
}) {
  const t = useUiText();
  const workspace =
    list.status === "ready"
      ? list.workspaces.find((item) => item.id === selection.workspaceId)
      : undefined;
  return (
    <ModalSurface
      backdropClassName={styles.backdrop ?? ""}
      dialogClassName={styles.dialog ?? ""}
      labelledBy="shared-workspaces-title"
      onEscape={onClose}
    >
      <header className={styles.header}>
        <h2 id="shared-workspaces-title">{t("Shared workspaces")}</h2>
        <button type="button" className="button button-sm" onClick={onClose}>
          {t("Close")}
        </button>
      </header>
      {incomingTransfer && managementCommands ? (
        <IncomingOwnershipTransferCard
          commands={managementCommands}
          transfer={incomingTransfer}
          onResolved={() => onOwnershipChanged?.()}
        />
      ) : null}
      {!commands || list.status === "error" ? (
        <p role="alert">
          {t("This shared workspace is unavailable or you don’t have access.")}
        </p>
      ) : list.status === "loading" ? (
        <p role="status">{t("Loading shared workspaces…")}</p>
      ) : workspace ? (
        <SharedFiles
          key={`${workspace.id}:${workspace.seat}:${revision}`}
          workspace={workspace}
          commands={commands}
          endpoint={endpoint}
          initialReport={selection.report}
          {...(onEdit ? { onEdit } : {})}
        />
      ) : selection.workspaceId ? (
        <p role="alert">
          {t("This shared workspace is unavailable or you don’t have access.")}
        </p>
      ) : list.status === "ready" ? (
        <>
          <ul className={styles.rows}>
            {list.workspaces.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="button"
                  onClick={() => onPick({ workspaceId: item.id })}
                >
                  {item.label}
                </button>
                <Seat seat={item.seat} />
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {spendCommands && list.status === "ready" ? (
        <TeamMemberSpendCard commands={spendCommands} />
      ) : null}
      {workspace && list.status === "ready" && list.workspaces.length > 1 ? (
        <button
          type="button"
          className="button button-sm"
          onClick={() => onPick({})}
        >
          {t("All shared workspaces")}
        </button>
      ) : null}
    </ModalSurface>
  );
}

function Seat({ seat }: { seat: SharedWorkspace["seat"] }) {
  const t = useUiText();
  return (
    <span className="team-seat-chip" data-seat={seat}>
      {seat === "reviewer"
        ? t("Reviewer seat")
        : seat === "editor"
          ? t("Editor seat")
          : t("Owner")}
    </span>
  );
}

function parentFolder(path: string): string {
  return path.split("/").slice(0, -1).join("/");
}

function SharedFiles({
  workspace,
  commands,
  endpoint,
  initialReport,
  onEdit,
}: {
  workspace: SharedWorkspace;
  commands: TeamCommands;
  endpoint: string;
  initialReport?: string | undefined;
  onEdit?: (workspace: SharedWorkspace) => Promise<boolean>;
}) {
  const t = useUiText();
  const [folder, setFolder] = useState(() => parentFolder(initialReport ?? ""));
  const [selected, setSelected] = useState(initialReport);
  const [listing, setListing] = useState<{
    folder: string;
    entries: SharedFile[] | null;
  }>();
  const [editing, setEditing] = useState<"pending" | "failed">();
  const backButton = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (selected) backButton.current?.focus();
  }, [selected]);
  useEffect(() => {
    let active = true;
    void commands.listFiles(workspace, folder).then(
      (entries) => {
        if (active) setListing({ folder, entries });
      },
      () => {
        if (active) setListing({ folder, entries: null });
      },
    );
    return () => {
      active = false;
    };
  }, [commands, workspace, folder]);

  const entries = listing?.folder === folder ? listing.entries : undefined;
  const report = entries?.find(
    (file) => file.kind === "file" && file.path === selected,
  );
  function openFolder(path: string) {
    setSelected(undefined);
    setListing(undefined);
    setFolder(path);
  }

  async function fileBlob(
    file: SharedFile,
    mode: "preview" | "download",
    signal?: AbortSignal,
  ) {
    const links = await commands.signFile(workspace.id, file.path);
    signal?.throwIfAborted();
    const origin = new URL(endpoint);
    if (origin.protocol === "ws:") origin.protocol = "http:";
    if (origin.protocol === "wss:") origin.protocol = "https:";
    const url = new URL(links[mode], origin.origin);
    if (
      url.origin !== origin.origin ||
      url.username ||
      url.password ||
      !url.pathname.startsWith("/api/team/" + mode + "/")
    ) {
      throw new Error("Invalid shared file URL");
    }
    const response = await fetch(url, {
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      cache: "no-store",
      ...(signal ? { signal } : {}),
    });
    if (!response.ok)
      throw new Error(
        t("This shared report is unavailable or you don’t have access."),
      );
    return response.blob();
  }

  return (
    <>
      <div className={styles.header}>
        <h3>{workspace.label}</h3>
        <Seat seat={workspace.seat} />
      </div>
      {workspace.seat === "reviewer" ? (
        <p role="status">
          {t(
            "Read-only access: you can preview and download shared reports. Ask an editor to make changes.",
          )}
        </p>
      ) : null}
      {onEdit && workspace.seat !== "reviewer" ? (
        <button
          type="button"
          className="button"
          disabled={editing === "pending"}
          onClick={() => {
            setEditing("pending");
            void onEdit(workspace).then(
              (opened) => {
                if (!opened) setEditing("failed");
              },
              () => setEditing("failed"),
            );
          }}
        >
          {t("Open in Code")}
        </button>
      ) : null}
      {editing === "failed" ? (
        <p role="alert">{t("Could not open this workspace in Code.")}</p>
      ) : null}
      {selected || folder ? (
        <button
          type="button"
          className="button button-sm"
          ref={backButton}
          onClick={() =>
            selected ? setSelected(undefined) : openFolder(parentFolder(folder))
          }
        >
          {t(selected ? "Back to shared files" : "Parent folder")}
        </button>
      ) : null}
      {entries === undefined ? (
        <p role="status">{t("Loading shared files…")}</p>
      ) : entries === null || (selected && !report) ? (
        <p role="alert">
          {t("This shared report is unavailable or you don’t have access.")}
        </p>
      ) : report ? (
        <ArtifactPreview
          key={report.path}
          name={report.path.split("/").at(-1) ?? report.path}
          workspaceFile
          sizeRequired
          sizeBytes={report.sizeBytes}
          loadBlob={(signal) => fileBlob(report, "preview", signal)}
          downloadBlob={(signal) => fileBlob(report, "download", signal)}
        />
      ) : entries.length ? (
        <ul className={styles.rows} aria-label={t("Shared files")}>
          {entries.map((file) => (
            <li key={file.path}>
              <button
                type="button"
                className="button"
                onClick={() =>
                  file.kind === "dir"
                    ? openFolder(file.path)
                    : setSelected(file.path)
                }
              >
                {file.path.split("/").at(-1)}
                {file.kind === "dir" ? "/" : ""}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p role="status">{t("No shared files in this folder.")}</p>
      )}
    </>
  );
}
