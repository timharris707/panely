import type { LocalCli } from "./providers.ts";

export interface ParsedCliOutput {
  text: string;
  observedModel?: string;
}

function firstModelUsageKey(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  return Object.keys(value as Record<string, unknown>).find(Boolean);
}

export function parseStructuredCliOutput(localCli: Exclude<LocalCli, "codex">, stdout: string): ParsedCliOutput {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(stdout) as Record<string, unknown>;
  } catch {
    throw new Error(`${localCli} returned invalid JSON output.`);
  }

  const text = String(parsed.result ?? parsed.response ?? parsed.text ?? "").trim();
  const stats = parsed.stats && typeof parsed.stats === "object" ? parsed.stats as Record<string, unknown> : undefined;
  const observedModel = firstModelUsageKey(parsed.modelUsage)
    ?? firstModelUsageKey(stats?.models)
    ?? (typeof parsed.model === "string" ? parsed.model : undefined);
  return { text, observedModel };
}

export function parseCodexObservedModel(stderr: string) {
  const match = stderr.match(/^model:\s*([^\s]+)\s*$/m);
  return match?.[1];
}
