import test from "node:test";
import assert from "node:assert/strict";
import { classifyProviderError, sanitizeProviderOutput } from "./provider-errors.ts";

test("upgrade requirement wins even when long warnings mention unknown model first", () => {
  const error = `${"unknown model warning ".repeat(100)} The model requires a newer version of Codex. Please upgrade the CLI.`;
  assert.equal(classifyProviderError(error).kind, "upgrade-required");
});

test("provider outage is not misclassified as auth because headers are present", () => {
  assert.equal(classifyProviderError("503 Service Unavailable authorization: [REDACTED]").kind, "provider-runtime");
});

test("provider tokens and general absolute paths are redacted", () => {
  const userPath = `/${"Users"}/person/private/file.txt`;
  const clean = sanitizeProviderOutput(`XAI_API_KEY=xai-secret-value-123456 ${userPath} file:///opt/provider/config.json`);
  assert.doesNotMatch(clean, /xai-secret|person\/private|\/opt\/provider/);
  assert.match(clean, /XAI_API_KEY=\[redacted\]/);
});
