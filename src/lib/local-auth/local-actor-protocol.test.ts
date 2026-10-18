import assert from "node:assert/strict";
import test from "node:test";
import { LOCAL_ACTOR_ACTION_HEADER, localActorActionHeaders } from "./local-actor-protocol.ts";

test("client action headers carry no local credential", () => {
  assert.deepEqual(localActorActionHeaders(true), {
    [LOCAL_ACTOR_ACTION_HEADER]: "1",
    "content-type": "application/json",
  });
  assert.equal(JSON.stringify(localActorActionHeaders()).includes("credential"), false);
});
