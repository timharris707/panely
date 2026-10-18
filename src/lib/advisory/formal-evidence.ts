import { createHash } from "node:crypto";

export const FORMAL_EVIDENCE_STATUSES = ["verified", "refuted", "unverified", "not-verifiable"] as const;
export type FormalEvidenceStatus = (typeof FORMAL_EVIDENCE_STATUSES)[number];

export interface FormalSourceLocatorInput {
  sourceId: string;
  startLine: number;
  endLine: number;
  excerpt: string;
  sourceText?: string;
}

export interface FormalSourceLocator {
  sourceId: string;
  startLine: number;
  endLine: number;
  excerpt: string;
  excerptHash: string;
  sourceHash?: string;
}

export interface FormalEvidenceClaim {
  id: string;
  statement: string;
  affirmative: boolean;
  status: FormalEvidenceStatus;
  locator?: FormalSourceLocator;
  reason?: string;
}

export interface FormalEvidenceAssessment {
  supports?: boolean;
  contradicts?: boolean;
  stale?: boolean;
  truncated?: boolean;
  reason?: string;
  locator?: FormalSourceLocatorInput;
}

export function normalizeFormalSourceText(value: string) {
  return value.replace(/\r\n?|\u2028|\u2029/g, "\n");
}

export function hashFormalSourceText(value: string) {
  return createHash("sha256").update(normalizeFormalSourceText(value), "utf8").digest("hex");
}

export function buildFormalSourceLocator(input: FormalSourceLocatorInput): FormalSourceLocator {
  if (!input.sourceId.trim()) throw new Error("sourceId must be non-empty");
  if (!Number.isInteger(input.startLine) || input.startLine < 1) throw new Error("startLine must be a positive integer");
  if (!Number.isInteger(input.endLine) || input.endLine < input.startLine) throw new Error("endLine must be at least startLine");
  const excerpt = normalizeFormalSourceText(input.excerpt);
  const locator: FormalSourceLocator = {
    sourceId: input.sourceId.trim(),
    startLine: input.startLine,
    endLine: input.endLine,
    excerpt,
    excerptHash: hashFormalSourceText(excerpt),
    ...(input.sourceText === undefined ? {} : { sourceHash: hashFormalSourceText(input.sourceText) }),
  };
  return Object.freeze(locator);
}

/** Model-authored claims are never trusted merely because they include a citation. */
export function createFormalEvidenceClaim(input: {
  id: string;
  statement: string;
  affirmative?: boolean;
  locator?: FormalSourceLocatorInput;
}): FormalEvidenceClaim {
  if (!input.id.trim()) throw new Error("claim id must be non-empty");
  if (!input.statement.trim()) throw new Error("claim statement must be non-empty");
  return Object.freeze({
    id: input.id.trim(),
    statement: input.statement.trim(),
    affirmative: input.affirmative ?? true,
    status: "unverified" as const,
    ...(input.locator ? { locator: buildFormalSourceLocator(input.locator) } : {}),
  });
}

export function assessFormalEvidenceClaim(
  claim: FormalEvidenceClaim,
  assessment: FormalEvidenceAssessment,
): FormalEvidenceClaim {
  const locator = assessment.locator ? buildFormalSourceLocator(assessment.locator) : claim.locator;
  let status: FormalEvidenceStatus = "unverified";
  let reason = assessment.reason?.trim() || undefined;

  if (assessment.stale || assessment.truncated) {
    status = "not-verifiable";
    reason ??= assessment.stale
      ? "The cited source is stale and cannot establish the current claim."
      : "The cited source is truncated and cannot establish the complete claim.";
  } else if (assessment.contradicts && claim.affirmative) {
    status = "refuted";
    reason ??= "Current source evidence affirmatively contradicts the claim.";
  } else if (assessment.supports) {
    status = "verified";
    reason ??= "Current source evidence supports the claim.";
  } else if (assessment.contradicts) {
    reason ??= "Contradictory evidence does not refute a non-affirmative claim.";
  }

  return Object.freeze({ ...claim, status, ...(locator ? { locator } : {}), ...(reason ? { reason } : {}) });
}

