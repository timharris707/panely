import assert from "node:assert/strict";
import test from "node:test";
import { hashFormalValue } from "./formal-delta.ts";
import { foldFormalAmendments, mintFormalAmendment, type FormalAmendableVerdict } from "./formal-amendments.ts";

const base = (): FormalAmendableVerdict => ({
  confidence: "medium",
  caveats: ["Needs a smoke test"],
  findings: [{ id: "f1", severity: "high", title: "Unsafe default" }],
});

test("allowlisted amendments record local actor, reason, prior hash, and fold order", () => {
  const first = mintFormalAmendment({
    verdict: base(), existingRecords: [], actor: { kind: "local-user", id: "tim" }, reason: "Verified locally",
    expectedPriorHash: hashFormalValue(base()), operation: { kind: "set-confidence", value: "high" },
  });
  assert.equal(first.action, "applied");
  if (first.action !== "applied") return;
  const second = mintFormalAmendment({
    verdict: first.verdict, existingRecords: [first.record], actor: { kind: "local-user", id: "tim" }, reason: "Risk reduced",
    expectedPriorHash: first.record.resultingHash, operation: { kind: "set-finding-severity", findingId: "f1", value: "low" },
  });
  assert.equal(second.action, "applied");
  if (second.action !== "applied") return;
  assert.equal(second.record.order, 2);
  const folded = foldFormalAmendments(base(), [first.record, second.record]);
  assert.equal(folded.ok, true);
  if (folded.ok) {
    assert.equal(folded.verdict.confidence, "high");
    assert.equal(folded.verdict.findings[0].severity, "low");
  }
});

test("stale hashes and arbitrary finding targets are refused without changing input", () => {
  const verdict = base();
  const stale = mintFormalAmendment({
    verdict, existingRecords: [], actor: { kind: "local-user", id: "tim" }, reason: "reason",
    expectedPriorHash: "stale", operation: { kind: "add-caveat", value: "new" },
  });
  assert.equal(stale.action, "refused");
  assert.deepEqual(verdict, base());
  const unknown = mintFormalAmendment({
    verdict, existingRecords: [], actor: { kind: "local-user", id: "tim" }, reason: "reason",
    expectedPriorHash: hashFormalValue(verdict), operation: { kind: "set-finding-severity", findingId: "missing", value: "low" },
  });
  assert.equal(unknown.action, "refused");
});

test("tampered or reordered amendment chains do not fold", () => {
  const result = mintFormalAmendment({
    verdict: base(), existingRecords: [], actor: { kind: "local-user", id: "tim" }, reason: "reason",
    expectedPriorHash: hashFormalValue(base()), operation: { kind: "remove-caveat", value: "Needs a smoke test" },
  });
  assert.equal(result.action, "applied");
  if (result.action !== "applied") return;
  const tampered = { ...result.record, reason: "different" };
  assert.equal(foldFormalAmendments(base(), [tampered]).ok, false);
});

