import assert from "node:assert/strict";
import test from "node:test";
import { createCliSpawnEnvelope } from "../ai/spawn-envelope.ts";
import { buildDerivedEgressPolicy, evaluateEgressConsent } from "./egress-policy.ts";

const envelope = createCliSpawnEnvelope({
  transportKind: "argv-tail",
  localCli: "claude",
  requestedSelector: "opus",
  destination: "claude-opus",
  command: "claude",
  args: ["-p", "source"],
  workingDirectory: "/tmp/run",
  payloadUtf8: "source",
});

test("direct bytes require acceptance of the exact final envelope", () => {
  const denied = evaluateEgressConsent({ envelope, phase: "round-1", contentClass: "direct-source-or-user", consent: { acceptedEnvelopeHashes: [] } });
  assert.equal(denied.allowed, false);
  assert.equal(denied.basis, "fresh-consent-required");
  assert.equal(evaluateEgressConsent({ envelope, phase: "round-1", contentClass: "direct-source-or-user", consent: { acceptedEnvelopeHashes: [envelope.envelopeSha256] } }).allowed, true);
});

test("declared derived policy is phase and destination bound", () => {
  const consent = { acceptedEnvelopeHashes: [], derivedPolicy: buildDerivedEgressPolicy({ destinations: ["opus"], phases: ["rebuttal"] }) };
  assert.equal(evaluateEgressConsent({ envelope, phase: "rebuttal", contentClass: "provider-derived", consent }).basis, "declared-derived-policy");
  assert.equal(evaluateEgressConsent({ envelope, phase: "revision", contentClass: "provider-derived", consent }).allowed, false);
  assert.equal(evaluateEgressConsent({ envelope, phase: "rebuttal", contentClass: "direct-source-or-user", consent }).allowed, false);
});
