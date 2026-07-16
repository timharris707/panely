import test from "node:test";
import assert from "node:assert/strict";
import { parseCodexObservedModel, parseStructuredCliOutput } from "./cli-output.ts";

test("Claude and Grok modelUsage reports concrete observed models", () => {
  assert.deepEqual(parseStructuredCliOutput("claude", JSON.stringify({ result: "ready", modelUsage: { "claude-opus-4-8": {} } })), {
    text: "ready",
    observedModel: "claude-opus-4-8",
  });
  assert.deepEqual(parseStructuredCliOutput("grok", JSON.stringify({ text: "ready", modelUsage: { "grok-4.5": {} } })), {
    text: "ready",
    observedModel: "grok-4.5",
  });
});

test("Gemini stats models and Codex banner are parsed without inventing models", () => {
  assert.deepEqual(parseStructuredCliOutput("gemini", JSON.stringify({ response: "ready", stats: { models: { "gemini-3.1-pro": {} } } })), {
    text: "ready",
    observedModel: "gemini-3.1-pro",
  });
  assert.equal(parseCodexObservedModel("model: gpt-5.6\nprovider: openai"), "gpt-5.6");
  assert.equal(parseCodexObservedModel("no model banner"), undefined);
});
