import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { AdvisorySessionRecord } from "../advisory-session-store.ts";
import { getAdvisorySession, saveAdvisorySession } from "../advisory-session-store.ts";
import {
  commitAdvisoryOperation,
  reserveAdvisoryOperation,
  stageAdvisoryOperation,
} from "./advisory-operation-journal.ts";
import { appendFormalAddendum, type FormalAddendumRecord } from "./formal-addenda.ts";
import {
  foldFormalAmendments,
  mintFormalAmendment,
  type FormalAmendableVerdict,
  type FormalAmendmentOperation,
  type FormalAmendmentRecord,
} from "./formal-amendments.ts";
import { buildFormalChangeMap, type FormalChangeInput, type FormalChangeRecord } from "./formal-changes.ts";
import { hashFormalValue, mintFormalRevisionLineage, type FormalRevisionLineage } from "./formal-delta.ts";
import { buildFormalEndorsement, type FormalEndorsementResponse, type FormalEndorsementSeat } from "./formal-endorsement.ts";
import { createFormalLifecycle, type FormalLifecycleState } from "./formal-lifecycle.ts";
import { buildFormalCodePatch, buildFormalProseRedline } from "./formal-redline.ts";
import { resolveFormalProfile } from "./formal-estimate.ts";
import { formalV2WorkingDirectory } from "./formal-board-v2.ts";

export const FORMAL_LIFECYCLE_SCHEMA = "panely/decision-lifecycle@1" as const;

type FormalStateLike = Record<string, unknown> & { protocol?: unknown; verdict?: unknown };

export interface FormalFixedCopyRecord {
  id: string;
  createdAt: string;
  draftHash: string;
  changes: FormalChangeRecord[];
  presentation: ReturnType<typeof buildFormalProseRedline> | ReturnType<typeof buildFormalCodePatch>;
  artifactNames: string[];
  recordHash: string;
}

