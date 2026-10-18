import assert from "node:assert/strict";
import test from "node:test";
import {
  dispatchFormalState,
  dispatchFormalVerdict,
  legacyVerdictView,
  UnsupportedFormalProtocolError,
  UnsupportedFormalVerdictSchemaError,
} from "./formal-protocol.ts";

test("formal protocol dispatch keeps v1 and v2 explicit", () => {
  const v1 = { protocol: "advisory-board/formal@1" };
  const v2 = { protocol: "advisory-board/formal@2" };
  assert.equal(dispatchFormalState(v1, { v1: () => "one", v2: () => "two" }), "one");
  assert.equal(dispatchFormalState(v2, { v1: () => "one", v2: () => "two" }), "two");
});

test("unknown formal protocols and verdict schemas refuse instead of downgrading", () => {
  assert.throws(
    () => dispatchFormalState({ protocol: "advisory-board/formal@3" }, { v1: () => 1, v2: () => 2 }),
    UnsupportedFormalProtocolError
  );
  assert.throws(
    () => dispatchFormalVerdict({ schema: "advisory-board/verdict@3" }, { v1: () => 1, v2: () => 2 }),
    UnsupportedFormalVerdictSchemaError
  );
});

test("legacy verdict view never fabricates v1 data for v2", () => {
  assert.deepEqual(legacyVerdictView({ schema: "advisory-board/verdict@1" }), {
    schema: "advisory-board/verdict@1",
  });
  assert.equal(legacyVerdictView({ schema: "advisory-board/verdict@2" }), null);
});
