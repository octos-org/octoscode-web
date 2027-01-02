import {
  CORE_UI_METHODS,
  supportsMethod,
  type OctosUiClient,
  type UiProtocolCapabilities,
} from "@octos-org/octospace-client/protocol";
import type { AttachmentAccess } from "./attachment-access.ts";
import {
  uniqueProfileFileForWorkspacePath,
  uniqueWorkspaceAttachmentFile,
} from "./attachments.ts";
import {
  deliveredArtifactWorkspacePath,
  isWorkspaceReadLimitError,
  MAX_FILE_BYTES as SESSION_FILE_READ_LIMIT_BYTES,
  readSessionFileBlob,
  readSessionFileSize,
  workspaceRelativeArtifactPath,
} from "./session-file-read.ts";

export interface SessionAttachmentAccessParams {
  client: OctosUiClient;
  capabilities: UiProtocolCapabilities;
  sessionId: string;
  profileId: string;
  workspaceRoot: string;
  /** Optional delivery-time byte sizes keyed by delivered reference. */
  getSizeMetadata?: (reference: string) => number | undefined;
}

/**
 * Builds the authenticated Outputs/attachment reader for a specific Session.
 * Shared by the active conversation (`App.tsx`) and cross-session Recent outputs
 * so preview size checks, download routes, and capability gates stay identical.
 */
