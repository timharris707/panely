import assert from "node:assert/strict";
import test from "node:test";
import { advisorySessionLockCount, withAdvisorySessionLock } from "./session-lock.ts";

test("same-session operations are sequenced without leaking lock entries", async () => {
  const order: string[] = [];
  let releaseFirst!: () => void;
  let markFirstStarted!: () => void;
  const firstGate = new Promise<void>((resolve) => { releaseFirst = resolve; });
  const firstStarted = new Promise<void>((resolve) => { markFirstStarted = resolve; });
  const first = withAdvisorySessionLock("one", async () => {
    order.push("first:start");
    markFirstStarted();
    await firstGate;
    order.push("first:end");
  });
  const second = withAdvisorySessionLock("one", () => { order.push("second"); });
  await firstStarted;
  assert.deepEqual(order, ["first:start"]);
  releaseFirst();
  await Promise.all([first, second]);
  assert.deepEqual(order, ["first:start", "first:end", "second"]);
  assert.equal(advisorySessionLockCount(), 0);
});

test("different sessions do not block each other", async () => {
  const order: string[] = [];
  let release!: () => void;
  let markStarted!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const started = new Promise<void>((resolve) => { markStarted = resolve; });
  const first = withAdvisorySessionLock("one", async () => {
    order.push("one");
    markStarted();
    await gate;
  });
  await started;
  const second = withAdvisorySessionLock("two", () => { order.push("two"); });
  await second;
  assert.deepEqual(order, ["one", "two"]);
  release();
  await first;
});
