import assert from "node:assert/strict";
import test from "node:test";
import { assessFormalConvergence } from "./formal-convergence.ts";

const quiet = { verdictShifts: 0, newCitations: 0, confidenceShifts: 0, dissentShifts: 0 };

test("automatic convergence stops when bounded machine signals are quiet", () => {
  const decision = assessFormalConvergence({ mode: "auto", completedRounds: 2, maxRounds: 3, signals: quiet });
  assert.equal(decision.run, false);
  assert.deepEqual(decision.activeSignals, []);
});

test("automatic convergence names each active signal, including coverage-only movement", () => {
  const decision = assessFormalConvergence({
    mode: "auto",
    completedRounds: 2,
    maxRounds: 3,
    signals: {
      verdictShifts: 1,
      newCitations: 2,
      confidenceShifts: 1,
      dissentShifts: 1,
      scoreMovement: [{
        seat: "claude",
        fromRound: 1,
        toRound: 2,
        status: "not-computed",
        comparableCells: 1,
        scoreChanges: [],
        appeared: ["c2"],
        disappeared: [],
        coverageMoved: true,
        totalDelta: null,
      }],
    },
  });
  assert.equal(decision.run, true);
  assert.deepEqual(decision.activeSignals, ["verdict", "citation", "confidence", "dissent", "coverage"]);
});

test("a computed score change triggers convergence but an under-covered score delta does not", () => {
  const decision = assessFormalConvergence({
    mode: "auto",
    completedRounds: 2,
    maxRounds: 3,
    signals: {
      ...quiet,
      scoreMovement: [{
        seat: "codex",
        fromRound: 1,
        toRound: 2,
        status: "computed",
        comparableCells: 2,
        scoreChanges: [{ criterionId: "c1", from: 2, to: 4 }],
        appeared: [],
        disappeared: [],
        coverageMoved: false,
        totalDelta: null,
      }],
    },
  });
  assert.deepEqual(decision.activeSignals, ["score"]);
});

test("the hard round ceiling wins over always mode and clamps unsafe ceilings", () => {
  const decision = assessFormalConvergence({ mode: "always", completedRounds: 5, maxRounds: 99, signals: quiet });
  assert.equal(decision.run, false);
  assert.equal(decision.bounded, true);
  assert.match(decision.reason, /5 rounds/);
});
