import fs from "fs";
import path from "path";
import os from "os";
import { spawnSync } from "child_process";
import { getProviderModelById, PROVIDERS, type ProviderModel } from "./providers.ts";
import { classifyProviderError, sanitizeProviderOutput, type ProviderErrorKind } from "./provider-errors.ts";
import { isVersionOutdated } from "./cli-version.ts";
import {
  CLI_CAPABILITY_SCHEMA_VERSION,
  deriveCliThinkingCapability,
  fallbackCliThinkingCapability,
  type CliContextWindowSource,
  type CliThinkingLevel,
} from "./cli-capabilities.ts";

const MODEL_PROBE_PROMPT = "Reply with exactly: ok";
const LARGE_CONTEXT_PROBE_PROMPT = `${"Panely local context probe. ".repeat(12000)}\n\nReply with exactly: ok`;
const DAILY_HEALTH_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_FILE = path.join(process.cwd(), "data", "advisory", "model-health-cache.json");

const CLI_PACKAGE_INFO = {
  claude: {
    packageName: "@anthropic-ai/claude-code",
    updateCommand: "npm install -g @anthropic-ai/claude-code@latest",
  },
  codex: {
    packageName: "@openai/codex",
    updateCommand: "npm install -g @openai/codex@latest",
  },
  gemini: {
    packageName: "@google/gemini-cli",
    updateCommand: "npm install -g @google/gemini-cli@latest",
  },
  grok: {
    packageName: "@xai-official/grok",
    updateCommand: "grok update",
  },
  agy: {
    packageName: undefined,
    updateCommand: "agy update",
  },
} as const;

export type LocalCliName = keyof typeof CLI_PACKAGE_INFO;
export type ModelHealthStatus = "responding" | "failed" | "missing-cli" | "not-configured";
export type CliUpdateStatus = "current" | "outdated" | "unknown" | "missing";
export type CliAuthStatus = "signed-in" | "auth-required" | "unknown";

export interface LocalCliToolStatus {
  available: boolean;
  path?: string;
  version?: string;
  latestVersion?: string;
  packageName?: string;
  installMethod?: "homebrew" | "homebrew-cask" | "npm";
  updateCommand?: string;
  replacementFor?: LocalCliName;
  authStatus?: CliAuthStatus;
  updateStatus: CliUpdateStatus;
  isOutdated?: boolean;
  capabilitySchemaVersion?: typeof CLI_CAPABILITY_SCHEMA_VERSION;
  supportedThinkingLevels?: CliThinkingLevel[];
  thinkingEnforced?: boolean;
  thinkingEvidence?: string;
  thinkingNote?: string;
  contextWindow?: number;
  contextWindowSource?: CliContextWindowSource;
  contextEvidence?: string;
  contextNote?: string;
  capabilityCheckedAt?: string;
  checkedAt: string;
  nextCheckAt: string;
  error?: string;
}

export interface ModelHealthResult {
  id: string;
  name: string;
  provider: ProviderModel["provider"];
  model: string;
  localCli?: ProviderModel["localCli"];
  status: ModelHealthStatus;
  ok: boolean;
  durationMs: number;
  checkedAt: string;
  nextCheckAt: string;
  cached?: boolean;
  error?: string;
  errorKind?: ProviderErrorKind;
}

export interface CliToolUpdateResult {
  tool: LocalCliName;
  ok: boolean;
  command: string;
  args: string[];
  statusCode: number | null;
  stdout: string;
  stderr: string;
  before: LocalCliToolStatus;
  after: LocalCliToolStatus;
  error?: string;
}

interface HealthCacheStore {
  tools?: Partial<Record<LocalCliName, LocalCliToolStatus>>;
  models?: Record<string, ModelHealthResult>;
}

const healthCache = new Map<string, { expiresAt: number; result: ModelHealthResult }>();
let loadedCache = false;

function nextCheckAt(checkedAt: string) {
  return new Date(new Date(checkedAt).getTime() + DAILY_HEALTH_TTL_MS).toISOString();
}

function isFresh(checkedAt?: string) {
  if (!checkedAt) return false;
  const timestamp = new Date(checkedAt).getTime();
  return Number.isFinite(timestamp) && Date.now() - timestamp < DAILY_HEALTH_TTL_MS;
}

