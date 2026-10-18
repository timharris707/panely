export const FORMAL_RUBRIC_SCHEMA = "panely/formal-rubric@1" as const;

export interface FormalRubricProposalInput {
  seat: string;
  title: string;
  description: string;
  weight: number;
}

export interface FormalRubricProposal extends FormalRubricProposalInput {
  proposalId: string;
}

export interface FormalRubricCriterionInput {
  title: string;
  description: string;
  weight: number;
  subsumes: string[];
}

export interface FormalRubricCriterion extends FormalRubricCriterionInput {
  id: string;
}

export interface FormalRubricDroppedInput {
  proposalId: string;
  reason: string;
}

export interface FormalRubricDropped extends FormalRubricDroppedInput {
  seat: string;
  title: string;
}

export interface FormalRubric {
  schema: typeof FORMAL_RUBRIC_SCHEMA;
  title: string;
  chairSeat: string;
  proposals: FormalRubricProposal[];
  criteria: FormalRubricCriterion[];
  dropped: FormalRubricDropped[];
}

export type FormalRubricValidation =
  | { ok: true; value: FormalRubric }
  | { ok: false; errors: string[] };

export type FormalRubricDecision =
  | { action: "accept"; rubric: FormalRubric }
  | { action: "retry"; attempt: number; attemptsRemaining: number; errors: string[] }
  | { action: "refuse"; attempt: number; errors: string[] };

