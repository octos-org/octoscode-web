import type {
  Assertion,
  SseFixture,
  SseEvent,
  ThreadBubble,
  TurnId,
} from "./fixture-types.js";

import type { TimelineEntry } from "../../../features/timeline/model.ts";

interface ReducerState {
  thread_order: TurnId[];
  threads: Map<TurnId, ThreadBubble>;
}

export interface AssertionFailure {
  assertion: Assertion;
  message: string;
}

export function checkTimeline(entries: TimelineEntry[], fixture: SseFixture) {
  const threads = new Map<string, ThreadBubble>();
  for (const row of entries) {
    const id = row.turnId;
    if (!id) throw new Error("Unscoped timeline row: " + row.id);
    const thread = threads.get(id) ?? { turn_id: id, user: "", asst: "" };
    threads.set(id, thread);
    if (row.kind === "user") thread.user += row.body;
    if (row.kind === "assistant") thread.asst += row.body;
    for (const path of row.media ?? [])
      (thread.attachments ??= []).push({
        path,
        filename: path.split("/").at(-1)!,
      });
    if (row.kind === "tool")
      (thread.tool_calls ??= []).push({
        tool_call_id: row.id.slice(("tool:" + id + ":").length),
        tool_name: row.title,
        success: row.status === "complete",
      });
    if (row.terminalErrorCode)
      thread.error = { code: row.terminalErrorCode, message: row.body };
  }
  const state = {
    threads,
    thread_order: [...threads.keys()],
  };
  return runAssertions(state, fixture.assertions, fixture.events);
}

function runAssertions(
  state: ReducerState,
  assertions: Assertion[],
  events: SseEvent[],
): AssertionFailure[] {
  const failures: AssertionFailure[] = [];
  for (const a of assertions) {
    const failure = checkAssertion(state, a, events);
    if (failure) failures.push({ assertion: a, message: failure });
  }
  return failures;
}

