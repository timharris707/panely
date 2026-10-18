import assert from "node:assert/strict";
import test from "node:test";
import { buildFormalChangeMap } from "./formal-changes.ts";

test("conductor mints dense change IDs and preserves only allowed mappings", () => {
  const result = buildFormalChangeMap({
    edits: [
      { kind: "prose", target: "Summary", before: "old", after: "new", findingIds: ["f2", "f1", "f1"] },
      { kind: "code", target: "src/a.ts", before: "a", after: "b", unresolvedConflictIds: ["u1"] },
    ],
    knownFindingIds: ["f1", "f2"],
    knownUnresolvedConflictIds: ["u1"],
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.changes.map((change) => change.id), ["change-0001", "change-0002"]);
  assert.deepEqual(result.changes[0].findingIds, ["f1", "f2"]);
  assert.notEqual(result.changes[0].beforeHash, result.changes[0].afterHash);
});

test("every edit must map to a known finding or unresolved conflict", () => {
  const unmapped = buildFormalChangeMap({
    edits: [{ kind: "prose", target: "Summary", before: "old", after: "new" }],
    knownFindingIds: [],
    knownUnresolvedConflictIds: [],
  });
  assert.equal(unmapped.ok, false);
  if (!unmapped.ok) assert.match(unmapped.errors.join("\n"), /must map/);

  const unknown = buildFormalChangeMap({
    edits: [{ kind: "code", target: "a.ts", before: "a", after: "b", findingIds: ["invented"] }],
    knownFindingIds: [],
    knownUnresolvedConflictIds: [],
  });
  assert.equal(unknown.ok, false);
  if (!unknown.ok) assert.match(unknown.errors.join("\n"), /unknown finding/);
});

