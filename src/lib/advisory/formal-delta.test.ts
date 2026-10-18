import assert from "node:assert/strict";
import test from "node:test";
import {
  computeFormalFindingDelta,
  hashFormalValue,
  mintFormalRevisionLineage,
  verifyFormalRevisionLineage,
  type FormalDeltaFinding,
} from "./formal-delta.ts";

const finding = (id: string, body = id): FormalDeltaFinding => ({ id, severity: "medium", title: id, body });

test("finding delta is deterministic and separates cleared, open, and new findings", () => {
  const delta = computeFormalFindingDelta([finding("b"), finding("a")], [finding("c"), finding("b", "changed")]);
  assert.deepEqual(delta.cleared.map((item) => item.id), ["a"]);
  assert.deepEqual(delta.stillOpen.map((item) => [item.after.id, item.changed]), [["b", true]]);
  assert.deepEqual(delta.newFindings.map((item) => item.id), ["c"]);
  assert.deepEqual(delta, computeFormalFindingDelta([finding("a"), finding("b")], [finding("b", "changed"), finding("c")]));
});

test("canonical hashes do not depend on object key order", () => {
  assert.equal(hashFormalValue({ b: 2, a: { d: 4, c: 3 } }), hashFormalValue({ a: { c: 3, d: 4 }, b: 2 }));
});

test("lineage binds immutable parent and child contents", () => {
  const parent = mintFormalRevisionLineage({ revisionId: "r1", content: { answer: 1 } });
  const child = mintFormalRevisionLineage({ revisionId: "r2", content: { answer: 2 }, parent });
  assert.equal(child.parentLineageHash, parent.lineageHash);
  assert.equal(verifyFormalRevisionLineage(child, { answer: 2 }, parent), true);
  assert.equal(verifyFormalRevisionLineage(child, { answer: 3 }, parent), false);
  assert.equal(verifyFormalRevisionLineage(child, { answer: 2 }), false);
  assert.ok(Object.isFrozen(child));
});

test("duplicate finding identities are refused", () => {
  assert.throws(() => computeFormalFindingDelta([finding("a"), finding("a")], []), /duplicate finding ID/);
});

