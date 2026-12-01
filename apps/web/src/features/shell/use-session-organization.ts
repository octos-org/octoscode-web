import { useCallback, useEffect, useMemo, useState } from "react";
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

export interface SessionOrganizationWorkspaceSlice {
  readonly path: string;
  readonly rowKeys: readonly string[];
}

/**
 * N91: Browser-local session pins and tags for the sidebar, isolated by
 * server origin + user + workspace. Reads once per workspace shelf and keeps
 * O(1) lookup maps so 1,000-session lists stay fast (N70).
 */
export function useSessionOrganization(
  identity: SessionOrganizationPrincipal | null,
  workspaces: readonly SessionOrganizationWorkspaceSlice[],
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

  const { pinnedSessionKeys, sessionTagsByKey } = useMemo(() => {
    const pinned = new Set<string>();
    const tagsByKey = new Map<string, readonly string[]>();
    if (!identity) {
      return { pinnedSessionKeys: pinned, sessionTagsByKey: tagsByKey };
    }
    const cache = new Map<
      string,
      { pinnedSet: ReadonlySet<string>; data: SessionOrganizationV1 }
    >();
    const getShelf = (workspaceKey: string) => {
      const scope = sessionOrganizationScope(
        identity.endpoint,
        identity.principal,
        workspaceKey,
      );
      let cached = cache.get(scope);
      if (!cached) {
        const data = loadSessionOrganization(scope);
        cached = { pinnedSet: new Set(data.pinned), data };
        cache.set(scope, cached);
      }
      return cached;
    };

    for (const workspace of workspaces) {
      const workspaceKey =
        workMode === "chat"
          ? CHAT_ORGANIZATION_WORKSPACE
          : normalizeWorkspacePath(workspace.path);
      const shelf = getShelf(workspaceKey);
      if (
        shelf.pinnedSet.size === 0 &&
        Object.keys(shelf.data.tags).length === 0
      )
        continue;
      for (const rowKey of workspace.rowKeys) {
        const ref = parseSavedSessionReference(rowKey);
        if (!ref) continue;
        const entryKey = sessionEntryKey(ref.profileId, ref.sessionId);
        if (shelf.pinnedSet.has(entryKey)) pinned.add(rowKey);
        const entryTags = shelf.data.tags[entryKey];
        if (entryTags && entryTags.length > 0) tagsByKey.set(rowKey, entryTags);
      }
    }
    return { pinnedSessionKeys: pinned, sessionTagsByKey: tagsByKey };
  }, [identity, revision, workMode, workspaces]);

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
    pinnedSessionKeys,
    sessionTagsByKey,
    togglePin,
    addTag,
    renameTag,
    removeTag,
    pruneDeleted,
    reload,
  };
}