function hasFreshCapabilitySnapshot(command: LocalCliName, status?: LocalCliToolStatus) {
  if (!status) return false;
  if (status.capabilitySchemaVersion !== CLI_CAPABILITY_SCHEMA_VERSION) return false;
  if (!Array.isArray(status.supportedThinkingLevels)) return false;
  if (typeof status.thinkingEnforced !== "boolean") return false;
  if (!status.thinkingEvidence || !status.thinkingNote || !status.capabilityCheckedAt) return false;
  if (!status.contextWindowSource || !status.contextEvidence || !status.contextNote) return false;
  if (status.contextWindowSource !== "not-reported" && typeof status.contextWindow !== "number") return false;
  if (!isFresh(status.capabilityCheckedAt)) return false;
  return true;
}

function readCache(): HealthCacheStore {
  try {
    return JSON.parse(fs.readFileSync(CACHE_FILE, "utf-8")) as HealthCacheStore;
  } catch {
    return {};
  }
}

function writeCache(store: HealthCacheStore) {
  fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
  fs.writeFileSync(CACHE_FILE, JSON.stringify(store, null, 2));
}

function updateCache(mutator: (store: HealthCacheStore) => void) {
  const store = readCache();
  mutator(store);
  writeCache(store);
}

function hydrateModelCache() {
  if (loadedCache) return;
  loadedCache = true;
  const store = readCache();
  for (const [cacheKey, result] of Object.entries(store.models || {})) {
    if (isFresh(result.checkedAt)) {
      healthCache.set(cacheKey, {
        expiresAt: new Date(result.nextCheckAt).getTime(),
        result: { ...result, cached: true },
      });
    }
  }
}

function getLatestPackageVersion(packageName?: string) {
  if (!packageName) return { latestVersion: undefined, error: undefined };
  const latest = spawnSync("npm", ["view", packageName, "version", "--silent"], {
    encoding: "utf8",
    timeout: 5000,
  });
  if (latest.status !== 0) {
    const error = sanitizeProviderOutput(`${latest.stderr || ""}\n${latest.stdout || ""}`.trim());
    return { latestVersion: undefined, error: error || `npm view ${packageName} failed` };
  }
  return { latestVersion: latest.stdout.trim() || undefined, error: undefined };
}

export function parseHomebrewLatestVersion(infoJson: string) {
  try {
    const parsed = JSON.parse(infoJson) as {
      formulae?: Array<{ versions?: { stable?: string } }>;
      casks?: Array<{ version?: string }>;
    };
    return parsed.formulae?.[0]?.versions?.stable || parsed.casks?.[0]?.version || undefined;
  } catch {
    return undefined;
  }
}

function homebrewPackageForCommand(command: LocalCliName) {
  if (command === "gemini") return "gemini-cli";
  return command;
}

function getLatestHomebrewVersion(command: LocalCliName) {
  const formula = homebrewPackageForCommand(command);
  const latest = spawnSync("brew", ["info", "--json=v2", formula], {
    encoding: "utf8",
    timeout: 5000,
    maxBuffer: 1024 * 1024,
  });
  if (latest.status !== 0) {
    const error = sanitizeProviderOutput(`${latest.stderr || ""}\n${latest.stdout || ""}`.trim());
    return { latestVersion: undefined, error: error || `brew info ${formula} failed` };
  }
  const latestVersion = parseHomebrewLatestVersion(latest.stdout || "");
  return { latestVersion, error: latestVersion ? undefined : `brew info ${formula} did not report a stable version` };
}

function getLatestCliVersion(
  command: LocalCliName,
  packageName: string | undefined,
  install: Pick<LocalCliToolStatus, "installMethod">
) {
  if (install.installMethod === "homebrew") return getLatestHomebrewVersion(command);
  if (install.installMethod === "homebrew-cask") return { latestVersion: undefined, error: undefined };
  return getLatestPackageVersion(packageName);
}

