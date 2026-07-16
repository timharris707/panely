import { spawn } from "child_process";
import { mkdtempSync, readFileSync, rmSync } from "fs";
import { homedir, tmpdir } from "os";
import path from "path";
import { getProviderModelById, type AIProvider, type LocalCli } from "./providers.ts";
import { parseCodexObservedModel, parseStructuredCliOutput } from "./cli-output.ts";
import { classifyProviderError } from "./provider-errors.ts";
import { codexReasoningEffortArgs, resolveThinkingLevel, type ThinkingLevel } from "./thinking-levels.ts";
import { getLocalCliToolStatus, type LocalCliName, type LocalCliToolStatus } from "./model-health.ts";

export interface GenerateTextInput {
  prompt: string;
  modelId?: string;
  systemPrompt?: string;
  maxTokens?: number;
  temperature?: number;
  thinkingLevel?: ThinkingLevel;
  timeoutMs?: number;
  onTextChunk?: (chunk: string) => void;
}

export interface GenerateTextOutput {
  text: string;
  provider: AIProvider;
  modelId: string;
  model: string;
  requestedSelector: string;
  observedModel?: string;
}

interface CommandResult { stdout: string; stderr: string }
const MAX_PROVIDER_OUTPUT_BYTES = 10 * 1024 * 1024;

