import { renderToStaticMarkup as render } from "react-dom/server";
import { expect, it } from "vitest";
import * as panel from "./CollabPanel.tsx";
import * as data from "../../../../../test-fixtures/collab.ts";

const noop = () => undefined;
const actions = {
  busy: false,
  turnRunning: false,
  onSpawn: noop,
  onSend: noop,
  onClose: noop,
  onReopen: noop,
  onPost: noop,
  onCreateTask: noop,
  onClaimTask: noop,
  onCompleteTask: noop,
  onSwitchBranch: noop,
  onRestoreCheckpoint: noop,
  onInsertCommand: noop,
};

it.each([true, false])(
  "shows collaboration records with canWrite=%s and only offers authorized actions",
  (canWrite) => {
    const props = { ...actions, canWrite };
    const peers = render(<panel.PeersSection {...data.directory} {...props} />);
    const board = render(<panel.BoardSection {...data.boardView} {...props} />);
    const tree = render(
      <panel.TreeCheckpointsSection {...data.tree} {...props} />,
    );
    for (const value of ["@auditor", "octos/peer-auditor", "Verified auth.rs"])
      expect(peers).toContain(value);
    expect(peers.includes("Spawn")).toBe(canWrite);
    for (const value of ["Fix divide-by-zero", "r3", "@fixer", "anchor:anc_42"])
      expect(board).toContain(value);
    for (const value of [
      "active leaf",
      "sibling branch",
      "Tried middleware split",
      "/audit &lt;file&gt;",
      "2 files changed",
      "policy_guard",
      "ext_check",
    ])
      expect(tree).toContain(value);
    for (const action of [
      "Auto-summarize abandoned branch",
      "Inject summary into new branch",
      "Insert /audit",
      "Restore files",
    ])
      expect(tree.includes(action)).toBe(canWrite);
  },
);
