import assert from "node:assert/strict";
import test from "node:test";
import { buildForkEvents, continueAdvisorySession } from "./session-transitions.ts";

const session = {
  id: "session-source",
  topic: "Original topic",
  title: "Original title",
  mode: "roundtable" as const,
  agents: ["A", "B"],
  status: "completed" as const,
  createdAt: "2026-07-17T00:00:00.000Z",
  completedAt: "2026-07-17T00:10:00.000Z",
  outcome: "done",
  rounds: 2,
  paused: true,
  events: [
    { id: "e1", timestamp: "2026-07-17T00:00:00.000Z", type: "start", speaker: "A", emoji: "A", role: "worker" as const, text: "one" },
    { id: "e2", timestamp: "2026-07-17T00:01:00.000Z", type: "response", speaker: "B", emoji: "B", role: "worker" as const, text: "two" },
    { id: "e3", timestamp: "2026-07-17T00:02:00.000Z", type: "response", speaker: "A", emoji: "A", role: "worker" as const, text: "three" },
  ],
};

test("continue transition changes only the explicit completion fields", () => {
  const continued = continueAdvisorySession(session);
  assert.equal(continued.status, "active");
  assert.equal(continued.completedAt, undefined);
  assert.equal(continued.outcome, undefined);
  assert.equal(continued.rounds, "persistent");
  assert.equal(continued.paused, false);
  assert.equal(continued.id, session.id);
  assert.deepEqual(continued.events, session.events);
});

test("fork transition copies only through the named event and adds an auditable marker", () => {
  const result = buildForkEvents(session, "e2", {
    timestamp: "2026-07-17T00:05:00.000Z",
    markerId: "fork-marker",
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.events.map((event) => event.id), ["e1", "e2", "fork-marker"]);
  assert.match(result.events[2].text, /event 2 of 3/);
  result.events[0].text = "changed";
  assert.equal(session.events[0].text, "one");
});

test("fork transition refuses an event outside the source session", () => {
  assert.deepEqual(buildForkEvents(session, "not-owned"), {
    ok: false,
    error: "Fork event not found in source session.",
  });
});
