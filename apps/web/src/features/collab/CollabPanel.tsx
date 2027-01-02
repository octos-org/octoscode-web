import { useState } from "react";
import type {
  BoardPost,
  BoardTask,
  CommandSummary,
  ExtensionSummary,
  OctosUiClient,
  PeerSummary,
  SessionTreeNode,
  WorkspaceCheckpointInfo,
} from "@octos-org/octospace-client/protocol";
import { useCollab, type BranchSwitchOptions } from "./use-collab.ts";
import styles from "./CollabPanel.module.css";

type CollabSubTab = "peers" | "board" | "tree";

export interface CollabPanelProps {
  client: OctosUiClient;
  sessionId: string;
  canWrite?: boolean;
  turnRunning?: boolean;
  onBranchSwitched?: (() => void | Promise<void>) | undefined;
  onInsertCommand?: ((slashCommand: string) => void) | undefined;
}

export interface PeersSectionProps {
  peers: readonly PeerSummary[];
  canWrite: boolean;
  busy: boolean;
  onSpawn: (slug: string, worktree: boolean) => void;
  onSend: (slug: string, input: string) => void;
  onClose: (slug: string) => void;
  onReopen: (slug: string) => void;
}

export function PeersSection(props: PeersSectionProps) {
  const [slug, setSlug] = useState("");
  const [worktree, setWorktree] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  return (
    <div className={styles.form}>
      {props.canWrite ? (
        <div className={styles.inputRow}>
          <input
            type="text"
            className={styles.input}
            placeholder="New peer slug (e.g. reviewer)"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
          />
          <label className={styles.checkLabel}>
            <input
              type="checkbox"
              checked={worktree}
              onChange={(e) => setWorktree(e.target.checked)}
            />
            <span>worktree</span>
          </label>
          <button
            type="button"
            className={styles.button}
            disabled={props.busy || !slug.trim()}
            onClick={() => {
              props.onSpawn(slug, worktree);
              setSlug("");
            }}
          >
            Spawn
          </button>
        </div>
      ) : null}
      {props.peers.length === 0 ? (
        <p className={styles.empty}>
          No peer agents attached to this session yet.
        </p>
      ) : (
        <ul className={styles.list}>
          {props.peers.map((peer) => (
            <li key={peer.slug} className={styles.item}>
              <div className={styles.row}>
                <strong>@{peer.slug}</strong>
                <span className={styles.badge} data-tone={peer.status}>
                  {peer.status}
                </span>
              </div>
              <div className={styles.meta}>
                {peer.kind}
                {peer.worktree_branch
                  ? ` · branch ${peer.worktree_branch}`
                  : ""}
                {peer.model ? ` · ${peer.model}` : ""}
              </div>
              {peer.last_summary ? (
                <div className={styles.meta}>{peer.last_summary}</div>
              ) : null}
              {peer.last_error ? (
                <p className={styles.error}>{peer.last_error}</p>
              ) : null}
              {props.canWrite ? (
                <div className={styles.inputRow}>
                  <input
                    type="text"
                    className={styles.input}
                    placeholder={`Message @${peer.slug}...`}
                    value={drafts[peer.slug] ?? ""}
                    onChange={(e) =>
                      setDrafts((prev) => ({
                        ...prev,
                        [peer.slug]: e.target.value,
                      }))
                    }
                  />
                  <button
                    type="button"
                    className={styles.button}
                    disabled={props.busy || !(drafts[peer.slug] ?? "").trim()}
                    onClick={() => {
                      const text = drafts[peer.slug] ?? "";
                      props.onSend(peer.slug, text);
                      setDrafts((prev) => ({ ...prev, [peer.slug]: "" }));
                    }}
                  >
                    Send
                  </button>
                  {peer.status === "closed" ? (
                    <button
                      type="button"
                      className={styles.button}
                      disabled={props.busy}
                      onClick={() => props.onReopen(peer.slug)}
                    >
                      Reopen
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={styles.button}
                      disabled={props.busy}
                      onClick={() => props.onClose(peer.slug)}
                    >
                      Close
                    </button>
                  )}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export interface BoardSectionProps {
  posts: readonly BoardPost[];
  tasks: readonly BoardTask[];
  canWrite: boolean;
  busy: boolean;
  onPost: (topic: string, body: string) => void;
  onCreateTask: (title: string, description: string) => void;
  onClaimTask: (task: BoardTask) => void;
  onCompleteTask: (task: BoardTask) => void;
}

export function BoardSection(props: BoardSectionProps) {
  const [topic, setTopic] = useState("handoff");
  const [body, setBody] = useState("");
  const [taskTitle, setTaskTitle] = useState("");

  return (
    <div className={styles.form}>
      <h4 className={styles.subhead}>Task DAG ({props.tasks.length})</h4>
      {props.canWrite ? (
        <div className={styles.inputRow}>
          <input
            type="text"
            className={styles.input}
            placeholder="New blackboard task title"
            value={taskTitle}
            onChange={(e) => setTaskTitle(e.target.value)}
          />
          <button
            type="button"
            className={styles.button}
            disabled={props.busy || !taskTitle.trim()}
            onClick={() => {
              props.onCreateTask(taskTitle, "");
              setTaskTitle("");
            }}
          >
            Add task
          </button>
        </div>
      ) : null}
      {props.tasks.length === 0 ? (
        <p className={styles.empty}>No blackboard tasks yet.</p>
      ) : (
        <ul className={styles.list}>
          {props.tasks.map((task) => (
            <li key={task.id} className={styles.item}>
              <div className={styles.row}>
                <strong>{task.title}</strong>
                <span className={styles.badge} data-tone={task.status}>
                  {task.status} · r{task.revision}
                </span>
              </div>
              <div className={styles.meta}>
                {task.owner ? `owner: ${task.owner}` : "unassigned"}
                {task.blocked_by.length > 0
                  ? ` · blocked by ${task.blocked_by.join(", ")}`
                  : ""}
              </div>
              {task.result_summary ? (
                <div className={styles.meta}>{task.result_summary}</div>
              ) : null}
              {props.canWrite && task.status !== "completed" ? (
                <div className={styles.inputRow}>
                  {task.status === "open" ? (
                    <button
                      type="button"
                      className={styles.button}
                      disabled={props.busy}
                      onClick={() => props.onClaimTask(task)}
                    >
                      Claim
                    </button>
                  ) : null}
                  <button
                    type="button"
                    className={styles.button}
                    disabled={props.busy}
                    onClick={() => props.onCompleteTask(task)}
                  >
                    Complete
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <h4 className={styles.subhead}>
        Blackboard Posts ({props.posts.length})
      </h4>
      {props.canWrite ? (
        <div className={styles.inputRow}>
          <input
            type="text"
            className={styles.topic}
            placeholder="topic"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
          />
          <input
            type="text"
            className={styles.input}
            placeholder="Post note or @peer mention..."
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <button
            type="button"
            className={styles.button}
            disabled={props.busy || !body.trim()}
            onClick={() => {
              props.onPost(topic, body);
              setBody("");
            }}
          >
            Post
          </button>
        </div>
      ) : null}
      {props.posts.length === 0 ? (
        <p className={styles.empty}>No blackboard posts yet.</p>
      ) : (
        <ul className={styles.list}>
          {props.posts.map((post) => (
            <li key={post.id} className={styles.item}>
              <div className={styles.row}>
                <span className={styles.badge}>
                  #{post.seq} · {post.topic}
                </span>
                <span className={styles.meta}>{post.author}</span>
              </div>
              <div className={styles.meta}>{post.body}</div>
              {post.mentions.length > 0 || post.oasp_anchor_id ? (
                <div className={styles.row}>
                  {post.mentions.map((m) => (
                    <span key={m} className={styles.badge}>
                      @{m}
                    </span>
                  ))}
                  {post.oasp_anchor_id ? (
                    <span className={styles.badge}>
                      anchor:{post.oasp_anchor_id}
                    </span>
                  ) : null}
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export interface TreeCheckpointsSectionProps {
  nodes: readonly SessionTreeNode[];
  activeLeafId: string | null;
  checkpoints: readonly WorkspaceCheckpointInfo[];
  extensions: readonly ExtensionSummary[];
  commands?: readonly CommandSummary[];
  canWrite: boolean;
  turnRunning: boolean;
  busy: boolean;
  onSwitchBranch: (
    targetMessageId: string | null,
    options?: BranchSwitchOptions,
  ) => void;
  onRestoreCheckpoint: (checkpointId: string) => void;
  onInsertCommand?: ((slashCommand: string) => void) | undefined;
}

export function TreeCheckpointsSection(props: TreeCheckpointsSectionProps) {
  const [autoSummarize, setAutoSummarize] = useState(true);
  const [injectSummary, setInjectSummary] = useState(true);
  const commands = props.commands ?? [];

  return (
    <div className={styles.form}>
      <div className={styles.row}>
        <h4 className={styles.subhead}>
          Session Tree ({props.nodes.length} nodes)
        </h4>
        {props.canWrite && props.nodes.length > 0 ? (
          <button
            type="button"
            className={styles.button}
            disabled={props.busy || props.turnRunning}
            onClick={() =>
              props.onSwitchBranch(null, {
                summarize: autoSummarize,
                injectSummary: autoSummarize && injectSummary,
              })
            }
          >
            New root branch
          </button>
        ) : null}
      </div>
      {props.canWrite && props.nodes.length > 0 ? (
        <div className={styles.form}>
          <label className={styles.checkLabel}>
            <input
              type="checkbox"
              checked={autoSummarize}
              onChange={(e) => setAutoSummarize(e.target.checked)}
            />
            <span>Auto-summarize abandoned branch</span>
          </label>
          <label className={styles.checkLabel}>
            <input
              type="checkbox"
              checked={autoSummarize && injectSummary}
              disabled={!autoSummarize}
              onChange={(e) => setInjectSummary(e.target.checked)}
            />
            <span>Inject summary into new branch</span>
          </label>
        </div>
      ) : null}
      {props.nodes.length === 0 ? (
        <p className={styles.empty}>No session messages recorded yet.</p>
      ) : (
        <ul className={styles.list}>
          {props.nodes.map((node) => (
            <li
              key={node.id}
              className={styles.item}
              data-active={node.is_active_path}
            >
              <div className={styles.row}>
                <strong>
                  #{node.seq} · {node.role}
                </strong>
                <span className={styles.badge}>
                  {node.id === props.activeLeafId
                    ? "active leaf"
                    : node.is_active_path
                      ? "active path"
                      : "sibling branch"}
                </span>
              </div>
              <div className={styles.meta}>{node.preview}</div>
              {node.branch_summary ? (
                <div className={styles.meta}>
                  Summary: {node.branch_summary}
                </div>
              ) : null}
              {props.canWrite && node.id !== props.activeLeafId ? (
                <div>
                  <button
                    type="button"
                    className={styles.button}
                    disabled={props.busy || props.turnRunning}
                    onClick={() =>
                      props.onSwitchBranch(node.id, {
                        summarize: autoSummarize,
                        injectSummary: autoSummarize && injectSummary,
                      })
                    }
                  >
                    Branch from here
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {commands.length > 0 ? (
        <>
          <h4 className={styles.subhead}>
            Prompt Commands ({commands.length})
          </h4>
          <ul className={styles.list}>
            {commands.map((cmd) => (
              <li key={`${cmd.source}:${cmd.name}`} className={styles.item}>
                <div className={styles.row}>
                  <strong>
                    /{cmd.name}
                    {cmd.argument_hint ? ` ${cmd.argument_hint}` : ""}
                  </strong>
                  <span className={styles.badge}>{cmd.source}</span>
                </div>
                {cmd.description ? (
                  <div className={styles.meta}>{cmd.description}</div>
                ) : null}
                {props.canWrite && props.onInsertCommand ? (
                  <div>
                    <button
                      type="button"
                      className={styles.button}
                      disabled={props.busy}
                      onClick={() =>
                        props.onInsertCommand?.(
                          `/${cmd.name}${cmd.argument_hint ? " " : ""}`,
                        )
                      }
                    >
                      Insert /{cmd.name}
                    </button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <h4 className={styles.subhead}>
        File Checkpoints ({props.checkpoints.length})
      </h4>
      {props.checkpoints.length === 0 ? (
        <p className={styles.empty}>
          No workspace checkpoints captured for this session yet.
        </p>
      ) : (
        <ul className={styles.list}>
          {props.checkpoints.map((chk) => (
            <li key={chk.checkpoint_id} className={styles.item}>
              <div className={styles.row}>
                <strong>{chk.label || chk.turn_id}</strong>
                <span className={styles.badge}>
                  {chk.changed_files} file{chk.changed_files === 1 ? "" : "s"}{" "}
                  changed
                </span>
              </div>
              {props.canWrite ? (
                <div>
                  <button
                    type="button"
                    className={styles.button}
                    disabled={props.busy || props.turnRunning}
                    onClick={() => props.onRestoreCheckpoint(chk.checkpoint_id)}
                  >
                    Restore files
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {props.extensions.length > 0 ? (
        <>
          <h4 className={styles.subhead}>
            Active Extensions ({props.extensions.length})
          </h4>
          <ul className={styles.list}>
            {props.extensions.map((ext) => (
              <li key={`${ext.source}:${ext.name}`} className={styles.item}>
                <div className={styles.row}>
                  <strong>{ext.name}</strong>
                  <span className={styles.badge}>{ext.source}</span>
                </div>
                <div className={styles.meta}>
                  {ext.tools.length > 0
                    ? `tools: ${ext.tools.join(", ")}`
                    : "no custom tools"}
                  {ext.hooks.length > 0
                    ? ` · hooks: ${ext.hooks.join(", ")}`
                    : ""}
                </div>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}

/**
 * Multi-agent collaboration, shared blackboard/DAG, session tree branching,
 * workspace checkpoints, and extension status panel mounted in OverviewTab.
 */
export function CollabPanel({
  client,
  sessionId,
  canWrite = true,
  turnRunning = false,
  onBranchSwitched,
  onInsertCommand,
}: CollabPanelProps) {
  const collab = useCollab(client, sessionId, { onBranchSwitched });
  const [subTab, setSubTab] = useState<CollabSubTab>("peers");

  if (!collab.available) return null;

  const activeTab: CollabSubTab =
    subTab === "peers" && !collab.peersSupported
      ? collab.boardSupported
        ? "board"
        : "tree"
      : subTab === "board" && !collab.boardSupported
        ? collab.peersSupported
          ? "peers"
          : "tree"
        : subTab;

  return (
    <section className={styles.card} aria-label="Collaboration and Recovery">
      <div className={styles.header}>
        <h3 className={styles.title}>Collaboration &amp; Recovery</h3>
        <button
          type="button"
          className={styles.button}
          disabled={collab.loading || collab.busy}
          onClick={() => void collab.refresh()}
        >
          {collab.loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>
      <div className={styles.tabs} role="tablist">
        {collab.peersSupported ? (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "peers"}
            className={styles.tab}
            data-active={activeTab === "peers"}
            onClick={() => setSubTab("peers")}
          >
            Peers ({collab.peers.length})
          </button>
        ) : null}
        {collab.boardSupported ? (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "board"}
            className={styles.tab}
            data-active={activeTab === "board"}
            onClick={() => setSubTab("board")}
          >
            Board ({collab.boardTasks.length}/{collab.boardPosts.length})
          </button>
        ) : null}
        {collab.treeSupported ||
        collab.checkpointsSupported ||
        collab.extensionsSupported ||
        collab.commandsSupported ? (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "tree"}
            className={styles.tab}
            data-active={activeTab === "tree"}
            onClick={() => setSubTab("tree")}
          >
            Branches &amp; Checkpoints ({collab.checkpoints.length})
          </button>
        ) : null}
      </div>
      {collab.error ? <p className={styles.error}>{collab.error}</p> : null}
      {collab.notice ? <p className={styles.notice}>{collab.notice}</p> : null}
      {activeTab === "peers" ? (
        <PeersSection
          peers={collab.peers}
          canWrite={canWrite}
          busy={collab.busy}
          onSpawn={(slug, wt) => void collab.spawnPeer(slug, wt)}
          onSend={(slug, input) => void collab.sendPeerInput(slug, input)}
          onClose={(slug) => void collab.closePeer(slug)}
          onReopen={(slug) => void collab.reopenPeer(slug)}
        />
      ) : activeTab === "board" ? (
        <BoardSection
          posts={collab.boardPosts}
          tasks={collab.boardTasks}
          canWrite={canWrite}
          busy={collab.busy}
          onPost={(topic, body) => void collab.postToBoard(topic, body)}
          onCreateTask={(title, desc) =>
            void collab.createBoardTask(title, desc)
          }
          onClaimTask={(task) => void collab.claimBoardTask(task)}
          onCompleteTask={(task) => void collab.completeBoardTask(task)}
        />
      ) : (
        <TreeCheckpointsSection
          nodes={collab.treeNodes}
          activeLeafId={collab.activeLeafId}
          checkpoints={collab.checkpoints}
          extensions={collab.extensions}
          commands={collab.commands}
          canWrite={canWrite}
          turnRunning={turnRunning}
          busy={collab.busy}
          onSwitchBranch={(id, options) =>
            void collab.switchBranch(id, options)
          }
          onRestoreCheckpoint={(id) => void collab.restoreCheckpoint(id)}
          onInsertCommand={onInsertCommand}
        />
      )}
    </section>
  );
}