function resolveInstallMethod(command: LocalCliName, cliPath?: string): Pick<LocalCliToolStatus, "installMethod" | "updateCommand"> {
  const packageInfo = CLI_PACKAGE_INFO[command];
  if (command === "agy") {
    return {
      installMethod: "homebrew-cask",
      updateCommand: "agy update",
    };
  }
  const realPath = cliPath
    ? (() => {
        try {
          return fs.realpathSync(cliPath);
        } catch {
          return cliPath;
        }
      })()
    : "";

  if (realPath.includes("/Cellar/") || realPath.includes("/homebrew/Cellar/")) {
    const formula = command === "gemini" ? "gemini-cli" : command;
    return {
      installMethod: "homebrew",
      updateCommand: `brew upgrade ${formula}`,
    };
  }

  return {
    installMethod: "npm",
    updateCommand: packageInfo.updateCommand,
  };
}

export function buildCliUpdateInvocation(command: LocalCliName, status?: Pick<LocalCliToolStatus, "installMethod">) {
  if (command === "agy") {
    return { command: "agy", args: ["update"] };
  }

  const installMethod = status?.installMethod || "npm";
  if (installMethod === "homebrew") {
    return { command: "brew", args: ["upgrade", command === "gemini" ? "gemini-cli" : command] };
  }

  const packageName = CLI_PACKAGE_INFO[command].packageName;
  if (!packageName) return null;
  return { command: "npm", args: ["install", "-g", `${packageName}@latest`] };
}

function detectAgyAuthStatus() {
  const models = spawnSync("agy", ["models"], {
    encoding: "utf8",
    timeout: 5000,
    maxBuffer: 1024 * 1024,
  });
  const output = sanitizeProviderOutput(`${models.stdout || ""}\n${models.stderr || ""}`);
  if (models.status === 0) return "signed-in" as const;
  if (/sign in|authentication|required/i.test(output)) return "auth-required" as const;
  return "unknown" as const;
}

function detectGrokAuthStatus() {
  const models = spawnSync("grok", ["models"], { encoding: "utf8", timeout: 5000, maxBuffer: 1024 * 1024 });
  const output = sanitizeProviderOutput(`${models.stdout || ""}\n${models.stderr || ""}`);
  if (models.status === 0 && /logged in|default model|available models/i.test(output)) return "signed-in" as const;
  if (/log in|login|authentication|required|unauthorized/i.test(output)) return "auth-required" as const;
  return "unknown" as const;
}

function detectThinkingCapability(command: LocalCliName, checkedAt: string) {
  if (command !== "claude") return fallbackCliThinkingCapability(command, checkedAt);

  const help = spawnSync(command, ["--help"], {
    encoding: "utf8",
    timeout: 2000,
    maxBuffer: 512 * 1024,
  });
  const helpText = `${help.stdout || ""}\n${help.stderr || ""}`;
  return deriveCliThinkingCapability({
    command,
    helpText,
    checkedAt,
  });
}

function applyThinkingCapability(status: LocalCliToolStatus, command: LocalCliName): LocalCliToolStatus {
  const capability = status.available
    ? detectThinkingCapability(command, status.checkedAt)
    : fallbackCliThinkingCapability(command, status.checkedAt);
  return {
    ...status,
    capabilitySchemaVersion: capability.schemaVersion,
    supportedThinkingLevels: capability.supportedThinkingLevels,
    thinkingEnforced: capability.thinkingEnforced,
    thinkingEvidence: capability.thinkingEvidence,
    thinkingNote: capability.thinkingNote,
    contextWindow: capability.contextWindow,
    contextWindowSource: capability.contextWindowSource,
    contextEvidence: capability.contextEvidence,
    contextNote: capability.contextNote,
    capabilityCheckedAt: capability.capabilityCheckedAt,
  };
}

