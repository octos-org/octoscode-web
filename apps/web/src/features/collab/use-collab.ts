import { useCallback, useEffect, useRef, useState } from "react";
import {
  COLLAB_EVENTS,
  supportsBoard,
  supportsCommands,
  supportsExtensions,
  supportsPeers,
  supportsSessionCheckpoints,
  supportsSessionTree,
  type BoardPost,
  type BoardTask,
  type CollabCommands,
  type CommandSummary,
  type ExtensionSummary,
  type OctosUiClient,
  type PeerSummary,
  type SessionTreeNode,
  type WorkspaceCheckpointInfo,
} from "@octos-org/octoscode-client/protocol";

export interface BranchSwitchOptions {
  branchSummary?: string;
  summarize?: boolean;
  injectSummary?: boolean;
}

export interface CollabState {
  available: boolean;
  peersSupported: boolean;
  boardSupported: boolean;
  treeSupported: boolean;
  checkpointsSupported: boolean;
  extensionsSupported: boolean;
  commandsSupported: boolean;
  loading: boolean;
  busy: boolean;
  error: string | null;
  notice: string | null;
  peers: PeerSummary[];
  boardPosts: BoardPost[];
  boardTasks: BoardTask[];
  treeNodes: SessionTreeNode[];
  activeLeafId: string | null;
  checkpoints: WorkspaceCheckpointInfo[];
  extensions: ExtensionSummary[];
  commands: CommandSummary[];
  refresh: () => Promise<void>;
  spawnPeer: (slug: string, worktree: boolean) => Promise<void>;
  sendPeerInput: (slug: string, input: string) => Promise<void>;
  closePeer: (slug: string) => Promise<void>;
  reopenPeer: (slug: string) => Promise<void>;
  postToBoard: (topic: string, body: string) => Promise<void>;
  createBoardTask: (title: string, description: string) => Promise<void>;
  claimBoardTask: (task: BoardTask) => Promise<void>;
  completeBoardTask: (task: BoardTask) => Promise<void>;
  switchBranch: (
    targetMessageId: string | null,
    options?: BranchSwitchOptions,
  ) => Promise<void>;
  restoreCheckpoint: (checkpointId: string) => Promise<void>;
}

