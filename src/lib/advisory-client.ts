import { localActorActionHeaders } from "./local-auth/local-actor-protocol";

export interface AdvisoryRequestInit extends RequestInit {
  /** Marks a legacy GET that performs a mutation or provider probe. */
  localAction?: boolean;
}

function methodFor(init?: AdvisoryRequestInit) {
  return String(init?.method || "GET").toUpperCase();
}

/**
 * Browser-side fetch wrapper for Panely's loopback-only advisory API.
 * Mutations and provider-egress requests carry an explicit custom header so a
 * cross-origin form or image request cannot trigger local state changes.
 */
export function advisoryFetch(input: RequestInfo | URL, init: AdvisoryRequestInit = {}) {
  const { localAction = false, ...requestInit } = init;
  const method = methodFor(init);
  if (!localAction && (method === "GET" || method === "HEAD" || method === "OPTIONS")) {
    return fetch(input, requestInit);
  }

  const headers = new Headers(localActorActionHeaders());
  new Headers(requestInit.headers).forEach((value, key) => headers.set(key, value));
  return fetch(input, {
    ...requestInit,
    headers,
    credentials: requestInit.credentials ?? "same-origin",
  });
}
