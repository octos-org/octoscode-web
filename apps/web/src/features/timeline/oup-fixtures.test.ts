import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { type ProjectionEnvelopeV2 } from "@octos-org/octoscode-client";
import { DurableSessionProjection } from "../session/durable-session.ts";
import { timelineFromCanonicalHydrate } from "./canonical-hydrate.ts";
import { foldNotification, type TimelineEntry } from "./model.ts";
import type { SseFixture } from "../../test-fixtures/oup/lib/fixture-types.ts";
import { checkTimeline } from "../../test-fixtures/oup/lib/check-assertions.ts";
import {
  projectionFrames,
  type ReplayFrame,
} from "../../test-fixtures/oup/project-events.ts";

const modules = import.meta.glob<Record<string, SseFixture>>(
  "../../test-fixtures/oup/fixtures/*.fixture.ts",
  { eager: true },
);
const fixtures = Object.values(modules).flatMap((module) =>
  Object.values(module),
);

const capture = process.env.OUP_CORE_REPLAY;
const recorded: Record<string, ReplayFrame[]> | undefined = capture
  ? JSON.parse(readFileSync(capture, "utf8"))
  : undefined;

it.each(fixtures)(
  "$name on live, resumed and hydrated timelines",
  (fixture) => {
    const session = fixture.session_id!;
    const projection = new DurableSessionProjection();
    projection.reset(session);
    let entries: TimelineEntry[] = [];
    const accepted: ProjectionEnvelopeV2[] = [];
    const snapshot = () => ({
      session_id: session,
      cursor: { stream: session, seq: accepted.length },
      replayed_projection_envelopes: accepted,
      projection_thread_sequences: Object.fromEntries(
        accepted.map((e) => [e.thread_id, e.seq]),
      ),
    });
    const frames = recorded
      ? recorded[fixture.name]
      : projectionFrames(fixture.events);
    if (!frames?.length) throw new Error("Missing frames for " + fixture.name);
    for (const frame of frames) {
      if (frame === "disconnect") {
        projection.beginReconnect(1);
        continue;
      }
      if (frame === "resume") {
        projection.beginHydrate();
        projection.commitHydrate(snapshot());
        entries = timelineFromCanonicalHydrate(snapshot());
        continue;
      }
      const decision = projection.observe(frame);
      if (
        decision.kind === "ignore" &&
        ["stale", "duplicate"].includes(decision.reason)
      )
        continue;
      if (decision.kind !== "apply") throw new Error(JSON.stringify(decision));
      accepted.push(decision.envelope);
      entries = foldNotification(entries, frame);
    }
    expect(checkTimeline(entries, fixture)).toEqual([]);
    expect(
      checkTimeline(timelineFromCanonicalHydrate(snapshot()), fixture),
    ).toEqual([]);
  },
);
