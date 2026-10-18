import assert from "node:assert/strict";
import test from "node:test";
import {
  buildFormalScorecard,
  compareFormalScoreRounds,
  computeFormalSeatRoundTotal,
} from "./formal-scorecard.ts";

const criteria = [
  { id: "c1", title: "Correctness", weight: 60 },
  { id: "c2", title: "Safety", weight: 30 },
  { id: "c3", title: "Clarity", weight: 10 },
];

test("weighted totals normalize only over present cells and label partial coverage", () => {
  const partial = computeFormalSeatRoundTotal("claude", 1, criteria, { c1: 5, c2: 1 });
  assert.equal(partial.weightedTotal, 3.6667);
  assert.equal(partial.normalizedPercent, 66.6675);
  assert.equal(partial.coverageWeight, 90);
  assert.equal(partial.completeness, "partial");
  assert.equal(partial.band, "strong");
  assert.equal(computeFormalSeatRoundTotal("codex", 1, criteria, {}).completeness, "not-computed");
});

test("partial totals are never compared even when enough cells are comparable", () => {
  const fromTotal = computeFormalSeatRoundTotal("claude", 1, criteria, { c1: 3, c2: 3 });
  const toTotal = computeFormalSeatRoundTotal("claude", 2, criteria, { c1: 4, c2: 3 });
  const movement = compareFormalScoreRounds({
    seat: "claude",
    fromRound: 1,
    toRound: 2,
    criterionIds: criteria.map((criterion) => criterion.id),
    fromScores: { c1: 3, c2: 3 },
    toScores: { c1: 4, c2: 3 },
    fromTotal,
    toTotal,
  });
  assert.equal(movement.status, "computed");
  assert.equal(movement.totalDelta, null);
  assert.deepEqual(movement.scoreChanges, [{ criterionId: "c1", from: 3, to: 4 }]);
});

test("coverage appearance and disappearance are explicit movement", () => {
  const movement = compareFormalScoreRounds({
    seat: "codex",
    fromRound: 1,
    toRound: 2,
    criterionIds: ["c1", "c2", "c3"],
    fromScores: { c1: 3, c2: 2 },
    toScores: { c1: 3, c3: 4 },
  });
  assert.equal(movement.status, "not-computed");
  assert.equal(movement.comparableCells, 1);
  assert.deepEqual(movement.appeared, ["c3"]);
  assert.deepEqual(movement.disappeared, ["c2"]);
  assert.equal(movement.coverageMoved, true);
});

test("complete totals can be compared across rounds", () => {
  const fromTotal = computeFormalSeatRoundTotal("claude", 1, criteria, { c1: 3, c2: 3, c3: 3 });
  const toTotal = computeFormalSeatRoundTotal("claude", 2, criteria, { c1: 4, c2: 3, c3: 3 });
  const movement = compareFormalScoreRounds({
    seat: "claude",
    fromRound: 1,
    toRound: 2,
    criterionIds: ["c1", "c2", "c3"],
    fromScores: { c1: 3, c2: 3, c3: 3 },
    toScores: { c1: 4, c2: 3, c3: 3 },
    fromTotal,
    toTotal,
  });
  assert.equal(movement.status, "computed");
  assert.equal(movement.totalDelta, 0.6);
});

test("scorecard records trajectory, objections, and advisory contradictions", () => {
  const scorecard = buildFormalScorecard(criteria, [
    { seat: "claude", round: 1, scores: { c1: 5, c2: 5, c3: 5 }, verdict: "block", rubricNote: "Missing privacy" },
    { seat: "claude", round: 2, scores: { c1: 4, c2: 5, c3: 5 }, verdict: "block" },
  ]);
  assert.equal(scorecard.cells.length, 6);
  assert.equal(scorecard.rubricNotes.length, 1);
  assert.equal(scorecard.contradictions.length, 2);
  assert.equal(scorecard.movement[0].status, "computed");
});
