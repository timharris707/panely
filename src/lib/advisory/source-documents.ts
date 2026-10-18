import { createHash } from "node:crypto";

export const SOURCE_DOCUMENT_SCHEMA = "panely/source-document@1" as const;

export type SourceDocumentKind = "attached-file" | "local-project" | "legacy-reference";

export interface SourceDocument {
  schema: typeof SOURCE_DOCUMENT_SCHEMA;
  id: string;
  kind: SourceDocumentKind;
  label: string;
  content: string;
  contentHash: string;
  utf8Bytes: number;
  truncated: boolean;
  originalUtf8Bytes?: number;
}

export function normalizeSourceText(value: string) {
  return value.replace(/\r\n?/g, "\n");
}

function sha256Utf8(value: string) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function createSourceDocument(input: {
  kind: SourceDocumentKind;
  label: string;
  content: string;
  truncated?: boolean;
  originalUtf8Bytes?: number;
  id?: string;
}): SourceDocument {
  const content = normalizeSourceText(input.content);
  const label = normalizeSourceText(input.label).trim() || "Untitled source";
  const contentHash = sha256Utf8(content);
  const id = input.id || `src-${sha256Utf8(`${input.kind}\0${label}\0${contentHash}`).slice(0, 20)}`;
  const utf8Bytes = Buffer.byteLength(content, "utf8");

  return Object.freeze({
    schema: SOURCE_DOCUMENT_SCHEMA,
    id,
    kind: input.kind,
    label,
    content,
    contentHash,
    utf8Bytes,
    truncated: Boolean(input.truncated),
    ...(input.originalUtf8Bytes === undefined ? {} : { originalUtf8Bytes: input.originalUtf8Bytes }),
  });
}

/** Compatibility only: v1 referenceContext remains readable as one explicit synthetic document. */
export function adaptLegacyReferenceContext(referenceContext: unknown): SourceDocument[] {
  if (typeof referenceContext !== "string" || referenceContext.length === 0) return [];
  return [createSourceDocument({
    kind: "legacy-reference",
    label: "Legacy reference context",
    content: referenceContext,
  })];
}

export function hashSourceDocumentSet(documents: readonly SourceDocument[]) {
  const canonical = documents.map((document) => ({
    id: document.id,
    kind: document.kind,
    label: document.label,
    contentHash: document.contentHash,
    truncated: document.truncated,
  }));
  return sha256Utf8(JSON.stringify(canonical));
}
