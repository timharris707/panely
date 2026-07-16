import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { parseStructuredCliOutput } from "./cli-output.ts";
import { classifyProviderError, sanitizeProviderOutput } from "./provider-errors.ts";

const mock = path.join(process.cwd(), "test", "mocks", "grok");

test("official-shaped Grok mock reports auth and concrete model", () => {
  const models = spawnSync(mock, ["models"], { encoding: "utf8" });
  assert.equal(models.status, 0);
  assert.match(models.stdout, /logged in/i);

  const run = spawnSync(mock, ["--no-auto-update", "-p", "ready", "--output-format", "json"], { encoding: "utf8" });
  assert.equal(run.status, 0);
  assert.equal(parseStructuredCliOutput("grok", run.stdout).observedModel, "grok-4.5");
});

test("Grok mock failures are classified and sanitized", () => {
  const auth = spawnSync(mock, ["models"], { encoding: "utf8", env: { ...process.env, MOCK_GROK_MODE: "auth" } });
  assert.equal(classifyProviderError(auth.stderr).kind, "auth");

  const upgrade = spawnSync(mock, ["-p", "ready"], { encoding: "utf8", env: { ...process.env, MOCK_GROK_MODE: "upgrade" } });
  assert.equal(classifyProviderError(upgrade.stderr).kind, "upgrade-required");

  const noisy = spawnSync(mock, ["-p", "ready"], { encoding: "utf8", env: { ...process.env, MOCK_GROK_MODE: "noisy" } });
  const clean = sanitizeProviderOutput(noisy.stderr);
  assert.doesNotMatch(clean, /xai-example-secret-value|\/Users\/example/);
});
