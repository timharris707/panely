import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_PROVIDER_MODEL_ID, getDefaultProviderModel, getProviderModelById } from "./providers.ts";

test("new sessions default to the floating Claude frontier selector", () => {
  assert.equal(DEFAULT_PROVIDER_MODEL_ID, "claude-frontier");
  assert.deepEqual(
    {
      id: getDefaultProviderModel().id,
      selector: getDefaultProviderModel().requestedSelector,
      mode: getDefaultProviderModel().selectionMode,
    },
    { id: "claude-frontier", selector: "opus", mode: "floating" },
  );
});

test("all four frontier choices float while legacy explicit choices stay pinned", () => {
  for (const [id, selector] of [
    ["claude-frontier", "opus"],
    ["codex-auto", "auto"],
    ["gemini-frontier", "pro"],
    ["grok-frontier", "grok-build"],
  ] as const) {
    const model = getProviderModelById(id);
    assert.equal(model.selectionMode, "floating");
    assert.equal(model.requestedSelector, selector);
  }
  assert.equal(getProviderModelById("claude-sonnet").selectionMode, "pinned");
  assert.equal(getProviderModelById("codex-frontier").selectionMode, "pinned");
});
