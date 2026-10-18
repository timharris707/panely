import type {
  FormalBoardRoundArtifact,
  FormalBoardSeat,
  FormalBoardSeatStatus,
  FormalBoardState,
  FormalBoardStateV1,
  FormalBoardStateV2,
  FormalBoardVerdict,
  FormalBoardVerdictV1,
  FormalBoardConvergence,
} from "../../types/advisory.ts";
import type { ResolvedFormalProfile } from "./formal-estimate.ts";
import type { DerivedEgressPolicy } from "./egress-policy.ts";
import type { PublicCliSpawnEnvelopePreview } from "../ai/spawn-envelope.ts";
import type { SourcePacket } from "./source-packet.ts";
import { validateFormalBoardVerdict } from "./verdict-schema.ts";

const PROTOCOL_VERSION = "advisory-board/formal@1" as const;
const VERDICT_SCHEMA = "advisory-board/verdict@1" as const;

export function defaultFormalBoardIsolation() {
  const updatedAt = new Date().toISOString();
  return {
    mode: "prompt-level" as const,
    filesystemIsolation: false,
    networkIsolation: false,
    cwdModeByPhase: {
      preflight: "app-working-directory" as const,
      "round-1": "app-working-directory" as const,
      "round-2": "app-working-directory" as const,
      "round-3": "app-working-directory" as const,
      synthesis: "app-working-directory" as const,
      complete: "app-working-directory" as const,
    },
    sourceMaterialScope: "source-packet" as const,
    strictMode: "unsupported-prompt-only" as const,
    unsupportedGuarantees: ["filesystem isolation", "network isolation", "process sandboxing"] as const,
    note: "Formal Board Review uses prompt-level peer-output isolation and a shared source packet. It does not claim conductor-level filesystem, network, or process isolation.",
    updatedAt,
  };
}

function normalizeLines(text: string, matcher: RegExp, maxItems = 8) {
  return text
    .split("\n")
    .map((line) => line.replace(/^[-*\d.)\s]+/, "").trim())
    .filter((line) => line && matcher.test(line))
    .slice(0, maxItems);
}

function summarize(value: string, maxLength = 900) {
  const text = value.replace(/\s+/g, " ").trim();
  return text.length > maxLength ? `${text.slice(0, maxLength).trim()}...` : text;
}

