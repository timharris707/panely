import type { FormalScoreMovement } from "./formal-scorecard.ts";

export type FormalConvergenceMode = "off" | "auto" | "always";

export interface FormalConvergenceSignals {
  verdictShifts: number;
  newCitations: number;
  confidenceShifts: number;
  dissentShifts: number;
  scoreMovement?: readonly FormalScoreMovement[];
}

export interface FormalConvergenceDecision {
  run: boolean;
  bounded: boolean;
  reason: string;
  activeSignals: Array<"verdict" | "citation" | "confidence" | "dissent" | "score" | "coverage">;
}

export function assessFormalConvergence(input: {
  mode: FormalConvergenceMode;
  completedRounds: number;
  maxRounds: number;
  signals: FormalConvergenceSignals;
}): FormalConvergenceDecision {
  const completedRounds = Math.max(0, Math.floor(input.completedRounds));
  const maxRounds = Math.min(5, Math.max(2, Math.floor(input.maxRounds)));
  if (input.mode === "off") {
    return { run: false, bounded: false, reason: "Adaptive convergence is off.", activeSignals: [] };
  }
  if (completedRounds >= maxRounds) {
    return {
      run: false,
      bounded: true,
      reason: `The convergence ceiling of ${maxRounds} rounds has been reached.`,
      activeSignals: [],
    };
  }
  if (input.mode === "always") {
    return { run: true, bounded: false, reason: "Convergence is configured to always run.", activeSignals: [] };
  }

  const activeSignals: FormalConvergenceDecision["activeSignals"] = [];
  if (input.signals.verdictShifts > 0) activeSignals.push("verdict");
  if (input.signals.newCitations > 0) activeSignals.push("citation");
  if (input.signals.confidenceShifts > 0) activeSignals.push("confidence");
  if (input.signals.dissentShifts > 0) activeSignals.push("dissent");
  const movements = input.signals.scoreMovement ?? [];
  if (movements.some((movement) => movement.status === "computed" && movement.scoreChanges.length > 0)) {
    activeSignals.push("score");
  }
  if (movements.some((movement) => movement.coverageMoved)) activeSignals.push("coverage");

  if (activeSignals.length === 0) {
    return {
      run: false,
      bounded: false,
      reason: "No bounded machine signal is still moving.",
      activeSignals,
    };
  }
  return {
    run: true,
    bounded: false,
    reason: `Convergence is warranted by ${activeSignals.join(", ")} movement.`,
    activeSignals,
  };
}
