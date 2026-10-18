import assert from "node:assert/strict";
import test from "node:test";
import {
  collectFormalReportedUsage,
  estimateFormalRun,
  resolveFormalProfile,
  resumeFormalProfile,
  type FormalEstimateCatalog,
} from "./formal-estimate.ts";

test("Quick, Standard, and Deep resolve to bounded formal profiles", () => {
  const quick = resolveFormalProfile({ profile: "quick" });
  assert.deepEqual(
    { rounds: [quick.minimumRounds, quick.maximumRounds], convergence: quick.convergence },
    { rounds: [2, 2], convergence: "off" }
  );
  assert.equal(resolveFormalProfile().profile, "standard");
  assert.equal(resolveFormalProfile({ profile: "deep" }).minimumRounds, 3);
});

test("explicit overrides win and label the effective profile Custom", () => {
  const profile = resolveFormalProfile({ profile: "standard", overrides: { maximumRounds: 4, rubric: false } });
  assert.equal(profile.profile, "custom");
  assert.equal(profile.basedOn, "standard");
  assert.equal(profile.maximumRounds, 4);
  assert.equal(profile.rubric, false);
});

test("resume consumes the stored snapshot without re-resolving mutable defaults", () => {
  const snapshot = resolveFormalProfile({ profile: "quick", overrides: { evidenceReceipts: true } });
  const resumed = resumeFormalProfile(snapshot);
  assert.deepEqual(resumed, snapshot);
  assert.notEqual(resumed, snapshot);
});

const catalog: FormalEstimateCatalog = {
  schema: "panely/formal-estimate-catalog@1",
  version: "2026-07-01",
  entries: [
    {
      provider: "api",
      selector: "frontier",
      effectiveFrom: "2026-07-01T00:00:00Z",
      reviewAfter: "2026-08-01T00:00:00Z",
      inputUsdPerMillion: 2,
      outputUsdPerMillion: 8,
      secondsPerInvocation: { low: 10, high: 30 },
      pricingBasis: "api-list-price",
    },
    {
      provider: "claude",
      selector: "opus",
      effectiveFrom: "2026-07-01T00:00:00Z",
      reviewAfter: "2026-08-01T00:00:00Z",
      secondsPerInvocation: { low: 20, high: 60 },
      pricingBasis: "subscription-unpriced",
    },
  ],
};

test("estimates disclose partial and subscription-unpriced work", () => {
  const result = estimateFormalRun(catalog, [
    { provider: "api", selector: "frontier", invocations: 2, estimatedInputTokens: 1_000_000, estimatedOutputTokens: 500_000 },
    { provider: "claude", selector: "opus", invocations: 1, estimatedInputTokens: 100, estimatedOutputTokens: 100 },
  ], new Date("2026-07-17T00:00:00Z"));
  assert.equal(result.status, "partial");
  assert.equal(result.estimatedUsd, 6);
  assert.deepEqual(result.durationSeconds, { low: 40, high: 120 });
  assert.match(result.unknown[0].reason, /subscription/);
  assert.ok(result.caveats.some((caveat) => caveat.includes("not a bill")));
});

test("past-review catalog entries are stale and missing entries remain unknown", () => {
  const stale = estimateFormalRun(catalog, [
    { provider: "api", selector: "frontier", invocations: 1, estimatedInputTokens: 1, estimatedOutputTokens: 1 },
  ], new Date("2026-09-01T00:00:00Z"));
  assert.equal(stale.status, "stale");
  const unknown = estimateFormalRun(catalog, [{ provider: "grok", selector: "grok-build", invocations: 1 }], new Date("2026-07-17T00:00:00Z"));
  assert.equal(unknown.status, "unknown");
  assert.equal(unknown.estimatedUsd, null);
});

test("actual usage is emitted only when the CLI explicitly reports it", () => {
  assert.deepEqual(collectFormalReportedUsage([
    { provider: "claude", reported: false, totalTokens: 99 },
    { provider: "codex", reported: true, inputTokens: 10, outputTokens: 5 },
    { provider: "gemini", reported: true },
  ]), [{ provider: "codex", source: "cli-reported", inputTokens: 10, outputTokens: 5 }]);
});
