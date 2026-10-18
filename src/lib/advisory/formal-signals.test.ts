import assert from "node:assert/strict";
import test from "node:test";
import {
  extractFormalCitations,
  parseFormalBasis,
  parseFormalConfidence,
  parseFormalRubricNote,
  parseFormalScores,
  parseFormalSignals,
  parseFormalVerdict,
} from "./formal-signals.ts";

test("formal machine tokens accept a clean final token and reject hedges and quoted echoes", () => {
  const text = [
    "> VERDICT: block",
    "VERDICT: ship or caution",
    "**VERDICT:** caution",
    "CONFIDENCE: high",
    "BASIS: evidence",
  ].join("\n");
  assert.equal(parseFormalVerdict(text), "caution");
  assert.equal(parseFormalConfidence(text), "high");
  assert.equal(parseFormalBasis(text), "evidence");
  assert.equal(parseFormalVerdict("    VERDICT: ship"), null);
  assert.equal(parseFormalBasis("BASIS: independent but deference"), null);
});

test("formal scores accept only a lone ASCII integer from 1 through 5", () => {
  const scores = parseFormalScores(
    [
      "SCORE c1: 4",
      "SCORE c2: 4 or 5",
      "SCORE c3: ٣",
      "SCORE c4: -3",
      "SCORE c5: 6",
      "> SCORE c6: 3",
      "SCORE c7: **5**.",
      "SCORE c9: 2",
    ].join("\n"),
    ["c1", "c2", "c3", "c4", "c5", "c6", "c7"]
  );
  assert.deepEqual(scores, { c1: 4, c7: 5 });
});

test("the last clean score and rubric note win without mining quoted peers", () => {
  const text = [
    "SCORE c1: 2",
    "> SCORE c1: 1",
    "SCORE c1: 4",
    "RUBRIC-NOTE: first objection",
    "`RUBRIC-NOTE: peer objection`",
    "RUBRIC-NOTE: final objection",
  ].join("\n");
  assert.deepEqual(parseFormalScores(text), { c1: 4 });
  assert.equal(parseFormalRubricNote(text), "final objection");
});

test("citations are normalized code or file references rather than quoted prose", () => {
  assert.deepEqual(
    extractFormalCitations("Check `parse()`, `the retry path`, and src/Auth.ts:42. Also and/or."),
    ["parse()", "src/auth.ts:42"]
  );
});

test("aggregate formal signals degrade malformed fields to absent values", () => {
  assert.deepEqual(parseFormalSignals("VERDICT: maybe\nSCORE c1: 3.5", ["c1"]), {
    verdict: null,
    confidence: null,
    basis: null,
    scores: {},
    rubricNote: null,
    citations: [],
  });
});