function parseExplicitVerdict(text: string): FormalBoardVerdict["verdict"] {
  const verdictSection = text.match(/(?:^|\n)##\s*Verdict\s*\n([\s\S]*?)(?=\n##\s+|$)/i)?.[1] ?? text.slice(0, 500);
  const firstVerdict = verdictSection.match(/\b(SHIP|CAUTION|BLOCK)\b/i)?.[1]?.toLowerCase();
  return firstVerdict === "ship" || firstVerdict === "caution" || firstVerdict === "block"
    ? firstVerdict
    : "caution";
}

function parseConfidence(text: string): FormalBoardVerdict["confidence"] {
  const confidence = text.match(/\bconfidence\s*[:\-]\s*(low|medium|high)\b/i)?.[1]?.toLowerCase();
  if (confidence === "low" || confidence === "medium" || confidence === "high") return confidence;
  if (/could not verify|unknown|unclear|missing|failed|degraded/i.test(text)) return "low";
  if (/evidence-backed|verified|source|hash|observed/i.test(text)) return "high";
  return "medium";
}

function sectionLines(text: string, heading: RegExp, maxItems = 8) {
  const match = text.match(heading);
  if (!match?.index && match?.index !== 0) return [];
  const start = match.index + match[0].length;
  const rest = text.slice(start);
  const section = rest.split(/\n##\s+/)[0] || "";
  return section
    .split("\n")
    .map((line) => line.replace(/^[-*\d.)\s]+/, "").trim())
    .filter(Boolean)
    .slice(0, maxItems);
}

function buildBlockers(text: string) {
  const lines = normalizeLines(text, /blocker|must|risk|failure|unsafe|missing|cannot|should not/i, 8);
  return lines.map((line, index) => ({
    title: line.length > 70 ? `${line.slice(0, 67).trim()}...` : line || `Blocker ${index + 1}`,
    body: line,
  }));
}

function buildDissent(text: string) {
  const lines = sectionLines(text, /(?:^|\n)##\s*Minority report\s*\n/i, 8);
  return lines.map((line) => ({ who: "Board", body: line }));
}

function extractRoundVerdicts(artifacts: FormalBoardRoundArtifact[]) {
  return artifacts
    .filter((artifact) => artifact.status === "ran")
    .sort((a, b) => a.round - b.round)
    .map((artifact) => parseExplicitVerdict(artifact.text));
}

export function createFormalBoardState(input: {
  sessionId: string;
  agents: string[];
  agentRoles?: Record<string, string>;
  agentModels?: Record<string, string>;
  sourcePacket: SourcePacket;
}): FormalBoardStateV1 {
  return {
    protocol: PROTOCOL_VERSION,
    phase: "preflight",
    sourcePacketHash: input.sourcePacket.hash,
    sourcePacketPreview: input.sourcePacket.preview,
    artifactDir: `data/advisory/formal-runs/${input.sessionId}`,
    isolation: defaultFormalBoardIsolation(),
    seats: input.agents.map((agentId) => ({
      agentId,
      role: input.agentRoles?.[agentId],
      model: input.agentModels?.[agentId],
      status: "pending",
      roundsCompleted: 0,
    })),
    rounds: [],
  };
}

export function createFormalBoardStateV2(input: {
  sessionId: string;
  agents: string[];
  agentRoles?: Record<string, string>;
  agentModels?: Record<string, string>;
  sourcePacket: SourcePacket;
  profile: ResolvedFormalProfile;
  workingDirectory: string;
  acceptedEnvelopeHashes: string[];
  derivedPolicy: DerivedEgressPolicy;
  previews: Array<PublicCliSpawnEnvelopePreview & { phase: string; agentId: string; contentClass: "direct-source-or-user" | "provider-derived" }>;
}): FormalBoardStateV2 {
  return {
    protocol: "advisory-board/formal@2",
    phase: "preflight",
    sourcePacketHash: input.sourcePacket.hash,
    sourcePacketPreview: input.sourcePacket.preview,
    artifactDir: `data/advisory/formal-runs/${input.sessionId}`,
    isolation: {
      ...defaultFormalBoardIsolation(),
      mode: "temp-workdir",
      cwdModeByPhase: {
        preflight: "temporary-source-packet-directory",
        "round-1": "temporary-source-packet-directory",
        "round-2": "temporary-source-packet-directory",
        "round-3": "temporary-source-packet-directory",
        synthesis: "temporary-source-packet-directory",
        complete: "temporary-source-packet-directory",
      },
      strictMode: "partial",
      note: "Formal Board v2 uses a per-run temporary process working directory and provider read-only controls. Panely does not claim OS filesystem or network isolation.",
    },
    seats: input.agents.map((agentId) => ({ agentId, role: input.agentRoles?.[agentId], model: input.agentModels?.[agentId], status: "pending", roundsCompleted: 0 })),
    rounds: [],
    profile: { ...input.profile },
    workingDirectory: input.workingDirectory,
    rubricRequested: input.profile.rubric,
    egress: {
      acceptedEnvelopeHashes: [...input.acceptedEnvelopeHashes],
      derivedPolicy: input.derivedPolicy,
      previews: input.previews.map((preview) => ({ ...preview })),
    },
  };
}

export function countRunnableFormalSeats(state: Pick<FormalBoardState, "seats">) {
  return state.seats.filter((seat) => seat.status !== "dropped").length;
}

export function canRunFormalBoard(state: Pick<FormalBoardState, "seats">) {
  return countRunnableFormalSeats(state) >= 2;
}

export function setFormalBoardPhase<S extends FormalBoardState>(state: S, phase: FormalBoardState["phase"]): S {
  return { ...state, phase } as S;
}

export function recordFormalRoundArtifact<S extends FormalBoardState>(
  state: S,
  artifact: Omit<FormalBoardRoundArtifact, "generatedAt">
): S {
  const generatedAt = new Date().toISOString();
  const rounds = [...state.rounds, { ...artifact, generatedAt }];
  const seats = state.seats.map((seat) => {
    if (seat.agentId !== artifact.agentId) return seat;
    const roundsCompleted = artifact.status === "ran"
      ? Math.max(seat.roundsCompleted, artifact.round)
      : seat.roundsCompleted;
    return {
      ...seat,
      status: artifact.status,
      statusReason: artifact.errorKind || seat.statusReason,
      roundsCompleted,
      model: artifact.model || seat.model,
    };
  });

  return { ...state, rounds, seats } as S;
}

export function markFormalSeat<S extends FormalBoardState>(
  state: S,
  agentId: string,
  status: FormalBoardSeatStatus,
  reason?: string
): S {
  return {
    ...state,
    seats: state.seats.map((seat) =>
      seat.agentId === agentId ? { ...seat, status, statusReason: reason } : seat
    ),
  } as S;
}

export function buildFormalRoundOneSystemPrompt(input: { agentName: string; role?: string; responseInstruction: string }) {
  return `You are ${input.agentName}, serving as ${input.role || "an independent formal board reviewer"}.

You are participating in a Formal Board Review using the advisory-board/formal@1 protocol.

Round 1 is independent. You must review only the source packet and your assigned role. You must not infer or quote other reviewers because you have not seen their work.

Return:
1. Independent finding
2. Evidence-backed observations
3. Judgment calls and assumptions
4. Risks or blockers
5. What you could not verify

${input.responseInstruction}`;
}

export function buildFormalRoundOneUserPrompt(sourcePacket: SourcePacket) {
  return `Review this exact source packet independently.

Source packet SHA-256: ${sourcePacket.hash}

${sourcePacket.text}`;
}

export function buildFormalRoundTwoSystemPrompt(input: { agentName: string; role?: string; responseInstruction: string }) {
  return `You are ${input.agentName}, serving as ${input.role || "a formal board reviewer"}.

Round 2 is rebuttal. You may now read the Round 1 packet from the other reviewers, challenge weak claims, defend strong claims, and update your position.

Return:
1. What changed after reading the board
2. Strongest agreement
3. Strongest disagreement or minority concern
4. Evidence/judgment/could-not-verify split
5. Your final verdict: SHIP, CAUTION, or BLOCK

${input.responseInstruction}`;
}

export function buildFormalRoundTwoUserPrompt(input: { topic: string; sourcePacketHash: string; roundOneArtifacts: FormalBoardRoundArtifact[] }) {
  const boardPacket = input.roundOneArtifacts
    .filter((artifact) => artifact.status === "ran")
    .map((artifact) => `## ${artifact.agentId}\n${artifact.text}`)
    .join("\n\n---\n\n");

  return `Topic: ${input.topic}

Source packet SHA-256: ${input.sourcePacketHash}

Round 1 board packet:

${boardPacket || "No successful Round 1 outputs were recorded."}`;
}

export function buildFormalRoundThreeSystemPrompt(input: { agentName: string; role?: string; responseInstruction: string }) {
  return `You are ${input.agentName}, serving as ${input.role || "a formal board reviewer"}.

Round 3 is convergence. You may read the source summary and the prior board packets, but you must preserve meaningful dissent instead of forcing agreement.

Return:
1. Final position after convergence
2. Where you changed your mind, if anywhere
3. Any dissent you still preserve
4. Evidence/judgment/could-not-verify split
5. Your final verdict: SHIP, CAUTION, or BLOCK

${input.responseInstruction}`;
}

export function buildFormalRoundThreeUserPrompt(input: {
  topic: string;
  sourcePacketHash: string;
  artifacts: FormalBoardRoundArtifact[];
}) {
  const boardPacket = input.artifacts
    .filter((artifact) => artifact.status === "ran" && (artifact.round === 1 || artifact.round === 2))
    .map((artifact) => `## Round ${artifact.round}: ${artifact.agentId}\n${artifact.text}`)
    .join("\n\n---\n\n");

  return `Topic: ${input.topic}

Source packet SHA-256: ${input.sourcePacketHash}

Prior board packet:

${boardPacket || "No successful prior outputs were recorded."}`;
}

export function sameSeatContinuityForRounds(state: FormalBoardState, rounds: Array<1 | 2 | 3>) {
  if (!rounds.length) return [];
  const seatSets = rounds.map((round) =>
    new Set(state.rounds.filter((artifact) => artifact.round === round && artifact.status === "ran").map((artifact) => artifact.agentId))
  );
  return Array.from(seatSets[0]).filter((agentId) => seatSets.every((seatSet) => seatSet.has(agentId))).sort();
}

export function shouldRunFormalRoundThree(state: FormalBoardState, convergence: FormalBoardConvergence = "auto") {
  if (convergence === "off") return { run: false, reason: "Round 3 convergence is off." };
  const continuity = sameSeatContinuityForRounds(state, [1, 2]);
  if (continuity.length < 2) return { run: false, reason: "Round 3 requires at least two same-seat reviewers through Round 2." };
  if (convergence === "always") return { run: true, reason: "Round 3 convergence is set to always." };

  const roundTwo = state.rounds.filter((artifact) => artifact.round === 2 && artifact.status === "ran" && continuity.includes(artifact.agentId));
  const verdicts = roundTwo.map((artifact) => parseExplicitVerdict(artifact.text));
  const confidences = roundTwo.map((artifact) => parseConfidence(artifact.text));
  const uniqueVerdicts = new Set(verdicts);
  const hasLowConfidence = confidences.includes("low");
  const hasExplicitDissent = roundTwo.some((artifact) => /dissent|minority|disagree|push back|concern|not convinced/i.test(artifact.text));
  const hasBlockCautionSplit = verdicts.includes("block") && verdicts.includes("caution");
  const hasNonUnanimousVerdicts = uniqueVerdicts.size > 1;

  if (hasLowConfidence) return { run: true, reason: "Round 3 auto-triggered by low confidence." };
  if (hasNonUnanimousVerdicts) return { run: true, reason: "Round 3 auto-triggered by non-unanimous Round 2 verdicts." };
  if (hasExplicitDissent) return { run: true, reason: "Round 3 auto-triggered by explicit dissent." };
  if (hasBlockCautionSplit) return { run: true, reason: "Round 3 auto-triggered by block/caution split." };
  return { run: false, reason: "Round 3 auto did not find disagreement, low confidence, or explicit dissent." };
}

export function buildFormalSynthesisPrompt(input: { topic: string; sourcePacketHash: string; artifacts: FormalBoardRoundArtifact[]; seats: FormalBoardSeat[] }) {
  const outputs = input.artifacts
    .map((artifact) => `## Round ${artifact.round}: ${artifact.agentId} (${artifact.status})\n${artifact.text}`)
    .join("\n\n---\n\n");
  const seatStatus = input.seats
    .map((seat) => `- ${seat.agentId}: ${seat.status}${seat.statusReason ? ` (${seat.statusReason})` : ""}`)
    .join("\n");

  return `Create the final Formal Board Review synthesis.

Topic: ${input.topic}
Source packet SHA-256: ${input.sourcePacketHash}

Seat status:
${seatStatus}

Board outputs:
${outputs}

Return concise markdown with these exact headings:
## Verdict
Use SHIP, CAUTION, or BLOCK and one paragraph.

## Evidence-backed
Bullets only.

## Judgment calls
Bullets only.

## Could not verify
Bullets only.

## Minority report
Bullets only. Include meaningful dissent even if the majority agrees.

## Next actions
Bullets only.`;
}

export function buildFormalVerdict(input: {
  topic: string;
  synthesisText: string;
  state: FormalBoardState;
  title?: string;
  date?: string;
  synthesisNeutrality?: FormalBoardVerdict["synthesisNeutrality"];
  synthesisProducer?: string;
}): FormalBoardVerdictV1 {
  const text = input.synthesisText;
  const verdict = parseExplicitVerdict(text);
  const confidence = parseConfidence(text);
  const droppedSeats = input.state.seats
    .filter((seat) => seat.status === "dropped")
    .map((seat) => ({ agentId: seat.agentId, reason: seat.statusReason }));
  const degradedSeats = input.state.seats
    .filter((seat) => seat.status === "degraded")
    .map((seat) => ({ agentId: seat.agentId, reason: seat.statusReason }));
  const roundThreeRan = input.state.rounds.some((artifact) => artifact.round === 3 && artifact.status === "ran");
  const sameSeatContinuity = sameSeatContinuityForRounds(input.state, roundThreeRan ? [1, 2, 3] : [1, 2]);
  const valid = sameSeatContinuity.length >= 2;
  const roundsRun = Math.max(1, ...input.state.rounds.map((artifact) => artifact.round));
  const board = input.state.seats.map((seat) => {
    const seatArtifacts = input.state.rounds.filter((artifact) => artifact.agentId === seat.agentId);
    const roundVerdicts = extractRoundVerdicts(seatArtifacts);
    const dropped = seat.status === "dropped" || !sameSeatContinuity.includes(seat.agentId);
    return {
      seat: seat.agentId,
      model: seat.model || "unknown",
      lens: seat.role,
      round_verdicts: roundVerdicts.length ? roundVerdicts : ["caution" as const],
      dropped,
      verdictsEstimated: !roundVerdicts.length,
    };
  });
  const finalRoundVerdicts = board.filter((seat) => !seat.dropped).map((seat) => seat.round_verdicts.at(-1)).filter(Boolean);
  const unanimous = finalRoundVerdicts.length >= 2 && finalRoundVerdicts.every((item) => item === verdict);

  const rawVerdict: FormalBoardVerdictV1 = {
    schema: VERDICT_SCHEMA,
    title: input.title || input.topic.slice(0, 90),
    date: input.date || new Date().toISOString().slice(0, 10),
    verdict,
    confidence,
    unanimous,
    rounds: roundsRun,
    board,
    blockers: buildBlockers(text),
    dissent: buildDissent(text),
    open_questions: sectionLines(text, /(?:^|\n)##\s*(?:Open questions|Could not verify)\s*\n/i, 8),
    next_actions: sectionLines(text, /(?:^|\n)##\s*Next actions\s*\n/i, 8),
    summary: summarize(text),
    evidenceBacked: normalizeLines(text, /evidence|verified|shows|observed|because|source|sha|data/i),
    judgmentCalls: normalizeLines(text, /judgment|assume|likely|should|recommend|trade[- ]?off|opinion/i),
    couldntVerify: normalizeLines(text, /could not verify|couldn't verify|unknown|unclear|missing|not provided/i),
    minorityReport: normalizeLines(text, /minority|dissent|disagree|push back|concern|however/i),
    droppedSeats,
    degradedSeats,
    valid,
    validityReason: valid ? undefined : roundThreeRan
      ? "A valid Formal Board Review with Round 3 requires at least two of the same seats to complete independent Round 1, rebuttal Round 2, and convergence Round 3."
      : "A valid Formal Board Review requires at least two of the same seats to complete independent Round 1 and rebuttal Round 2.",
    sameSeatContinuity,
    synthesisNeutrality: input.synthesisNeutrality,
    synthesisProducer: input.synthesisProducer,
  };
  const schemaValidation = validateFormalBoardVerdict(rawVerdict);
  if (schemaValidation.ok) return rawVerdict;
  return {
    ...rawVerdict,
    valid: false,
    validityReason: [
      rawVerdict.validityReason,
      `Built-in verdict schema gate failed: ${schemaValidation.errors.join("; ")}`,
    ].filter(Boolean).join(" "),
  };
}