function checkAssertion(
  state: ReducerState,
  a: Assertion,
  events: SseEvent[],
): string | null {
  switch (a.kind) {
    case "thread_equals": {
      const t = state.threads.get(a.turn_id);
      if (!t) return `thread for turn_id="${a.turn_id}" missing entirely`;
      if (a.expect.user !== undefined && t.user !== a.expect.user) {
        return `thread "${a.turn_id}" user: want ${JSON.stringify(a.expect.user)}, got ${JSON.stringify(t.user)}`;
      }
      if (a.expect.asst !== undefined && t.asst !== a.expect.asst) {
        return `thread "${a.turn_id}" asst: want ${JSON.stringify(a.expect.asst)}, got ${JSON.stringify(t.asst)}`;
      }
      return null;
    }
    case "no_misroute": {
      const allowed = new Set(a.allowed_turn_ids);
      // For every turn_id present in the final state's threads, it must
      // be allowed. AND every event's turn_id must have ended up in its
      // own bubble. We reconstruct each turn's expected text from the
      // events, but BOUNDED by `connection_resume` markers — events
      // before a resume are considered "replayed and superseded" by the
      // post-resume tail. (This mirrors the session/hydrate semantic:
      // server replays from cursor; the post-resume events are
      // canonical.)
      //
      // If there is no connection_resume in the stream, we look at every
      // event. If there IS, we restart text accumulation from the
      // resume point.
      let lastResumeIdx = -1;
      for (let i = 0; i < events.length; i++) {
        if (events[i]!.type === "connection_resume") lastResumeIdx = i;
      }
      const startIdx = lastResumeIdx >= 0 ? lastResumeIdx + 1 : 0;
      const bound: Map<TurnId, string> = new Map();
      for (let i = startIdx; i < events.length; i++) {
        const ev = events[i]!;
        const tid = turnIdOf(ev);
        if (!tid) continue;
        if (!allowed.has(tid)) continue;
        if (ev.type === "message_delta") {
          bound.set(tid, (bound.get(tid) ?? "") + ev.text);
        } else if (ev.type === "background_result") {
          bound.set(tid, (bound.get(tid) ?? "") + ev.text);
        } else if (ev.type === "recovery_turn") {
          // Recovery output should land in the originating bubble.
          const ori = ev.originating_turn_id;
          bound.set(ori, (bound.get(ori) ?? "") + ev.text);
        }
      }
      for (const [tid, expectText] of bound) {
        const got = state.threads.get(tid);
        if (!got) {
          return `misroute: turn_id="${tid}" bubble missing — text "${expectText}" was bound elsewhere`;
        }
        if (!got.asst.includes(expectText) && expectText.length > 0) {
          // Find where the text actually landed.
          let landedIn: TurnId | null = null;
          for (const [otherTid, other] of state.threads) {
            if (otherTid !== tid && other.asst.includes(expectText)) {
              landedIn = otherTid;
              break;
            }
          }
          if (landedIn) {
            return `misroute: text "${expectText}" expected in turn_id="${tid}" but landed in turn_id="${landedIn}"`;
          }
          return `misroute: turn_id="${tid}" bubble does not contain expected text "${expectText}"`;
        }
      }
      return null;
    }
    case "thread_order": {
      const got = state.thread_order;
      if (got.length !== a.expected.length) {
        return `thread_order length mismatch: want ${a.expected.length} (${JSON.stringify(a.expected)}), got ${got.length} (${JSON.stringify(got)})`;
      }
      for (let i = 0; i < got.length; i++) {
        if (got[i] !== a.expected[i]) {
          return `thread_order[${i}]: want "${a.expected[i]}", got "${got[i]}" (full: ${JSON.stringify(got)})`;
        }
      }
      return null;
    }
    case "no_orphans": {
      for (const thread of state.threads.values())
        if (!thread.user) return "Thread without a prompt: " + thread.turn_id;
      return null;
    }
    case "thread_has_attachment": {
      const t = state.threads.get(a.turn_id);
      if (!t)
        return `thread for turn_id="${a.turn_id}" missing — cannot check attachment "${a.filename}"`;
      const found = (t.attachments ?? []).some(
        (att) => att.filename === a.filename,
      );
      if (!found) {
        // Check if the attachment landed elsewhere — that's the real bug.
        for (const [otherTid, other] of state.threads) {
          if (otherTid === a.turn_id) continue;
          if (
            (other.attachments ?? []).some((att) => att.filename === a.filename)
          ) {
            return `attachment "${a.filename}" expected in turn_id="${a.turn_id}" but landed in turn_id="${otherTid}"`;
          }
        }
        return `attachment "${a.filename}" missing from turn_id="${a.turn_id}" (and not found in any other bubble)`;
      }
      return null;
    }
    case "thread_attachments_equal": {
      const t = state.threads.get(a.turn_id);
      if (!t)
        return `thread for turn_id="${a.turn_id}" missing — cannot check attachments`;
      const gotAtt = t.attachments ?? [];
      // Prefer the typed `attachments` form when given (path-sensitive).
      if (a.attachments) {
        if (gotAtt.length !== a.attachments.length) {
          return `attachments length mismatch for turn_id="${a.turn_id}": want ${JSON.stringify(a.attachments)}, got ${JSON.stringify(gotAtt)}`;
        }
        for (let i = 0; i < gotAtt.length; i++) {
          const want = a.attachments[i]!;
          const got = gotAtt[i]!;
          if (got.filename !== want.filename || got.path !== want.path) {
            return `attachments[${i}] for turn_id="${a.turn_id}": want ${JSON.stringify(want)}, got ${JSON.stringify(got)}`;
          }
        }
        return null;
      }
      // Filename-only check (backwards-compat for simpler fixtures).
      const wantNames = a.filenames ?? [];
      const gotNames = gotAtt.map((x) => x.filename);
      if (gotNames.length !== wantNames.length) {
        return `attachments length mismatch for turn_id="${a.turn_id}": want ${JSON.stringify(wantNames)}, got ${JSON.stringify(gotNames)}`;
      }
      for (let i = 0; i < gotNames.length; i++) {
        if (gotNames[i] !== wantNames[i]) {
          return `attachments[${i}] for turn_id="${a.turn_id}": want "${wantNames[i]}", got "${gotNames[i]}" (full: ${JSON.stringify(gotNames)})`;
        }
      }
      return null;
    }
    case "thread_has_tool_call": {
      const t = state.threads.get(a.turn_id);
      if (!t)
        return `thread for turn_id="${a.turn_id}" missing — cannot check tool_call "${a.tool_call_id}"`;
      const tc = (t.tool_calls ?? []).find(
        (x) => x.tool_call_id === a.tool_call_id,
      );
      if (!tc) {
        // Look for the tool call elsewhere — that's the misroute.
        for (const [otherTid, other] of state.threads) {
          if (otherTid === a.turn_id) continue;
          if (
            (other.tool_calls ?? []).some(
              (x) => x.tool_call_id === a.tool_call_id,
            )
          ) {
            return `tool_call "${a.tool_call_id}" expected in turn_id="${a.turn_id}" but landed in turn_id="${otherTid}"`;
          }
        }
        return `tool_call "${a.tool_call_id}" missing from turn_id="${a.turn_id}"`;
      }
      if (a.tool_name !== undefined && tc.tool_name !== a.tool_name) {
        return `tool_call "${a.tool_call_id}" tool_name: want "${a.tool_name}", got "${tc.tool_name}"`;
      }
      if (a.success !== undefined && tc.success !== a.success) {
        return `tool_call "${a.tool_call_id}" success: want ${a.success}, got ${tc.success}`;
      }
      return null;
    }
    case "thread_has_error": {
      const t = state.threads.get(a.turn_id);
      if (!t)
        return `thread for turn_id="${a.turn_id}" missing — cannot check error code "${a.code}"`;
      if (!t.error) {
        // Did the error land elsewhere?
        for (const [otherTid, other] of state.threads) {
          if (otherTid === a.turn_id) continue;
          if (other.error?.code === a.code) {
            return `turn_error code="${a.code}" expected in turn_id="${a.turn_id}" but landed in turn_id="${otherTid}"`;
          }
        }
        return `turn_error code="${a.code}" missing from turn_id="${a.turn_id}"`;
      }
      if (t.error.code !== a.code) {
        return `turn_error in turn_id="${a.turn_id}": want code="${a.code}", got code="${t.error.code}"`;
      }
      return null;
    }
  }
  return null;
}

/** Pull the turn_id out of any event that carries one. Connection signals
 *  return null. */
function turnIdOf(ev: SseEvent): TurnId | null {
  switch (ev.type) {
    case "user_sent":
    case "turn_started":
    case "message_delta":
    case "turn_completed":
    case "turn_error":
    case "tool_started":
    case "tool_progress":
    case "tool_completed":
    case "background_result":
      return ev.turn_id;
    case "recovery_turn":
      return ev.originating_turn_id;
    case "connection_drop":
    case "connection_resume":
      return null;
  }
}
