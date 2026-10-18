import assert from "node:assert/strict";
import test from "node:test";
import {
  evaluateLocalActorRequest,
  LOCAL_ACTOR_ACTION_HEADER,
  LOCAL_ACTOR_COOKIE,
  localActorTestCredential,
  localActorOperationForRequest,
  localActorInternalHeaders,
} from "./local-actor-guard.ts";

const credential = localActorTestCredential();

function request(method = "GET", headers: Record<string, string> = {}) {
  return new Request("http://127.0.0.1:3000/api/advisory/sessions", {
    method,
    headers: { host: "127.0.0.1:3000", cookie: `${LOCAL_ACTOR_COOKIE}=${credential}`, ...headers },
  });
}

test("local actor read requires loopback and the per-process credential", () => {
  assert.equal(evaluateLocalActorRequest(request(), "read").allowed, true);
  assert.equal(evaluateLocalActorRequest(new Request("http://example.test/api", { headers: { host: "example.test" } }), "read").code, "non-loopback-host");
  assert.equal(evaluateLocalActorRequest(new Request("http://127.0.0.1:3000/api", { headers: { host: "127.0.0.1:3000" } }), "read").code, "missing-credential");
});

test("provider probes are treated as egress even though the route uses GET", () => {
  assert.equal(localActorOperationForRequest(new Request("http://127.0.0.1:3000/api/advisory/model-availability")), "read");
  assert.equal(localActorOperationForRequest(new Request("http://127.0.0.1:3000/api/advisory/model-availability?probe=1")), "egress");
  assert.equal(localActorOperationForRequest(new Request("http://127.0.0.1:3000/api/advisory/sessions/one/brief", {
    headers: { [LOCAL_ACTOR_ACTION_HEADER]: "1" },
  })), "egress");
});

test("mutations require same origin and the explicit local action header", () => {
  assert.equal(evaluateLocalActorRequest(request("POST"), "mutation").code, "cross-origin");
  assert.equal(evaluateLocalActorRequest(request("POST", { origin: "https://evil.test", [LOCAL_ACTOR_ACTION_HEADER]: "1" }), "mutation").code, "cross-origin");
  assert.equal(evaluateLocalActorRequest(request("POST", { origin: "http://127.0.0.1:3000" }), "mutation").code, "missing-action-header");
  assert.equal(evaluateLocalActorRequest(request("POST", { origin: "http://127.0.0.1:3000", [LOCAL_ACTOR_ACTION_HEADER]: "1" }), "mutation").allowed, true);
});

test("same-process route calls carry the credential and same-origin evidence", () => {
  const headers = localActorInternalHeaders("http://127.0.0.1:3000/api/advisory/sessions/one/end");
  const internal = new Request("http://127.0.0.1:3000/api/advisory/sessions/one/end", { method: "POST", headers });
  assert.equal(evaluateLocalActorRequest(internal, "egress").allowed, true);
});
