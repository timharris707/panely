import path from "node:path";
import { getDatabase } from "../local-db.ts";
import type { AdvisorySessionRecord } from "../advisory-session-store.ts";
import { AdvisorySessionConflictError } from "../advisory-session-store.ts";

export type AdvisoryOperationStatus = "reserved" | "staged" | "committed" | "failed";

export interface AdvisoryOperation {
  idempotencyKey: string;
  sessionId: string;
  kind: string;
  status: AdvisoryOperationStatus;
  expectedRevision: number;
  resultRevision: number | null;
  stagedArtifactName: string | null;
  stagedContentHash: string | null;
  recoveryOwner: string | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
}

type OperationRow = {
  idempotency_key: string;
  session_id: string;
  kind: string;
  status: AdvisoryOperationStatus;
  expected_revision: number;
  result_revision: number | null;
  staged_artifact_name: string | null;
  staged_content_hash: string | null;
  recovery_owner: string | null;
  error: string | null;
  created_at: string;
  updated_at: string;
};

export class AdvisoryOperationConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AdvisoryOperationConflictError";
  }
}

function fromRow(row: OperationRow): AdvisoryOperation {
  return {
    idempotencyKey: row.idempotency_key,
    sessionId: row.session_id,
    kind: row.kind,
    status: row.status,
    expectedRevision: row.expected_revision,
    resultRevision: row.result_revision,
    stagedArtifactName: row.staged_artifact_name,
    stagedContentHash: row.staged_content_hash,
    recoveryOwner: row.recovery_owner,
    error: row.error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function operationByKey(key: string) {
  return getDatabase().prepare("SELECT * FROM advisory_operations WHERE idempotency_key = ?").get(key) as OperationRow | undefined;
}

function validateIdentity(value: string, label: string) {
  if (!value.trim() || value.length > 200) throw new Error(`${label} is required and must be at most 200 characters`);
}

export function reserveAdvisoryOperation(input: {
  idempotencyKey: string;
  sessionId: string;
  kind: string;
  expectedRevision: number;
  recoveryOwner?: string;
}) {
  validateIdentity(input.idempotencyKey, "idempotencyKey");
  validateIdentity(input.kind, "kind");
  if (!Number.isInteger(input.expectedRevision) || input.expectedRevision < 0) {
    throw new Error("expectedRevision must be a non-negative integer");
  }
  const now = new Date().toISOString();
  const db = getDatabase();
  db.transaction(() => {
    const existing = db.prepare("SELECT * FROM advisory_operations WHERE idempotency_key = ?")
      .get(input.idempotencyKey) as OperationRow | undefined;
    if (existing) return;
    const session = db.prepare("SELECT revision FROM advisory_sessions WHERE id = ?").get(input.sessionId) as
      | { revision: number }
      | undefined;
    if (!session) throw new Error(`Session not found: ${input.sessionId}`);
    if (session.revision !== input.expectedRevision) {
      throw new AdvisorySessionConflictError(input.sessionId, input.expectedRevision, session.revision);
    }
    db.prepare(`
      INSERT INTO advisory_operations (
        idempotency_key, session_id, kind, status, expected_revision,
        recovery_owner, created_at, updated_at
      ) VALUES (?, ?, ?, 'reserved', ?, ?, ?, ?)
      ON CONFLICT(idempotency_key) DO NOTHING
    `).run(input.idempotencyKey, input.sessionId, input.kind, input.expectedRevision, input.recoveryOwner ?? null, now, now);
  }).immediate();

  const row = operationByKey(input.idempotencyKey);
  if (!row) throw new Error("Failed to reserve advisory operation");
  if (row.session_id !== input.sessionId || row.kind !== input.kind || row.expected_revision !== input.expectedRevision) {
    throw new AdvisoryOperationConflictError(`Idempotency key ${input.idempotencyKey} is already bound to another operation`);
  }
  return fromRow(row);
}

export function stageAdvisoryOperation(input: {
  idempotencyKey: string;
  recoveryOwner: string;
  artifactName: string;
  contentHash: string;
}) {
  validateIdentity(input.recoveryOwner, "recoveryOwner");
  if (
    path.basename(input.artifactName) !== input.artifactName ||
    !/^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/.test(input.artifactName) ||
    input.artifactName === "." ||
    input.artifactName === ".."
  ) {
    throw new Error("artifactName must be a safe basename");
  }
  if (!/^[a-f0-9]{64}$/i.test(input.contentHash)) throw new Error("contentHash must be a SHA-256 hex digest");
  const now = new Date().toISOString();
  const result = getDatabase().prepare(`
    UPDATE advisory_operations SET
      status = 'staged', staged_artifact_name = ?, staged_content_hash = ?,
      recovery_owner = ?, updated_at = ?
    WHERE idempotency_key = ? AND status = 'reserved'
      AND (recovery_owner IS NULL OR recovery_owner = ?)
  `).run(input.artifactName, input.contentHash.toLowerCase(), input.recoveryOwner, now, input.idempotencyKey, input.recoveryOwner);
  if (result.changes !== 1) throw new AdvisoryOperationConflictError("Operation cannot be staged from its current state or owner");
  return fromRow(operationByKey(input.idempotencyKey)!);
}

export function commitAdvisoryOperation(
  idempotencyKey: string,
  recoveryOwner: string,
  mutate: (session: AdvisorySessionRecord) => AdvisorySessionRecord | void
) {
  const db = getDatabase();
  return db.transaction(() => {
    const operation = operationByKey(idempotencyKey);
    if (!operation) throw new Error(`Operation not found: ${idempotencyKey}`);
    if (operation.status === "committed") return fromRow(operation);
    if (operation.status !== "reserved" && operation.status !== "staged") {
      throw new AdvisoryOperationConflictError(`Operation ${idempotencyKey} is ${operation.status}`);
    }
    if (operation.recovery_owner && operation.recovery_owner !== recoveryOwner) {
      throw new AdvisoryOperationConflictError(`Operation ${idempotencyKey} is owned by another recovery worker`);
    }

    const row = db.prepare("SELECT data_json, revision FROM advisory_sessions WHERE id = ?").get(operation.session_id) as
      | { data_json: string; revision: number }
      | undefined;
    if (!row) throw new Error(`Session not found: ${operation.session_id}`);
    if (row.revision !== operation.expected_revision) {
      throw new AdvisorySessionConflictError(operation.session_id, operation.expected_revision, row.revision);
    }

    const current = { ...(JSON.parse(row.data_json) as AdvisorySessionRecord), revision: row.revision };
    const draft = structuredClone(current);
    const updated = mutate(draft) || draft;
    if (updated.id !== current.id || updated.userId !== current.userId) {
      throw new AdvisoryOperationConflictError("Operation mutations cannot change session identity or ownership");
    }
    const persisted = { ...updated };
    delete persisted.revision;
    const nextRevision = row.revision + 1;
    const now = new Date().toISOString();
    const changed = db.prepare(`
      UPDATE advisory_sessions SET data_json = ?, revision = ?, updated_at = ?,
        topic = ?, title = ?, mode = ?, status = ?, completed_at = ?
      WHERE id = ? AND revision = ?
    `).run(
      JSON.stringify(persisted), nextRevision, now, persisted.topic,
      typeof persisted.title === "string" ? persisted.title : null,
      persisted.mode, persisted.status,
      typeof persisted.completedAt === "string" ? persisted.completedAt : null,
      operation.session_id, row.revision
    );
    if (changed.changes !== 1) throw new AdvisorySessionConflictError(operation.session_id, row.revision, row.revision + 1);

    const events = Array.isArray(persisted.events) ? persisted.events : [];
    const searchBody = events.map((event) => {
      if (!event || typeof event !== "object" || Array.isArray(event)) return "";
      return `${typeof event.speaker === "string" ? event.speaker : ""} ${typeof event.text === "string" ? event.text : ""}`.trim();
    }).filter(Boolean).join("\n\n");
    db.prepare("DELETE FROM advisory_sessions_fts WHERE id = ?").run(operation.session_id);
    db.prepare("INSERT INTO advisory_sessions_fts (id, topic, title, body) VALUES (?, ?, ?, ?)")
      .run(operation.session_id, persisted.topic, typeof persisted.title === "string" ? persisted.title : "", searchBody);

    db.prepare(`
      UPDATE advisory_operations SET status = 'committed', result_revision = ?,
        recovery_owner = ?, error = NULL, updated_at = ?
      WHERE idempotency_key = ?
    `).run(nextRevision, recoveryOwner, now, idempotencyKey);
    return fromRow(operationByKey(idempotencyKey)!);
  })();
}

export function failAdvisoryOperation(idempotencyKey: string, recoveryOwner: string, error: string) {
  const now = new Date().toISOString();
  const result = getDatabase().prepare(`
    UPDATE advisory_operations SET status = 'failed', recovery_owner = ?, error = ?, updated_at = ?
    WHERE idempotency_key = ? AND status IN ('reserved', 'staged')
      AND (recovery_owner IS NULL OR recovery_owner = ?)
  `).run(recoveryOwner, error.slice(0, 4000), now, idempotencyKey, recoveryOwner);
  if (result.changes !== 1) throw new AdvisoryOperationConflictError("Operation cannot be failed from its current state or owner");
  return fromRow(operationByKey(idempotencyKey)!);
}

export function claimAdvisoryOperationRecovery(idempotencyKey: string, recoveryOwner: string) {
  validateIdentity(recoveryOwner, "recoveryOwner");
  const result = getDatabase().prepare(`
    UPDATE advisory_operations SET recovery_owner = ?, updated_at = ?
    WHERE idempotency_key = ? AND status IN ('reserved', 'staged')
      AND (recovery_owner IS NULL OR recovery_owner = ?)
  `).run(recoveryOwner, new Date().toISOString(), idempotencyKey, recoveryOwner);
  if (result.changes !== 1) throw new AdvisoryOperationConflictError("Operation recovery is already owned or no longer recoverable");
  return fromRow(operationByKey(idempotencyKey)!);
}

export function listRecoverableAdvisoryOperations() {
  return (getDatabase().prepare(`
    SELECT * FROM advisory_operations WHERE status IN ('reserved', 'staged') ORDER BY created_at
  `).all() as OperationRow[]).map(fromRow);
}
