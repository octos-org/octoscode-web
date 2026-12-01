import assert from "node:assert/strict";
import test from "node:test";
import { evaluateGrowth, growthError } from "./test-growth-approval.mjs";

test("pull requests and merge groups fail on positive net growth and pass on <= 0", () => {
  for (const event of ["pull_request", "merge_group"]) {
    assert.deepEqual(evaluateGrowth(1, event), {
      ok: false,
      enforced: true,
      note: null,
    });
    assert.deepEqual(evaluateGrowth(0, event), {
      ok: true,
      enforced: true,
      note: null,
    });
    assert.deepEqual(evaluateGrowth(-10, event), {
      ok: true,
      enforced: true,
      note: null,
    });
  }
});

test("push and local events report growth without failing", () => {
  for (const event of ["push", "local"]) {
    const res = evaluateGrowth(25, event);
    assert.equal(res.ok, true);
    assert.equal(res.enforced, false);
    assert.match(res.note, /reported only/);
  }
});

test("growthError reports exact net growth and same-PR offset requirement without label bypass", () => {
  const msg = growthError(12, ["e2e/a.spec.ts"]);
  assert.match(msg, /adds 12 test lines on net, in e2e\/a\.spec\.ts/);
  assert.match(
    msg,
    /Delete at least 12 old test lines in the same pull request/,
  );
  assert.doesNotMatch(msg, /test-growth-approved|150/);
});
