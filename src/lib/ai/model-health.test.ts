import test from "node:test";
import assert from "node:assert/strict";
import { buildCliUpdateInvocation, buildProbeCommand, parseHomebrewLatestVersion } from "./model-health.ts";
import { getProviderModelById } from "./providers.ts";

test("CLI update invocation uses fixed commands without shell strings", () => {
  assert.deepEqual(buildCliUpdateInvocation("claude", { installMethod: "npm" }), {
    command: "npm",
    args: ["install", "-g", "@anthropic-ai/claude-code@latest"],
  });
  assert.deepEqual(buildCliUpdateInvocation("gemini", { installMethod: "homebrew" }), {
    command: "brew",
    args: ["upgrade", "gemini-cli"],
  });
  assert.deepEqual(buildCliUpdateInvocation("agy", { installMethod: "homebrew-cask" }), {
    command: "agy",
    args: ["update"],
  });
  assert.deepEqual(buildCliUpdateInvocation("grok", { installMethod: "npm" }), {
    command: "npm",
    args: ["install", "-g", "@xai-official/grok@latest"],
  });
});

test("floating Codex and Grok probes omit invalid literal selector flags", () => {
  const codex = buildProbeCommand(getProviderModelById("codex-auto"));
  assert.ok(codex);
  assert.ok(!codex.args.includes("--model"));

  const grok = buildProbeCommand(getProviderModelById("grok-frontier"));
  assert.ok(grok);
  assert.ok(!grok.args.includes("--model"));
  assert.ok(grok.args.includes("--sandbox"));
  assert.ok(grok.args.includes("read-only"));
});

test("Homebrew latest version parser reads formula stable version", () => {
  const info = JSON.stringify({
    formulae: [
      {
        name: "gemini-cli",
        versions: { stable: "0.46.0" },
      },
    ],
    casks: [],
  });

  assert.equal(parseHomebrewLatestVersion(info), "0.46.0");
});
