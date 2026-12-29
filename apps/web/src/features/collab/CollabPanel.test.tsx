import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  BoardSection,
  PeersSection,
  TreeCheckpointsSection,
} from "./CollabPanel.tsx";

describe("CollabPanel views", () => {
  it("renders peers with worktree branch and status controls", () => {
    const html = renderToStaticMarkup(
      <PeersSection
        peers={[
          {
            slug: "auditor",
            originator_session_id: "ses_1",
            peer_session_id: "ses_p1",
            kind: "task",
            status: "idle",
            cwd: "/ws",
            worktree_branch: "octos/peer-auditor",
            board_id: "ses_1",
            model: "DeepSeek-V4.1-Flash",
            last_summary: "Verified auth.rs",
            created_at_ms: 1,
            updated_at_ms: 2,
          },
        ]}
        canWrite
        busy={false}
        onSpawn={() => {}}
        onSend={() => {}}
        onClose={() => {}}
        onReopen={() => {}}
      />,
    );
    expect(html).toContain("@auditor");
    expect(html).toContain("octos/peer-auditor");
    expect(html).toContain("Verified auth.rs");
    expect(html).toContain("Spawn");
  });

  it("renders blackboard tasks (CAS revision) and posts (@mentions + OASP anchor)", () => {
    const html = renderToStaticMarkup(
      <BoardSection
        tasks={[
          {
            id: "tsk_1",
            board_id: "ses_1",
            title: "Fix divide-by-zero",
            description: "Guard denominator",
            status: "open",
            created_by: "main",
            blocked_by: [],
            write_scopes: ["src/math.rs"],
            revision: 3,
            created_at_ms: 1,
            updated_at_ms: 2,
          },
        ]}
        posts={[
          {
            id: "pst_1",
            board_id: "ses_1",
            seq: 1,
            author: "peer:auditor",
            topic: "review",
            body: "Handing off to @fixer",
            mentions: ["fixer"],
            oasp_anchor_id: "anc_42",
            created_at_ms: 3,
          },
        ]}
        canWrite
        busy={false}
        onPost={() => {}}
        onCreateTask={() => {}}
        onClaimTask={() => {}}
        onCompleteTask={() => {}}
      />,
    );
    expect(html).toContain("Fix divide-by-zero");
    expect(html).toContain("r3");
    expect(html).toContain("@fixer");
    expect(html).toContain("anchor:anc_42");
  });

  it("renders session tree branches, checkpoints, and active extensions", () => {
    const html = renderToStaticMarkup(
      <TreeCheckpointsSection
        nodes={[
          {
            id: "msg_1",
            seq: 1,
            role: "user",
            preview: "Refactor router",
            is_active_path: true,
            child_count: 2,
            created_at: "2026-12-28T00:00:00Z",
          },
          {
            id: "msg_2",
            parent_id: "msg_1",
            seq: 2,
            role: "assistant",
            preview: "Branch A attempt",
            branch_summary: "Tried middleware split",
            is_active_path: false,
            child_count: 0,
            created_at: "2026-12-28T00:01:00Z",
          },
        ]}
        activeLeafId="msg_1"
        checkpoints={[
          {
            checkpoint_id: "chk_1",
            session_id: "ses_1",
            turn_id: "trn_1",
            label: "Before editing config.txt",
            changed_files: 2,
            created_at: "2026-12-28T00:00:00Z",
          },
        ]}
        extensions={[
          {
            name: "policy_guard",
            source: "workspace_js",
            tools: ["ext_check"],
            hooks: ["before_tool_call"],
          },
        ]}
        commands={[
          {
            name: "audit",
            description: "Run security checklist",
            argument_hint: "<file>",
            source: "workspace",
            path: ".octos/commands/audit.md",
          },
        ]}
        canWrite
        turnRunning={false}
        busy={false}
        onSwitchBranch={() => {}}
        onRestoreCheckpoint={() => {}}
        onInsertCommand={() => {}}
      />,
    );
    expect(html).toContain("active leaf");
    expect(html).toContain("sibling branch");
    expect(html).toContain("Tried middleware split");
    expect(html).toContain("Auto-summarize abandoned branch");
    expect(html).toContain("Inject summary into new branch");
    expect(html).toContain("/audit &lt;file&gt;");
    expect(html).toContain("Insert /audit");
    expect(html).toContain("2 files changed");
    expect(html).toContain("Restore files");
    expect(html).toContain("policy_guard");
    expect(html).toContain("ext_check");
  });
});
