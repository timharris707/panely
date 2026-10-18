import { hashFormalValue } from "./formal-delta.ts";
import { normalizeFormalSourceText } from "./formal-evidence.ts";

export interface FormalAddendumInput {
  idempotencyKey: string;
  parentVerdictHash: string;
  actor: string;
  body: string;
  createdAt: string;
}

export interface FormalAddendumRecord {
  id: string;
  number: number;
  idempotencyKey: string;
  identityHash: string;
  parentVerdictHash: string;
  actor: string;
  body: string;
  createdAt: string;
  recordHash: string;
}

export type FormalAddendumAppendResult =
  | { action: "appended"; records: FormalAddendumRecord[]; record: FormalAddendumRecord }
  | { action: "noop"; records: FormalAddendumRecord[]; record: FormalAddendumRecord }
  | { action: "refused"; records: FormalAddendumRecord[]; reason: string };

function cloneRecords(records: readonly FormalAddendumRecord[]) {
  return records.map((record) => Object.freeze({ ...record }));
}

function identityPayload(input: FormalAddendumInput) {
  return {
    parentVerdictHash: input.parentVerdictHash.trim(),
    actor: input.actor.trim(),
    body: normalizeFormalSourceText(input.body).trim(),
  };
}

/** Append-only and retry-safe: the caller supplies an idempotency identity, never a record number. */
export function appendFormalAddendum(
  existing: readonly FormalAddendumRecord[],
  input: FormalAddendumInput,
): FormalAddendumAppendResult {
  const records = cloneRecords(existing);
  if (!input.idempotencyKey.trim()) return { action: "refused", records, reason: "idempotencyKey must be non-empty" };
  if (!input.parentVerdictHash.trim()) return { action: "refused", records, reason: "parentVerdictHash must be non-empty" };
  if (!input.actor.trim()) return { action: "refused", records, reason: "actor must be non-empty" };
  if (!input.body.trim()) return { action: "refused", records, reason: "body must be non-empty" };
  if (!Number.isFinite(Date.parse(input.createdAt))) return { action: "refused", records, reason: "createdAt must be an ISO-compatible timestamp" };
  for (let index = 0; index < records.length; index += 1) {
    if (records[index].number !== index + 1 || records[index].id !== `addendum-${String(index + 1).padStart(4, "0")}`) {
      return { action: "refused", records, reason: "existing addenda must be a dense append-only sequence" };
    }
  }
  const idempotencyKey = input.idempotencyKey.trim();
  const identityHash = hashFormalValue(identityPayload(input));
  const prior = records.find((record) => record.idempotencyKey === idempotencyKey);
  if (prior) {
    return prior.identityHash === identityHash
      ? { action: "noop", records, record: prior }
      : { action: "refused", records, reason: "idempotencyKey was already used for different addendum content" };
  }
  const number = records.length + 1;
  const base = {
    id: `addendum-${String(number).padStart(4, "0")}`,
    number,
    idempotencyKey,
    identityHash,
    ...identityPayload(input),
    createdAt: new Date(input.createdAt).toISOString(),
  };
  const record: FormalAddendumRecord = Object.freeze({ ...base, recordHash: hashFormalValue(base) });
  return {
    action: "appended",
    records: Object.freeze([...records, record]) as unknown as FormalAddendumRecord[],
    record,
  };
}

