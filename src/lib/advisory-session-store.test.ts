import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import Database from "better-sqlite3";
import { closeDatabaseForTests } from "./local-db.ts";
import {
  AdvisorySessionConflictError,
  getAdvisorySession,
  mutateAdvisorySession,
  replaceAdvisorySession,
  saveAdvisorySession,
} from "./advisory-session-store.ts";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "panely-session-cas-"));
const databasePath = path.join(tempDir, "panely.sqlite");
process.env.PANELY_DB_PATH = databasePath;

test.after(() => {
  closeDatabaseForTests();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test("session writes use monotonically increasing compare-and-swap revisions", () => {
  const created = saveAdvisorySession({
    id: "session-cas-test",
    topic: "CAS",
    mode: "roundtable",
    agents: ["A", "B"],
    status: "active",
    createdAt: "2026-07-17T00:00:00.000Z",
  });
  assert.equal(created?.revision, 0);
  const stale = getAdvisorySession("session-cas-test")!;
  const updated = replaceAdvisorySession("session-cas-test", stale.revision!, { ...stale, title: "First" });
  assert.equal(updated.revision, 1);
  assert.throws(
    () => replaceAdvisorySession("session-cas-test", stale.revision!, { ...stale, title: "Lost update" }),
    AdvisorySessionConflictError
  );
  assert.equal(getAdvisorySession("session-cas-test")?.title, "First");
});

test("revision CAS observes writes from a second SQLite connection", () => {
  const before = getAdvisorySession("session-cas-test")!;
  const second = new Database(databasePath);
  second.prepare("UPDATE advisory_sessions SET revision = revision + 1 WHERE id = ?").run(before.id);
  second.close();
  assert.throws(
    () => replaceAdvisorySession(before.id, before.revision!, { ...before, title: "Stale process" }),
    AdvisorySessionConflictError
  );
});

test("revision-aware mutation retries against the latest session", () => {
  const result = mutateAdvisorySession("session-cas-test", (session) => {
    session.outcome = "preserved";
  });
  assert.equal(result?.outcome, "preserved");
  assert.equal(result?.revision, 3);
});
