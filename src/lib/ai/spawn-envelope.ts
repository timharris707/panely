import { createHash } from "node:crypto";

export const CLI_SPAWN_ENVELOPE_SCHEMA = "panely/cli-spawn-envelope@1" as const;
export const CLI_SPAWN_SERIALIZER_VERSION = "utf8-json-v1" as const;

export type CliTransportKind = "argv-tail" | "stdin";

export interface CliSpawnEnvelope {
  schema: typeof CLI_SPAWN_ENVELOPE_SCHEMA;
  serializerVersion: typeof CLI_SPAWN_SERIALIZER_VERSION;
  transportKind: CliTransportKind;
  localCli: "claude" | "codex" | "gemini" | "grok" | "agy";
  requestedSelector: string;
  destination: string;
  command: string;
  args: readonly string[];
  stdin?: string;
  workingDirectory: string;
  payloadUtf8: string;
  payloadBytes: number;
  payloadSha256: string;
  envelopeSha256: string;
  providerWireClaim: false;
  isolation: {
    processWorkingDirectorySet: true;
    providerReadOnlyControlsRequested: true;
    osFilesystemBoundaryClaimed: false;
    networkIsolationClaimed: false;
  };
}

export type PublicCliSpawnEnvelopePreview = ReturnType<typeof publicSpawnEnvelopePreview>;

function sha256(value: string) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function createCliSpawnEnvelope(input: {
  transportKind: CliTransportKind;
  localCli: CliSpawnEnvelope["localCli"];
  requestedSelector: string;
  destination: string;
  command: string;
  args: string[];
  stdin?: string;
  workingDirectory: string;
  payloadUtf8: string;
}): CliSpawnEnvelope {
  if (input.transportKind === "stdin" && input.stdin !== input.payloadUtf8) {
    throw new Error("CLI spawn envelope stdin must be the exact UTF-8 payload.");
  }
  if (input.transportKind === "argv-tail" && !input.args.includes(input.payloadUtf8)) {
    throw new Error("CLI spawn envelope argv must contain the exact UTF-8 payload as one immutable argument.");
  }
  const isolation = Object.freeze({
    processWorkingDirectorySet: true as const,
    providerReadOnlyControlsRequested: true as const,
    osFilesystemBoundaryClaimed: false as const,
    networkIsolationClaimed: false as const,
  });
  const canonical = {
    schema: CLI_SPAWN_ENVELOPE_SCHEMA,
    serializerVersion: CLI_SPAWN_SERIALIZER_VERSION,
    transportKind: input.transportKind,
    localCli: input.localCli,
    requestedSelector: input.requestedSelector,
    destination: input.destination,
    command: input.command,
    args: input.args,
    stdin: input.stdin,
    workingDirectory: input.workingDirectory,
    payloadUtf8: input.payloadUtf8,
    payloadBytes: Buffer.byteLength(input.payloadUtf8, "utf8"),
    payloadSha256: sha256(input.payloadUtf8),
    providerWireClaim: false as const,
    isolation,
  };
  const envelope = {
    ...canonical,
    args: Object.freeze([...canonical.args]),
    envelopeSha256: sha256(JSON.stringify(canonical)),
  };
  return Object.freeze(envelope);
}

export function publicSpawnEnvelopePreview(envelope: CliSpawnEnvelope) {
  return Object.freeze({
    schema: envelope.schema,
    serializerVersion: envelope.serializerVersion,
    transportKind: envelope.transportKind,
    localCli: envelope.localCli,
    requestedSelector: envelope.requestedSelector,
    destination: envelope.destination,
    workingDirectory: envelope.workingDirectory,
    payloadBytes: envelope.payloadBytes,
    payloadSha256: envelope.payloadSha256,
    envelopeSha256: envelope.envelopeSha256,
    providerWireClaim: false as const,
    isolation: envelope.isolation,
  });
}