export function createSessionAttachmentAccess({
  client,
  capabilities,
  sessionId,
  profileId,
  workspaceRoot,
  getSizeMetadata,
}: SessionAttachmentAccessParams): AttachmentAccess | null {
  if (!sessionId || !profileId) return null;
  const canReadWorkspace = supportsMethod(
    capabilities,
    CORE_UI_METHODS.SESSION_FILES_READ,
  );
  const canUseBlob = supportsMethod(
    capabilities,
    CORE_UI_METHODS.SESSION_FILES_LIST,
  );
  const listedWorkspaceFile = async (reference: string) => {
    if (!canUseBlob) return null;
    const result = await client.listSessionFiles({
      session_id: sessionId,
    });
    const handle = uniqueWorkspaceAttachmentFile(
      reference,
      workspaceRoot,
      result.files,
    );
    if (handle)
      return { sizeBytes: handle.size_bytes, saveHandle: handle.path };
    const relative = workspaceRelativeArtifactPath(reference, workspaceRoot);
    const matches = result.files.filter((file) => file.path === relative);
    return matches.length === 1
      ? { sizeBytes: matches[0]!.size_bytes, saveHandle: null }
      : null;
  };
  const downloadBlob = async (reference: string, signal?: AbortSignal) => {
    const commands = await client.mediaCommands(
      sessionId,
      profileId,
      capabilities,
    );
    return commands.download(reference, signal);
  };
  return {
    ...(canReadWorkspace || canUseBlob
      ? {
          async describe(reference: string, workspaceFile = false) {
            if (workspaceFile) {
              const path = workspaceRelativeArtifactPath(
                reference,
                workspaceRoot,
              );
              if (!path || !canReadWorkspace) return null;
              if (client.isSlim && canUseBlob) {
                const sizeBytes = getSizeMetadata?.(reference);
                if (sizeBytes !== undefined) return { sizeBytes };
              }
              try {
                return {
                  sizeBytes: await readSessionFileSize(client, sessionId, path),
                };
              } catch (reason) {
                if (!isWorkspaceReadLimitError(reason)) throw reason;
                const listed = await listedWorkspaceFile(reference);
                return listed
                  ? {
                      sizeBytes: listed.sizeBytes,
                      saveAvailable: !!listed.saveHandle,
                    }
                  : {
                      largerThanBytes: SESSION_FILE_READ_LIMIT_BYTES,
                      saveAvailable: false,
                    };
              }
            }
            if (!canUseBlob) return null;
            let overReaderLimit = false;
            const noted = (reason: unknown) => {
              if (isWorkspaceReadLimitError(reason)) overReaderLimit = true;
            };
            const unknownSize = () =>
              overReaderLimit
                ? { largerThanBytes: SESSION_FILE_READ_LIMIT_BYTES }
                : null;
            const workspacePath = workspaceRelativeArtifactPath(
              reference,
              workspaceRoot,
            );
            const deliveredPath = canReadWorkspace
              ? await deliveredArtifactWorkspacePath(reference)
              : null;
            if (deliveredPath && !workspacePath) {
              try {
                return {
                  sizeBytes: await readSessionFileSize(
                    client,
                    sessionId,
                    deliveredPath,
                  ),
                };
              } catch (reason) {
                noted(reason);
              }
            }
            if (workspacePath && canReadWorkspace) {
              try {
                return {
                  sizeBytes: await readSessionFileSize(
                    client,
                    sessionId,
                    workspacePath,
                  ),
                };
              } catch (reason) {
                noted(reason);
              }
            }
            const sizeBytes = getSizeMetadata?.(reference);
            if (sizeBytes !== undefined && sizeBytes > 0) {
              return { sizeBytes };
            }
            if (deliveredPath && workspacePath) {
              try {
                return {
                  sizeBytes: await readSessionFileSize(
                    client,
                    sessionId,
                    deliveredPath,
                  ),
                };
              } catch (reason) {
                noted(reason);
              }
            }
            try {
              const result = await client.listSessionFiles({
                session_id: sessionId,
              });
              const deliveredCopy = deliveredPath
                ? uniqueProfileFileForWorkspacePath(deliveredPath, result.files)
                : null;
              if (deliveredCopy) {
                return { sizeBytes: deliveredCopy.size_bytes };
              }
              const exact = result.files.filter(
                (file) => file.path === reference,
              );
              return exact.length === 1
                ? { sizeBytes: exact[0]!.size_bytes }
                : unknownSize();
            } catch {
              return unknownSize();
            }
          },
        }
      : {}),
    workspacePathAvailable(reference) {
      const path = workspaceRelativeArtifactPath(reference, workspaceRoot);
      return Boolean(path && (canReadWorkspace || canUseBlob));
    },
    previewAvailable: supportsMethod(
      capabilities,
      CORE_UI_METHODS.SESSION_FILES_READ,
    ),
    deliveredPreviewAvailable: supportsMethod(
      capabilities,
      CORE_UI_METHODS.SESSION_FILES_LIST,
    ),
    async download(reference, signal) {
      return downloadBlob(reference, signal);
    },
    async downloadForSave(reference, signal) {
      return downloadBlob(reference, signal);
    },
    async downloadWorkspaceFile(reference, signal) {
      const workspacePath = workspaceRelativeArtifactPath(
        reference,
        workspaceRoot,
      );
      if (workspacePath && client.isSlim && canUseBlob) {
        return downloadBlob(workspacePath, signal);
      }
      if (
        workspacePath &&
        supportsMethod(capabilities, CORE_UI_METHODS.SESSION_FILES_READ)
      ) {
        return readSessionFileBlob(client, sessionId, workspacePath, signal);
      }
      return downloadBlob(reference, signal);
    },
    async saveWorkspaceFile(reference, sizeBytes, signal) {
      const workspacePath = workspaceRelativeArtifactPath(
        reference,
        workspaceRoot,
      );
      if (workspacePath && client.isSlim && canUseBlob) {
        return downloadBlob(workspacePath, signal);
      }
      const canRead = supportsMethod(
        capabilities,
        CORE_UI_METHODS.SESSION_FILES_READ,
      );
      let limitError: unknown;
      if (workspacePath && canRead) {
        if (sizeBytes !== undefined && sizeBytes > 32 * 1024 * 1024) {
          limitError = new Error(
            "workspace_file_too_large: session file exceeds the read limit",
          );
        } else {
          try {
            return await readSessionFileBlob(
              client,
              sessionId,
              workspacePath,
              signal,
            );
          } catch (reason) {
            if (!isWorkspaceReadLimitError(reason)) throw reason;
            limitError = reason;
          }
        }
        const listed = await listedWorkspaceFile(reference);
        if (!listed?.saveHandle) throw limitError;
        const commands = await client.mediaCommands(
          sessionId,
          profileId,
          capabilities,
        );
        return commands.download(listed.saveHandle, signal);
      }
      const commands = await client.mediaCommands(
        sessionId,
        profileId,
        capabilities,
      );
      return commands.download(reference, signal);
    },
  };
}
