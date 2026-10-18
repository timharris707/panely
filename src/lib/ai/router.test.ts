import test from "node:test";
import assert from "node:assert/strict";
import { buildLocalCliCommand, buildLocalCliSpawnEnvelope } from "./router.ts";

test("Claude command passes normalized effort", () => {
  const command = buildLocalCliCommand(
    { modelId: "claude-opus", prompt: "Review this", thinkingLevel: "max" },
    "claude",
    "claude-opus-4-8",
  );

  assert.equal(command.command, "claude");
  assert.deepEqual(command.args.slice(0, 6), ["-p", "--model", "claude-opus-4-8", "--effort", "max", "--tools"]);
  assert.ok(command.args.includes("json"));
});

test("Claude command never passes unsupported xhigh effort", () => {
  const command = buildLocalCliCommand(
    { modelId: "claude-opus", prompt: "Review this", thinkingLevel: "xhigh" },
    "claude",
    "claude-opus-4-8",
  );

  assert.equal(command.command, "claude");
  assert.ok(command.args.includes("--effort"));
  assert.ok(command.args.includes("max"));
  assert.ok(!command.args.includes("xhigh"));
});

test("Codex command passes model reasoning effort explicitly", () => {
  const command = buildLocalCliCommand(
    { modelId: "codex-frontier", prompt: "Review this", thinkingLevel: "xhigh" },
    "codex",
    "gpt-5.5",
    { outputFile: "/tmp/panely-last-message.txt" },
  );

  assert.equal(command.command, "codex");
  assert.ok(command.args.includes("--config"));
  assert.ok(command.args.includes("model_reasoning_effort=\"xhigh\""));
  assert.ok(command.args.includes("--output-last-message"));
  assert.ok(command.args.includes("/tmp/panely-last-message.txt"));
});

test("Gemini command does not include fake thinking flags", () => {
  const command = buildLocalCliCommand(
    { modelId: "gemini-flash", prompt: "Review this", thinkingLevel: "high" },
    "gemini",
    "gemini-3.5-flash",
  );

  assert.equal(command.command, "gemini");
  assert.deepEqual(command.args, [
    "--prompt",
    "",
    "--model",
    "gemini-3.5-flash",
    "--output-format",
    "json",
    "--approval-mode",
    "plan",
  ]);
  assert.equal(command.input, "Review this");
});

test("Codex auto floats by omitting an exact model flag", () => {
  const command = buildLocalCliCommand(
    { modelId: "codex-auto", prompt: "Review this" },
    "codex",
    "auto",
    { outputFile: "/tmp/panely-last-message.txt" },
  );
  assert.ok(!command.args.includes("--model"));
  assert.ok(command.args.includes('model_reasoning_effort="high"'));
});

test("Grok frontier uses isolated-safe read-only argv and omits literal alias", () => {
  const command = buildLocalCliCommand({ modelId: "grok-frontier", prompt: "Review this" }, "grok", "grok-build");
  assert.equal(command.command, "grok");
  assert.ok(!command.args.includes("--model"));
  assert.ok(command.args.includes("--no-auto-update"));
  assert.ok(command.args.includes("--permission-mode"));
  assert.ok(command.args.includes("plan"));
  assert.ok(command.args.includes("--sandbox"));
  assert.ok(command.args.includes("read-only"));
  assert.ok(command.args.includes("--no-subagents"));
  assert.ok(command.args.includes("--no-memory"));
  assert.ok(command.args.includes("--disable-web-search"));
  assert.ok(command.args.includes("json"));
  assert.equal(command.args[command.args.indexOf("--effort") + 1], "high");
});

test("Grok explicit model override remains pinned", () => {
  const command = buildLocalCliCommand({ modelId: "grok-frontier", prompt: "Review this" }, "grok", "grok-4.5");
  assert.equal(command.args[command.args.indexOf("--model") + 1], "grok-4.5");
});

test("spawn envelope is built after router and system prompt composition", () => {
  const envelope = buildLocalCliSpawnEnvelope(
    { modelId: "gemini-pro", prompt: "user bytes", systemPrompt: "system bytes", workingDirectory: "/tmp/panely-run" },
    "gemini",
    "gemini-3.5-pro",
  );
  assert.equal(envelope.payloadUtf8, "System instructions:\nsystem bytes\n\nUser request:\nuser bytes");
  assert.equal(envelope.stdin, envelope.payloadUtf8);
  assert.equal(envelope.workingDirectory, "/tmp/panely-run");
  assert.equal(envelope.providerWireClaim, false);
});

test("per-run working directory reaches provider argv without overstating isolation", () => {
  const codex = buildLocalCliCommand(
    { modelId: "codex-auto", prompt: "review", workingDirectory: "/tmp/panely-frozen-run" },
    "codex",
    "auto",
    { outputFile: "/tmp/last-message.txt" },
  );
  assert.equal(codex.args[codex.args.indexOf("--cd") + 1], "/tmp/panely-frozen-run");
  const grok = buildLocalCliCommand(
    { modelId: "grok-frontier", prompt: "review", workingDirectory: "/tmp/panely-frozen-run" },
    "grok",
    "grok-build",
  );
  assert.equal(grok.args[grok.args.indexOf("--cwd") + 1], "/tmp/panely-frozen-run");
});
