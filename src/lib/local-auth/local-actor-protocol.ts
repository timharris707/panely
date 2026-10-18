export const LOCAL_ACTOR_COOKIE = "panely-local-actor";
export const LOCAL_ACTOR_ACTION_HEADER = "x-panely-local-action";
export const LOCAL_ACTOR_ACTION_VALUE = "1";

/** Safe for client components: the secret remains only in the HttpOnly cookie. */
export function localActorActionHeaders(json = false): Record<string, string> {
  return {
    [LOCAL_ACTOR_ACTION_HEADER]: LOCAL_ACTOR_ACTION_VALUE,
    ...(json ? { "content-type": "application/json" } : {}),
  };
}
