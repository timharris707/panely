import assert from "node:assert/strict";
import test from "node:test";
import { appendFormalAddendum } from "./formal-addenda.ts";

const input = {
  idempotencyKey: "request-1",
  parentVerdictHash: "abc",
  actor: "local-user",
  body: "Follow-up answer\r\nwith context",
  createdAt: "2026-07-17T12:00:00Z",
};

test("addenda are append-only, numbered, normalized, and idempotent", () => {
  const first = appendFormalAddendum([], input);
  assert.equal(first.action, "appended");
  if (first.action !== "appended") return;
  assert.equal(first.record.id, "addendum-0001");
  assert.equal(first.record.body, "Follow-up answer\nwith context");
  const retry = appendFormalAddendum(first.records, input);
  assert.equal(retry.action, "noop");
  assert.equal(retry.records.length, 1);
  const second = appendFormalAddendum(first.records, { ...input, idempotencyKey: "request-2", body: "Second" });
  assert.equal(second.action, "appended");
  if (second.action === "appended") assert.equal(second.record.number, 2);
});

test("reusing an identity for different content is refused without mutation", () => {
  const first = appendFormalAddendum([], input);
  assert.equal(first.action, "appended");
  if (first.action !== "appended") return;
  const collision = appendFormalAddendum(first.records, { ...input, body: "Different" });
  assert.equal(collision.action, "refused");
  assert.equal(collision.records.length, 1);
  assert.equal(collision.records[0].recordHash, first.record.recordHash);
});

