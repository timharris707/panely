import { randomBytes, timingSafeEqual } from "node:crypto";
import {
  LOCAL_ACTOR_ACTION_HEADER,
  LOCAL_ACTOR_ACTION_VALUE,
  LOCAL_ACTOR_COOKIE,
} from "./local-actor-protocol.ts";

export { LOCAL_ACTOR_ACTION_HEADER, LOCAL_ACTOR_ACTION_VALUE, LOCAL_ACTOR_COOKIE } from "./local-actor-protocol.ts";

const processCredential = randomBytes(32).toString("base64url");

export type LocalActorOperation = "read" | "mutation" | "egress";

export interface LocalActorDecision {
  allowed: boolean;
  status: 401 | 403;
  code?: "non-loopback-host" | "cross-origin" | "missing-credential" | "missing-action-header";
  message?: string;
}

function equalCredential(value: string | undefined) {
  if (!value) return false;
  const actual = Buffer.from(value);
  const expected = Buffer.from(processCredential);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function cookieValue(request: Request, name: string) {
  const cookie = request.headers.get("cookie") || "";
  for (const part of cookie.split(";")) {
    const [rawName, ...rawValue] = part.trim().split("=");
    if (rawName === name) return decodeURIComponent(rawValue.join("="));
  }
  return undefined;
}

export function isLoopbackHost(value: string | null) {
  if (!value) return false;
  try {
    const hostname = new URL(`http://${value}`).hostname.replace(/^\[|\]$/g, "").toLowerCase();
    return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
  } catch {
    return false;
  }
}

function isSameOrigin(request: Request, host: string) {
  const candidate = request.headers.get("origin") || request.headers.get("referer");
  if (!candidate) return false;
  try {
    const parsed = new URL(candidate);
    return parsed.host === host && isLoopbackHost(parsed.host);
  } catch {
    return false;
  }
}

export function evaluateLocalActorRequest(
  request: Request,
  operation: LocalActorOperation,
): LocalActorDecision {
  const host = request.headers.get("host");
  if (!isLoopbackHost(host)) {
    return { allowed: false, status: 403, code: "non-loopback-host", message: "Panely advisory APIs are loopback-only." };
  }
  const credential = cookieValue(request, LOCAL_ACTOR_COOKIE);
  if (!equalCredential(credential)) {
    return { allowed: false, status: 401, code: "missing-credential", message: "Open Panely locally before using advisory APIs." };
  }
  if (operation !== "read") {
    if (!isSameOrigin(request, host!)) {
      return { allowed: false, status: 403, code: "cross-origin", message: "Advisory changes and provider calls require a same-origin request." };
    }
    if (request.headers.get(LOCAL_ACTOR_ACTION_HEADER) !== LOCAL_ACTOR_ACTION_VALUE) {
      return { allowed: false, status: 403, code: "missing-action-header", message: `Missing ${LOCAL_ACTOR_ACTION_HEADER} header.` };
    }
  } else {
    const origin = request.headers.get("origin");
    const referer = request.headers.get("referer");
    if ((origin || referer) && !isSameOrigin(request, host!)) {
      return { allowed: false, status: 403, code: "cross-origin", message: "Advisory reads require a same-origin request." };
    }
  }
  return { allowed: true, status: 403 };
}

export function localActorOperationForRequest(request: Request): LocalActorOperation {
  const url = new URL(request.url);
  const pathname = url.pathname;
  if (request.method === "GET" && request.headers.get(LOCAL_ACTOR_ACTION_HEADER) === LOCAL_ACTOR_ACTION_VALUE) return "egress";
  if (request.method === "GET" && pathname.endsWith("/model-availability") && url.searchParams.has("probe")) return "egress";
  if (request.method === "GET" || request.method === "HEAD" || request.method === "OPTIONS") return "read";
  return /\/(run|message|next-agent|full-round|end|archive|insights|session-plan|generate-personas|project-context)(?:\/|$)/.test(pathname)
    ? "egress"
    : "mutation";
}

export function localActorCookieValue() {
  return processCredential;
}

/** For same-process route-to-route calls that still traverse the network guard. */
export function localActorInternalHeaders(target: string | URL) {
  const url = target instanceof URL ? target : new URL(target);
  return {
    host: url.host,
    origin: url.origin,
    cookie: `${LOCAL_ACTOR_COOKIE}=${encodeURIComponent(processCredential)}`,
    [LOCAL_ACTOR_ACTION_HEADER]: LOCAL_ACTOR_ACTION_VALUE,
  };
}

/** Test-only request credential; never log, serialize, or return this from an HTTP route. */
export function localActorTestCredential() {
  return processCredential;
}