function buildToolStatus(command: LocalCliName, options: { force?: boolean } = {}): LocalCliToolStatus {
  const packageInfo = CLI_PACKAGE_INFO[command];
  const cached = readCache().tools?.[command];
  if (!options.force && cached && isFresh(cached.checkedAt) && hasFreshCapabilitySnapshot(command, cached)) return cached;

  const now = new Date().toISOString();
  const located = spawnSync("which", [command], {
    encoding: "utf8",
    timeout: 1000,
  });

  if (located.status !== 0) {
    return applyThinkingCapability({
      available: false,
      packageName: packageInfo.packageName,
      updateCommand: packageInfo.updateCommand,
      installMethod: "npm",
      replacementFor: command === "agy" ? "gemini" : undefined,
      authStatus: command === "agy" ? "unknown" : undefined,
      updateStatus: "missing",
      checkedAt: now,
      nextCheckAt: nextCheckAt(now),
    }, command);
  }

  const version = spawnSync(command, ["--version"], {
    encoding: "utf8",
    timeout: 2000,
  });
  const installedVersion = version.status === 0 ? version.stdout.trim() || version.stderr.trim() : undefined;
  const cliPath = located.stdout.trim();
  const install = resolveInstallMethod(command, cliPath);
  const latest = getLatestCliVersion(command, packageInfo.packageName, install);
  const isOutdated = latest.latestVersion ? isVersionOutdated(installedVersion, latest.latestVersion) : undefined;
  const authStatus = command === "agy" ? detectAgyAuthStatus() : command === "grok" ? detectGrokAuthStatus() : undefined;

  return applyThinkingCapability({
    available: true,
    path: cliPath,
    version: installedVersion,
    latestVersion: latest.latestVersion,
    packageName: packageInfo.packageName,
    installMethod: install.installMethod,
    updateCommand: install.updateCommand,
    replacementFor: command === "agy" ? "gemini" : undefined,
    authStatus,
    updateStatus: isOutdated === true ? "outdated" : isOutdated === false ? "current" : "unknown",
    isOutdated,
    checkedAt: now,
    nextCheckAt: nextCheckAt(now),
    error: latest.error,
  }, command);
}

export function buildProbeCommand(model: ProviderModel, options: { largeContext?: boolean } = {}) {
  if (!model.localCli) return null;
  const probePrompt = options.largeContext && model.localCli === "gemini" ? LARGE_CONTEXT_PROBE_PROMPT : MODEL_PROBE_PROMPT;

  if (model.localCli === "claude") {
    return {
      command: "claude",
      args: ["-p", "--model", model.model, "--tools", "", "--no-session-persistence", "--output-format", "text", probePrompt],
      input: undefined,
    };
  }

  if (model.localCli === "codex") {
    return {
      command: "codex",
      args: ["exec", ...(model.model === "auto" ? [] : ["--model", model.model]), "--sandbox", "read-only", "--", probePrompt],
      input: undefined,
    };
  }

  if (model.localCli === "grok") {
    return {
      command: "grok",
      args: ["--no-auto-update", "-p", probePrompt, "--effort", "high", "--output-format", "json", "--permission-mode", "plan", "--sandbox", "read-only", "--no-subagents", "--no-memory", "--disable-web-search", "--tools", "", "--cwd", process.cwd(), ...(model.model === "grok-build" ? [] : ["--model", model.model])],
      input: undefined,
      isolateGrokHome: true,
    };
  }

  return {
    command: "gemini",
    args: ["--prompt", "", "--model", model.model, "--output-format", "text", "--approval-mode", "plan"],
    input: probePrompt,
  };
}

function detectCli(command: LocalCliName, options: { force?: boolean } = {}) {
  const status = buildToolStatus(command, options);
  updateCache((store) => {
    store.tools = { ...(store.tools || {}), [command]: status };
  });
  return status;
}

export function detectLocalCliTools(options: { force?: boolean } = {}) {
  return {
    claude: detectCli("claude", options),
    codex: detectCli("codex", options),
    gemini: detectCli("gemini", options),
    grok: detectCli("grok", options),
    agy: detectCli("agy", options),
  };
}

export function getLocalCliToolStatus(command: LocalCliName, options: { force?: boolean } = {}) {
  return detectCli(command, options);
}

export function updateLocalCliTool(command: LocalCliName, options: { timeoutMs?: number } = {}): CliToolUpdateResult {
  const before = buildToolStatus(command, { force: true });
  const invocation = buildCliUpdateInvocation(command, before);
  if (!invocation) {
    const after = buildToolStatus(command, { force: true });
    updateCache((store) => {
      store.tools = { ...(store.tools || {}), [command]: after };
    });
    return {
      tool: command,
      ok: false,
      command: "",
      args: [],
      statusCode: null,
      stdout: "",
      stderr: "",
      before,
      after,
      error: "No supported update command is available for this local CLI.",
    };
  }

  const result = spawnSync(invocation.command, invocation.args, {
    encoding: "utf8",
    timeout: options.timeoutMs ?? 10 * 60 * 1000,
    maxBuffer: 10 * 1024 * 1024,
  });
  const stdout = sanitizeProviderOutput(result.stdout || "");
  const stderr = sanitizeProviderOutput(result.stderr || "");
  const after = buildToolStatus(command, { force: true });
  updateCache((store) => {
    store.tools = { ...(store.tools || {}), [command]: after };
  });

  return {
    tool: command,
    ok: result.status === 0,
    command: invocation.command,
    args: invocation.args,
    statusCode: result.status,
    stdout,
    stderr,
    before,
    after,
    error: result.error ? sanitizeProviderOutput(String(result.error.message || result.error)) : undefined,
  };
}

