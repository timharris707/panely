import fs from "fs";
import path from "path";
import type { AdvisoryEvent, AdvisorySession } from "../types/advisory.ts";
import { getDatabase } from "./local-db.ts";

export type AdvisorySessionRecord = AdvisorySession & Record<string, unknown>;

const LEGACY_DATA_DIR = path.join(process.cwd(), "data", "advisory");

type SessionRow = {
  id: string;
  data_json: string;
  json_mtime_ms: number | null;
  revision: number;
};

export class AdvisorySessionConflictError extends Error {
  readonly sessionId: string;
  readonly expectedRevision: number;
  readonly actualRevision: number;

  constructor(
    sessionId: string,
    expectedRevision: number,
    actualRevision: number
  ) {
    super(`Advisory session ${sessionId} changed (expected revision ${expectedRevision}, found ${actualRevision})`);
    this.name = "AdvisorySessionConflictError";
    this.sessionId = sessionId;
    this.expectedRevision = expectedRevision;
    this.actualRevision = actualRevision;
  }
}

function ensureLegacyDataDir() {
  fs.mkdirSync(LEGACY_DATA_DIR, { recursive: true });
}

export function advisorySessionFilePath(id: string) {
  return path.join(LEGACY_DATA_DIR, `${id}.json`);
}

