import assert from "node:assert/strict";
import test from "node:test";
import { analyzeFormalEcho, type FormalEchoSeat } from "./formal-echo.ts";

const previous: FormalEchoSeat[] = [
  { seat: "a", usable: true, provider: "claude", verdict: "block", citations: ["src/a.ts"] },
  { seat: "b", usable: true, provider: "codex", verdict: "ship", citations: ["src/b.ts"] },
  { seat: "c", usable: true, provider: "gemini", verdict: "ship", citations: ["src/c.ts"] },
];

test("echo is not computed without two same-seat usable results", () => {
  const result = analyzeFormalEcho(previous, [{ ...previous[0], verdict: "ship" }]);
  assert.equal(result.band, "not-computed");
  assert.equal(result.advisoryOnly, true);
});

test("majority flips plus deference and high citation overlap produce high echo risk", () => {
  const shared = ["src/shared.ts", "src/other.ts"];
  const result = analyzeFormalEcho(previous, [
    { seat: "a", usable: true, provider: "claude", verdict: "ship", basis: "deference", citations: shared },
    { seat: "b", usable: true, provider: "codex", verdict: "ship", basis: "independent", citations: shared },
    { seat: "c", usable: true, provider: "gemini", verdict: "ship", basis: "evidence", citations: ["src/shared.ts"] },
  ]);
  assert.equal(result.band, "high");
  assert.equal(result.flippersTowardMajority, 1);
  assert.equal(result.majority, "ship");
  assert.ok((result.citationOverlap ?? 0) >= 0.6);
});

test("same-provider overlap alone stays low and reports limited provider diversity", () => {
  const result = analyzeFormalEcho(
    previous.slice(0, 2).map((seat) => ({ ...seat, provider: "codex", verdict: "ship" })),
    previous.slice(0, 2).map((seat) => ({ ...seat, provider: "codex", verdict: "ship", citations: ["src/shared.ts"] }))
  );
  assert.equal(result.band, "low");
  assert.equal(result.providerDiversity.repeatedProvider, true);
  assert.equal(result.providerDiversity.ratio, 0.5);
  assert.match(result.explanation, /not counted as echo on its own/);
});

test("unknown basis remains explicit rather than guessed", () => {
  const result = analyzeFormalEcho(previous.slice(0, 2), [
    { ...previous[0], verdict: "block", citations: [] },
    { ...previous[1], verdict: "ship", citations: [] },
  ]);
  assert.equal(result.band, "low");
  assert.equal(result.basis.unknown, 2);
  assert.equal(result.citationOverlap, null);
});
