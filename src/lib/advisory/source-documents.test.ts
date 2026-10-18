import assert from "node:assert/strict";
import test from "node:test";
import {
  adaptLegacyReferenceContext,
  createSourceDocument,
  hashSourceDocumentSet,
} from "./source-documents.ts";

test("source documents normalize line endings before hashing", () => {
  const crlf = createSourceDocument({ kind: "attached-file", label: "plan.txt", content: "a\r\nb\r" });
  const lf = createSourceDocument({ kind: "attached-file", label: "plan.txt", content: "a\nb\n" });
  assert.equal(crlf.content, "a\nb\n");
  assert.equal(crlf.contentHash, lf.contentHash);
  assert.equal(crlf.id, lf.id);
});

test("legacy reference context becomes one explicit synthetic document", () => {
  const [document] = adaptLegacyReferenceContext("private\r\ntext");
  assert.equal(document.kind, "legacy-reference");
  assert.equal(document.label, "Legacy reference context");
  assert.equal(document.content, "private\ntext");
  assert.equal(document.truncated, false);
});

test("source-set hashes include boundaries and truncation state", () => {
  const a = createSourceDocument({ kind: "local-project", label: "a.ts", content: "x", truncated: false });
  const b = createSourceDocument({ kind: "local-project", label: "a.ts", content: "x", truncated: true });
  assert.notEqual(hashSourceDocumentSet([a]), hashSourceDocumentSet([b]));
});