function runCommand(
  command: string,
  args: string[],
  input?: string,
  timeoutMs = 180000,
  onTextChunk?: (chunk: string) => void,
  env?: NodeJS.ProcessEnv,
): Promise<CommandResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: process.cwd(),
      env: env ?? process.env,
      stdio: ["pipe", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    let outputBytes = 0;
    let settled = false;
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.kill("SIGTERM");
      reject(error);
    };
    const timer = setTimeout(() => {
      fail(new Error(`${command} timed out after ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      outputBytes += Buffer.byteLength(chunk);
      if (outputBytes > MAX_PROVIDER_OUTPUT_BYTES) {
        fail(new Error(`${command} exceeded the ${MAX_PROVIDER_OUTPUT_BYTES / 1024 / 1024} MiB output limit`));
        return;
      }
      stdout += chunk;
      onTextChunk?.(chunk);
    });
    child.stderr.on("data", (chunk) => {
      outputBytes += Buffer.byteLength(chunk);
      if (outputBytes > MAX_PROVIDER_OUTPUT_BYTES) {
        fail(new Error(`${command} exceeded the ${MAX_PROVIDER_OUTPUT_BYTES / 1024 / 1024} MiB output limit`));
        return;
      }
      stderr += chunk;
    });
    child.on("error", (error) => {
      fail(error);
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code === 0) {
        resolve({ stdout: stdout.trim(), stderr: stderr.trim() });
      } else {
        const classified = classifyProviderError(`${command} exited with code ${code}: ${stderr.trim() || stdout.trim()}`);
        reject(new Error(`${classified.kind}: ${classified.message}`));
      }
    });

    if (input) child.stdin.write(input);
    child.stdin.end();
  });
}

function composePrompt(prompt: string, systemPrompt?: string) {
  return systemPrompt ? `System instructions:\n${systemPrompt}\n\nUser request:\n${prompt}` : prompt;
}

export interface LocalCliCommand {
  command: LocalCli;
  args: string[];
  input?: string;
  outputFile?: string;
}

export function buildLocalCliCommand(
  input: GenerateTextInput,
  localCli: LocalCli,
  model: string,
  options: { outputFile?: string; cliToolStatus?: LocalCliToolStatus } = {}
): LocalCliCommand {
  const prompt = composePrompt(input.prompt, input.systemPrompt);

  if (localCli === "claude") {
    const modelConfig = getProviderModelById(input.modelId);
    const effort = resolveThinkingLevel(modelConfig, input.thinkingLevel ?? modelConfig.defaultThinkingLevel, options.cliToolStatus).effective ?? "high";
    return {
      command: "claude",
      args: [
        "-p",
        "--model",
        model,
        "--effort",
        effort,
        "--tools",
        "",
        "--no-session-persistence",
        "--output-format",
        "json",
        prompt,
      ],
    };
  }

  if (localCli === "codex") {
    const modelConfig = getProviderModelById(input.modelId);
    const reasoningArgs = codexReasoningEffortArgs(resolveThinkingLevel(modelConfig, input.thinkingLevel ?? modelConfig.defaultThinkingLevel, options.cliToolStatus));
    const outputFile = options.outputFile;
    if (!outputFile) {
      throw new Error("Codex CLI command construction requires an output file.");
    }
    return {
      command: "codex",
      args: [
        "exec",
        ...(model === "auto" ? [] : ["--model", model]),
        ...reasoningArgs,
        "--sandbox",
        "read-only",
        "--cd",
        process.cwd(),
        "--output-last-message",
        outputFile,
        "--",
        prompt,
      ],
      outputFile,
    };
  }

  if (localCli === "gemini") return {
    command: "gemini",
    args: [
      "--prompt",
      "",
      "--model",
      model,
      "--output-format",
      "json",
      "--approval-mode",
      "plan",
    ],
    input: prompt,
  };

  const effort = resolveThinkingLevel(getProviderModelById(input.modelId), input.thinkingLevel ?? "high", options.cliToolStatus).effective ?? "high";
  return {
    command: "grok",
    args: [
      "--no-auto-update",
      "-p",
      prompt,
      "--effort",
      effort,
      "--output-format",
      "json",
      "--permission-mode",
      "plan",
      "--sandbox",
      "read-only",
      "--no-subagents",
      "--no-memory",
      "--disable-web-search",
      "--tools",
      "",
      "--cwd",
      process.cwd(),
      ...(model === "grok-build" ? [] : ["--model", model]),
    ],
  };
}

async function generateWithLocalCli(input: GenerateTextInput, localCli: LocalCli, model: string): Promise<{ text: string; observedModel?: string }> {
  const derivedTimeoutMs = Math.max(120000, Math.min(300000, (input.maxTokens ?? 2048) * 60));
  const timeoutMs = input.timeoutMs
    ? Math.max(30000, Math.min(300000, input.timeoutMs))
    : derivedTimeoutMs;

  const cliToolStatus = getLocalCliToolStatus(localCli as LocalCliName);

  if (localCli === "claude") {
    const command = buildLocalCliCommand(input, localCli, model, { cliToolStatus });
    // Claude CLI accepts the prompt as an argv tail and streams stdout directly.
    const result = await runCommand(
      command.command,
      command.args,
      command.input,
      timeoutMs,
      undefined,
    );
    const parsed = parseStructuredCliOutput("claude", result.stdout);
    input.onTextChunk?.(parsed.text);
    return parsed;
  }

  if (localCli === "codex") {
    // Codex CLI is most reliable when the final answer is written to a file; it does not stream token-by-token here.
    const dir = mkdtempSync(path.join(tmpdir(), "panely-codex-"));
    const outputFile = path.join(dir, "last-message.txt");
    try {
      const command = buildLocalCliCommand(input, localCli, model, { outputFile, cliToolStatus });
      const result = await runCommand(
        command.command,
        command.args,
        command.input,
        timeoutMs,
      );
      const text = readFileSync(outputFile, "utf8").trim();
      input.onTextChunk?.(text);
      return { text, observedModel: parseCodexObservedModel(result.stderr) };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  if (localCli === "grok") {
    const command = buildLocalCliCommand(input, localCli, model, { cliToolStatus });
    const isolatedHome = mkdtempSync(path.join(tmpdir(), "panely-grok-home-"));
    const authPath = process.env.GROK_AUTH_PATH || path.join(homedir(), ".grok", "auth.json");
    try {
      const result = await runCommand(command.command, command.args, command.input, timeoutMs, undefined, {
        ...process.env,
        HOME: isolatedHome,
        GROK_HOME: path.join(isolatedHome, ".grok"),
        GROK_AUTH_PATH: authPath,
      });
      const parsed = parseStructuredCliOutput("grok", result.stdout);
      input.onTextChunk?.(parsed.text);
      return parsed;
    } finally {
      rmSync(isolatedHome, { recursive: true, force: true });
    }
  }

  // Gemini CLI receives prompts on stdin so large source packets do not exceed argv limits.
  const command = buildLocalCliCommand(input, localCli, model);
  const result = await runCommand(
    command.command,
    command.args,
    command.input,
    timeoutMs,
    undefined,
  );
  const parsed = parseStructuredCliOutput("gemini", result.stdout);
  input.onTextChunk?.(parsed.text);
  return parsed;
}

export async function generateText(input: GenerateTextInput): Promise<GenerateTextOutput> {
  const modelConfig = getProviderModelById(input.modelId);
  const prompt = input.prompt.trim();

  if (!prompt) {
    throw new Error("Prompt is required");
  }

  if (!modelConfig.localCli) {
    throw new Error(`Model ${modelConfig.name} is not configured for a local CLI source.`);
  }

  const generated = await generateWithLocalCli(input, modelConfig.localCli, modelConfig.model);
  if (!generated.text.trim()) {
    throw new Error("empty-output: Provider returned empty output.");
  }

  return {
    text: generated.text,
    provider: modelConfig.provider,
    modelId: modelConfig.id,
    model: generated.observedModel ? `${modelConfig.localCli}:${generated.observedModel}` : `${modelConfig.localCli}:${modelConfig.model}`,
    requestedSelector: modelConfig.requestedSelector || modelConfig.model,
    observedModel: generated.observedModel,
  };
}
