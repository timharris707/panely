import type { FormalVerdictToken } from "./formal-signals.ts";

export const FORMAL_SCORECARD_SCHEMA = "panely/formal-scorecard@1" as const;

export interface FormalScoreCriterion {
  id: string;
  title: string;
  weight: number;
}

export interface FormalScoreRoundInput {
  seat: string;
  round: number;
  scores: Record<string, number>;
  verdict?: FormalVerdictToken | null;
  rubricNote?: string | null;
}

export interface FormalScoreCell {
  seat: string;
  round: number;
  criterionId: string;
  score: number;
}

export interface FormalSeatRoundTotal {
  seat: string;
  round: number;
  weightedTotal: number | null;
  normalizedPercent: number | null;
  coverageWeight: number;
  criteriaScored: number;
  criteriaTotal: number;
  completeness: "complete" | "partial" | "not-computed";
  band: "weak" | "mixed" | "strong" | null;
}

export interface FormalScoreMovement {
  seat: string;
  fromRound: number;
  toRound: number;
  status: "computed" | "not-computed";
  comparableCells: number;
  scoreChanges: Array<{ criterionId: string; from: number; to: number }>;
  appeared: string[];
  disappeared: string[];
  coverageMoved: boolean;
  totalDelta: number | null;
}

export interface FormalScorecard {
  schema: typeof FORMAL_SCORECARD_SCHEMA;
  criteria: FormalScoreCriterion[];
  cells: FormalScoreCell[];
  totals: FormalSeatRoundTotal[];
  rubricNotes: Array<{ seat: string; round: number; note: string }>;
  contradictions: Array<{
    seat: string;
    round: number;
    verdict: FormalVerdictToken;
    band: "weak" | "strong";
  }>;
  movement: FormalScoreMovement[];
}

function round4(value: number) {
  return Math.round(value * 10_000) / 10_000;
}

export function formalScoreBand(total: number | null): "weak" | "mixed" | "strong" | null {
  if (total === null) return null;
  if (total < 7 / 3) return "weak";
  if (total < 11 / 3) return "mixed";
  return "strong";
}

export function computeFormalSeatRoundTotal(
  seat: string,
  round: number,
  criteria: readonly FormalScoreCriterion[],
  scores: Readonly<Record<string, number>>
): FormalSeatRoundTotal {
  let numerator = 0;
  let coverageWeight = 0;
  let criteriaScored = 0;
  for (const criterion of criteria) {
    const score = scores[criterion.id];
    if (!Number.isInteger(score) || score < 1 || score > 5) continue;
    numerator += score * criterion.weight;
    coverageWeight += criterion.weight;
    criteriaScored += 1;
  }
  const weightedTotal = coverageWeight > 0 ? round4(numerator / coverageWeight) : null;
  const completeness = criteriaScored === 0
    ? "not-computed"
    : criteriaScored === criteria.length
      ? "complete"
      : "partial";
  return {
    seat,
    round,
    weightedTotal,
    normalizedPercent: weightedTotal === null ? null : round4(((weightedTotal - 1) / 4) * 100),
    coverageWeight,
    criteriaScored,
    criteriaTotal: criteria.length,
    completeness,
    band: formalScoreBand(weightedTotal),
  };
}

