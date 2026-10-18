import { hashFormalValue } from "./formal-delta.ts";

export type FormalLifecyclePhase =
  | "verdict-final"
  | "revision-requested"
  | "revision-produced"
  | "endorsement-open"
  | "endorsed"
  | "closed";

export type FormalLifecycleAction =
  | { kind: "request-revision" }
  | { kind: "record-revision"; revisionLineageHash: string }
  | { kind: "open-endorsement" }
  | { kind: "record-endorsement"; endorsementHash: string; boardEndorsed: boolean }
  | { kind: "close" };

export interface FormalLifecycleTransition {
  id: string;
  action: FormalLifecycleAction;
  from: FormalLifecyclePhase;
  to: FormalLifecyclePhase;
  priorHash: string;
  resultingHash: string;
  occurredAt: string;
}

export interface FormalLifecycleState {
  phase: FormalLifecyclePhase;
  rootVerdictHash: string;
  revisionLineageHash?: string;
  endorsementHash?: string;
  transitions: FormalLifecycleTransition[];
  stateHash: string;
}

export type FormalLifecycleResult =
  | { action: "applied"; state: FormalLifecycleState; transition: FormalLifecycleTransition }
  | { action: "noop"; state: FormalLifecycleState; transition: FormalLifecycleTransition }
  | { action: "refused"; state: FormalLifecycleState; reason: string };

function stateContent(state: Omit<FormalLifecycleState, "stateHash">) {
  return {
    phase: state.phase,
    rootVerdictHash: state.rootVerdictHash,
    revisionLineageHash: state.revisionLineageHash,
    endorsementHash: state.endorsementHash,
    transitions: state.transitions,
  };
}

function freezeState(state: Omit<FormalLifecycleState, "stateHash">): FormalLifecycleState {
  const transitions = Object.freeze(state.transitions.map((entry) => Object.freeze({ ...entry, action: Object.freeze({ ...entry.action }) }))) as unknown as FormalLifecycleTransition[];
  const content = { ...state, transitions };
  return Object.freeze({ ...content, stateHash: hashFormalValue(stateContent(content)) });
}

export function createFormalLifecycle(rootVerdictHash: string): FormalLifecycleState {
  if (!rootVerdictHash.trim()) throw new Error("rootVerdictHash must be non-empty");
  return freezeState({ phase: "verdict-final", rootVerdictHash: rootVerdictHash.trim(), transitions: [] });
}

function targetFor(phase: FormalLifecyclePhase, action: FormalLifecycleAction): FormalLifecyclePhase | null {
  if (phase === "verdict-final" && action.kind === "request-revision") return "revision-requested";
  if (phase === "revision-requested" && action.kind === "record-revision") return "revision-produced";
  if (phase === "revision-produced" && action.kind === "open-endorsement") return "endorsement-open";
  if (phase === "endorsement-open" && action.kind === "record-endorsement" && action.boardEndorsed) return "endorsed";
  if (["verdict-final", "revision-produced", "endorsed"].includes(phase) && action.kind === "close") return "closed";
  return null;
}

export function transitionFormalLifecycle(
  state: FormalLifecycleState,
  input: { transitionId: string; action: FormalLifecycleAction; occurredAt: string },
): FormalLifecycleResult {
  const unchanged = freezeState({ ...stateContent(state), transitions: [...state.transitions] });
  if (hashFormalValue(stateContent(state)) !== state.stateHash) {
    return { action: "refused", state: unchanged, reason: "lifecycle state integrity hash mismatch" };
  }
  if (!input.transitionId.trim()) return { action: "refused", state: unchanged, reason: "transitionId must be non-empty" };
  if (!Number.isFinite(Date.parse(input.occurredAt))) return { action: "refused", state: unchanged, reason: "occurredAt must be an ISO-compatible timestamp" };
  const prior = state.transitions.find((entry) => entry.id === input.transitionId.trim());
  if (prior) {
    return hashFormalValue(prior.action) === hashFormalValue(input.action)
      ? { action: "noop", state: unchanged, transition: prior }
      : { action: "refused", state: unchanged, reason: "transitionId was already used for a different action" };
  }
  if (input.action.kind === "record-revision" && !input.action.revisionLineageHash.trim()) {
    return { action: "refused", state: unchanged, reason: "record-revision requires a lineage hash" };
  }
  if (input.action.kind === "record-endorsement" && !input.action.endorsementHash.trim()) {
    return { action: "refused", state: unchanged, reason: "record-endorsement requires an endorsement hash" };
  }
  const target = targetFor(state.phase, input.action);
  if (!target) {
    const reason = input.action.kind === "record-endorsement" && !input.action.boardEndorsed
      ? "strict board endorsement was not achieved"
      : `cannot ${input.action.kind} from ${state.phase}`;
    return { action: "refused", state: unchanged, reason };
  }
  const nextBase = {
    ...stateContent(state),
    phase: target,
    ...(input.action.kind === "record-revision" ? { revisionLineageHash: input.action.revisionLineageHash } : {}),
    ...(input.action.kind === "record-endorsement" ? { endorsementHash: input.action.endorsementHash } : {}),
  };
  const resultContentHash = hashFormalValue({ ...nextBase, transitions: undefined });
  const transition: FormalLifecycleTransition = Object.freeze({
    id: input.transitionId.trim(),
    action: Object.freeze({ ...input.action }),
    from: state.phase,
    to: target,
    priorHash: state.stateHash,
    resultingHash: resultContentHash,
    occurredAt: new Date(input.occurredAt).toISOString(),
  });
  const next = freezeState({ ...nextBase, transitions: [...state.transitions, transition] });
  return { action: "applied", state: next, transition };
}

