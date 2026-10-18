import assert from "node:assert/strict";
import test from "node:test";
import { createCliSpawnEnvelope, publicSpawnEnvelopePreview } from "./spawn-envelope.ts";

test("spawn envelope binds transport destination cwd and exact UTF-8 payload", () => {
  const envelope = createCliSpawnEnvelope({
    transportKind: "stdin",
    localCli: "gemini",
    requestedSelector: "pro",
    destination: "gemini-3.5-pro",
    command: "gemini",
    args: ["--prompt", ""],
    stdin: "résumé\n",
    workingDirectory: "/tmp/panely-run",
    payloadUtf8: "résumé\n",
  });
  assert.equal(envelope.payloadBytes, Buffer.byteLength("résumé\n", "utf8"));
  assert.equal(envelope.providerWireClaim, false);
  assert.equal(envelope.isolation.osFilesystemBoundaryClaimed, false);
  assert.equal(envelope.isolation.networkIsolationClaimed, false);
  assert.equal(publicSpawnEnvelopePreview(envelope).envelopeSha256, envelope.envelopeSha256);
  assert.throws(() => (envelope.args as string[]).push("--unsafe"));
});

test("payload or destination drift changes the immutable envelope hash", () => {
  const base = {
    transportKind: "argv-tail" as const,
    localCli: "claude" as const,
    requestedSelector: "opus",
    destination: "claude-opus",
    command: "claude",
    args: ["-p", "one"],
    workingDirectory: "/tmp/run",
    payloadUtf8: "one",
  };
  const first = createCliSpawnEnvelope(base);
  assert.notEqual(first.envelopeSha256, createCliSpawnEnvelope({ ...base, payloadUtf8: "two", args: ["-p", "two"] }).envelopeSha256);
  assert.notEqual(first.envelopeSha256, createCliSpawnEnvelope({ ...base, destination: "claude-next" }).envelopeSha256);
});

test("envelopes refuse a transport payload that differs from the hashed bytes", () => {
  assert.throws(() => createCliSpawnEnvelope({
    transportKind: "stdin",
    localCli: "gemini",
    requestedSelector: "pro",
    destination: "pro",
    command: "gemini",
    args: ["--prompt", ""],
    stdin: "different",
    workingDirectory: "/tmp/run",
    payloadUtf8: "accepted",
  }), /exact UTF-8 payload/);
});
