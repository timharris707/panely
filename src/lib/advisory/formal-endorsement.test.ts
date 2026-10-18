import assert from "node:assert/strict";
import test from "node:test";
import { buildFormalEndorsement } from "./formal-endorsement.ts";

test("strict board endorsement requires every active seat per edit", () => {
  const result = buildFormalEndorsement({
    changeIds: ["change-2", "change-1"],
    seats: [{ seat: "claude", status: "available" }, { seat: "codex", status: "available" }],
    responses: [
      { changeId: "change-1", seat: "claude", choice: "ENDORSE" },
      { changeId: "change-1", seat: "codex", choice: "ENDORSE" },
      { changeId: "change-2", seat: "claude", choice: "ENDORSE" },
      { changeId: "change-2", seat: "codex", choice: "OBJECT", reason: "Regression" },
    ],
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.edits.map((edit) => [edit.changeId, edit.boardEndorsed]), [["change-1", true], ["change-2", false]]);
  assert.equal(result.boardEndorsed, false);
});

test("failed seats become dropped abstentions and cannot satisfy quorum", () => {
  const result = buildFormalEndorsement({
    changeIds: ["change-1"],
    seats: [{ seat: "claude", status: "available" }, { seat: "codex", status: "failed", reason: "timeout" }],
    responses: [
      { changeId: "change-1", seat: "claude", choice: "ENDORSE" },
      { changeId: "change-1", seat: "codex", choice: "ENDORSE" },
    ],
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.deepEqual(result.edits[0].votes[1], {
    changeId: "change-1", seat: "codex", choice: "ABSTAIN", reason: "timeout", dropped: true,
  });
  assert.equal(result.edits[0].boardEndorsed, false);
});

test("missing active responses are visible abstentions", () => {
  const result = buildFormalEndorsement({
    changeIds: ["change-1"],
    seats: [{ seat: "claude", status: "available" }, { seat: "codex", status: "available" }],
    responses: [{ changeId: "change-1", seat: "claude", choice: "ENDORSE" }],
  });
  assert.equal(result.ok, true);
  if (result.ok) assert.equal(result.edits[0].votes[1].choice, "ABSTAIN");
});

