import path from "node:path";
import { buildAdvisoryAgentPrompt } from "../advisory-agent.ts";
import { buildLocalCliSpawnEnvelope } from "../ai/router.ts";
import { getProviderModelById } from "../ai/providers.ts";
import { publicSpawnEnvelopePreview, type CliSpawnEnvelope } from "../ai/spawn-envelope.ts";
import type { FormalBoardRoundArtifact, FormalBoardStateV2 } from "../../types/advisory.ts";
import { evaluateEgressConsent, type AdvisoryEgressPhase } from "./egress-policy.ts";
import { assessFormalConvergence } from "./formal-convergence.ts";
import { analyzeFormalEcho } from "./formal-echo.ts";
import { estimateFormalRun, type FormalEstimateCatalog } from "./formal-estimate.ts";
import {
  buildFormalRubric,
  mintFormalRubricProposals,
  type FormalRubricCriterionInput,
  type FormalRubricDroppedInput,
  type FormalRubricProposalInput,
} from "./formal-rubric.ts";
import { buildFormalScorecard } from "./formal-scorecard.ts";
import { parseFormalSignals } from "./formal-signals.ts";
import type { SourcePacket } from "./source-packet.ts";

export const FORMAL_V2_PREVIEW_SCHEMA = "panely/formal-egress-preview@1" as const;

function safeName(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64) || "seat";
}

export function formalV2WorkingDirectory(sessionId: string) {
  return path.join(process.env.TMPDIR || "/tmp", `panely-formal-${safeName(sessionId)}`);
}

export function formalV2OutputFile(workingDirectory: string, phase: string, agentId: string) {
  return path.join(workingDirectory, `.codex-${safeName(phase)}-${safeName(agentId)}.txt`);
}

function rubricText(state: Pick<FormalBoardStateV2, "rubric">) {
  if (!state.rubric) return "";
  return `\n\nUse this agreed rubric:\n${state.rubric.criteria.map((criterion) =>
    `- ${criterion.id} (${criterion.weight}%): ${criterion.title} — ${criterion.description}`
  ).join("\n")}`;
}

export function formalV2MachineContract(state: Pick<FormalBoardStateV2, "rubric">) {
  const scores = state.rubric?.criteria.map((criterion) => `SCORE ${criterion.id}: <1-5>`).join("\n") || "";
  return `\n\nFinish with unquoted machine lines exactly in this vocabulary:\nVERDICT: <SHIP|CAUTION|BLOCK>\nCONFIDENCE: <LOW|MEDIUM|HIGH>\nBASIS: <INDEPENDENT|EVIDENCE|DEFERENCE>${scores ? `\n${scores}` : ""}\nRUBRIC-NOTE: <optional concise objection or qualification>`;
}

export function buildFormalV2RoundOnePrompts(input: {
  agentId: string;
  role?: string;
  responseInstruction: string;
  sourcePacket: SourcePacket;
  state: Pick<FormalBoardStateV2, "rubric">;
}) {
  return {
    systemPrompt: `You are ${input.agentId}, serving as ${input.role || "an independent formal board reviewer"}.\n\nYou are participating in advisory-board/formal@2. Round 1 is independent: use only the accepted source packet and assigned lens.\n\nReturn findings, evidence, judgment, risks, and what could not be verified.\n\n${input.responseInstruction}${rubricText(input.state)}${formalV2MachineContract(input.state)}`,
    userPrompt: `Review this exact accepted source packet independently.\n\nSource packet SHA-256: ${input.sourcePacket.hash}\n\n${input.sourcePacket.text}`,
  };
}

export function buildFormalV2RubricProposalPrompts(input: { agentId: string; role?: string; sourcePacket: SourcePacket }) {
  return {
    systemPrompt: `You are ${input.agentId}, serving as ${input.role || "an independent formal board reviewer"}. Propose exactly one measurable criterion for advisory-board/formal@2. Return JSON only: {"title":"...","description":"...","weight":25}. Weight must be a positive integer suggestion.`,
    userPrompt: `Propose a criterion for reviewing this exact accepted source packet.\n\nSource packet SHA-256: ${input.sourcePacket.hash}\n\n${input.sourcePacket.text}`,
  };
}

export function buildFormalV2RubricChairPrompts(input: { proposals: ReturnType<typeof mintFormalRubricProposals>; errors?: string[] }) {
  return {
    systemPrompt: "You are the neutral rubric chair. Merge every proposal exactly once. Return JSON only with title, criteria (title, description, positive integer weight, subsumes proposal IDs), and dropped (proposalId, reason). Criterion weights must sum to exactly 100.",
    userPrompt: `Merge these conductor-minted proposals without adding source facts:\n${JSON.stringify(input.proposals, null, 2)}${input.errors?.length ? `\n\nCorrect these validation errors:\n${input.errors.join("\n")}` : ""}`,
  };
}