function makeBaseResult(model: ProviderModel, startedAt: number): Omit<ModelHealthResult, "status" | "ok"> {
  const checkedAt = new Date().toISOString();
  return {
    id: model.id,
    name: model.name,
    provider: model.provider,
    model: model.model,
    localCli: model.localCli,
    durationMs: Date.now() - startedAt,
    checkedAt,
    nextCheckAt: nextCheckAt(checkedAt),
  };
}

function cacheModelResult(cacheKey: string, result: ModelHealthResult) {
  healthCache.set(cacheKey, { expiresAt: new Date(result.nextCheckAt).getTime(), result });
  updateCache((store) => {
    store.models = { ...(store.models || {}), [cacheKey]: result };
  });
}

export function probeModelHealth(modelId: string, options: { force?: boolean; timeoutMs?: number; largeContext?: boolean } = {}): ModelHealthResult {
  hydrateModelCache();

  const model = getProviderModelById(modelId);
  const cacheKey = `${model.id}:${model.model}:${options.largeContext ? "large" : "tiny"}`;
  const cached = healthCache.get(cacheKey);
  if (!options.force && cached && cached.expiresAt > Date.now()) return { ...cached.result, cached: true };

  const startedAt = Date.now();
  const base = makeBaseResult(model, startedAt);

  if (!model.localCli) {
    const result = { ...base, status: "not-configured" as const, ok: false };
    cacheModelResult(cacheKey, result);
    return result;
  }

  const command = buildProbeCommand(model, { largeContext: options.largeContext });
  if (!command) {
    const result = { ...base, status: "not-configured" as const, ok: false };
    cacheModelResult(cacheKey, result);
    return result;
  }

  const cli = detectCli(command.command as LocalCliName, { force: options.force });
  if (!cli.available) {
    const result = { ...base, durationMs: Date.now() - startedAt, status: "missing-cli" as const, ok: false };
    cacheModelResult(cacheKey, result);
    return result;
  }

  const isolatedHome = "isolateGrokHome" in command && command.isolateGrokHome
    ? fs.mkdtempSync(path.join(os.tmpdir(), "panely-grok-health-"))
    : undefined;
  const probe = (() => {
    try {
      return spawnSync(command.command, command.args, {
        input: command.input,
        env: isolatedHome ? {
          ...process.env,
          HOME: isolatedHome,
          GROK_HOME: path.join(isolatedHome, ".grok"),
          GROK_AUTH_PATH: process.env.GROK_AUTH_PATH || path.join(os.homedir(), ".grok", "auth.json"),
        } : process.env,
        encoding: "utf8",
        timeout: options.timeoutMs ?? (options.largeContext ? 60000 : 30000),
        maxBuffer: 1024 * 1024,
      });
    } finally {
      if (isolatedHome) fs.rmSync(isolatedHome, { recursive: true, force: true });
    }
  })();
  const output = sanitizeProviderOutput(`${probe.stdout || ""}\n${probe.stderr || ""}`);
  const ok = probe.status === 0 && /\bok\b/i.test(output);
  const classified = ok ? null : classifyProviderError(output || `${command.command} exited with code ${probe.status ?? "unknown"}`);
  const result: ModelHealthResult = {
    ...base,
    durationMs: Date.now() - startedAt,
    status: ok ? "responding" : "failed",
    ok,
    ...(classified ? { error: classified.message, errorKind: classified.kind } : {}),
  };
  cacheModelResult(cacheKey, result);
  return result;
}

export function probeAllModelHealth(options: { force?: boolean } = {}) {
  return PROVIDERS.map((model) => probeModelHealth(model.id, options));
}

export function probeSelectedModelHealth(modelIds: string[], options: { force?: boolean } = {}) {
  return Array.from(new Set(modelIds.filter(Boolean))).map((modelId) => probeModelHealth(modelId, options));
}
