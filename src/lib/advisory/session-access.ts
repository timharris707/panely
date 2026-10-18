export type SessionAccessOperation = "read" | "adopt" | "mutate" | "egress";

export interface SessionOwnershipLike {
  userId?: unknown;
}

export type SessionAccessDecision =
  | { allowed: true; legacyOwnerless: boolean; adoptedUserId?: string }
  | { allowed: false; status: 403 | 409; code: "wrong-owner" | "legacy-read-only"; message: string };

/** Pure policy adapter so route code can enforce ownership without coupling the guard to persistence. */
export function evaluateSessionAccess(
  session: SessionOwnershipLike,
  localActorId: string,
  operation: SessionAccessOperation,
): SessionAccessDecision {
  const owner = typeof session.userId === "string" && session.userId.length > 0 ? session.userId : undefined;
  if (owner && owner !== localActorId) {
    return { allowed: false, status: 403, code: "wrong-owner", message: "This advisory session belongs to another local actor." };
  }
  if (!owner) {
    if (operation === "read") return { allowed: true, legacyOwnerless: true };
    if (operation === "adopt") return { allowed: true, legacyOwnerless: true, adoptedUserId: localActorId };
    return { allowed: false, status: 409, code: "legacy-read-only", message: "Legacy ownerless sessions are read-only until explicitly adopted." };
  }
  return { allowed: true, legacyOwnerless: false };
}