function parseJsonObject(text: string) {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const value = JSON.parse(trimmed) as Record<string, unknown>;
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("response must be one JSON object");
  return value;
}

export function parseFormalRubricProposal(text: string, seat: string): FormalRubricProposalInput {
  const value = parseJsonObject(text);
  if (typeof value.title !== "string" || !value.title.trim()) throw new Error("proposal title is required");
  if (typeof value.description !== "string" || !value.description.trim()) throw new Error("proposal description is required");
  if (!Number.isInteger(value.weight) || Number(value.weight) <= 0) throw new Error("proposal weight must be a positive integer");
  return { seat, title: value.title.trim(), description: value.description.trim(), weight: Number(value.weight) };
}

export function parseFormalRubricChair(text: string, proposals: ReturnType<typeof mintFormalRubricProposals>) {
  const value = parseJsonObject(text);
  const validation = buildFormalRubric({
    title: typeof value.title === "string" ? value.title : "Formal Board rubric",
    chairSeat: "formal-rubric-chair",
    proposals,
    criteria: Array.isArray(value.criteria) ? value.criteria as FormalRubricCriterionInput[] : [],
    dropped: Array.isArray(value.dropped) ? value.dropped as FormalRubricDroppedInput[] : [],
  });
  return validation;
}

export interface FormalDirectPreviewInput {
  sessionId: string;
  sourcePacket: SourcePacket;
  agents: string[];
  roles: Record<string, string | undefined>;
  modelIds: Record<string, string>;
  responseInstruction: string;
  rubricRequested: boolean;
  workingDirectory?: string;
}

export function buildFormalDirectEgressPreview(input: FormalDirectPreviewInput) {
  const workingDirectory = input.workingDirectory || formalV2WorkingDirectory(input.sessionId);
  const previews: Array<ReturnType<typeof publicSpawnEnvelopePreview> & { phase: "rubric" | "round-1"; agentId: string; contentClass: "direct-source-or-user" }> = [];
  for (const agentId of input.agents) {
    const modelId = input.modelIds[agentId];
    const config = getProviderModelById(modelId);
    if (!config.localCli) throw new Error(`Model ${modelId} has no local CLI.`);
    // Rubric-enabled runs need a second exact preview after the chair has minted
    // the final rubric because that rubric is injected into the Round 1 system
    // prompt. Previewing a placeholder would make the consent hash dishonest.
    const promptSets = input.rubricRequested
      ? [{ phase: "rubric" as const, ...buildFormalV2RubricProposalPrompts({ agentId, role: input.roles[agentId], sourcePacket: input.sourcePacket }) }]
      : [{ phase: "round-1" as const, ...buildFormalV2RoundOnePrompts({ agentId, role: input.roles[agentId], responseInstruction: input.responseInstruction, sourcePacket: input.sourcePacket, state: {} }) }];
    for (const prompts of promptSets) {
      const envelope = buildLocalCliSpawnEnvelope({
        prompt: buildAdvisoryAgentPrompt(agentId, prompts.userPrompt),
        systemPrompt: prompts.systemPrompt,
        modelId,
        workingDirectory,
        outputFile: formalV2OutputFile(workingDirectory, prompts.phase, agentId),
      }, config.localCli, config.model, { outputFile: formalV2OutputFile(workingDirectory, prompts.phase, agentId) });
      previews.push({ ...publicSpawnEnvelopePreview(envelope), phase: prompts.phase, agentId, contentClass: "direct-source-or-user" });
    }
  }
  return { schema: FORMAL_V2_PREVIEW_SCHEMA, sessionId: input.sessionId, workingDirectory, previews };
}

export function buildFormalRoundOneEgressPreview(input: Omit<FormalDirectPreviewInput, "rubricRequested"> & { state: Pick<FormalBoardStateV2, "rubric"> }) {
  const workingDirectory = input.workingDirectory || formalV2WorkingDirectory(input.sessionId);
  const previews = input.agents.map((agentId) => {
    const modelId = input.modelIds[agentId];
    const config = getProviderModelById(modelId);
    if (!config.localCli) throw new Error(`Model ${modelId} has no local CLI.`);
    const prompts = buildFormalV2RoundOnePrompts({ agentId, role: input.roles[agentId], responseInstruction: input.responseInstruction, sourcePacket: input.sourcePacket, state: input.state });
    const outputFile = formalV2OutputFile(workingDirectory, "round-1", agentId);
    const envelope = buildLocalCliSpawnEnvelope({ prompt: buildAdvisoryAgentPrompt(agentId, prompts.userPrompt), systemPrompt: prompts.systemPrompt, modelId, workingDirectory, outputFile }, config.localCli, config.model, { outputFile });
    return { ...publicSpawnEnvelopePreview(envelope), phase: "round-1" as const, agentId, contentClass: "direct-source-or-user" as const };
  });
  return { schema: FORMAL_V2_PREVIEW_SCHEMA, sessionId: input.sessionId, workingDirectory, previews };
}

