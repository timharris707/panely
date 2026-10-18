import assert from "node:assert/strict";
import test from "node:test";
import { createFormalLifecycle, transitionFormalLifecycle } from "./formal-lifecycle.ts";

const at = "2026-07-17T12:00:00Z";

test("lifecycle follows explicit revision and strict endorsement states", () => {
  let state = createFormalLifecycle("verdict-hash");
  const steps = [
    { transitionId: "t1", action: { kind: "request-revision" } as const, occurredAt: at },
    { transitionId: "t2", action: { kind: "record-revision", revisionLineageHash: "revision-hash" } as const, occurredAt: at },
    { transitionId: "t3", action: { kind: "open-endorsement" } as const, occurredAt: at },
    { transitionId: "t4", action: { kind: "record-endorsement", endorsementHash: "vote-hash", boardEndorsed: true } as const, occurredAt: at },
    { transitionId: "t5", action: { kind: "close" } as const, occurredAt: at },
  ];
  for (const step of steps) {
    const result = transitionFormalLifecycle(state, step);
    assert.equal(result.action, "applied");
    if (result.action === "applied") state = result.state;
  }
  assert.equal(state.phase, "closed");
  assert.equal(state.transitions.length, 5);
  assert.equal(state.revisionLineageHash, "revision-hash");
  assert.ok(Object.isFrozen(state));
});

test("transition retries are idempotent and identity collisions are refused", () => {
  const initial = createFormalLifecycle("verdict-hash");
  const first = transitionFormalLifecycle(initial, { transitionId: "t1", action: { kind: "request-revision" }, occurredAt: at });
  assert.equal(first.action, "applied");
  if (first.action !== "applied") return;
  assert.equal(transitionFormalLifecycle(first.state, { transitionId: "t1", action: { kind: "request-revision" }, occurredAt: at }).action, "noop");
  assert.equal(transitionFormalLifecycle(first.state, { transitionId: "t1", action: { kind: "close" }, occurredAt: at }).action, "refused");
});

test("invalid transitions and non-unanimous endorsement are pure refusals", () => {
  const initial = createFormalLifecycle("verdict-hash");
  const invalid = transitionFormalLifecycle(initial, { transitionId: "bad", action: { kind: "open-endorsement" }, occurredAt: at });
  assert.equal(invalid.action, "refused");
  assert.equal(invalid.state.stateHash, initial.stateHash);

  const requested = transitionFormalLifecycle(initial, { transitionId: "t1", action: { kind: "request-revision" }, occurredAt: at });
  assert.equal(requested.action, "applied");
  if (requested.action !== "applied") return;
  const revised = transitionFormalLifecycle(requested.state, { transitionId: "t2", action: { kind: "record-revision", revisionLineageHash: "r" }, occurredAt: at });
  assert.equal(revised.action, "applied");
  if (revised.action !== "applied") return;
  const opened = transitionFormalLifecycle(revised.state, { transitionId: "t3", action: { kind: "open-endorsement" }, occurredAt: at });
  assert.equal(opened.action, "applied");
  if (opened.action !== "applied") return;
  const refused = transitionFormalLifecycle(opened.state, {
    transitionId: "t4", action: { kind: "record-endorsement", endorsementHash: "votes", boardEndorsed: false }, occurredAt: at,
  });
  assert.equal(refused.action, "refused");
  assert.equal(refused.state.phase, "endorsement-open");
});