function sessionJsonMtime(id: string) {
  const filePath = advisorySessionFilePath(id);
  if (!fs.existsSync(filePath)) return null;
  return Math.trunc(fs.statSync(filePath).mtimeMs);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseSession(raw: string): AdvisorySessionRecord | null {
  const parsed = JSON.parse(raw) as unknown;
  if (!isRecord(parsed)) return null;
  if (typeof parsed.id !== "string" || typeof parsed.topic !== "string") {
    return null;
  }
  return parsed as AdvisorySessionRecord;
}

function normalizeSession(session: AdvisorySessionRecord): AdvisorySessionRecord {
  return {
    ...session,
    mode: session.mode || "roundtable",
    status: session.status || "active",
    agents: Array.isArray(session.agents) ? session.agents : [],
    createdAt: session.createdAt || new Date().toISOString(),
  };
}

function persistedSession(session: AdvisorySessionRecord) {
  const data = { ...normalizeSession(session) };
  delete data.revision;
  return data;
}

function getString(session: AdvisorySessionRecord, key: keyof AdvisorySessionRecord) {
  const value = session[key];
  return typeof value === "string" ? value : null;
}

function getSearchBody(session: AdvisorySessionRecord) {
  const events = Array.isArray(session.events) ? session.events : [];
  return events
    .map((event) => {
      if (!isRecord(event)) return "";
      const speaker = typeof event.speaker === "string" ? event.speaker : "";
      const text = typeof event.text === "string" ? event.text : "";
      return `${speaker} ${text}`.trim();
    })
    .filter(Boolean)
    .join("\n\n");
}

function createOrImportSession(sessionInput: AdvisorySessionRecord, jsonMtimeMs: number | null) {
  const db = getDatabase();
  const session = persistedSession(sessionInput);
  const now = new Date().toISOString();
  const dataJson = JSON.stringify(session);

  const transaction = db.transaction(() => {
    const result = db.prepare(`
      INSERT INTO advisory_sessions (
        id,
        user_id,
        topic,
        title,
        mode,
        status,
        created_at,
        updated_at,
        completed_at,
        json_mtime_ms,
        revision,
        data_json
      )
      VALUES (@id, @userId, @topic, @title, @mode, @status, @createdAt, @updatedAt, @completedAt, @jsonMtimeMs, 0, @dataJson)
      ON CONFLICT(id) DO UPDATE SET
        user_id = excluded.user_id,
        topic = excluded.topic,
        title = excluded.title,
        mode = excluded.mode,
        status = excluded.status,
        created_at = excluded.created_at,
        updated_at = excluded.updated_at,
        completed_at = excluded.completed_at,
        json_mtime_ms = excluded.json_mtime_ms,
        data_json = excluded.data_json,
        revision = advisory_sessions.revision + 1
      WHERE excluded.json_mtime_ms IS NOT NULL
        AND excluded.json_mtime_ms > COALESCE(advisory_sessions.json_mtime_ms, -1)
    `).run({
      id: session.id,
      userId: getString(session, "userId"),
      topic: session.topic,
      title: getString(session, "title"),
      mode: session.mode,
      status: session.status,
      createdAt: session.createdAt,
      updatedAt: now,
      completedAt: getString(session, "completedAt"),
      jsonMtimeMs,
      dataJson,
    });

    if (result.changes === 1) {
      db.prepare("DELETE FROM advisory_sessions_fts WHERE id = ?").run(session.id);
      db.prepare(`
        INSERT INTO advisory_sessions_fts (id, topic, title, body)
        VALUES (?, ?, ?, ?)
      `).run(session.id, session.topic, getString(session, "title") ?? "", getSearchBody(session));
    }
  });

  transaction();
  const row = db.prepare("SELECT id, data_json, json_mtime_ms, revision FROM advisory_sessions WHERE id = ?")
    .get(session.id) as SessionRow | undefined;
  return row ? readRowSession(row) : null;
}

function readRowSession(row: SessionRow): AdvisorySessionRecord | null {
  try {
    const session = parseSession(row.data_json);
    return session ? { ...session, revision: row.revision } : null;
  } catch {
    return null;
  }
}

export function syncLegacyJsonSessionsToDatabase() {
  ensureLegacyDataDir();

  const files = fs
    .readdirSync(LEGACY_DATA_DIR)
    .filter((file) => file.endsWith(".json"));

  for (const file of files) {
    const filePath = path.join(LEGACY_DATA_DIR, file);
    try {
      const raw = fs.readFileSync(filePath, "utf-8");
      const session = parseSession(raw);
      if (!session) continue;

      const currentMtime = Math.trunc(fs.statSync(filePath).mtimeMs);
      const existing = getDatabase()
        .prepare("SELECT json_mtime_ms FROM advisory_sessions WHERE id = ?")
        .get(session.id) as { json_mtime_ms?: number | null } | undefined;

      if (existing?.json_mtime_ms === currentMtime) continue;
      createOrImportSession(session, currentMtime);
    } catch {
      continue;
    }
  }
}

export function listAdvisorySessions(userId: string) {
  syncLegacyJsonSessionsToDatabase();
  const rows = getDatabase()
    .prepare(`
      SELECT id, data_json, json_mtime_ms, revision
      FROM advisory_sessions
      WHERE user_id IS NULL OR user_id = ?
      ORDER BY datetime(created_at) DESC
    `)
    .all(userId) as SessionRow[];

  return rows
    .map(readRowSession)
    .filter((session): session is AdvisorySessionRecord => Boolean(session))
    .filter((session) => session.archived !== true);
}

export function getAdvisorySession(id: string) {
  syncLegacyJsonSessionsToDatabase();
  const row = getDatabase()
    .prepare("SELECT id, data_json, json_mtime_ms, revision FROM advisory_sessions WHERE id = ?")
    .get(id) as SessionRow | undefined;

  return row ? readRowSession(row) : null;
}

export function saveAdvisorySession(sessionInput: AdvisorySessionRecord) {
  ensureLegacyDataDir();
  const session = normalizeSession(sessionInput);
  const existing = getAdvisorySession(session.id);
  if (!existing) return createOrImportSession(session, sessionJsonMtime(session.id));
  if (!Number.isInteger(session.revision)) {
    throw new AdvisorySessionConflictError(session.id, -1, existing.revision ?? 0);
  }
  return replaceAdvisorySession(session.id, session.revision as number, session);
}

export function replaceAdvisorySession(
  id: string,
  expectedRevision: number,
  sessionInput: AdvisorySessionRecord
) {
  const db = getDatabase();
  const session = persistedSession({ ...sessionInput, id });
  const nextRevision = expectedRevision + 1;
  const now = new Date().toISOString();
  const transaction = db.transaction(() => {
    const result = db.prepare(`
      UPDATE advisory_sessions SET
        user_id = @userId,
        topic = @topic,
        title = @title,
        mode = @mode,
        status = @status,
        created_at = @createdAt,
        updated_at = @updatedAt,
        completed_at = @completedAt,
        data_json = @dataJson,
        revision = @nextRevision
      WHERE id = @id AND revision = @expectedRevision
    `).run({
      id,
      userId: getString(session, "userId"),
      topic: session.topic,
      title: getString(session, "title"),
      mode: session.mode,
      status: session.status,
      createdAt: session.createdAt,
      updatedAt: now,
      completedAt: getString(session, "completedAt"),
      dataJson: JSON.stringify(session),
      nextRevision,
      expectedRevision,
    });
    if (result.changes !== 1) {
      const row = db.prepare("SELECT revision FROM advisory_sessions WHERE id = ?").get(id) as { revision: number } | undefined;
      throw new AdvisorySessionConflictError(id, expectedRevision, row?.revision ?? -1);
    }
    db.prepare("DELETE FROM advisory_sessions_fts WHERE id = ?").run(id);
    db.prepare("INSERT INTO advisory_sessions_fts (id, topic, title, body) VALUES (?, ?, ?, ?)")
      .run(id, session.topic, getString(session, "title") ?? "", getSearchBody(session));
  });
  transaction();
  return { ...session, revision: nextRevision };
}

export function mutateAdvisorySession(
  id: string,
  mutate: (session: AdvisorySessionRecord) => AdvisorySessionRecord | void,
  options: { retries?: number } = {}
) {
  const retries = Math.max(0, options.retries ?? 4);
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const current = getAdvisorySession(id);
    if (!current) return null;
    const draft = structuredClone(current);
    const updated = mutate(draft) || draft;
    try {
      return replaceAdvisorySession(id, current.revision ?? 0, updated);
    } catch (error) {
      if (!(error instanceof AdvisorySessionConflictError) || attempt === retries) throw error;
    }
  }
  return null;
}