export function guardFormalV2Envelope(input: {
  state: FormalBoardStateV2;
  envelope: CliSpawnEnvelope;
  phase: AdvisoryEgressPhase;
  agentId: string;
  contentClass: "direct-source-or-user" | "provider-derived";
}) {
  const decision = evaluateEgressConsent({ envelope: input.envelope, phase: input.phase, contentClass: input.contentClass, consent: {
    acceptedEnvelopeHashes: input.state.egress.acceptedEnvelopeHashes,
    derivedPolicy: input.state.egress.derivedPolicy,
  } });
  if (!decision.allowed) throw new Error(`Formal Board egress refused: ${decision.message}`);
  return { ...publicSpawnEnvelopePreview(input.envelope), phase: input.phase, agentId: input.agentId, contentClass: input.contentClass };
}

export function computeFormalV2Quality(state: FormalBoardStateV2) {
  const criterionIds = state.rubric?.criteria.map((criterion) => criterion.id) ?? [];
  const successful = state.rounds.filter((artifact) => artifact.status === "ran").map((artifact) => ({
    ...artifact,
    signals: artifact.signals ?? parseFormalSignals(artifact.text, criterionIds),
  }));
  const scorecard = state.rubric ? buildFormalScorecard(
    state.rubric.criteria.map(({ id, title, weight }) => ({ id, title, weight })),
    successful.map((artifact) => ({ seat: artifact.agentId, round: artifact.round, scores: artifact.signals.scores, verdict: artifact.signals.verdict, rubricNote: artifact.signals.rubricNote }))
  ) : undefined;
  const r1 = new Map(successful.filter((artifact) => artifact.round === 1).map((artifact) => [artifact.agentId, artifact.signals]));
  const r2 = successful.filter((artifact) => artifact.round === 2 && r1.has(artifact.agentId));
  const verdictShifts = r2.filter((artifact) => r1.get(artifact.agentId)?.verdict !== artifact.signals.verdict).length;
  const confidenceShifts = r2.filter((artifact) => r1.get(artifact.agentId)?.confidence !== artifact.signals.confidence).length;
  const newCitations = r2.reduce((sum, artifact) => {
    const before = new Set(r1.get(artifact.agentId)?.citations ?? []);
    return sum + artifact.signals.citations.filter((citation) => !before.has(citation)).length;
  }, 0);
  const convergenceDecision = assessFormalConvergence({
    mode: state.profile.convergence,
    completedRounds: 2,
    maxRounds: state.profile.maximumRounds,
    signals: { verdictShifts, confidenceShifts, newCitations, dissentShifts: 0, scoreMovement: scorecard?.movement },
  });
  const finalRound = successful.some((artifact) => artifact.round === 3) ? 3 : 2;
  const echo = analyzeFormalEcho(
    successful.filter((artifact) => artifact.round === finalRound - 1).map(toEchoSeat),
    successful.filter((artifact) => artifact.round === finalRound).map(toEchoSeat),
  );
  return { rounds: successful as Array<FormalBoardRoundArtifact & { signals: NonNullable<FormalBoardRoundArtifact["signals"]> }>, scorecard, convergenceDecision, echo };
}

function toEchoSeat(artifact: FormalBoardRoundArtifact & { signals: NonNullable<FormalBoardRoundArtifact["signals"]> }) {
  return { seat: artifact.agentId, usable: true, provider: artifact.model?.split(":")[0] || null, verdict: artifact.signals.verdict, basis: artifact.signals.basis, citations: artifact.signals.citations };
}

export function buildFormalV2Estimate(state: FormalBoardStateV2) {
  const entries = state.seats.map((seat) => ({ provider: seat.model?.split(":")[0] || "unknown", selector: seat.model || "unknown", effectiveFrom: "2026-01-01", reviewAfter: "2027-01-01", pricingBasis: "subscription-unpriced" as const, secondsPerInvocation: { low: 15, high: 300 } }));
  const catalog: FormalEstimateCatalog = { schema: "panely/formal-estimate-catalog@1", version: "2026-07-17", entries };
  const invocations = state.profile.minimumRounds + (state.rubricRequested ? 1 : 0);
  return estimateFormalRun(catalog, entries.map((entry) => ({ provider: entry.provider, selector: entry.selector, invocations })));
}
