import { hashFormalValue } from "./formal-delta.ts";

export type FormalAmendmentConfidence = "low" | "medium" | "high";
export type FormalAmendmentSeverity = "critical" | "high" | "medium" | "low" | "info";

export interface FormalAmendableFinding {
  id: string;
  severity: FormalAmendmentSeverity;
  title: string;
}

export interface FormalAmendableVerdict {
  confidence: FormalAmendmentConfidence;
  caveats: string[];
  findings: FormalAmendableFinding[];
}

export type FormalAmendmentOperation =
  | { kind: "set-confidence"; value: FormalAmendmentConfidence }
  | { kind: "add-caveat"; value: string }
  | { kind: "remove-caveat"; value: string }
  | { kind: "set-finding-severity"; findingId: string; value: FormalAmendmentSeverity };

export interface FormalAmendmentRecord {
  id: string;
  order: number;
  actor: { kind: "local-user"; id: string };
  reason: string;
  priorHash: string;
  resultingHash: string;
  operation: FormalAmendmentOperation;
  recordHash: string;
}

export type FormalAmendmentResult =
  | { action: "applied"; verdict: FormalAmendableVerdict; record: FormalAmendmentRecord }
  | { action: "refused"; verdict: FormalAmendableVerdict; reason: string };

export type FormalAmendmentFoldResult =
  | { ok: true; verdict: FormalAmendableVerdict; hash: string }
  | { ok: false; verdict: FormalAmendableVerdict; hash: string; reason: string; failedRecordId: string };

function cloneVerdict(verdict: FormalAmendableVerdict): FormalAmendableVerdict {
  return {
    confidence: verdict.confidence,
    caveats: [...verdict.caveats],
    findings: verdict.findings.map((finding) => ({ ...finding })),
  };
}

function applyOperation(verdict: FormalAmendableVerdict, operation: FormalAmendmentOperation): string | null {
  switch (operation.kind) {
    case "set-confidence":
      verdict.confidence = operation.value;
      return null;
    case "add-caveat": {
      const caveat = operation.value.trim();
      if (!caveat) return "caveat must be non-empty";
      if (!verdict.caveats.includes(caveat)) verdict.caveats.push(caveat);
      return null;
    }
    case "remove-caveat": {
      const caveat = operation.value.trim();
      if (!verdict.caveats.includes(caveat)) return "cannot remove an unknown caveat";
      verdict.caveats = verdict.caveats.filter((item) => item !== caveat);
      return null;
    }
    case "set-finding-severity": {
      const finding = verdict.findings.find((item) => item.id === operation.findingId);
      if (!finding) return `unknown finding ${operation.findingId}`;
      finding.severity = operation.value;
      return null;
    }
  }
}

export function mintFormalAmendment(input: {
  verdict: FormalAmendableVerdict;
  existingRecords: readonly FormalAmendmentRecord[];
  actor: { kind: "local-user"; id: string };
  reason: string;
  expectedPriorHash: string;
  operation: FormalAmendmentOperation;
}): FormalAmendmentResult {
  const original = cloneVerdict(input.verdict);
  const priorHash = hashFormalValue(original);
  if (input.actor.kind !== "local-user" || !input.actor.id.trim()) {
    return { action: "refused", verdict: original, reason: "amendments require an identified local user actor" };
  }
  if (!input.reason.trim()) return { action: "refused", verdict: original, reason: "amendment reason must be non-empty" };
  if (input.expectedPriorHash !== priorHash) {
    return { action: "refused", verdict: original, reason: "prior verdict hash does not match current content" };
  }
  const expectedOrder = input.existingRecords.length + 1;
  if (input.existingRecords.some((record, index) => record.order !== index + 1)) {
    return { action: "refused", verdict: original, reason: "existing amendments are not in dense fold order" };
  }
  const amended = cloneVerdict(original);
  const error = applyOperation(amended, input.operation);
  if (error) return { action: "refused", verdict: original, reason: error };
  const resultingHash = hashFormalValue(amended);
  const base = {
    id: `amendment-${String(expectedOrder).padStart(4, "0")}`,
    order: expectedOrder,
    actor: { kind: "local-user" as const, id: input.actor.id.trim() },
    reason: input.reason.trim(),
    priorHash,
    resultingHash,
    operation: input.operation,
  };
  const record: FormalAmendmentRecord = Object.freeze({ ...base, recordHash: hashFormalValue(base) });
  return { action: "applied", verdict: amended, record };
}

export function foldFormalAmendments(
  base: FormalAmendableVerdict,
  records: readonly FormalAmendmentRecord[],
): FormalAmendmentFoldResult {
  let verdict = cloneVerdict(base);
  let currentHash = hashFormalValue(verdict);
  for (let index = 0; index < records.length; index += 1) {
    const record = records[index];
    const expectedId = `amendment-${String(index + 1).padStart(4, "0")}`;
    if (record.order !== index + 1 || record.id !== expectedId) {
      return { ok: false, verdict, hash: currentHash, reason: "amendments must fold in dense recorded order", failedRecordId: record.id };
    }
    if (record.actor.kind !== "local-user" || !record.actor.id.trim() || !record.reason.trim()) {
      return { ok: false, verdict, hash: currentHash, reason: "amendment lacks local actor or reason", failedRecordId: record.id };
    }
    if (record.priorHash !== currentHash) {
      return { ok: false, verdict, hash: currentHash, reason: "amendment prior hash breaks the fold chain", failedRecordId: record.id };
    }
    const next = cloneVerdict(verdict);
    const error = applyOperation(next, record.operation);
    if (error) return { ok: false, verdict, hash: currentHash, reason: error, failedRecordId: record.id };
    const resultingHash = hashFormalValue(next);
    const baseRecord = {
      id: record.id,
      order: record.order,
      actor: record.actor,
      reason: record.reason,
      priorHash: record.priorHash,
      resultingHash: record.resultingHash,
      operation: record.operation,
    };
    if (resultingHash !== record.resultingHash || hashFormalValue(baseRecord) !== record.recordHash) {
      return { ok: false, verdict, hash: currentHash, reason: "amendment integrity hash mismatch", failedRecordId: record.id };
    }
    verdict = next;
    currentHash = resultingHash;
  }
  return { ok: true, verdict, hash: currentHash };
}