export interface PersistedFormalLifecycle {
  schema: typeof FORMAL_LIFECYCLE_SCHEMA;
  rootVerdictHash: string;
  state: FormalLifecycleState;
  parent?: { sessionId: string; verdictHash: string; sourcePacketHash: string };
  revisions: Array<{ childSessionId: string; lineage: FormalRevisionLineage; createdAt: string }>;
  addenda: FormalAddendumRecord[];
  amendments: FormalAmendmentRecord[];
  fixedCopies: FormalFixedCopyRecord[];
  endorsements: Array<{ id: string; fixedCopyId: string; result: ReturnType<typeof buildFormalEndorsement>; createdAt: string; recordHash: string }>;
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function formalState(session: AdvisorySessionRecord): FormalStateLike {
  const state = record(session.formalBoard);
  if (!state || (state.protocol !== "advisory-board/formal@1" && state.protocol !== "advisory-board/formal@2")) {
    throw new Error("Lifecycle operations require a known Formal Board session.");
  }
  return state as FormalStateLike;
}

function verdictHash(session: AdvisorySessionRecord) {
  const verdict = formalState(session).verdict;
  if (!record(verdict)) throw new Error("Lifecycle operations require a completed canonical verdict.");
  return hashFormalValue(verdict);
}

function existingLifecycle(session: AdvisorySessionRecord): PersistedFormalLifecycle {
  const existing = record(session.formalLifecycle);
  if (existing?.schema === FORMAL_LIFECYCLE_SCHEMA) return structuredClone(existing) as unknown as PersistedFormalLifecycle;
  const rootVerdictHash = verdictHash(session);
  return {
    schema: FORMAL_LIFECYCLE_SCHEMA,
    rootVerdictHash,
    state: createFormalLifecycle(rootVerdictHash),
    revisions: [], addenda: [], amendments: [], fixedCopies: [], endorsements: [],
  };
}

function requireV2(session: AdvisorySessionRecord) {
  if (formalState(session).protocol !== "advisory-board/formal@2") {
    throw new Error("This lifecycle action is unavailable on a v1 parent. Create an explicit v2 revision child first.");
  }
}

function expectedRevision(session: AdvisorySessionRecord) {
  if (!Number.isInteger(session.revision)) throw new Error("Session has no durable revision.");
  return session.revision as number;
}

function runOperation<T>(input: {
  session: AdvisorySessionRecord;
  key: string;
  kind: string;
  apply: (lifecycle: PersistedFormalLifecycle) => T;
}) {
  const owner = `lifecycle-${process.pid}-${randomUUID()}`;
  const operation = reserveAdvisoryOperation({
    idempotencyKey: input.key,
    sessionId: input.session.id,
    kind: input.kind,
    expectedRevision: expectedRevision(input.session),
    recoveryOwner: owner,
  });
  if (operation.status === "committed") {
    const current = getAdvisorySession(input.session.id);
    if (!current) throw new Error("Committed lifecycle session no longer exists.");
    return { replayed: true, session: current, result: undefined as T | undefined };
  }
  let result: T | undefined;
  commitAdvisoryOperation(input.key, owner, (draft) => {
    const lifecycle = existingLifecycle(draft);
    result = input.apply(lifecycle);
    draft.formalLifecycle = lifecycle;
  });
  const current = getAdvisorySession(input.session.id);
  if (!current) throw new Error("Lifecycle session disappeared after commit.");
  return { replayed: false, session: current, result };
}

function safeSessionSegment(sessionId: string) {
  const safe = sessionId.replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  if (!safe) throw new Error("Invalid session ID for artifact root.");
  return safe.slice(0, 120);
}

export function formalLifecycleArtifactRoot(sessionId: string) {
  return path.join(process.cwd(), "data", "advisory", "formal-runs", safeSessionSegment(sessionId), "lifecycle");
}

function atomicWrite(filePath: string, content: string) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const staged = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  fs.writeFileSync(staged, content, { encoding: "utf8", mode: 0o600 });
  fs.renameSync(staged, filePath);
}

function v2ChildState(parent: FormalStateLike, childId: string) {
  if (parent.protocol === "advisory-board/formal@2") {
    return { ...structuredClone(parent), phase: "preflight", verdict: undefined, rounds: [], workingDirectory: formalV2WorkingDirectory(childId) };
  }
  return {
    ...structuredClone(parent),
    protocol: "advisory-board/formal@2",
    phase: "preflight",
    verdict: undefined,
    rounds: [],
    profile: resolveFormalProfile({ profile: "standard" }),
    workingDirectory: formalV2WorkingDirectory(childId),
    rubricRequested: true,
    egress: { acceptedEnvelopeHashes: [], derivedPolicy: { schema: "panely/derived-egress-policy@1", accepted: false, phases: [] }, previews: [] },
  };
}

