import { NextResponse } from "next/server";
import { LOCAL_USER } from "../local-user.ts";
import { evaluateSessionAccess, type SessionAccessOperation, type SessionOwnershipLike } from "./session-access.ts";

export function sessionAccessError(session: SessionOwnershipLike, operation: SessionAccessOperation) {
  const decision = evaluateSessionAccess(session, LOCAL_USER.id, operation);
  if (decision.allowed) return null;
  return NextResponse.json({ error: decision.message, code: decision.code }, { status: decision.status });
}
