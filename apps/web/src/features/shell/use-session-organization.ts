import { useCallback, useEffect, useMemo, useState } from "react";
import type { ProductSidebarWorkspace } from "./ProductSidebar.tsx";
import type { WorkMode } from "@octos-org/octoscode-client";
import { parseSavedSessionReference } from "../session-links/saved-session-link.ts";
import { normalizeWorkspacePath } from "../templates/my-templates.ts";
import {
  addSessionTag,
  CHAT_ORGANIZATION_WORKSPACE,
  loadSessionOrganization,
  pruneSessionOrganizationEntry,
  removeSessionTag,
  renameSessionTag,
  saveSessionOrganization,
  sessionEntryKey,
  sessionOrganizationScope,
  sessionOrganizationUserPrefix,
  toggleSessionPin,
  type SessionOrganizationV1,
} from "./session-organization.ts";

export interface SessionOrganizationPrincipal {
  readonly endpoint: string;
  readonly principal: string;
}

/**
 * N91: Browser-local session pins and tags for the sidebar, isolated by
 * server origin + user + workspace. Reads once per workspace shelf and keeps
 * O(1) lookup maps so 1,000-session lists stay fast (N70).
 */
export function useSessionOrganization(
  identity: SessionOrganizationPrincipal | null,
  workMode: WorkMode | undefined,
) {
  const [revision, setRevision] = useState(0);

  const userPrefix = identity
    ? sessionOrganizationUserPrefix(identity.endpoint, identity.principal)
    : null;

  useEffect(() => {
    if (!userPrefix || typeof window === "undefined") return;
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key.startsWith(userPrefix)) {
        setRevision((current) => current + 1);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [userPrefix]);

  // Shelves survive catalog refreshes. A principal, mode or storage change
  // starts a fresh cache, including changes made in another tab.
  const withOrganization = useMemo(() => {
    const shelves = new Map<string, SessionOrganizationV1>();
    return (workspace: ProductSidebarWorkspace): ProductSidebarWorkspace => {
      if (!identity) return workspace;
      const key =
        workMode === "chat" ? CHAT_ORGANIZATION_WORKSPACE : workspace.path;
      if (!key) return workspace;
      const scope = sessionOrganizationScope(
        identity.endpoint,
        identity.principal,
        key,
      );
      let shelf = shelves.get(scope);
      if (!shelf) {
        shelf = loadSessionOrganization(scope);
        shelves.set(scope, shelf);
      }
      if (!shelf.pinned.length && !Object.keys(shelf.tags).length)
        return workspace;
      const { pinned, tags } = shelf;
      const pins = new Set(pinned);
      return {
        ...workspace,
        sessions: workspace.sessions.map((row) => {
          const ref = parseSavedSessionReference(row.id);
          if (!ref) return row;
          const entry = sessionEntryKey(ref.profileId, ref.sessionId);
          const rowTags = tags[entry];
          const isPinned = pins.has(entry);
          if (!isPinned && !rowTags?.length) return row;
          return {
            ...row,
            ...(isPinned ? { pinned: true } : {}),
            ...(rowTags?.length ? { tags: rowTags } : {}),
          };
        }),
      };
    };
  }, [identity, workMode, revision]);

  const mutateRow = useCallback(
    (
      rowKey: string,
      transform: (
        current: SessionOrganizationV1,
        entryKey: string,
      ) => SessionOrganizationV1,
    ) => {
      if (!identity) return;
      const ref = parseSavedSessionReference(rowKey);
      if (!ref) return;
      const workspaceKey =
        workMode === "chat"
          ? CHAT_ORGANIZATION_WORKSPACE
          : normalizeWorkspacePath(ref.workspaceRoot);
      const scope = sessionOrganizationScope(
        identity.endpoint,
        identity.principal,
        workspaceKey,
      );
      const entryKey = sessionEntryKey(ref.profileId, ref.sessionId);
      const current = loadSessionOrganization(scope);
      const next = transform(current, entryKey);
      if (next === current) return;
      if (saveSessionOrganization(scope, next)) {
        setRevision((value) => value + 1);
      }
    },
    [identity, workMode],
  );

  const togglePin = useCallback(
    (rowKey: string) => mutateRow(rowKey, toggleSessionPin),
    [mutateRow],
  );

  const addTag = useCallback(
    (rowKey: string, tag: string) =>
      mutateRow(rowKey, (current, entryKey) =>
        addSessionTag(current, entryKey, tag),
      ),
    [mutateRow],
  );

  const renameTag = useCallback(
    (rowKey: string, oldTag: string, newTag: string) =>
      mutateRow(rowKey, (current, entryKey) =>
        renameSessionTag(current, entryKey, oldTag, newTag),
      ),
    [mutateRow],
  );

  const removeTag = useCallback(
    (rowKey: string, tag: string) =>
      mutateRow(rowKey, (current, entryKey) =>
        removeSessionTag(current, entryKey, tag),
      ),
    [mutateRow],
  );

  const pruneDeleted = useCallback(
    (rowKey: string) => {
      if (!identity) return;
      const ref = parseSavedSessionReference(rowKey);
      if (!ref) return;
      const entryKey = sessionEntryKey(ref.profileId, ref.sessionId);
      let changed = false;
      for (const workspaceKey of new Set([
        normalizeWorkspacePath(ref.workspaceRoot),
        CHAT_ORGANIZATION_WORKSPACE,
      ])) {
        const scope = sessionOrganizationScope(
          identity.endpoint,
          identity.principal,
          workspaceKey,
        );
        const current = loadSessionOrganization(scope);
        const next = pruneSessionOrganizationEntry(current, entryKey);
        if (next !== current && saveSessionOrganization(scope, next)) {
          changed = true;
        }
      }
      if (changed) setRevision((value) => value + 1);
    },
    [identity],
  );

  const reload = useCallback(() => {
    setRevision((value) => value + 1);
  }, []);

  return {
    enabled: identity !== null,
    withOrganization,
    togglePin,
    addTag,
    renameTag,
    removeTag,
    pruneDeleted,
    reload,
  };
}