export function useCollab(
  client: OctosUiClient,
  sessionId: string,
  callbacks?: { onBranchSwitched?: (() => void | Promise<void>) | undefined },
): CollabState {
  const caps = client.getCapabilities();
  const peersSupported = supportsPeers(caps);
  const boardSupported = supportsBoard(caps);
  const treeSupported = supportsSessionTree(caps);
  const checkpointsSupported = supportsSessionCheckpoints(caps);
  const extensionsSupported = supportsExtensions(caps);
  const commandsSupported = supportsCommands(caps);
  const available =
    peersSupported ||
    boardSupported ||
    treeSupported ||
    checkpointsSupported ||
    extensionsSupported ||
    commandsSupported;

  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [peers, setPeers] = useState<PeerSummary[]>([]);
  const [boardPosts, setBoardPosts] = useState<BoardPost[]>([]);
  const [boardTasks, setBoardTasks] = useState<BoardTask[]>([]);
  const [treeNodes, setTreeNodes] = useState<SessionTreeNode[]>([]);
  const [activeLeafId, setActiveLeafId] = useState<string | null>(null);
  const [checkpoints, setCheckpoints] = useState<WorkspaceCheckpointInfo[]>([]);
  const [extensions, setExtensions] = useState<ExtensionSummary[]>([]);
  const [commands, setCommands] = useState<CommandSummary[]>([]);
  const onBranchSwitchedRef = useRef(callbacks?.onBranchSwitched);
  onBranchSwitchedRef.current = callbacks?.onBranchSwitched;

  const cmdsRef = useRef<Promise<CollabCommands> | null>(null);
  const getCommands = useCallback(() => {
    if (!cmdsRef.current) {
      cmdsRef.current = client.collabCommands();
    }
    return cmdsRef.current;
  }, [client]);

  useEffect(() => {
    cmdsRef.current = null;
  }, [client]);

  const refresh = useCallback(async () => {
    if (!available || !sessionId) return;
    setLoading(true);
    setError(null);
    try {
      const cmds = await getCommands();
      const tasks: Array<Promise<void>> = [];
      if (peersSupported) {
        tasks.push(
          cmds.listPeers(sessionId).then((res) => {
            setPeers(res.peers ?? []);
          }),
        );
      }
      if (boardSupported) {
        tasks.push(
          cmds.boardRead({ board_id: sessionId, limit: 40 }).then((res) => {
            setBoardPosts(res.posts ?? []);
          }),
        );
        tasks.push(
          cmds.boardTaskList({ board_id: sessionId }).then((res) => {
            setBoardTasks(res.tasks ?? []);
          }),
        );
      }
      if (treeSupported) {
        tasks.push(
          cmds.getSessionTree(sessionId).then((res) => {
            setTreeNodes(res.nodes ?? []);
            setActiveLeafId(res.active_leaf_id ?? null);
          }),
        );
      }
      if (checkpointsSupported) {
        tasks.push(
          cmds.listSessionCheckpoints(sessionId).then((res) => {
            setCheckpoints(res.checkpoints ?? []);
          }),
        );
      }
      if (extensionsSupported) {
        tasks.push(
          cmds.listExtensions(sessionId).then((res) => {
            setExtensions(res.extensions ?? []);
          }),
        );
      }
      if (commandsSupported) {
        tasks.push(
          cmds.listCommands(sessionId).then((res) => {
            setCommands(res.commands ?? []);
          }),
        );
      }
      await Promise.allSettled(tasks);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [
    available,
    sessionId,
    peersSupported,
    boardSupported,
    treeSupported,
    checkpointsSupported,
    extensionsSupported,
    commandsSupported,
    getCommands,
  ]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!available) return;
    return client.subscribeNotifications((ev) => {
      if (
        ev.method === COLLAB_EVENTS.PEER_UPDATED ||
        ev.method === COLLAB_EVENTS.BOARD_POST_CREATED ||
        ev.method === COLLAB_EVENTS.BOARD_TASK_UPDATED
      ) {
        void refresh();
      }
    });
  }, [available, client, refresh]);

  const runAction = useCallback(
    async (action: (cmds: CollabCommands) => Promise<string | void>) => {
      setBusy(true);
      setError(null);
      setNotice(null);
      try {
        const cmds = await getCommands();
        const msg = await action(cmds);
        if (msg) setNotice(msg);
        await refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    },
    [getCommands, refresh],
  );

  const spawnPeer = useCallback(
    async (slug: string, worktree: boolean) => {
      const trimmed = slug.trim();
      if (!trimmed) return;
      await runAction(async (cmds) => {
        await cmds.preparePeer({
          slug: trimmed,
          session_id: sessionId,
          kind: "task",
          worktree,
          board_id: sessionId,
        });
        return `Peer @${trimmed} ready.`;
      });
    },
    [runAction, sessionId],
  );

  const sendPeerInput = useCallback(
    async (slug: string, input: string) => {
      const trimmed = input.trim();
      if (!trimmed) return;
      await runAction(async (cmds) => {
        await cmds.sendPeerInput(slug, trimmed, { kind: "person" });
        return `Sent input to @${slug}.`;
      });
    },
    [runAction],
  );

  const closePeer = useCallback(
    async (slug: string) => {
      await runAction(async (cmds) => {
        await cmds.closePeer(slug);
        return `Closed @${slug}.`;
      });
    },
    [runAction],
  );

  const reopenPeer = useCallback(
    async (slug: string) => {
      await runAction(async (cmds) => {
        await cmds.reopenPeer(slug);
        return `Reopened @${slug}.`;
      });
    },
    [runAction],
  );

  const postToBoard = useCallback(
    async (topic: string, body: string) => {
      const cleanBody = body.trim();
      if (!cleanBody) return;
      await runAction(async (cmds) => {
        await cmds.boardPost({
          board_id: sessionId,
          topic: topic.trim() || "note",
          body: cleanBody,
        });
        return "Posted to blackboard.";
      });
    },
    [runAction, sessionId],
  );

  const createBoardTask = useCallback(
    async (title: string, description: string) => {
      const cleanTitle = title.trim();
      if (!cleanTitle) return;
      await runAction(async (cmds) => {
        await cmds.boardTaskCreate({
          board_id: sessionId,
          title: cleanTitle,
          description: description.trim(),
        });
        return `Created task "${cleanTitle}".`;
      });
    },
    [runAction, sessionId],
  );

  const claimBoardTask = useCallback(
    async (task: BoardTask) => {
      await runAction(async (cmds) => {
        const res = await cmds.boardTaskClaim({
          board_id: sessionId,
          task_id: task.id,
          expected_revision: task.revision,
        });
        return res.scope_warnings.length > 0
          ? `Claimed task with ${res.scope_warnings.length} scope overlap warning(s).`
          : `Claimed "${task.title}".`;
      });
    },
    [runAction, sessionId],
  );

  const completeBoardTask = useCallback(
    async (task: BoardTask) => {
      await runAction(async (cmds) => {
        await cmds.boardTaskUpdate({
          board_id: sessionId,
          task_id: task.id,
          expected_revision: task.revision,
          status: "completed",
        });
        return `Marked "${task.title}" completed.`;
      });
    },
    [runAction, sessionId],
  );

  const switchBranch = useCallback(
    async (targetMessageId: string | null, options?: BranchSwitchOptions) => {
      await runAction(async (cmds) => {
        const res = await cmds.switchSessionBranch({
          session_id: sessionId,
          target_message_id: targetMessageId,
          ...(options?.branchSummary
            ? { branch_summary: options.branchSummary }
            : {}),
          ...(options?.summarize !== undefined
            ? { summarize: options.summarize }
            : {}),
          ...(options?.injectSummary !== undefined
            ? { inject_summary: options.injectSummary }
            : {}),
        });
        await onBranchSwitchedRef.current?.();
        const base = targetMessageId
          ? "Switched active session branch."
          : "Started new root branch.";
        return res.generated_summary
          ? `${base} Summary: ${res.generated_summary}`
          : base;
      });
    },
    [runAction, sessionId],
  );

  const restoreCheckpoint = useCallback(
    async (checkpointId: string) => {
      await runAction(async (cmds) => {
        const res = await cmds.restoreSessionCheckpoint(
          sessionId,
          checkpointId,
        );
        const total =
          res.removed_added_files.length +
          res.restored_modified_files.length +
          res.recreated_deleted_files.length;
        return `Restored workspace checkpoint (${total} file change(s) reverted).`;
      });
    },
    [runAction, sessionId],
  );

  return {
    available,
    peersSupported,
    boardSupported,
    treeSupported,
    checkpointsSupported,
    extensionsSupported,
    commandsSupported,
    loading,
    busy,
    error,
    notice,
    peers,
    boardPosts,
    boardTasks,
    treeNodes,
    activeLeafId,
    checkpoints,
    extensions,
    commands,
    refresh,
    spawnPeer,
    sendPeerInput,
    closePeer,
    reopenPeer,
    postToBoard,
    createBoardTask,
    claimBoardTask,
    completeBoardTask,
    switchBranch,
    restoreCheckpoint,
  };
}
