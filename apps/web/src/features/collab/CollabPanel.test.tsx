import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  BoardSection,
  PeersSection,
  TreeCheckpointsSection,
} from "./CollabPanel.tsx";

import {
  peer,
  task,
  post,
  nodes,
  checkpoint,
  extension,
  command,
} from "../../../../../test-fixtures/collab.ts";
const noop = () => undefined;
const controls = { canWrite: true, busy: false };
describe("CollabPanel views", () => {
  it("renders peers with worktree branch and status controls", () => {
    const html = renderToStaticMarkup(
      <PeersSection
        peers={[peer]}
        {...controls}
        onSpawn={noop}
        onSend={noop}
        onClose={noop}
        onReopen={noop}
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
        tasks={[task]}
        posts={[post]}
        {...controls}
        onPost={noop}
        onCreateTask={noop}
        onClaimTask={noop}
        onCompleteTask={noop}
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
        nodes={nodes}
        activeLeafId={nodes[0]!.id}
        checkpoints={[checkpoint]}
        extensions={[extension]}
        commands={[command]}
        {...controls}
        turnRunning={false}
        onSwitchBranch={noop}
        onRestoreCheckpoint={noop}
        onInsertCommand={noop}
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
