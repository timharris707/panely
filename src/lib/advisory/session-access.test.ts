import assert from "node:assert/strict";
import test from "node:test";
import { evaluateSessionAccess } from "./session-access.ts";

test("owned sessions are confined to their local actor", () => {
  assert.equal(evaluateSessionAccess({ userId: "local-user" }, "local-user", "egress").allowed, true);
  assert.equal(evaluateSessionAccess({ userId: "other" }, "local-user", "read").allowed, false);
});

test("ownerless legacy sessions are read-only until explicit adoption", () => {
  assert.equal(evaluateSessionAccess({}, "local-user", "read").allowed, true);
  assert.deepEqual(evaluateSessionAccess({}, "local-user", "mutate"), {
    allowed: false,
    status: 409,
    code: "legacy-read-only",
    message: "Legacy ownerless sessions are read-only until explicitly adopted.",
  });
  assert.deepEqual(evaluateSessionAccess({}, "local-user", "adopt"), {
    allowed: true,
    legacyOwnerless: true,
    adoptedUserId: "local-user",
  });
});
