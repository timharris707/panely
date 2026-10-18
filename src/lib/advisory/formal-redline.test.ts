import assert from "node:assert/strict";
import test from "node:test";
import { buildFormalCodePatch, buildFormalProseRedline } from "./formal-redline.ts";

test("prose redlines return React-safe structured tokens rather than HTML", () => {
  const redline = buildFormalProseRedline("first\r\n<script>alert(1)</script>", "first\nsafer");
  assert.deepEqual(redline.tokens, [
    { kind: "context", text: "first", oldLine: 1, newLine: 1 },
    { kind: "removed", text: "<script>alert(1)</script>", oldLine: 2, newLine: null },
    { kind: "added", text: "safer", oldLine: null, newLine: 2 },
  ]);
  assert.equal("html" in redline, false);
});

test("code changes produce inert unified patch text", () => {
  const artifact = buildFormalCodePatch({ before: "const a = 1;", after: "const a = 2;", oldPath: "src/a.ts" });
  assert.equal(artifact.autoApply, false);
  assert.match(artifact.patch, /^--- a\/src\/a\.ts\n\+\+\+ b\/src\/a\.ts/m);
  assert.match(artifact.patch, /-const a = 1;\n\+const a = 2;/);
});