export function patchAdvisorySession(
  id: string,
  updates: Record<string, unknown>
) {
  return mutateAdvisorySession(id, (session) => ({ ...session, ...updates }));
}

export function appendAdvisoryEvent(id: string, event: AdvisoryEvent) {
  return mutateAdvisorySession(id, (session) => {
    const events = Array.isArray(session.events) ? session.events : [];
    return { ...session, events: [...events, event] };
  });
}

function getSessionIdFromPath(filePath: string) {
  const normalized = path.normalize(filePath);
  const match = normalized.match(/(?:^|\/)data\/advisory\/(session-[^/]+)\.json$/);
  return match?.[1] ?? null;
}

export const sessionFileStore = {
  existsSync(filePath: string) {
    const sessionId = getSessionIdFromPath(filePath);
    if (sessionId) return Boolean(getAdvisorySession(sessionId));
    return fs.existsSync(filePath);
  },

  readFileSync(filePath: string, encoding?: BufferEncoding) {
    const sessionId = getSessionIdFromPath(filePath);
    if (sessionId) {
      const session = getAdvisorySession(sessionId);
      if (!session) {
        throw new Error(`Session not found: ${sessionId}`);
      }
      return JSON.stringify(session, null, 2);
    }
    return fs.readFileSync(filePath, encoding ?? "utf-8");
  },

  writeFileSync(filePath: string, data: string | NodeJS.ArrayBufferView, options?: fs.WriteFileOptions) {
    const sessionId = getSessionIdFromPath(filePath);
    if (sessionId) {
      const raw =
        typeof data === "string"
          ? data
          : Buffer.from(data.buffer, data.byteOffset, data.byteLength).toString("utf-8");
      const session = parseSession(raw);
      if (!session) {
        throw new Error(`Invalid advisory session payload for ${sessionId}`);
      }
      saveAdvisorySession(session);
      return;
    }
    fs.writeFileSync(filePath, data, options);
  },

  mkdirSync: fs.mkdirSync,
  appendFileSync: fs.appendFileSync,
  readdirSync: fs.readdirSync,
  statSync: fs.statSync,
};