export function compareFormalScoreRounds(input: {
  seat: string;
  fromRound: number;
  toRound: number;
  criterionIds: readonly string[];
  fromScores: Readonly<Record<string, number>>;
  toScores: Readonly<Record<string, number>>;
  fromTotal?: FormalSeatRoundTotal;
  toTotal?: FormalSeatRoundTotal;
}): FormalScoreMovement {
  const scoreChanges: FormalScoreMovement["scoreChanges"] = [];
  const appeared: string[] = [];
  const disappeared: string[] = [];
  let comparableCells = 0;
  for (const criterionId of input.criterionIds) {
    const from = input.fromScores[criterionId];
    const to = input.toScores[criterionId];
    const hasFrom = Number.isInteger(from) && from >= 1 && from <= 5;
    const hasTo = Number.isInteger(to) && to >= 1 && to <= 5;
    if (hasFrom && hasTo) {
      comparableCells += 1;
      if (from !== to) scoreChanges.push({ criterionId, from, to });
    } else if (!hasFrom && hasTo) {
      appeared.push(criterionId);
    } else if (hasFrom && !hasTo) {
      disappeared.push(criterionId);
    }
  }
  const totalsComparable =
    input.fromTotal?.completeness === "complete" &&
    input.toTotal?.completeness === "complete" &&
    input.fromTotal.weightedTotal !== null &&
    input.toTotal.weightedTotal !== null;
  return {
    seat: input.seat,
    fromRound: input.fromRound,
    toRound: input.toRound,
    status: comparableCells >= 2 ? "computed" : "not-computed",
    comparableCells,
    scoreChanges,
    appeared,
    disappeared,
    coverageMoved: appeared.length > 0 || disappeared.length > 0,
    totalDelta: totalsComparable
      ? round4(input.toTotal!.weightedTotal! - input.fromTotal!.weightedTotal!)
      : null,
  };
}

export function buildFormalScorecard(
  criteria: readonly FormalScoreCriterion[],
  rounds: readonly FormalScoreRoundInput[]
): FormalScorecard {
  const criterionIds = criteria.map((criterion) => criterion.id);
  const validCriterionIds = new Set(criterionIds);
  const cells: FormalScoreCell[] = [];
  const totals: FormalSeatRoundTotal[] = [];
  const rubricNotes: FormalScorecard["rubricNotes"] = [];
  const contradictions: FormalScorecard["contradictions"] = [];
  const totalsBySeatRound = new Map<string, FormalSeatRoundTotal>();

  for (const result of rounds) {
    for (const criterionId of criterionIds) {
      const score = result.scores[criterionId];
      if (validCriterionIds.has(criterionId) && Number.isInteger(score) && score >= 1 && score <= 5) {
        cells.push({ seat: result.seat, round: result.round, criterionId, score });
      }
    }
    const total = computeFormalSeatRoundTotal(result.seat, result.round, criteria, result.scores);
    totals.push(total);
    totalsBySeatRound.set(`${result.seat}\0${result.round}`, total);
    if (result.rubricNote?.trim()) rubricNotes.push({ seat: result.seat, round: result.round, note: result.rubricNote.trim() });
    if (result.verdict && total.band && (
      (result.verdict === "block" && total.band === "strong") ||
      (result.verdict === "ship" && total.band === "weak")
    )) {
      contradictions.push({ seat: result.seat, round: result.round, verdict: result.verdict, band: total.band });
    }
  }

  const movement: FormalScoreMovement[] = [];
  const bySeat = new Map<string, FormalScoreRoundInput[]>();
  for (const result of rounds) bySeat.set(result.seat, [...(bySeat.get(result.seat) ?? []), result]);
  for (const [seat, seatRounds] of bySeat) {
    seatRounds.sort((left, right) => left.round - right.round);
    for (let index = 1; index < seatRounds.length; index += 1) {
      const from = seatRounds[index - 1];
      const to = seatRounds[index];
      movement.push(compareFormalScoreRounds({
        seat,
        fromRound: from.round,
        toRound: to.round,
        criterionIds,
        fromScores: from.scores,
        toScores: to.scores,
        fromTotal: totalsBySeatRound.get(`${seat}\0${from.round}`),
        toTotal: totalsBySeatRound.get(`${seat}\0${to.round}`),
      }));
    }
  }
  return {
    schema: FORMAL_SCORECARD_SCHEMA,
    criteria: criteria.map((criterion) => ({ ...criterion })),
    cells,
    totals,
    rubricNotes,
    contradictions,
    movement,
  };
}
