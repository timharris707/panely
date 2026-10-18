import assert from "node:assert/strict";
import test from "node:test";
import {
  buildFormalRubric,
  decideFormalRubricAttempt,
  mintFormalRubricProposals,
  validateFormalRubric,
} from "./formal-rubric.ts";

const proposals = mintFormalRubricProposals([
  { seat: "claude", title: "Correctness", description: "Behavior is correct", weight: 3 },
  { seat: "codex", title: "Safety", description: "Failure is safe", weight: 2 },
]);

test("the conductor mints dense proposal and criterion IDs", () => {
  assert.deepEqual(proposals.map((proposal) => proposal.proposalId), ["p1", "p2"]);
  const result = buildFormalRubric({
    title: "Release review",
    chairSeat: "claude",
    proposals,
    criteria: [
      { title: "Correctness", description: "Works", weight: 60, subsumes: ["p1"] },
      { title: "Safety", description: "Fails safe", weight: 40, subsumes: ["p2"] },
    ],
  });
  assert.equal(result.ok, true);
  if (result.ok) assert.deepEqual(result.value.criteria.map((criterion) => criterion.id), ["c1", "c2"]);
});

test("rubric validation refuses fewer than two proposals and non-dense IDs", () => {
  const base = buildFormalRubric({
    title: "Review",
    chairSeat: "claude",
    proposals,
    criteria: [{ title: "Whole", description: "Everything", weight: 100, subsumes: ["p1", "p2"] }],
  });
  assert.equal(base.ok, true);
  if (!base.ok) return;
  const result = validateFormalRubric({ ...base.value, proposals: [{ ...base.value.proposals[0], proposalId: "p2" }] });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.ok(result.errors.some((error) => error.includes("at least two")));
    assert.ok(result.errors.some((error) => error.includes("dense")));
  }
});

test("rubric validation enforces an exact partition and integer weights totaling 100", () => {
  const result = buildFormalRubric({
    title: "Review",
    chairSeat: "claude",
    proposals,
    criteria: [
      { title: "A", description: "A", weight: 50.5, subsumes: ["p1"] },
      { title: "B", description: "B", weight: 49.5, subsumes: ["p1"] },
    ],
  });
  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.ok(result.errors.some((error) => error.includes("positive integer")));
    assert.ok(result.errors.some((error) => error.includes("exactly once")));
    assert.ok(result.errors.some((error) => error.startsWith("p2 ")));
  }
});

test("chair-dropped proposals retain minted provenance", () => {
  const result = buildFormalRubric({
    title: "Review",
    chairSeat: "claude",
    proposals,
    criteria: [{ title: "Correctness", description: "Works", weight: 100, subsumes: ["p1"] }],
    dropped: [{ proposalId: "p2", reason: "Covered by the primary criterion" }],
  });
  assert.equal(result.ok, true);
  if (result.ok) assert.deepEqual(result.value.dropped[0], {
    proposalId: "p2",
    reason: "Covered by the primary criterion",
    seat: "codex",
    title: "Safety",
  });
});

test("invalid rubric attempts retry only within a bounded budget, then refuse", () => {
  const invalid = validateFormalRubric(null);
  assert.equal(decideFormalRubricAttempt(invalid, 1, 2).action, "retry");
  assert.equal(decideFormalRubricAttempt(invalid, 2, 2).action, "refuse");
  assert.equal(decideFormalRubricAttempt(invalid, 50, 2).action, "refuse");
});

test("malformed partition containers refuse cleanly instead of throwing", () => {
  const base = buildFormalRubric({
    title: "Review",
    chairSeat: "claude",
    proposals,
    criteria: [{ title: "Whole", description: "Everything", weight: 100, subsumes: ["p1", "p2"] }],
  });
  assert.equal(base.ok, true);
  if (!base.ok) return;
  const malformed = {
    ...base.value,
    criteria: [{ ...base.value.criteria[0], subsumes: "p1" }],
  };
  assert.doesNotThrow(() => validateFormalRubric(malformed));
  assert.equal(validateFormalRubric(malformed).ok, false);
});
