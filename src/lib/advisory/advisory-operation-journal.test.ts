import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { closeDatabaseForTests } from "../local-db.ts";
import { getAdvisorySession, saveAdvisorySession } from "../advisory-session-store.ts";
import {
  AdvisoryOperationConflictError,
  claimAdvisoryOperationRecovery,
  commitAdvisoryOperation,
  failAdvisoryOperation,
  listRecoverableAdvisoryOperations,
  reserveAdvisoryOperation,
  stageAdvisoryOperation,
} from "./advisory-operation-journal.ts";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "panely-operation-journal-"));
process.env.PANELY_DB_PATH = path.join(tempDir, "panely.sqlite");

test.after(() => {
  closeDatabaseForTests();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test("operation journal reserves, stages, and atomically commits once", () => {
  const session = saveAdvisorySession({
    id: "session-journal-test",
    topic: "Journal",
    mode: "formal-board",
    agents: ["A", "B"],
    status: "active",
    createdAt: "2026-07-17T00:00:00.000Z",
  })!;
  const reserved = reserveAdvisoryOperation({
    idempotencyKey: "session-journal-test:revision:1",
    sessionId: session.id,
    kind: "revision",
    expectedRevision: session.revision!,
    recoveryOwner: "worker-a",
  });
  assert.equal(reserved.status, "reserved");
  assert.equal(listRecoverableAdvisoryOperations().length, 1);

  const staged = stageAdvisoryOperation({
    idempotencyKey: reserved.idempotencyKey,
    recoveryOwner: "worker-a",
    artifactName: "revision-1.json",
    contentHash: "a".repeat(64),
  });
  assert.equal(staged.status, "staged");

  const committed = commitAdvisoryOperation(reserved.idempotencyKey, "worker-a", (draft) => {
    draft.outcome = "committed once";
  });
  assert.equal(committed.status, "committed");
  assert.equal(committed.resultRevision, 1);
  assert.equal(getAdvisorySession(session.id)?.outcome, "committed once");

  const replay = commitAdvisoryOperation(reserved.idempotencyKey, "worker-a", () => {
    throw new Error("must not rerun mutation");
  });
  assert.equal(replay.resultRevision, 1);
  const reservationReplay = reserveAdvisoryOperation({
    idempotencyKey: reserved.idempotencyKey,
    sessionId: session.id,
    kind: "revision",
    expectedRevision: 0,
    recoveryOwner: "worker-a",
  });
  assert.equal(reservationReplay.status, "committed");
});

test("idempotency keys are bound and recovery ownership is exclusive", () => {
  const session = getAdvisorySession("session-journal-test")!;
  const key = "session-journal-test:addendum:2";
  reserveAdvisoryOperation({ idempotencyKey: key, sessionId: session.id, kind: "addendum", expectedRevision: session.revision! });
  assert.throws(
    () => reserveAdvisoryOperation({ idempotencyKey: key, sessionId: session.id, kind: "endorsement", expectedRevision: session.revision! }),
    AdvisoryOperationConflictError
  );
  claimAdvisoryOperationRecovery(key, "worker-a");
  assert.throws(() => claimAdvisoryOperationRecovery(key, "worker-b"), AdvisoryOperationConflictError);
  const failed = failAdvisoryOperation(key, "worker-a", "interrupted after reservation");
  assert.equal(failed.status, "failed");
  assert.match(failed.error || "", /interrupted/);
});

test("staging binds safe artifact names and SHA-256 content hashes", () => {
  const session = getAdvisorySession("session-journal-test")!;
  const key = "session-journal-test:artifact:unsafe";
  reserveAdvisoryOperation({ idempotencyKey: key, sessionId: session.id, kind: "artifact", expectedRevision: session.revision! });
  assert.throws(() => stageAdvisoryOperation({
    idempotencyKey: key,
    recoveryOwner: "worker-a",
    artifactName: "../outside.json",
    contentHash: "b".repeat(64),
  }), /safe basename/);
  assert.throws(() => stageAdvisoryOperation({
    idempotencyKey: key,
    recoveryOwner: "worker-a",
    artifactName: "inside.json",
    contentHash: "not-a-hash",
  }), /SHA-256/);
});

test("new operations cannot reserve a stale session revision", () => {
  const session = getAdvisorySession("session-journal-test")!;
  assert.throws(() => reserveAdvisoryOperation({
    idempotencyKey: "session-journal-test:stale",
    sessionId: session.id,
    kind: "revision",
    expectedRevision: session.revision! - 1,
  }), /expected revision/);
});