function nonempty(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function mintFormalRubricProposals(inputs: readonly FormalRubricProposalInput[]) {
  return inputs.map((proposal, index) => ({ ...proposal, proposalId: `p${index + 1}` }));
}

export function buildFormalRubric(input: {
  title: string;
  chairSeat: string;
  proposals: readonly FormalRubricProposal[];
  criteria: readonly FormalRubricCriterionInput[];
  dropped?: readonly FormalRubricDroppedInput[];
}): FormalRubricValidation {
  const proposalById = new Map(input.proposals.map((proposal) => [proposal.proposalId, proposal]));
  const rubric: FormalRubric = {
    schema: FORMAL_RUBRIC_SCHEMA,
    title: input.title,
    chairSeat: input.chairSeat,
    proposals: input.proposals.map((proposal) => ({ ...proposal })),
    criteria: input.criteria.map((criterion, index) => ({ ...criterion, subsumes: [...criterion.subsumes], id: `c${index + 1}` })),
    dropped: (input.dropped ?? []).map((entry) => {
      const proposal = proposalById.get(entry.proposalId);
      return {
        ...entry,
        seat: proposal?.seat ?? "",
        title: proposal?.title ?? "",
      };
    }),
  };
  return validateFormalRubric(rubric);
}

export function validateFormalRubric(value: unknown): FormalRubricValidation {
  const errors: string[] = [];
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, errors: ["rubric must be an object"] };
  }
  const rubric = value as FormalRubric;
  if (rubric.schema !== FORMAL_RUBRIC_SCHEMA) errors.push(`schema must be ${FORMAL_RUBRIC_SCHEMA}`);
  if (!nonempty(rubric.title)) errors.push("title must be a non-empty string");
  if (!nonempty(rubric.chairSeat)) errors.push("chairSeat must be a non-empty string");

  if (!Array.isArray(rubric.proposals) || rubric.proposals.length < 2) {
    errors.push("at least two usable proposals are required");
  }
  const proposals = Array.isArray(rubric.proposals) ? rubric.proposals : [];
  const expectedProposalIds = proposals.map((_, index) => `p${index + 1}`);
  const proposalIds = proposals.map((proposal) => proposal?.proposalId);
  if (proposalIds.some((id, index) => id !== expectedProposalIds[index])) {
    errors.push("proposal IDs must be conductor-minted as a dense p1..pN sequence");
  }
  proposals.forEach((proposal, index) => {
    const where = `proposals[${index}]`;
    if (!proposal || typeof proposal !== "object") return errors.push(`${where} must be an object`);
    if (!nonempty(proposal.seat)) errors.push(`${where}.seat must be a non-empty string`);
    if (!nonempty(proposal.title)) errors.push(`${where}.title must be a non-empty string`);
    if (!nonempty(proposal.description)) errors.push(`${where}.description must be a non-empty string`);
    if (!Number.isFinite(proposal.weight) || proposal.weight <= 0) errors.push(`${where}.weight must be positive`);
  });

  if (!Array.isArray(rubric.criteria) || rubric.criteria.length === 0) {
    errors.push("criteria must be a non-empty array");
  }
  const criteria = Array.isArray(rubric.criteria) ? rubric.criteria : [];
  const criterionIds = criteria.map((criterion) => criterion?.id);
  if (criterionIds.some((id, index) => id !== `c${index + 1}`)) {
    errors.push("criterion IDs must be conductor-minted as a dense c1..cN sequence");
  }
  criteria.forEach((criterion, index) => {
    const where = `criteria[${index}]`;
    if (!criterion || typeof criterion !== "object") return errors.push(`${where} must be an object`);
    if (!nonempty(criterion.title)) errors.push(`${where}.title must be a non-empty string`);
    if (!nonempty(criterion.description)) errors.push(`${where}.description must be a non-empty string`);
    if (!Number.isInteger(criterion.weight) || criterion.weight <= 0) {
      errors.push(`${where}.weight must be a positive integer percentage`);
    }
    if (!Array.isArray(criterion.subsumes) || criterion.subsumes.length === 0) {
      errors.push(`${where}.subsumes must contain at least one proposal ID`);
    }
  });
  if (criteria.reduce((sum, criterion) => sum + (Number.isInteger(criterion?.weight) ? criterion.weight : 0), 0) !== 100) {
    errors.push("criterion weights must sum to exactly 100");
  }

  const dropped = Array.isArray(rubric.dropped) ? rubric.dropped : [];
  if (!Array.isArray(rubric.dropped)) errors.push("dropped must be an array");
  const validIds = new Set(proposalIds.filter((id): id is string => typeof id === "string"));
  const claims = new Map<string, string[]>();
  const claim = (proposalId: unknown, where: string) => {
    if (typeof proposalId !== "string" || !validIds.has(proposalId)) {
      errors.push(`${where} names unknown proposal ID ${JSON.stringify(proposalId)}`);
      return;
    }
    claims.set(proposalId, [...(claims.get(proposalId) ?? []), where]);
  };
  criteria.forEach((criterion, index) => {
    if (!Array.isArray(criterion?.subsumes)) return;
    criterion.subsumes.forEach((id) => claim(id, `criteria[${index}].subsumes`));
  });
  dropped.forEach((entry, index) => {
    const where = `dropped[${index}]`;
    if (!entry || typeof entry !== "object") return errors.push(`${where} must be an object`);
    if (!nonempty(entry.reason)) errors.push(`${where}.reason must be a non-empty string`);
    claim(entry.proposalId, where);
    const proposal = proposals.find((candidate) => candidate.proposalId === entry.proposalId);
    if (proposal && (entry.seat !== proposal.seat || entry.title !== proposal.title)) {
      errors.push(`${where} provenance must match the proposal it drops`);
    }
  });
  for (const proposalId of validIds) {
    const locations = claims.get(proposalId) ?? [];
    if (locations.length !== 1) {
      errors.push(`${proposalId} must appear exactly once across criteria.subsumes and dropped; found ${locations.length}`);
    }
  }
  return errors.length ? { ok: false, errors } : { ok: true, value: rubric };
}

export function decideFormalRubricAttempt(
  validation: FormalRubricValidation,
  attempt: number,
  maxAttempts = 2
): FormalRubricDecision {
  const boundedMax = Math.max(1, Math.floor(maxAttempts));
  const boundedAttempt = Math.max(1, Math.floor(attempt));
  if (validation.ok) return { action: "accept", rubric: validation.value };
  const errors = "errors" in validation ? validation.errors : ["rubric validation failed"];
  if (boundedAttempt < boundedMax) {
    return {
      action: "retry",
      attempt: boundedAttempt,
      attemptsRemaining: boundedMax - boundedAttempt,
      errors,
    };
  }
  return { action: "refuse", attempt: boundedAttempt, errors };
}