export function createFormalRevisionChild(input: {
  parent: AdvisorySessionRecord;
  idempotencyKey: string;
  upgradeV1?: boolean;
  reason: string;
}) {
  const parentFormal = formalState(input.parent);
  if (parentFormal.protocol === "advisory-board/formal@1" && input.upgradeV1 !== true) {
    throw new Error("A v1 parent requires explicit upgradeV1=true to create a v2 lifecycle child.");
  }
  if (!input.reason.trim()) throw new Error("Revision reason is required.");
  const childId = `session-revision-${hashFormalValue({ parent: input.parent.id, key: input.idempotencyKey }).slice(0, 20)}`;
  const parentVerdictHash = verdictHash(input.parent);
  const sourcePacketHash = String(parentFormal.sourcePacketHash || "");
  if (!sourcePacketHash) throw new Error("Parent source packet hash is missing.");
  const lineage = mintFormalRevisionLineage({
    revisionId: childId,
    content: { parentVerdictHash, sourcePacketHash, reason: input.reason.trim() },
  });
  let child = getAdvisorySession(childId);
  if (!child) {
    const now = new Date().toISOString();
    child = saveAdvisorySession({
      ...structuredClone(input.parent),
      id: childId,
      title: `${String(input.parent.title || input.parent.topic)} — revision`,
      status: "active",
      createdAt: now,
      completedAt: undefined,
      outcome: undefined,
      events: [],
      formalBoard: v2ChildState(parentFormal, childId),
      forkedFrom: input.parent.id,
      formalLifecycle: {
        ...existingLifecycle(input.parent),
        parent: { sessionId: input.parent.id, verdictHash: parentVerdictHash, sourcePacketHash },
        revisions: [], addenda: [], amendments: [], fixedCopies: [], endorsements: [],
      },
      revision: undefined,
    })!;
  }
  const operation = runOperation({
    session: input.parent,
    key: input.idempotencyKey,
    kind: "formal-lifecycle-revision",
    apply(lifecycle) {
      if (!lifecycle.revisions.some((entry) => entry.childSessionId === childId)) {
        lifecycle.revisions.push({ childSessionId: childId, lineage, createdAt: new Date().toISOString() });
      }
      return childId;
    },
  });
  return { ...operation, child, lineage };
}

export function appendFormalLifecycleAddendum(input: { session: AdvisorySessionRecord; idempotencyKey: string; body: string; actor: string }) {
  requireV2(input.session);
  return runOperation({ session: input.session, key: input.idempotencyKey, kind: "formal-lifecycle-addendum", apply(lifecycle) {
    const appended = appendFormalAddendum(lifecycle.addenda, { idempotencyKey: input.idempotencyKey, parentVerdictHash: lifecycle.rootVerdictHash, actor: input.actor, body: input.body, createdAt: new Date().toISOString() });
    if (appended.action === "refused") throw new Error(appended.reason);
    lifecycle.addenda = appended.records;
    return appended.record;
  } });
}

function amendableVerdict(session: AdvisorySessionRecord): FormalAmendableVerdict {
  const verdict = record(formalState(session).verdict)!;
  const confidence = verdict.confidence;
  if (confidence !== "low" && confidence !== "medium" && confidence !== "high") throw new Error("Canonical verdict confidence is invalid.");
  const findings = Array.isArray(verdict.findings) ? verdict.findings.map((item) => {
    const value = record(item);
    if (!value || typeof value.id !== "string" || typeof value.title !== "string" || !["critical", "high", "medium", "low", "info"].includes(String(value.severity))) throw new Error("Canonical typed finding is invalid.");
    return { id: value.id, title: value.title, severity: value.severity as FormalAmendableVerdict["findings"][number]["severity"] };
  }) : [];
  return { confidence, caveats: Array.isArray(verdict.couldntVerify) ? verdict.couldntVerify.filter((v): v is string => typeof v === "string") : [], findings };
}

export function appendFormalLifecycleAmendment(input: { session: AdvisorySessionRecord; idempotencyKey: string; actorId: string; reason: string; expectedPriorHash: string; operation: FormalAmendmentOperation }) {
  requireV2(input.session);
  return runOperation({ session: input.session, key: input.idempotencyKey, kind: "formal-lifecycle-amendment", apply(lifecycle) {
    const base = amendableVerdict(input.session);
    const folded = foldFormalAmendments(base, lifecycle.amendments);
    if (!folded.ok) throw new Error(folded.reason);
    const minted = mintFormalAmendment({ verdict: folded.verdict, existingRecords: lifecycle.amendments, actor: { kind: "local-user", id: input.actorId }, reason: input.reason, expectedPriorHash: input.expectedPriorHash, operation: input.operation });
    if (minted.action === "refused") throw new Error(minted.reason);
    lifecycle.amendments.push(minted.record);
    return minted;
  } });
}

