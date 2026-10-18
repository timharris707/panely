import assert from "node:assert/strict";
import test from "node:test";
import {
  assessFormalEvidenceClaim,
  buildFormalSourceLocator,
  createFormalEvidenceClaim,
  hashFormalSourceText,
} from "./formal-evidence.ts";

test("source hashes and locators normalize all line endings", () => {
  assert.equal(hashFormalSourceText("a\r\nb\rc"), hashFormalSourceText("a\nb\nc"));
  const locator = buildFormalSourceLocator({ sourceId: " doc ", startLine: 2, endLine: 3, excerpt: "a\r\nb", sourceText: "a\r\nb" });
  assert.equal(locator.sourceId, "doc");
  assert.equal(locator.excerpt, "a\nb");
  assert.equal(locator.excerptHash, locator.sourceHash);
});

test("model claims start unverified even when they supply a locator", () => {
  const claim = createFormalEvidenceClaim({
    id: "claim-1",
    statement: "The test passes",
    locator: { sourceId: "test.log", startLine: 1, endLine: 1, excerpt: "PASS" },
  });
  assert.equal(claim.status, "unverified");
  assert.ok(Object.isFrozen(claim));
});

test("only affirmative contradictions refute and support verifies", () => {
  const affirmative = createFormalEvidenceClaim({ id: "c1", statement: "Feature is enabled" });
  assert.equal(assessFormalEvidenceClaim(affirmative, { contradicts: true }).status, "refuted");
  const nonAffirmative = createFormalEvidenceClaim({ id: "c2", statement: "Could be disabled", affirmative: false });
  assert.equal(assessFormalEvidenceClaim(nonAffirmative, { contradicts: true }).status, "unverified");
  assert.equal(assessFormalEvidenceClaim(affirmative, { supports: true }).status, "verified");
});

test("stale or truncated inputs are not verifiable and outrank model assertions", () => {
  const claim = createFormalEvidenceClaim({ id: "c1", statement: "Current value is 4" });
  assert.equal(assessFormalEvidenceClaim(claim, { stale: true, contradicts: true }).status, "not-verifiable");
  assert.equal(assessFormalEvidenceClaim(claim, { truncated: true, supports: true }).status, "not-verifiable");
});