export function generateFormalFixedCopy(input: { session: AdvisorySessionRecord; idempotencyKey: string; before: string; after: string; kind: "prose" | "code"; target: string; edits: FormalChangeInput[]; unresolvedConflictIds?: string[] }) {
  requireV2(input.session);
  const verdict = record(formalState(input.session).verdict)!;
  const findingIds = Array.isArray(verdict.findings) ? verdict.findings.map((finding) => String(record(finding)?.id || "")).filter(Boolean) : [];
  const changeMap = buildFormalChangeMap({ edits: input.edits, knownFindingIds: findingIds, knownUnresolvedConflictIds: input.unresolvedConflictIds ?? [] });
  if (!changeMap.ok) throw new Error(changeMap.errors.join("; "));
  const presentation = input.kind === "code"
    ? buildFormalCodePatch({ before: input.before, after: input.after, oldPath: input.target })
    : buildFormalProseRedline(input.before, input.after);
  const lifecycle = existingLifecycle(input.session);
  const number = lifecycle.fixedCopies.length + 1;
  const stem = `fixed-copy-${String(number).padStart(4, "0")}`;
  const bundle = JSON.stringify({ revisedDraft: input.after, changes: changeMap.changes, presentation }, null, 2);
  const contentHash = hashFormalValue(bundle);
  const owner = `lifecycle-${process.pid}-${randomUUID()}`;
  const reserved = reserveAdvisoryOperation({ idempotencyKey: input.idempotencyKey, sessionId: input.session.id, kind: "formal-lifecycle-fixed-copy", expectedRevision: expectedRevision(input.session), recoveryOwner: owner });
  if (reserved.status === "committed") return { replayed: true, session: getAdvisorySession(input.session.id), result: undefined };
  stageAdvisoryOperation({ idempotencyKey: input.idempotencyKey, recoveryOwner: owner, artifactName: `${stem}.json`, contentHash });
  let result: FormalFixedCopyRecord | undefined;
  commitAdvisoryOperation(input.idempotencyKey, owner, (draft) => {
    const current = existingLifecycle(draft);
    const base = { id: stem, createdAt: new Date().toISOString(), draftHash: hashFormalValue(input.after), changes: changeMap.changes, presentation, artifactNames: [`${stem}.json`, `${stem}.${input.kind === "code" ? "patch" : "md"}`] };
    result = { ...base, recordHash: hashFormalValue(base) };
    current.fixedCopies.push(result);
    draft.formalLifecycle = current;
  });
  const root = formalLifecycleArtifactRoot(input.session.id);
  atomicWrite(path.join(root, `${stem}.json`), bundle);
  atomicWrite(path.join(root, `${stem}.${input.kind === "code" ? "patch" : "md"}`), input.kind === "code" ? (presentation as ReturnType<typeof buildFormalCodePatch>).patch : input.after);
  return { replayed: false, session: getAdvisorySession(input.session.id), result };
}

export function recordFormalLifecycleEndorsement(input: { session: AdvisorySessionRecord; idempotencyKey: string; fixedCopyId: string; seats: FormalEndorsementSeat[]; responses: FormalEndorsementResponse[] }) {
  requireV2(input.session);
  return runOperation({ session: input.session, key: input.idempotencyKey, kind: "formal-lifecycle-endorsement", apply(lifecycle) {
    const fixed = lifecycle.fixedCopies.find((copy) => copy.id === input.fixedCopyId);
    if (!fixed) throw new Error("Unknown fixed copy.");
    const result = buildFormalEndorsement({ changeIds: fixed.changes.map((change) => change.id), seats: input.seats, responses: input.responses });
    if (!result.ok) throw new Error(result.errors.join("; "));
    const base = { id: `endorsement-${String(lifecycle.endorsements.length + 1).padStart(4, "0")}`, fixedCopyId: fixed.id, result, createdAt: new Date().toISOString() };
    const record = { ...base, recordHash: hashFormalValue(base) };
    lifecycle.endorsements.push(record);
    return record;
  } });
}
